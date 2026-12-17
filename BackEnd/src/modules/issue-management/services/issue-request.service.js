import issueRequestRepository from '../repositories/issue-request.repository.js';
import issueHistoryRepository from '../repositories/issue-history.repository.js';
import serviceCategoryMappingRepository from '../../service-catalog/repositories/service-category-mapping.repository.js';
import { slaClockService } from '../../sla/services/sla-clock.service.js';
import { approvalService } from '../../approval/services/approval.service.js';
import { notificationService } from '../../notification/services/notification.service.js';
import AppError from '../../../shared/errors/AppError.js';
import { query } from '../../../database/connection.js';
import unitOfWork from '../../../shared/database/unitOfWork.js';
import outboxService from '../../../shared/outbox/outbox.service.js';
import businessCalendar from '../../sla/utils/business-calendar.js';

export const issueRequestService = {
  async getOverviewMetrics(tenantId, dataScope) {
    return issueRequestRepository.getOverviewMetrics(tenantId, dataScope);
  },

  async getIssues(params, dataScope) {
    const mergedParams = typeof params === 'object' && params !== null ? { ...params } : {};
    if (dataScope && !mergedParams.dataScope) {
      mergedParams.dataScope = dataScope;
    }
    return issueRequestRepository.findAll(mergedParams);
  },

  async getIssueById(id, dataScope) {
    const issue = await issueRequestRepository.findById(id, dataScope);
    if (!issue) {
      throw new AppError(`Issue request with ID ${id} not found`, 404);
    }

    // Attach timeline history
    const history = await issueHistoryRepository.findByIssueRequestId(id);
    return {
      ...issue,
      timelineHistory: history || []
    };
  },

  async createIssue(data, userId) {
    const requesterId = data.RequesterUserID || userId || 1;
    let serviceId = data.ServiceID ? Number(data.ServiceID) : null;
    let serviceCategoryId = data.ServiceCategoryID ? Number(data.ServiceCategoryID) : null;
    let categoryCode = data.CategoryCode || null;
    let estimatedCost = data.EstimatedCost !== undefined && data.EstimatedCost !== null ? Number(data.EstimatedCost) : null;

    let assignedDeptId = null;
    let resolvedDeptName = null;
    let routingSource = null;

    // 1. Resolve Service & Category details
    if (serviceId) {
      try {
        const [svc] = await query(
          `SELECT s.ServiceID, s.ServiceCategoryID, s.EstimatedCost, sc.CategoryCode, sc.CategoryName
           FROM Service s
           LEFT JOIN ServiceCategory sc ON s.ServiceCategoryID = sc.ServiceCategoryID
           WHERE s.ServiceID = ? AND s.IsDeleted = 0`,
          [serviceId]
        );
        if (svc) {
          if (!serviceCategoryId && svc.ServiceCategoryID) {
            serviceCategoryId = svc.ServiceCategoryID;
          }
          if (!categoryCode && svc.CategoryCode) {
            categoryCode = svc.CategoryCode;
          }
          if (estimatedCost === null && svc.EstimatedCost !== null) {
            estimatedCost = Number(svc.EstimatedCost);
          }
        }
      } catch (svcErr) {
        console.warn('Service lookup notice:', svcErr.message);
      }
    } else if (serviceCategoryId) {
      try {
        const [sc] = await query(
          `SELECT ServiceCategoryID, CategoryCode, CategoryName
           FROM ServiceCategory
           WHERE ServiceCategoryID = ? AND IsDeleted = 0`,
          [serviceCategoryId]
        );
        if (sc && sc.CategoryCode) {
          categoryCode = sc.CategoryCode;
        }
        const [svcCat] = await query(
          `SELECT ServiceID, EstimatedCost FROM Service WHERE ServiceCategoryID = ? AND IsDeleted = 0 ORDER BY ServiceID ASC LIMIT 1`,
          [serviceCategoryId]
        );
        if (svcCat) {
          serviceId = svcCat.ServiceID;
          if (estimatedCost === null && svcCat.EstimatedCost !== null) {
            estimatedCost = Number(svcCat.EstimatedCost);
          }
        }
      } catch (scErr) {
        console.warn('Service category lookup notice:', scErr.message);
      }
    }

    if (!serviceId) {
      try {
        const [defaultSvc] = await query(
          `SELECT ServiceID FROM Service WHERE IsDeleted = 0 ORDER BY ServiceID ASC LIMIT 1`
        );
        serviceId = defaultSvc ? defaultSvc.ServiceID : 1;
      } catch (svcErr) {
        serviceId = 1;
      }
    }

    if (!categoryCode) {
      categoryCode = data.CategoryCode || 'GENERAL';
    }

    // 2. Intelligent Hierarchical Department Routing
    // Check if caller explicitly requested an administrative manual dispatch override
    if (data.manualDepartmentOverride && data.AssignedDepartmentID) {
      assignedDeptId = Number(data.AssignedDepartmentID);
      routingSource = 'MANUAL_ADMIN_OVERRIDE';
    }

    // Priority 1: Administrator-configured Category-to-Department Mapping
    if (!assignedDeptId && serviceCategoryId) {
      try {
        const [catMapping] = await query(
          `SELECT m.DepartmentID, d.DepartmentName, d.DepartmentCode
           FROM ServiceCategoryDepartmentMapping m
           JOIN Department d ON m.DepartmentID = d.DepartmentID
           WHERE m.ServiceCategoryID = ? AND m.IsActive = 1 AND m.IsDeleted = 0 AND d.IsDeleted = 0
           LIMIT 1`,
          [serviceCategoryId]
        );
        if (catMapping && catMapping.DepartmentID) {
          assignedDeptId = catMapping.DepartmentID;
          resolvedDeptName = catMapping.DepartmentName;
          routingSource = 'CATEGORY_DEPARTMENT_MAPPING';
        }
      } catch (catMapErr) {
        console.warn('Category mapping lookup notice:', catMapErr.message);
      }
    }

    // Priority 2: ServiceCategory direct DepartmentID link
    if (!assignedDeptId && serviceCategoryId) {
      try {
        const [cat] = await query(
          `SELECT sc.DepartmentID, d.DepartmentName, d.DepartmentCode
           FROM ServiceCategory sc
           JOIN Department d ON sc.DepartmentID = d.DepartmentID
           WHERE sc.ServiceCategoryID = ? AND sc.IsDeleted = 0 AND d.IsDeleted = 0
           LIMIT 1`,
          [serviceCategoryId]
        );
        if (cat && cat.DepartmentID) {
          assignedDeptId = cat.DepartmentID;
          resolvedDeptName = cat.DepartmentName;
          routingSource = 'CATEGORY_DEFAULT_DEPT';
        }
      } catch (catErr) {
        console.warn('Category default dept lookup notice:', catErr.message);
      }
    }

    // Priority 3: Service-level Department Mapping
    if (!assignedDeptId && serviceId) {
      try {
        const [sd] = await query(
          `SELECT sd.DepartmentID, d.DepartmentName, d.DepartmentCode
           FROM ServiceDepartment sd
           JOIN Department d ON sd.DepartmentID = d.DepartmentID
           WHERE sd.ServiceID = ? AND sd.IsActive = 1 AND sd.IsDeleted = 0 AND d.IsDeleted = 0
           ORDER BY sd.IsPrimary DESC
           LIMIT 1`,
          [serviceId]
        );
        if (sd && sd.DepartmentID) {
          assignedDeptId = sd.DepartmentID;
          resolvedDeptName = sd.DepartmentName;
          routingSource = 'SERVICE_DEPARTMENT_MAPPING';
        }
      } catch (deptErr) {
        console.warn('Service department lookup notice:', deptErr.message);
      }
    }

    // Priority 4: Category Code semantic keyword routing
    if (!assignedDeptId && categoryCode && categoryCode !== 'GENERAL') {
      try {
        const codeUpper = categoryCode.toUpperCase();
        let matchedDept = null;
        if (codeUpper.includes('IT') || codeUpper.includes('TECH') || codeUpper.includes('NETWORK') || codeUpper.includes('SOFTWARE')) {
          const [d] = await query(`SELECT DepartmentID, DepartmentName FROM Department WHERE (DepartmentCode LIKE '%IT%' OR DepartmentName LIKE '%IT%') AND IsDeleted = 0 LIMIT 1`);
          matchedDept = d;
        } else if (codeUpper.includes('FAC') || codeUpper.includes('MAINT') || codeUpper.includes('CLEAN') || codeUpper.includes('REPAIR') || codeUpper.includes('HVAC') || codeUpper.includes('ELEC') || codeUpper.includes('WATER')) {
          const [d] = await query(`SELECT DepartmentID, DepartmentName FROM Department WHERE (DepartmentCode LIKE '%FAC%' OR DepartmentName LIKE '%Facilities%') AND IsDeleted = 0 LIMIT 1`);
          matchedDept = d;
        } else if (codeUpper.includes('SEC') || codeUpper.includes('GUARD') || codeUpper.includes('ACCESS')) {
          const [d] = await query(`SELECT DepartmentID, DepartmentName FROM Department WHERE (DepartmentCode LIKE '%SEC%' OR DepartmentName LIKE '%Security%') AND IsDeleted = 0 LIMIT 1`);
          matchedDept = d;
        } else if (codeUpper.includes('OPS') || codeUpper.includes('EVENT') || codeUpper.includes('PARK')) {
          const [d] = await query(`SELECT DepartmentID, DepartmentName FROM Department WHERE (DepartmentCode LIKE '%OPS%' OR DepartmentName LIKE '%Operation%') AND IsDeleted = 0 LIMIT 1`);
          matchedDept = d;
        }

        if (matchedDept && matchedDept.DepartmentID) {
          assignedDeptId = matchedDept.DepartmentID;
          resolvedDeptName = matchedDept.DepartmentName;
          routingSource = 'CATEGORY_SEMANTIC_MATCH';
        }
      } catch (codeErr) {
        console.warn('Category code semantic mapping notice:', codeErr.message);
      }
    }

    // Priority 5: Fallback to passed AssignedDepartmentID if valid
    if (!assignedDeptId && data.AssignedDepartmentID) {
      assignedDeptId = Number(data.AssignedDepartmentID);
      routingSource = 'SUPPLIED_DEPARTMENT';
    }

    // Priority 6: Fallback to requester's department or Facilities Management (1)
    if (!assignedDeptId) {
      try {
        const [emp] = await query(`SELECT DepartmentID FROM EmployeeAssignment WHERE UserID = ? AND IsActive = 1 AND IsDeleted = 0 LIMIT 1`, [requesterId]);
        if (emp && emp.DepartmentID) {
          assignedDeptId = emp.DepartmentID;
          routingSource = 'REQUESTER_DEPARTMENT';
        }
      } catch (empErr) {
        console.warn('Employee dept fallback notice:', empErr.message);
      }
    }
    if (!assignedDeptId) {
      assignedDeptId = 1; // Facilities Management default
      routingSource = 'DEFAULT_FACILITIES';
    }

    if (!resolvedDeptName && assignedDeptId) {
      try {
        const [d] = await query(`SELECT DepartmentName FROM Department WHERE DepartmentID = ?`, [assignedDeptId]);
        if (d) resolvedDeptName = d.DepartmentName;
      } catch (dErr) {
        console.warn('Dept name lookup notice:', dErr.message);
      }
    }

    // Calculate SLA target deadlines in UTC using BusinessCalendar
    const priority = data.PriorityCode || 'MEDIUM';
    const now = new Date();
    let responseMins = 120;
    let resolutionMins = 1440;
    let is24x7 = false;

    if (priority === 'CRITICAL') {
      responseMins = 15;
      resolutionMins = 240;
      is24x7 = true;
    } else if (priority === 'HIGH') {
      responseMins = 60;
      resolutionMins = 480;
    } else if (priority === 'MEDIUM') {
      responseMins = 120;
      resolutionMins = 1440;
    } else if (priority === 'LOW') {
      responseMins = 240;
      resolutionMins = 2880;
    }

    const responseDueAt = businessCalendar.calculateDeadline(now, responseMins, { is24x7 });
    const resolutionDueAt = businessCalendar.calculateDeadline(now, resolutionMins, { is24x7 });

    // Mandatory workflow: Every submitted request requires Department Manager review & approval
    const initialStatus = 'PENDING_APPROVAL';

    return await unitOfWork.execute(async (tx) => {
      const newIssue = await issueRequestRepository.create({
        ...data,
        ServiceID: serviceId,
        CategoryCode: categoryCode,
        AssignedDepartmentID: assignedDeptId,
        StatusCode: initialStatus,
        RequesterUserID: requesterId,
        ResponseDueAt: responseDueAt,
        ResolutionDueAt: resolutionDueAt,
        TargetResolutionDateTime: resolutionDueAt,
        CreatedBy: userId || requesterId
      }, tx);

      // Record audit trail history
      const routingInfo = resolvedDeptName ? ` Automatically routed to ${resolvedDeptName}.` : (assignedDeptId ? ` Assigned to department #${assignedDeptId}.` : '');
      await issueHistoryRepository.create({
        IssueRequestID: newIssue.IssueRequestID,
        UserID: userId || requesterId,
        ActionTypeCode: 'ISSUE_SUBMITTED',
        Remarks: `Issue request '${newIssue.RequestNumber}' submitted.` + routingInfo + ' Initiated multi-level approval governance.'
      }, tx);

      // Trigger Automated Approval Workflow inside transaction
      await approvalService.createApprovalWorkflow({
        RequestID: newIssue.IssueRequestID,
        tx
      }, userId || requesterId, tx);

      // Trigger Centralized Notification Event via Transactional Outbox
      await outboxService.emit(tx, {
        aggregateType: 'IssueRequest',
        aggregateId: newIssue.IssueRequestID,
        eventType: 'ISSUE_CREATED',
        payload: {
          issue: newIssue,
          requestId: newIssue.IssueRequestID,
          title: newIssue.Title,
          requestNumber: newIssue.RequestNumber,
          departmentName: resolvedDeptName,
          priority: newIssue.PriorityCode,
          actorUserId: userId || requesterId
        }
      });

      return newIssue;
    });
  },

  async updateIssue(id, data, userId) {
    const existing = await issueRequestRepository.findById(id);
    if (!existing) {
      throw new AppError(`Issue request with ID ${id} not found`, 404);
    }

    // Business Rule: Closed issues are read-only unless reopened
    if (existing.StatusCode === 'CLOSED' && data.StatusCode !== 'NEW' && data.StatusCode !== 'ASSIGNED' && data.StatusCode !== 'IN_PROGRESS') {
      throw new AppError('Closed issue requests are read-only and cannot be modified unless explicitly reopened.', 400);
    }

    const updated = await issueRequestRepository.update(id, { ...data, ModifiedBy: userId });

    // Record audit trail if status changed
    if (data.StatusCode && data.StatusCode !== existing.StatusCode) {
      await issueHistoryRepository.create({
        IssueRequestID: id,
        UserID: userId || 1,
        FieldName: 'StatusCode',
        OldValue: existing.StatusCode,
        NewValue: data.StatusCode,
        ActionTypeCode: 'STATUS_CHANGED',
        Remarks: `Issue status updated from ${existing.StatusCode} to ${data.StatusCode}`
      });
    }

    // Record audit trail if assigned department changed
    if (data.AssignedDepartmentID && Number(data.AssignedDepartmentID) !== Number(existing.AssignedDepartmentID)) {
      await issueHistoryRepository.create({
        IssueRequestID: id,
        UserID: userId || 1,
        FieldName: 'AssignedDepartmentID',
        OldValue: existing.AssignedDepartmentID ? String(existing.AssignedDepartmentID) : 'None',
        NewValue: String(data.AssignedDepartmentID),
        ActionTypeCode: 'ASSIGNED',
        Remarks: `Assigned to department ID ${data.AssignedDepartmentID}`
      });
    }

    return updated;
  },

  async assignIssue(id, { assignedDepartmentId, remarks }, userId) {
    const existing = await issueRequestRepository.findById(id);
    if (!existing) {
      throw new AppError(`Issue request with ID ${id} not found`, 404);
    }

    const nextStatus = existing.StatusCode === 'NEW' ? 'ASSIGNED' : existing.StatusCode;
    const updated = await issueRequestRepository.update(id, {
      AssignedDepartmentID: assignedDepartmentId,
      StatusCode: nextStatus,
      ModifiedBy: userId
    });

    await issueHistoryRepository.create({
      IssueRequestID: id,
      UserID: userId || 1,
      FieldName: 'AssignedDepartmentID',
      OldValue: existing.AssignedDepartmentID ? String(existing.AssignedDepartmentID) : 'Unassigned',
      NewValue: String(assignedDepartmentId),
      ActionTypeCode: 'ASSIGNED',
      Remarks: remarks || `Assigned to department ID ${assignedDepartmentId}`
    });

    return updated;
  },

  async updateStatus(id, statusCode, remarks, userId) {
    const existing = await issueRequestRepository.findById(id);
    if (!existing) {
      throw new AppError(`Issue request with ID ${id} not found`, 404);
    }

    const payload = { StatusCode: statusCode, ModifiedBy: userId };
    if (statusCode === 'RESOLVED') {
      payload.ActualResolutionDateTime = new Date();
    } else if (statusCode === 'CLOSED') {
      payload.ClosedDateTime = new Date();
    }

    const updated = await issueRequestRepository.update(id, payload);

    await issueHistoryRepository.create({
      IssueRequestID: id,
      UserID: userId || 1,
      FieldName: 'StatusCode',
      OldValue: existing.StatusCode,
      NewValue: statusCode,
      ActionTypeCode: 'STATUS_CHANGED',
      Remarks: remarks || `Status changed to ${statusCode}`
    });

    // Centralized Notification on status transition
    try {
      if (statusCode === 'RESOLVED') {
        await notificationService.notifyEvent('ISSUE_RESOLVED', {
          issue: updated,
          requestId: id,
          remarks
        }, userId);
      } else if (statusCode === 'CLOSED') {
        await notificationService.notifyEvent('REQUEST_CLOSED', {
          issue: updated,
          requestId: id,
          remarks
        }, userId);
      } else {
        await notificationService.notifyEvent('REQUEST_STATUS_CHANGED', {
          issue: updated,
          requestId: id,
          status: statusCode,
          remarks
        }, userId);
      }
    } catch (notifErr) {
      console.warn('Status change notification notice:', notifErr.message);
    }

    return updated;
  },

  async cancelIssue(id, cancellationReason, userId) {
    const existing = await issueRequestRepository.findById(id);
    if (!existing) {
      throw new AppError(`Issue request with ID ${id} not found`, 404);
    }

    if (existing.StatusCode === 'CLOSED' || existing.StatusCode === 'RESOLVED') {
      throw new AppError(`Cannot cancel issue request '${existing.RequestNumber}' because it is already ${existing.StatusCode}.`, 400);
    }

    const updated = await issueRequestRepository.update(id, {
      StatusCode: 'CANCELLED',
      CancellationReason: cancellationReason || 'Cancelled by user',
      ModifiedBy: userId
    });

    await issueHistoryRepository.create({
      IssueRequestID: id,
      UserID: userId || 1,
      FieldName: 'StatusCode',
      OldValue: existing.StatusCode,
      NewValue: 'CANCELLED',
      ActionTypeCode: 'STATUS_CHANGED',
      Remarks: `Issue cancelled. Reason: ${cancellationReason || 'Not specified'}`
    });

    try {
      await notificationService.notifyEvent('REQUEST_CANCELLED', {
        issue: updated,
        requestId: id,
        remarks: cancellationReason
      }, userId);
    } catch (notifErr) {
      console.warn('Cancel notification notice:', notifErr.message);
    }

    return updated;
  },

  async reopenIssue(id, remarks, userId) {
    const existing = await issueRequestRepository.findById(id);
    if (!existing) {
      throw new AppError(`Issue request with ID ${id} not found`, 404);
    }

    const updated = await issueRequestRepository.update(id, {
      StatusCode: 'IN_PROGRESS',
      ModifiedBy: userId
    });

    await issueHistoryRepository.create({
      IssueRequestID: id,
      UserID: userId || 1,
      FieldName: 'StatusCode',
      OldValue: existing.StatusCode,
      NewValue: 'IN_PROGRESS',
      ActionTypeCode: 'ISSUE_REOPENED',
      Remarks: remarks || 'Issue reopened by user'
    });

    try {
      await notificationService.notifyEvent('REQUEST_REOPENED', {
        issue: updated,
        requestId: id,
        remarks
      }, userId);
    } catch (notifErr) {
      console.warn('Reopen notification notice:', notifErr.message);
    }

    return updated;
  },

  async submitFeedback(id, feedbackData, actor) {
    const issue = await issueRequestRepository.findById(id);
    if (!issue) {
      throw new AppError(`Issue request with ID ${id} not found`, 404);
    }

    const isParkAdmin = ['SUPER_ADMIN', 'PARK_ADMIN', 'PARK_SUPER_ADMIN'].includes((actor?.userTypeCode || '').toUpperCase());
    if (!isParkAdmin && actor?.tenantId && Number(issue.TenantID) !== Number(actor.tenantId)) {
      throw new AppError(`Issue request with ID ${id} not found`, 404);
    }

    const status = (issue.StatusCode || '').toUpperCase();
    if (status !== 'RESOLVED' && status !== 'CLOSED') {
      throw new AppError('Feedback can only be submitted for resolved or closed requests', 400);
    }

    const [existingFeedback] = await query(
      `SELECT FeedbackID FROM IssueRequestFeedback WHERE IssueRequestID = ? AND IsDeleted = 0`,
      [id]
    );

    if (existingFeedback) {
      throw new AppError('Feedback has already been submitted for this request', 409);
    }

    const rating = Math.min(Math.max(Number(feedbackData.Rating) || 5, 1), 5);
    const timeliness = feedbackData.TimelinessRating ? Math.min(Math.max(Number(feedbackData.TimelinessRating), 1), 5) : null;
    const quality = feedbackData.QualityRating ? Math.min(Math.max(Number(feedbackData.QualityRating), 1), 5) : null;
    const resolutionConfirmed = feedbackData.ResolutionConfirmed !== undefined ? (feedbackData.ResolutionConfirmed ? 1 : 0) : 1;

    await query(
      `INSERT INTO IssueRequestFeedback (
        IssueRequestID, TenantID, SubmittedByUserID, Rating, ResolutionConfirmed, Comments, TimelinessRating, QualityRating, CreatedBy
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        issue.TenantID,
        actor?.userId || 1,
        rating,
        resolutionConfirmed,
        feedbackData.Comments || null,
        timeliness,
        quality,
        actor?.userId || 1
      ]
    );

    if (resolutionConfirmed === 1 && status === 'RESOLVED') {
      await issueRequestRepository.update(id, {
        StatusCode: 'CLOSED',
        ClosedDateTime: new Date(),
        ModifiedBy: actor?.userId || 1
      });

      await issueHistoryRepository.create({
        IssueRequestID: id,
        UserID: actor?.userId || 1,
        FieldName: 'StatusCode',
        OldValue: 'RESOLVED',
        NewValue: 'CLOSED',
        ActionTypeCode: 'ISSUE_CLOSED',
        Remarks: `Issue automatically closed after tenant satisfaction feedback submission (Rating: ${rating}/5).`
      });
    }

    const [created] = await query(
      `SELECT f.*, CONCAT(u.FirstName, ' ', u.LastName) AS SubmittedByName
       FROM IssueRequestFeedback f
       JOIN \`User\` u ON f.SubmittedByUserID = u.UserID
       WHERE f.IssueRequestID = ? AND f.IsDeleted = 0`,
      [id]
    );

    return created;
  },

  async getFeedback(id, actor) {
    const issue = await issueRequestRepository.findById(id);
    if (!issue) {
      throw new AppError(`Issue request with ID ${id} not found`, 404);
    }

    const isParkAdmin = ['SUPER_ADMIN', 'PARK_ADMIN', 'PARK_SUPER_ADMIN'].includes((actor?.userTypeCode || '').toUpperCase());
    if (!isParkAdmin && actor?.tenantId && Number(issue.TenantID) !== Number(actor.tenantId)) {
      throw new AppError(`Issue request with ID ${id} not found`, 404);
    }

    const [feedback] = await query(
      `SELECT f.*, CONCAT(u.FirstName, ' ', u.LastName) AS SubmittedByName
       FROM IssueRequestFeedback f
       JOIN \`User\` u ON f.SubmittedByUserID = u.UserID
       WHERE f.IssueRequestID = ? AND f.IsDeleted = 0`,
      [id]
    );

    return feedback || null;
  },

  async deleteIssue(id, userId) {
    const existing = await issueRequestRepository.findById(id);
    if (!existing) {
      throw new AppError(`Issue request with ID ${id} not found`, 404);
    }

    await issueRequestRepository.softDelete(id, userId);
    return { message: `Issue request '${existing.RequestNumber}' deleted successfully.` };
  }
};

export default issueRequestService;
