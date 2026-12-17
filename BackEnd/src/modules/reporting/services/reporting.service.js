import reportingRepository from '../repositories/reporting.repository.js';
import AppError from '../../../shared/errors/AppError.js';
import {
  generateCSV,
  generateJSON,
  generateExcelHTML,
  generatePrintableReportHTML
} from '../utils/export-generator.js';

/**
 * Resolves date range bounds based on quick preset or explicit ISO dates.
 */
function resolveDateRange(dateRange, startDate, endDate) {
  const now = new Date();
  let start = startDate ? new Date(startDate) : null;
  let end = endDate ? new Date(endDate) : null;

  if (dateRange && dateRange !== 'CUSTOM') {
    end = new Date(now);
    switch (dateRange) {
      case 'ALL':
        start = null;
        end = null;
        break;
      case 'TODAY':
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
        break;
      case '7D':
        start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30D':
        start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90D':
        start = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      case 'YTD':
        start = new Date(now.getFullYear(), 0, 1);
        break;
      case '1Y':
        start = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        break;
      default:
        start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }
  }

  return {
    startDate: start ? start.toISOString() : undefined,
    endDate: end ? end.toISOString() : undefined
  };
}

/**
 * Derives the maximum authorized data scope from the authenticated actor.
 * Enforces strict multi-tenant isolation and role-aware restrictions.
 */
function resolveScope(actor, queryFilters = {}) {
  const userType = (actor?.userTypeCode || '').toUpperCase();
  const hasTenantAssociation = Boolean(actor?.tenantId);
  const isParkAdmin = !hasTenantAssociation && (
    ['SUPER_ADMIN', 'ADMIN', 'ADMINISTRATOR', 'PARK_ADMIN', 'PARK_SUPER_ADMIN', 'BUSINESS_PARK_ADMIN'].includes(userType) ||
    Boolean(actor?.isParkAdmin)
  );
  const isDeptManager = !isParkAdmin && !hasTenantAssociation && (
    ['DEPARTMENT_MANAGER', 'MANAGER', 'DISPATCHER', 'FACILITY_MANAGER'].includes(userType) ||
    Boolean(actor?.departmentId)
  );

  if (
    ['TENANT_REPRESENTATIVE', 'TENANT_ADMIN', 'COMPANY_ADMIN'].includes(userType) ||
    (!isParkAdmin && !isDeptManager && hasTenantAssociation)
  ) {
    throw new AppError('Access denied: Reports and BI analytics are disabled for tenant representative roles', 403);
  }

  let tenantId = queryFilters.tenantId ? Number(queryFilters.tenantId) : undefined;
  let departmentId = queryFilters.departmentId ? Number(queryFilters.departmentId) : undefined;
  let teamId = queryFilters.teamId ? Number(queryFilters.teamId) : undefined;
  let assignedUserId = queryFilters.assignedUserId ? Number(queryFilters.assignedUserId) : undefined;
  let requesterUserId = queryFilters.requesterUserId ? Number(queryFilters.requesterUserId) : undefined;

  if (!isParkAdmin) {
    if (isDeptManager && actor?.departmentId) {
      // Department managers are locked to their assigned department, and can optionally slice by tenant
      departmentId = Number(actor.departmentId);
    } else if (hasTenantAssociation) {
      // Tenant representatives / company users are strictly isolated to their own Tenant
      tenantId = Number(actor.tenantId);
    }

    if (userType === 'TECHNICIAN' || userType === 'PARK_TECHNICIAN') {
      assignedUserId = Number(actor.userId);
      if (actor?.departmentId) {
        departmentId = Number(actor.departmentId);
      }
    } else if (userType === 'EMPLOYEE' || userType === 'TENANT_USER') {
      requesterUserId = Number(actor.userId);
    } else if (!isDeptManager && !hasTenantAssociation) {
      // Fallback safeguard for any non-admin user without explicit tenant/department role
      requesterUserId = Number(actor?.userId || 0);
    }
  }

  return {
    tenantId,
    departmentId,
    teamId,
    assignedUserId,
    requesterUserId,
    userId: Number(actor?.userId || 0),
    userType,
    isParkAdmin,
    isDeptManager,
    hasTenantAssociation,
    isGlobal: isParkAdmin
  };
}

function assertStaffOperationalAccess(scope, featureName = 'Operational analytics') {
  if (scope.hasTenantAssociation || ['EMPLOYEE', 'TENANT_USER', 'TENANT_REPRESENTATIVE', 'TENANT_ADMIN', 'COMPANY_ADMIN'].includes(scope.userType)) {
    throw new AppError(`Access denied: ${featureName} is restricted to business park operations roles`, 403);
  }
}

export const reportingService = {
  // ── Executive Overview ──
  async getExecutiveOverview(filters, actor) {
    const scope = resolveScope(actor, filters);
    const dates = resolveDateRange(filters.dateRange || '30D', filters.startDate, filters.endDate);

    return reportingRepository.getExecutiveOverview({
      ...scope,
      ...dates,
      priority: filters.priority,
      status: filters.status,
      categoryId: filters.serviceCategoryId || filters.categoryId,
      search: filters.search
    });
  },

  // ── Request Analytics ──
  async getRequestAnalytics(filters, actor) {
    const scope = resolveScope(actor, filters);
    const dates = resolveDateRange(filters.dateRange, filters.startDate, filters.endDate);

    return reportingRepository.getRequestAnalytics({
      ...scope,
      ...dates,
      priority: filters.priority,
      status: filters.status,
      categoryId: filters.serviceCategoryId || filters.categoryId,
      serviceId: filters.serviceId,
      search: filters.search,
      page: Number(filters.page || 1),
      limit: Number(filters.limit || 50),
      sortBy: filters.sortBy || 'CreatedDate',
      sortOrder: filters.sortOrder || 'DESC'
    });
  },

  // ── Assignment & Workload ──
  async getAssignmentAnalytics(filters, actor) {
    const scope = resolveScope(actor, filters);
    assertStaffOperationalAccess(scope, 'Assignment & workload analytics');
    const dates = resolveDateRange(filters.dateRange, filters.startDate, filters.endDate);

    return reportingRepository.getAssignmentAnalytics({
      ...scope,
      ...dates,
      priority: filters.priority,
      status: filters.status,
      categoryId: filters.serviceCategoryId || filters.categoryId,
      search: filters.search
    });
  },

  // ── SLA & Escalation Performance ──
  async getSLAAnalytics(filters, actor) {
    const scope = resolveScope(actor, filters);
    const dates = resolveDateRange(filters.dateRange, filters.startDate, filters.endDate);

    return reportingRepository.getSLAAnalytics({
      ...scope,
      ...dates,
      priority: filters.priority,
      status: filters.status,
      categoryId: filters.serviceCategoryId || filters.categoryId,
      search: filters.search,
      limit: Number(filters.limit || 50)
    });
  },

  // ── Tenant Performance ──
  async getTenantPerformance(filters, actor) {
    const scope = resolveScope(actor, filters);
    const dates = resolveDateRange(filters.dateRange, filters.startDate, filters.endDate);

    return reportingRepository.getTenantPerformance({
      tenantId: scope.tenantId,
      departmentId: scope.departmentId,
      ...dates,
      priority: filters.priority,
      status: filters.status,
      categoryId: filters.serviceCategoryId || filters.categoryId,
      search: filters.search,
      page: Number(filters.page || 1),
      limit: Number(filters.limit || 50)
    });
  },

  // ── Department Performance ──
  async getDepartmentPerformance(filters, actor) {
    const scope = resolveScope(actor, filters);
    const dates = resolveDateRange(filters.dateRange, filters.startDate, filters.endDate);

    return reportingRepository.getDepartmentPerformance({
      tenantId: scope.tenantId,
      departmentId: scope.departmentId,
      ...dates,
      priority: filters.priority,
      status: filters.status,
      categoryId: filters.serviceCategoryId || filters.categoryId,
      search: filters.search
    });
  },

  // ── Approval Analytics ──
  async getApprovalAnalytics(filters, actor) {
    const scope = resolveScope(actor, filters);
    assertStaffOperationalAccess(scope, 'Approval governance analytics');
    const dates = resolveDateRange(filters.dateRange, filters.startDate, filters.endDate);

    return reportingRepository.getApprovalAnalytics({
      tenantId: scope.tenantId,
      departmentId: scope.departmentId,
      ...dates,
      priority: filters.priority,
      status: filters.status,
      categoryId: filters.serviceCategoryId || filters.categoryId,
      search: filters.search
    });
  },

  // ── Audit Analytics ──
  async getAuditAnalytics(filters, actor) {
    const scope = resolveScope(actor, filters);
    assertStaffOperationalAccess(scope, 'Audit & compliance telemetry');
    if (['TECHNICIAN', 'PARK_TECHNICIAN'].includes(scope.userType)) {
      throw new AppError('Access denied: Audit logs are restricted to management and compliance roles', 403);
    }
    const dates = resolveDateRange(filters.dateRange, filters.startDate, filters.endDate);

    return reportingRepository.getAuditAnalytics({
      tenantId: scope.tenantId,
      userId: !scope.isGlobal && !scope.tenantId ? scope.userId : (filters.userId ? Number(filters.userId) : undefined),
      ...dates,
      search: filters.search,
      page: Number(filters.page || 1),
      limit: Number(filters.limit || 50)
    });
  },

  // ── Saved Reports CRUD ──
  async getSavedReports(actor) {
    const scope = resolveScope(actor);
    return reportingRepository.getSavedReports({
      tenantId: scope.tenantId,
      userId: actor?.userId,
      isGlobal: scope.isGlobal
    });
  },

  async createSavedReport(data, actor) {
    const scope = resolveScope(actor);
    return reportingRepository.createSavedReport({
      ...data,
      TenantID: scope.tenantId || null,
      CreatedBy: Number(actor?.userId || 1)
    });
  },

  async updateSavedReport(id, data, actor) {
    const report = await reportingRepository.findSavedReportById(id);
    if (!report) {
      throw new AppError(`Saved report with ID ${id} not found`, 404);
    }
    const scope = resolveScope(actor);
    if (!scope.isGlobal && Number(report.CreatedBy) !== Number(actor?.userId)) {
      throw new AppError('Access denied: You can only modify reports you created', 403);
    }
    return reportingRepository.updateSavedReport(id, {
      ...data,
      ModifiedBy: Number(actor?.userId || 1)
    });
  },

  async deleteSavedReport(id, actor) {
    const report = await reportingRepository.findSavedReportById(id);
    if (!report) {
      throw new AppError(`Saved report with ID ${id} not found`, 404);
    }
    const scope = resolveScope(actor);
    if (!scope.isGlobal && Number(report.CreatedBy) !== Number(actor?.userId)) {
      throw new AppError('Access denied: You can only delete reports you created', 403);
    }
    await reportingRepository.deleteSavedReport(id, Number(actor?.userId || 1));
    return { message: 'Saved report deleted successfully' };
  },

  // ── Report Schedules CRUD ──
  async getReportSchedules(actor) {
    const scope = resolveScope(actor);
    return reportingRepository.getReportSchedules({
      tenantId: scope.tenantId,
      userId: scope.userId,
      isGlobal: scope.isGlobal
    });
  },

  async createReportSchedule(data, actor) {
    const scope = resolveScope(actor);
    return reportingRepository.createReportSchedule({
      ...data,
      TenantID: scope.tenantId || null,
      CreatedBy: Number(actor?.userId || 1)
    });
  },

  async updateReportSchedule(id, data, actor) {
    const sched = await reportingRepository.findReportScheduleById(id);
    if (!sched) {
      throw new AppError(`Report schedule with ID ${id} not found`, 404);
    }
    const scope = resolveScope(actor);
    const isOwner = Number(sched.CreatedBy) === Number(actor?.userId);
    const sameTenant = Boolean(scope.tenantId) && Number(sched.TenantID) === Number(scope.tenantId);
    if (!scope.isGlobal && !isOwner && !sameTenant) {
      throw new AppError('Access denied: You can only modify report schedules within your authorized scope', 403);
    }
    return reportingRepository.updateReportSchedule(id, {
      ...data,
      ModifiedBy: Number(actor?.userId || 1)
    });
  },

  async deleteReportSchedule(id, actor) {
    const sched = await reportingRepository.findReportScheduleById(id);
    if (!sched) {
      throw new AppError(`Report schedule with ID ${id} not found`, 404);
    }
    const scope = resolveScope(actor);
    const isOwner = Number(sched.CreatedBy) === Number(actor?.userId);
    const sameTenant = Boolean(scope.tenantId) && Number(sched.TenantID) === Number(scope.tenantId);
    if (!scope.isGlobal && !isOwner && !sameTenant) {
      throw new AppError('Access denied: You can only remove report schedules within your authorized scope', 403);
    }
    await reportingRepository.deleteReportSchedule(id, Number(actor?.userId || 1));
    return { message: 'Report schedule removed successfully' };
  },

  async triggerScheduleExecution(id, actor) {
    const startTime = Date.now();
    const sched = await reportingRepository.findReportScheduleById(id);
    if (!sched) {
      throw new AppError(`Report schedule with ID ${id} not found`, 404);
    }

    const scope = resolveScope(actor, { tenantId: sched.TenantID });
    const isOwner = Number(sched.CreatedBy) === Number(actor?.userId);
    const sameTenant = Boolean(scope.tenantId) && Number(sched.TenantID) === Number(scope.tenantId);
    if (!scope.isGlobal && !isOwner && !sameTenant) {
      throw new AppError('Access denied: You cannot execute schedules outside your authorized scope', 403);
    }

    // Execute corresponding report domain based on schedule type
    let rowsCount = 0;

    try {
      if (sched.ReportTypeCode === 'REQUEST_ANALYTICS') {
        const res = await reportingRepository.getRequestAnalytics({ ...scope, limit: 500 });
        rowsCount = res.total;
      } else if (sched.ReportTypeCode === 'TENANT_ANALYTICS') {
        const res = await reportingRepository.getTenantPerformance({ tenantId: scope.tenantId, departmentId: scope.departmentId, limit: 500 });
        rowsCount = res.total;
      } else if (sched.ReportTypeCode === 'WORKLOAD_ANALYTICS') {
        const res = await reportingRepository.getAssignmentAnalytics(scope);
        rowsCount = (res.technicianWorkload || []).length;
      } else if (sched.ReportTypeCode === 'SLA_ANALYTICS') {
        const res = await reportingRepository.getSLAAnalytics(scope);
        rowsCount = (res.recentBreaches || []).length;
      } else if (sched.ReportTypeCode === 'DEPARTMENT_ANALYTICS') {
        const res = await reportingRepository.getDepartmentPerformance(scope);
        rowsCount = Array.isArray(res) ? res.length : 0;
      } else if (sched.ReportTypeCode === 'APPROVAL_ANALYTICS') {
        const res = await reportingRepository.getApprovalAnalytics(scope);
        rowsCount = res.kpis?.totalApprovals || 0;
      } else if (sched.ReportTypeCode === 'AUDIT_ANALYTICS') {
        const res = await reportingRepository.getAuditAnalytics({ tenantId: scope.tenantId, limit: 500 });
        rowsCount = res.total;
      } else {
        const res = await reportingRepository.getExecutiveOverview(scope);
        rowsCount = res.kpis?.totalRequests || 0;
      }

      const durationMs = Date.now() - startTime;

      await reportingRepository.updateReportSchedule(id, {
        LastRunDateTime: new Date(),
        NextRunDateTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      });

      await reportingRepository.recordExecution({
        SavedReportID: sched.SavedReportID,
        ReportScheduleID: sched.ReportScheduleID,
        TenantID: sched.TenantID,
        ReportName: sched.ScheduleName,
        ReportTypeCode: sched.ReportTypeCode,
        TriggerType: 'SCHEDULED_TRIGGER',
        ExportFormat: sched.ExportFormat,
        RowCount: rowsCount,
        DurationMs: durationMs,
        StatusCode: 'SUCCESS',
        ExecutedByUserID: Number(actor?.userId || 1),
        ExecutionStartDateTime: new Date(startTime),
        ExecutionEndDateTime: new Date()
      });

      return { message: `Report schedule '${sched.ScheduleName}' executed successfully`, rowCount: rowsCount, durationMs };
    } catch (err) {
      await reportingRepository.recordExecution({
        SavedReportID: sched.SavedReportID,
        ReportScheduleID: sched.ReportScheduleID,
        TenantID: sched.TenantID,
        ReportName: sched.ScheduleName,
        ReportTypeCode: sched.ReportTypeCode,
        TriggerType: 'SCHEDULED_TRIGGER',
        ExportFormat: sched.ExportFormat,
        RowCount: 0,
        DurationMs: Date.now() - startTime,
        StatusCode: 'FAILED',
        ErrorMessage: err.message,
        ExecutedByUserID: Number(actor?.userId || 1),
        ExecutionStartDateTime: new Date(startTime),
        ExecutionEndDateTime: new Date()
      });
      throw err;
    }
  },

  async getExecutionHistory(actor) {
    const scope = resolveScope(actor);
    return reportingRepository.getExecutionHistory({
      tenantId: scope.tenantId,
      userId: scope.userId,
      isGlobal: scope.isGlobal,
      limit: 50
    });
  },

  // ── Universal Export Engine ──
  async exportReport(reportType, format, filters, actor) {
    const startTime = Date.now();
    const scope = resolveScope(actor, filters);
    const dates = resolveDateRange(filters.dateRange, filters.startDate, filters.endDate);
    const categoryId = filters.serviceCategoryId || filters.categoryId;
    const priority = filters.priority;
    const status = filters.status;
    const search = filters.search;

    const normalizedType = String(reportType || 'EXECUTIVE_SUMMARY').toUpperCase();
    const normalizedFormat = String(format || 'CSV').toUpperCase();

    let columns = [];
    let rows = [];
    let title = 'Operational Intelligence Report';
    let summaryStats = null;

    const scopeLabel = scope.isGlobal
      ? 'Global Business Park'
      : scope.isDeptManager
        ? `Department #${scope.departmentId}${scope.tenantId ? ` (Tenant #${scope.tenantId})` : ''}`
        : scope.tenantId
          ? `Tenant #${scope.tenantId}${scope.requesterUserId ? ` (User #${scope.requesterUserId})` : ''}`
          : scope.assignedUserId
            ? `Assigned User #${scope.assignedUserId}`
            : `User #${scope.userId}`;

    const meta = {
      'Access Scope': scopeLabel,
      'Date Preset': filters.dateRange || (dates.startDate ? 'CUSTOM' : 'ALL'),
      Priority: priority || 'All',
      Status: status || 'All',
      Search: search || undefined
    };

    if (normalizedType === 'REQUEST_ANALYTICS' || normalizedType === 'REQUESTS') {
      title = 'Issue & Request Analytics Report';
      const result = await reportingRepository.getRequestAnalytics({
        ...scope,
        ...dates,
        priority,
        status,
        categoryId,
        serviceId: filters.serviceId,
        search,
        page: 1,
        limit: 5000,
        sortBy: filters.sortBy || 'CreatedDate',
        sortOrder: filters.sortOrder || 'DESC'
      });
      rows = result.requests || [];
      summaryStats = {
        'Total Matching Requests': result.total || rows.length,
        'Exported Rows': rows.length
      };
      columns = [
        { key: 'RequestNumber', label: 'Ticket #' },
        { key: 'Title', label: 'Title / Subject' },
        { key: 'PriorityCode', label: 'Priority' },
        { key: 'StatusCode', label: 'Status' },
        { key: 'CategoryName', label: 'Service Category' },
        { key: 'ServiceName', label: 'Service' },
        { key: 'TenantName', label: 'Tenant Company' },
        { key: 'DepartmentName', label: 'Responsible Dept' },
        { key: 'AssignedTechnicianName', label: 'Assigned Technician' },
        { key: 'RequesterName', label: 'Requester' },
        { key: 'CreatedDate', label: 'Created Date' },
        { key: 'ElapsedHours', label: 'Elapsed (Hrs)' },
        { key: 'SLAStatus', label: 'SLA Status' }
      ];
    } else if (normalizedType === 'TENANT_ANALYTICS' || normalizedType === 'TENANTS') {
      title = 'Tenant Service Performance & Benchmarking';
      const result = await reportingRepository.getTenantPerformance({
        tenantId: scope.tenantId,
        departmentId: scope.departmentId,
        ...dates,
        priority,
        status,
        categoryId,
        search,
        page: 1,
        limit: 1000
      });
      rows = result.tenants || [];
      summaryStats = {
        'Tenants Evaluated': result.total || rows.length,
        'Total Requests': rows.reduce((sum, r) => sum + (Number(r.TotalRequests) || 0), 0),
        'Total Open Work': rows.reduce((sum, r) => sum + (Number(r.OpenRequests) || 0), 0),
        'Total SLA Breaches': rows.reduce((sum, r) => sum + (Number(r.SLABreachCount) || 0), 0)
      };
      columns = [
        { key: 'CompanyName', label: 'Company Name' },
        { key: 'TenantCode', label: 'Tenant Code' },
        { key: 'TenantStatus', label: 'Status' },
        { key: 'TotalRequests', label: 'Total Requests' },
        { key: 'OpenRequests', label: 'Open Work' },
        { key: 'ClosedRequests', label: 'Closed Work' },
        { key: 'ResolutionRatePct', label: 'Resolution Rate (%)' },
        { key: 'AvgResolutionHours', label: 'Avg Resolution (Hrs)' },
        { key: 'SLABreachCount', label: 'SLA Breaches' }
      ];
    } else if (
      normalizedType === 'WORKLOAD_ANALYTICS' ||
      normalizedType === 'WORKLOAD' ||
      normalizedType === 'ASSIGNMENT_ANALYTICS' ||
      normalizedType === 'ASSIGNMENTS'
    ) {
      assertStaffOperationalAccess(scope, 'Workload analytics export');
      title = 'Technician & Team Workload Distribution';
      const result = await reportingRepository.getAssignmentAnalytics({
        ...scope,
        ...dates,
        priority,
        status,
        categoryId,
        search
      });
      summaryStats = {
        'Total Scoped Requests': result.summary?.totalRequests || 0,
        'Assigned Requests': result.summary?.assignedRequests || 0,
        'Unassigned Backlog': result.summary?.unassignedBacklog || 0,
        'Pending Start': result.summary?.assignedPendingStart || 0,
        'Active In Progress': result.summary?.activeInProgress || 0,
        'Completed Assignments': result.summary?.completedAssignments || 0
      };
      if ((result.technicianWorkload || []).length > 0) {
        rows = result.technicianWorkload;
        columns = [
          { key: 'TechnicianName', label: 'Technician Name' },
          { key: 'Email', label: 'Email' },
          { key: 'TeamName', label: 'Assigned Team' },
          { key: 'DepartmentName', label: 'Department' },
          { key: 'ActiveWorkload', label: 'Active Workload' },
          { key: 'CompletedTasks', label: 'Completed Tasks' },
          { key: 'TotalAssigned', label: 'Total Assigned' },
          { key: 'AvgCompletionHours', label: 'Avg Turnaround (Hrs)' }
        ];
      } else {
        rows = result.teamWorkload || [];
        columns = [
          { key: 'TeamName', label: 'Team Name' },
          { key: 'DepartmentName', label: 'Department' },
          { key: 'TotalAssignments', label: 'Total Assignments' },
          { key: 'ActiveWorkload', label: 'Active Workload' },
          { key: 'CompletedWork', label: 'Completed Work' }
        ];
      }
    } else if (normalizedType === 'SLA_ANALYTICS' || normalizedType === 'SLA') {
      title = 'SLA Compliance & Escalation Audit Report';
      const result = await reportingRepository.getSLAAnalytics({
        ...scope,
        ...dates,
        priority,
        status,
        categoryId,
        search,
        limit: 2000
      });
      summaryStats = {
        'Monitored SLA Clocks': result.kpis?.totalClocks || 0,
        'Resolution Compliance': `${result.kpis?.resolutionCompliancePct ?? 100}%`,
        'Response Compliance': `${result.kpis?.responseCompliancePct ?? 100}%`,
        'Total SLA Breaches': result.kpis?.totalBreaches || 0,
        'Active Running Clocks': result.kpis?.activeRunningClocks || 0,
        'Paused Clocks': result.kpis?.pausedClocks || 0,
        'Completed Clocks': result.kpis?.completedClocks || 0
      };
      if ((result.recentBreaches || []).length > 0) {
        rows = result.recentBreaches;
        columns = [
          { key: 'RequestNumber', label: 'Ticket #' },
          { key: 'RequestTitle', label: 'Request Subject' },
          { key: 'PriorityCode', label: 'Priority' },
          { key: 'DepartmentName', label: 'Department' },
          { key: 'BreachType', label: 'Breach Type' },
          { key: 'SeverityLevel', label: 'Severity' },
          { key: 'ActualBreachDateTime', label: 'Breach Timestamp' },
          { key: 'AcknowledgedByName', label: 'Acknowledged By' },
          { key: 'AcknowledgedDateTime', label: 'Acknowledged At' }
        ];
      } else if ((result.performanceByDepartment || []).length > 0) {
        rows = result.performanceByDepartment;
        columns = [
          { key: 'DepartmentName', label: 'Department' },
          { key: 'TotalClocks', label: 'Total SLA Clocks' },
          { key: 'CompliantCount', label: 'Compliant Clocks' },
          { key: 'BreachedCount', label: 'Breached Clocks' },
          { key: 'CompliancePct', label: 'Compliance (%)' }
        ];
      } else {
        rows = result.performanceByPriority || [];
        columns = [
          { key: 'PriorityCode', label: 'Priority' },
          { key: 'TotalClocks', label: 'Total SLA Clocks' },
          { key: 'CompliantCount', label: 'Compliant Clocks' },
          { key: 'BreachedCount', label: 'Breached Clocks' },
          { key: 'CompliancePct', label: 'Compliance (%)' }
        ];
      }
    } else if (normalizedType === 'DEPARTMENT_ANALYTICS' || normalizedType === 'DEPARTMENTS') {
      title = 'Department Performance & Workload Efficiency';
      rows = await reportingRepository.getDepartmentPerformance({
        tenantId: scope.tenantId,
        departmentId: scope.departmentId,
        ...dates,
        priority,
        status,
        categoryId,
        search
      });
      summaryStats = {
        'Departments Evaluated': rows.length,
        'Total Assigned Requests': rows.reduce((sum, r) => sum + (Number(r.TotalAssignedRequests) || 0), 0),
        'Active Open Workload': rows.reduce((sum, r) => sum + (Number(r.ActiveWorkload) || 0), 0),
        'Resolved Requests': rows.reduce((sum, r) => sum + (Number(r.ResolvedRequests) || 0), 0),
        'Total SLA Breaches': rows.reduce((sum, r) => sum + (Number(r.SLABreaches) || 0), 0)
      };
      columns = [
        { key: 'DepartmentName', label: 'Department Name' },
        { key: 'DepartmentCode', label: 'Code' },
        { key: 'OrganizationUnitName', label: 'Org Unit' },
        { key: 'TotalAssignedRequests', label: 'Total Workload' },
        { key: 'ActiveWorkload', label: 'Active Open' },
        { key: 'ResolvedRequests', label: 'Resolved' },
        { key: 'CompletionRatePct', label: 'Completion (%)' },
        { key: 'AvgResolutionHours', label: 'Avg Resolution (Hrs)' },
        { key: 'TotalTeamsCount', label: 'Teams' },
        { key: 'SLABreaches', label: 'SLA Breaches' }
      ];
    } else if (normalizedType === 'APPROVAL_ANALYTICS' || normalizedType === 'APPROVALS') {
      assertStaffOperationalAccess(scope, 'Approval governance export');
      title = 'Approval & Governance Turnaround Report';
      const result = await reportingRepository.getApprovalAnalytics({
        tenantId: scope.tenantId,
        departmentId: scope.departmentId,
        ...dates,
        priority,
        status,
        categoryId,
        search
      });
      summaryStats = {
        'Total Approval Requests': result.kpis?.totalApprovals || 0,
        'Pending Approvals': result.kpis?.pendingApprovals || 0,
        'Approved Decisions': result.kpis?.approvedCount || 0,
        'Rejected Decisions': result.kpis?.rejectedCount || 0,
        'Returned for Revision': result.kpis?.returnedCount || 0,
        'Avg Turnaround (Hrs)': result.kpis?.avgTurnaroundHours || 0
      };
      rows = result.stageBreakdown || [];
      columns = [
        { key: 'StageNumber', label: 'Stage #' },
        { key: 'TotalStages', label: 'Total Stage Tasks' },
        { key: 'PendingStages', label: 'Pending' },
        { key: 'ApprovedStages', label: 'Approved' },
        { key: 'RejectedStages', label: 'Rejected' }
      ];
    } else if (normalizedType === 'AUDIT_ANALYTICS' || normalizedType === 'AUDIT') {
      assertStaffOperationalAccess(scope, 'Audit telemetry export');
      if (['TECHNICIAN', 'PARK_TECHNICIAN'].includes(scope.userType)) {
        throw new AppError('Access denied: Audit logs are restricted to management and compliance roles', 403);
      }
      title = 'System Audit & Compliance Telemetry Report';
      const result = await reportingRepository.getAuditAnalytics({
        tenantId: scope.tenantId,
        userId: !scope.isGlobal && !scope.tenantId ? scope.userId : (filters.userId ? Number(filters.userId) : undefined),
        ...dates,
        search,
        page: 1,
        limit: 2000
      });
      summaryStats = {
        'Total Audit Events': result.summary?.totalAuditEvents || 0,
        'Distinct Active Users': result.summary?.activeUsersCount || 0,
        'Unique Source IPs': result.summary?.uniqueIPsCount || 0,
        'Exported Records': (result.logs || []).length
      };
      rows = result.logs || [];
      columns = [
        { key: 'AuditLogID', label: 'Event ID' },
        { key: 'AuditDateTime', label: 'Timestamp' },
        { key: 'UserName', label: 'Actor Name' },
        { key: 'UserEmail', label: 'Actor Email' },
        { key: 'TenantName', label: 'Tenant Company' },
        { key: 'RecordID', label: 'Target Record ID' },
        { key: 'IPAddress', label: 'IP Address' },
        { key: 'UserAgent', label: 'User Agent' }
      ];
    } else {
      title = 'Executive BI Dashboard KPI Summary';
      const exec = await reportingRepository.getExecutiveOverview({
        ...scope,
        ...dates,
        priority,
        status,
        categoryId,
        search
      });
      summaryStats = {
        'Total Request Volume': exec.kpis?.totalRequests || 0,
        'Active Open Requests': exec.kpis?.openRequests || 0,
        'Resolved / Closed Requests': exec.kpis?.closedRequests || 0,
        'Resolution Rate': `${exec.kpis?.resolutionRatePct || 0}%`,
        'SLA Compliance Rate': `${exec.kpis?.slaCompliancePct || 0}%`,
        'Total SLA Breaches': exec.kpis?.totalSlaBreaches || 0,
        'Overdue Requests': exec.kpis?.overdueRequests || 0,
        'Major Incidents': exec.kpis?.majorIncidents || 0,
        'Avg Resolution Turnaround': `${exec.kpis?.avgResolutionHours || 0} Hours`
      };
      if ((exec.volumeTrend || []).length > 0) {
        rows = exec.volumeTrend.map(t => ({
          PeriodDate: t.PeriodDate,
          TotalCount: t.TotalCount,
          ResolvedCount: t.ResolvedCount,
          CriticalCount: t.CriticalCount
        }));
        columns = [
          { key: 'PeriodDate', label: 'Period Date' },
          { key: 'TotalCount', label: 'Total Submissions' },
          { key: 'ResolvedCount', label: 'Resolved Tickets' },
          { key: 'CriticalCount', label: 'Critical / P1' }
        ];
      } else {
        rows = exec.statusBreakdown || [];
        columns = [
          { key: 'StatusCode', label: 'Status' },
          { key: 'Count', label: 'Request Count' }
        ];
      }
    }

    let fileContent = '';
    let mimeType = 'text/csv';
    let fileExt = 'csv';

    if (normalizedFormat === 'EXCEL' || normalizedFormat === 'XLSX' || normalizedFormat === 'XLS') {
      fileContent = generateExcelHTML(title, columns, rows, summaryStats, meta);
      mimeType = 'application/vnd.ms-excel';
      fileExt = 'xls';
    } else if (normalizedFormat === 'JSON') {
      fileContent = generateJSON(title, columns, rows, summaryStats, meta);
      mimeType = 'application/json';
      fileExt = 'json';
    } else if (normalizedFormat === 'PDF' || normalizedFormat === 'HTML') {
      fileContent = generatePrintableReportHTML(title, columns, rows, summaryStats, meta);
      mimeType = 'text/html';
      fileExt = 'html';
    } else {
      fileContent = generateCSV(columns, rows);
      mimeType = 'text/csv';
      fileExt = 'csv';
    }

    // Record execution telemetry without blocking download on metadata issues
    try {
      const historyFormat = ['CSV', 'EXCEL', 'PDF'].includes(normalizedFormat) ? normalizedFormat : 'CSV';
      await reportingRepository.recordExecution({
        TenantID: scope.tenantId,
        ReportName: title,
        ReportTypeCode: normalizedType,
        TriggerType: 'EXPORT_DOWNLOAD',
        ExportFormat: historyFormat,
        RowCount: rows.length,
        DurationMs: Date.now() - startTime,
        StatusCode: 'SUCCESS',
        ExecutedByUserID: Number(actor?.userId || 1),
        ExecutionStartDateTime: new Date(startTime),
        ExecutionEndDateTime: new Date()
      });
    } catch {
      // Non-blocking audit telemetry
    }

    const filename = `${normalizedType.toLowerCase()}_export_${new Date().toISOString().slice(0, 10)}.${fileExt}`;

    return {
      fileContent,
      mimeType,
      filename,
      fileExt,
      rowCount: rows.length
    };
  }
};

export default reportingService;
