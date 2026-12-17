import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X, Plus, Paperclip, FileText, Trash2,
  Clock, Sparkles, Layers, User, Tag, Upload, AlertCircle,
  Building2, Flame, CheckCircle2, ArrowUpRight,
  Send
} from 'lucide-react';
import issueManagementApi from '../api/issueManagementApi';
import fileDocumentApi from '../../file-document/api/fileDocumentApi';
import serviceCatalogApi from '../../service-catalog/api/serviceCatalogApi';
import orgApi from '../../organization/api/orgApi';
import tenantApi from '../../tenant/api/tenantApi';
import { usePermissionContext } from '../../role-permission-management/contexts/PermissionContext';
import { requestSchemas, fileSchemas } from '../../../validation';
import { FormField } from '../../../components/common/FormField';
import { SelectDropdown } from '../../../components/common/SelectDropdown';
import { useTranslation } from '../../../i18n';

const MODAL_REQUEST_TYPES = [
  { code: 'INCIDENT', label: 'Incident', desc: 'Fault, outage, or malfunction', accent: '#2563eb' },
  { code: 'SERVICE_REQUEST', label: 'Service Request', desc: 'New setup, badge, or catalog request', accent: '#7c3aed' },
  { code: 'MAINTENANCE', label: 'Maintenance', desc: 'Scheduled or physical upkeep', accent: '#0284c7' },
  { code: 'DISRUPTION', label: 'Utility Disruption', desc: 'Power, HVAC, or water outage', accent: '#d97706' },
  { code: 'COMPLAINT', label: 'Complaint', desc: 'Service quality escalation', accent: '#dc2626' }
];

const MODAL_PRIORITIES = [
  { code: 'LOW', label: 'Low', sla: '48h SLA', slaHours: 48, color: '#64748b' },
  { code: 'MEDIUM', label: 'Medium', sla: '24h SLA', slaHours: 24, color: '#0284c7' },
  { code: 'HIGH', label: 'High', sla: '8h SLA', slaHours: 8, color: '#d97706' },
  { code: 'CRITICAL', label: 'Critical', sla: '2h SLA', slaHours: 2, color: '#dc2626' }
];

export const CreateIssueModal = ({ isOpen, onClose, onCreated, onIssueCreated, services: propServices = [] }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, isParkAdmin, isCompanyAdmin, isTechnician } = usePermissionContext();

  // ── Role Determination ────────────────────────────────────────────────────────
  const userRoleCode = useMemo(() => {
    return (user?.roles?.[0]?.RoleCode || user?.roles?.[0]?.code || user?.userTypeCode || '').toUpperCase();
  }, [user]);

  const isSuperAdmin = Boolean(
    isParkAdmin || ['SUPER_ADMIN', 'PARK_ADMIN', 'PARK_SUPER_ADMIN', 'BUSINESS_PARK_ADMIN', 'ADMIN'].includes(userRoleCode)
  );
  const isDeptManager = ['DEPARTMENT_MANAGER', 'MANAGER', 'DISPATCHER'].includes(userRoleCode);
  const isTech = Boolean(isTechnician || ['TECHNICIAN', 'PARK_TECHNICIAN'].includes(userRoleCode));
  const isTenantRep = Boolean(
    isCompanyAdmin || ['TENANT_REPRESENTATIVE', 'TENANT_ADMIN', 'COMPANY_ADMIN'].includes(userRoleCode) || user?.TenantID
  );

  // ── Async Lists ───────────────────────────────────────────────────────────────
  const [categoriesList, setCategoriesList] = useState([]);
  const [servicesList, setServicesList] = useState([]);
  const [departmentsList, setDepartmentsList] = useState([]);
  const [tenantsList, setTenantsList] = useState([]);
  const [selectedServiceMeta, setSelectedServiceMeta] = useState(null);

  // ── Form State ────────────────────────────────────────────────────────────────
  const [form, setForm] = useState({
    RequestTypeCode: 'INCIDENT',
    ServiceCategoryID: '',
    ServiceID: '',
    CategoryCode: '',

    TargetScope: isTenantRep ? 'TENANT' : 'PARK_INTERNAL',
    TenantID: user?.TenantID || user?.tenantId || '',
    RequesterUserID: user?.UserID || user?.userId || 1,

    Title: '',
    Description: '',
    PriorityCode: 'MEDIUM',

    AssignedDepartmentID: '',
    manualDepartmentOverride: false,
    IsMajorIncident: 0,
    EstimatedCost: 0
  });

  const [attachedFiles, setAttachedFiles] = useState([]);
  const [filePreviews, setFilePreviews] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const fileInputRef = useRef(null);

  // ── Metadata Fetching On Open ─────────────────────────────────────────────────
  useEffect(() => {
    if (isOpen) {
      Promise.all([
        serviceCatalogApi.getCategories().catch(() => ({ data: { data: [] } })),
        propServices && propServices.length > 0
          ? Promise.resolve({ data: { data: { services: propServices } } })
          : serviceCatalogApi.getServices().catch(() => ({ data: { data: { services: [] } } })),
        orgApi.getDepartments({ limit: 100 }).catch(() => ({ data: { data: [] } })),
        tenantApi.getTenants({ limit: 200 }).catch(() => ({ data: { data: [] } }))
      ]).then(([catRes, svcRes, deptRes, tntRes]) => {
        const cats = catRes.data?.data?.categories || catRes.data?.data || [];
        const svcs = svcRes.data?.data?.services || svcRes.data?.data || [];
        const depts = deptRes.data?.data?.departments || deptRes.data?.data || [];
        const tnts = tntRes.data?.data?.tenants || tntRes.data?.data || [];

        setCategoriesList(Array.isArray(cats) ? cats : []);
        setServicesList(Array.isArray(svcs) ? svcs : []);
        setDepartmentsList(Array.isArray(depts) ? depts : []);
        setTenantsList(Array.isArray(tnts) ? tnts : []);
      }).catch(err => {
        console.warn('Failed to load metadata in CreateIssueModal:', err);
      });

      setForm({
        RequestTypeCode: 'INCIDENT',
        ServiceCategoryID: '',
        ServiceID: '',
        CategoryCode: '',
        TargetScope: (user?.TenantID || user?.tenantId) ? 'TENANT' : 'PARK_INTERNAL',
        TenantID: user?.TenantID || user?.tenantId || '',
        RequesterUserID: user?.UserID || user?.userId || 1,
        Title: '',
        Description: '',
        PriorityCode: 'MEDIUM',
        AssignedDepartmentID: '',
        manualDepartmentOverride: false,
        IsMajorIncident: 0,
        EstimatedCost: 0
      });
      setAttachedFiles([]);
      setSelectedServiceMeta(null);
      setFieldErrors({});
      setServerError(null);
      setSuccessMsg(null);
    }
  }, [isOpen, propServices, user]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    const urls = attachedFiles.map(file => ({
      name: file.name,
      size: file.size,
      isImage: file.type.startsWith('image/'),
      url: file.type.startsWith('image/') ? URL.createObjectURL(file) : null
    }));
    setFilePreviews(urls);
    return () => {
      urls.forEach(item => {
        if (item.url) URL.revokeObjectURL(item.url);
      });
    };
  }, [attachedFiles]);

  const filteredServices = useMemo(() => {
    if (!form.ServiceCategoryID) return servicesList;
    return servicesList.filter(s => String(s.ServiceCategoryID) === String(form.ServiceCategoryID));
  }, [servicesList, form.ServiceCategoryID]);

  const activeCategoryObj = useMemo(() => {
    return categoriesList.find(c => String(c.ServiceCategoryID) === String(form.ServiceCategoryID));
  }, [categoriesList, form.ServiceCategoryID]);

  const routedDepartment = useMemo(() => {
    if (form.AssignedDepartmentID) {
      const found = departmentsList.find(d => String(d.DepartmentID) === String(form.AssignedDepartmentID));
      if (found) return found;
    }
    if (activeCategoryObj?.RoutedDepartmentID) {
      const found = departmentsList.find(d => String(d.DepartmentID) === String(activeCategoryObj.RoutedDepartmentID));
      if (found) return found;
    }
    if (activeCategoryObj?.RoutedDepartmentName) {
      return { DepartmentName: activeCategoryObj.RoutedDepartmentName, DepartmentCode: 'AUTO' };
    }
    if (selectedServiceMeta?.RoutedDepartmentID) {
      const found = departmentsList.find(d => String(d.DepartmentID) === String(selectedServiceMeta.RoutedDepartmentID));
      if (found) return found;
    }
    return null;
  }, [form.AssignedDepartmentID, activeCategoryObj, selectedServiceMeta, departmentsList]);

  const activePriorityObj = useMemo(() => {
    return MODAL_PRIORITIES.find(p => p.code === form.PriorityCode) || MODAL_PRIORITIES[1];
  }, [form.PriorityCode]);

  // ── Dropdown Options ──────────────────────────────────────────────────────────
  const requestTypeOptions = useMemo(() => {
    return MODAL_REQUEST_TYPES.map(rt => ({
      value: rt.code,
      label: rt.label,
      sublabel: rt.desc,
      dotColor: rt.accent
    }));
  }, []);

  const categoryOptions = useMemo(() => {
    return categoriesList.map(c => ({
      value: String(c.ServiceCategoryID),
      label: c.CategoryName,
      sublabel: c.RoutedDepartmentName ? `Routed to ${c.RoutedDepartmentName}` : 'Central Dispatch Queue',
      badge: c.CategoryCode
    }));
  }, [categoriesList]);

  const serviceOptions = useMemo(() => {
    return filteredServices.map(s => ({
      value: String(s.ServiceID),
      label: s.ServiceName,
      badge: `${s.SLATargetHours || 24}h SLA`
    }));
  }, [filteredServices]);

  const priorityOptions = useMemo(() => {
    return MODAL_PRIORITIES.map(p => ({
      value: p.code,
      label: p.label,
      dotColor: p.color,
      badge: p.sla,
      badgeColor: p.color,
      badgeBg: `${p.color}18`,
      badgeBorder: `${p.color}40`
    }));
  }, []);

  const tenantOptions = useMemo(() => {
    return tenantsList.map(tnt => ({
      value: String(tnt.TenantID),
      label: tnt.CompanyName,
      badge: tnt.TenantCode || `TNT #${tnt.TenantID}`
    }));
  }, [tenantsList]);

  const departmentOptions = useMemo(() => {
    return departmentsList.map(d => ({
      value: String(d.DepartmentID),
      label: d.DepartmentName,
      badge: d.DepartmentCode || 'DEPT'
    }));
  }, [departmentsList]);

  // ── Field Change Handlers ─────────────────────────────────────────────────────
  const handleFieldChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors(prev => ({ ...prev, [field]: null }));
    }
    if (serverError) {
      setServerError(null);
    }
  };

  const handleCategorySelect = (categoryId) => {
    const found = categoriesList.find(c => String(c.ServiceCategoryID) === String(categoryId));
    const autoDeptId = found?.RoutedDepartmentID || found?.DepartmentID || '';
    setForm(prev => ({
      ...prev,
      ServiceCategoryID: String(categoryId || ''),
      CategoryCode: found ? found.CategoryCode : '',
      AssignedDepartmentID: prev.manualDepartmentOverride ? prev.AssignedDepartmentID : autoDeptId,
      ServiceID: ''
    }));
    setSelectedServiceMeta(null);
    if (fieldErrors.ServiceCategoryID) {
      setFieldErrors(prev => ({ ...prev, ServiceCategoryID: null }));
    }
  };

  const handleServiceSelect = (serviceId) => {
    handleFieldChange('ServiceID', serviceId);
    if (!serviceId) {
      setSelectedServiceMeta(null);
      return;
    }
    const found = servicesList.find(s => String(s.ServiceID) === String(serviceId));
    if (found) {
      setSelectedServiceMeta(found);
      const catId = found.ServiceCategoryID ? String(found.ServiceCategoryID) : form.ServiceCategoryID;
      const foundCat = categoriesList.find(c => String(c.ServiceCategoryID) === String(catId));
      const autoDeptId = foundCat?.RoutedDepartmentID || foundCat?.DepartmentID || found?.RoutedDepartmentID || found?.DepartmentID || '';

      setForm(prev => ({
        ...prev,
        ServiceID: String(serviceId),
        ServiceCategoryID: catId,
        CategoryCode: found.CategoryCode || foundCat?.CategoryCode || prev.CategoryCode,
        AssignedDepartmentID: prev.manualDepartmentOverride ? prev.AssignedDepartmentID : (autoDeptId || prev.AssignedDepartmentID),
        EstimatedCost: found.EstimatedCost ? Number(found.EstimatedCost) : prev.EstimatedCost
      }));
    } else {
      setSelectedServiceMeta(null);
    }
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    const combined = [...attachedFiles, ...files];
    const check = fileSchemas.validateAttachments(combined);
    if (!check.isValid) {
      setFieldErrors(prev => ({ ...prev, Attachments: check.error }));
      return;
    }
    setAttachedFiles(combined);
    if (fieldErrors.Attachments) {
      setFieldErrors(prev => ({ ...prev, Attachments: null }));
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const files = Array.from(e.dataTransfer.files);
      const combined = [...attachedFiles, ...files];
      const check = fileSchemas.validateAttachments(combined);
      if (!check.isValid) {
        setFieldErrors(prev => ({ ...prev, Attachments: check.error }));
        return;
      }
      setAttachedFiles(combined);
      if (fieldErrors.Attachments) {
        setFieldErrors(prev => ({ ...prev, Attachments: null }));
      }
    }
  };

  const handleRemoveFile = (index) => {
    setAttachedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  // ── Submit Handler ────────────────────────────────────────────────────────────
  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError(null);

    const validation = requestSchemas.createIssueRequest({ ...form }, attachedFiles);

    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      setServerError(t('issues.validationError', 'Please correct the highlighted fields before submitting.'));
      return;
    }

    setSubmitting(true);
    try {
      const currentUserId = user?.UserID || user?.userId || 1;
      const effectiveTenantId = (form.TargetScope === 'TENANT' && form.TenantID)
        ? Number(form.TenantID)
        : (isTenantRep ? Number(user?.TenantID || user?.tenantId) : null);

      const payload = {
        ServiceCategoryID: form.ServiceCategoryID ? Number(form.ServiceCategoryID) : null,
        ServiceID: form.ServiceID ? Number(form.ServiceID) : null,
        TenantID: effectiveTenantId,
        BuildingID: null,
        OfficeSpaceID: null,
        AssignedDepartmentID: form.AssignedDepartmentID ? Number(form.AssignedDepartmentID) : undefined,
        manualDepartmentOverride: Boolean(form.manualDepartmentOverride),
        Title: validation.sanitized.Title,
        Description: validation.sanitized.Description,
        RequestTypeCode: form.RequestTypeCode || 'INCIDENT',
        PriorityCode: validation.sanitized.PriorityCode || 'MEDIUM',
        CategoryCode: form.CategoryCode || activeCategoryObj?.CategoryCode || 'GENERAL',
        RequesterUserID: Number(form.RequesterUserID || currentUserId),
        IsMajorIncident: form.IsMajorIncident ? 1 : 0,
        EstimatedCost: form.EstimatedCost ? Number(form.EstimatedCost) : 0,
        CustomFieldsDataJson: null
      };

      const res = await issueManagementApi.createIssue(payload);
      const createdData = res.data?.data || {};
      const newIssueId = createdData.IssueRequestID || createdData.id || createdData;

      if (attachedFiles.length > 0 && newIssueId) {
        for (const file of attachedFiles) {
          const formData = new FormData();
          formData.append('file', file);
          formData.append('title', `${form.Title} - Attachment`);
          formData.append('description', `Attached to Issue Request #${newIssueId}`);
          formData.append('entityRefType', 'ISSUE_REQUEST');
          formData.append('entityRefId', newIssueId);
          formData.append('tags', 'issue_attachment, request');
          try {
            await fileDocumentApi.uploadFile(formData);
          } catch (uploadErr) {
            console.error('File attachment upload failed:', uploadErr);
          }
        }
      }

      setSuccessMsg(t('issues.requestCreatedSuccess', 'Service request submitted successfully!'));
      setTimeout(() => {
        onCreated?.(res.data || res);
        onIssueCreated?.(res.data || res);
        onClose();
      }, 900);
    } catch (err) {
      setServerError(err.response?.data?.message || 'Failed to submit issue request');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const fName = user?.FirstName || user?.firstName || '';
  const lName = user?.LastName || user?.lastName || '';
  const requesterFullName = (fName || lName) ? `${fName} ${lName}`.trim() : (user?.Username || user?.username || 'Current User');

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--modal-backdrop, rgba(15, 23, 42, 0.72))',
        backdropFilter: 'blur(10px)',
        padding: 'clamp(8px, 2.5vw, 20px)'
      }}
      onClick={onClose}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-issue-title"
        style={{
          width: '100%', maxWidth: '860px', maxHeight: '92vh',
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
          borderRadius: '20px', padding: '0',
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
          boxShadow: 'var(--shadow-lg)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Modal Header (Pinned) ────────────────────────────────────────── */}
        <div style={{
          padding: '18px 24px',
          borderBottom: '1px solid var(--color-border-subtle)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          gap: '12px', flexWrap: 'wrap',
          background: 'var(--color-surface)', flexShrink: 0
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '38px', height: '38px', borderRadius: '11px',
              background: 'var(--accent-gradient)', display: 'flex',
              alignItems: 'center', justifyContent: 'center', color: '#ffffff',
              flexShrink: 0
            }}>
              <Plus size={20} />
            </div>
            <h2 id="create-issue-title" style={{ fontFamily: "'Outfit', 'Inter', 'Noto Sans Ethiopic', sans-serif", fontWeight: 700, fontSize: '1.3rem', letterSpacing: '-0.02em', margin: 0, color: 'var(--color-text)' }}>
              {t('issues.submitServiceRequest', 'Submit New Service Request')}
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/issues/create');
              }}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '7px 13px', borderRadius: '9px',
                background: 'var(--color-elevated)', border: '1px solid var(--color-border)',
                color: 'var(--color-primary)', fontSize: '0.82rem', fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <span>{t('issues.openFullComposer', 'Full Page View')}</span>
              <ArrowUpRight size={15} />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="btn-icon touch-target-sm"
              style={{
                borderRadius: '10px', background: 'var(--color-elevated)',
                border: '1px solid var(--color-border)', color: 'var(--color-text-muted)',
                cursor: 'pointer', width: '34px', height: '34px',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}
              aria-label={t('common.close', 'Close')}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* ── Requester Bar ────────────────────────────────────────────────── */}
        <div style={{
          padding: '10px 24px',
          background: 'var(--color-elevated)',
          borderBottom: '1px solid var(--color-border-subtle)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          flexWrap: 'wrap', gap: '8px',
          fontSize: '0.84rem', color: 'var(--color-text-secondary)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <User size={15} color="var(--color-primary)" />
            <span>Requester: <strong style={{ color: 'var(--color-text)' }}>{requesterFullName}</strong></span>
            <span>•</span>
            <span style={{
              padding: '2px 10px', borderRadius: '999px',
              background: 'var(--color-primary-subtle)', color: 'var(--color-primary)',
              fontWeight: 600, fontSize: '0.78rem'
            }}>
              {isSuperAdmin ? 'Administrator' : isDeptManager ? 'Manager' : isTech ? 'Technician' : isTenantRep ? 'Tenant Representative' : 'Park Employee'}
            </span>
          </div>

          {isTenantRep && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--color-success)', fontWeight: 600 }}>
              <Building2 size={14} /> {user?.TenantName || user?.tenantName || 'Tenant Organization'}
            </span>
          )}
        </div>

        {/* ── Modal Body (Scrollable Form) ─────────────────────────────────── */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
          <div style={{ flex: 1, overflowY: 'auto', padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>

            {successMsg && (
              <div style={{
                padding: '13px 16px', borderRadius: '12px',
                background: 'var(--color-success-bg)', border: '1px solid var(--color-success-border)',
                color: 'var(--color-success)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.88rem', fontWeight: 700
              }}>
                <CheckCircle2 size={18} />
                <span>{successMsg}</span>
              </div>
            )}
            {serverError && (
              <div style={{
                padding: '13px 16px', borderRadius: '12px',
                background: 'var(--color-error-bg)', border: '1px solid var(--color-error-border)',
                color: 'var(--color-error)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.88rem', fontWeight: 700
              }}>
                <AlertCircle size={18} />
                <span>{serverError}</span>
              </div>
            )}

            {/* Scope Switcher (Admins & Managers) */}
            {(isSuperAdmin || isDeptManager) && (
              <div style={{ padding: '14px', borderRadius: '14px', background: 'var(--color-elevated)', border: '1px solid var(--color-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                  <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--color-text)' }}>
                    Entity Scope & Client Affiliation
                  </span>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => handleFieldChange('TargetScope', 'TENANT')}
                      className={`req-select-tile ${form.TargetScope === 'TENANT' ? 'is-selected' : ''}`}
                      style={{ padding: '6px 12px', flexDirection: 'row', alignItems: 'center', fontSize: '0.8rem', fontWeight: 600 }}
                    >
                      Tenant Company
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleFieldChange('TargetScope', 'PARK_INTERNAL');
                        handleFieldChange('TenantID', '');
                      }}
                      className={`req-select-tile ${form.TargetScope === 'PARK_INTERNAL' ? 'is-selected' : ''}`}
                      style={{ padding: '6px 12px', flexDirection: 'row', alignItems: 'center', fontSize: '0.8rem', fontWeight: 600 }}
                    >
                      Park Operations
                    </button>
                  </div>
                </div>

                {form.TargetScope === 'TENANT' && (
                  <SelectDropdown
                    id="ModalTenantID"
                    value={form.TenantID}
                    onChange={(val) => handleFieldChange('TenantID', val)}
                    options={tenantOptions}
                    placeholder="Select client tenant company"
                    clearable
                  />
                )}
              </div>
            )}

            {/* Qualified Dropdowns: Request Type & Service Category */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                label={t('issues.requestType', 'Request Type')}
                id="ModalRequestTypeCode"
                required
                icon={Tag}
                error={fieldErrors.RequestTypeCode}
              >
                <SelectDropdown
                  id="ModalRequestTypeCode"
                  value={form.RequestTypeCode}
                  onChange={(val) => handleFieldChange('RequestTypeCode', val)}
                  options={requestTypeOptions}
                  placeholder="Select request type"
                  searchable={false}
                  error={Boolean(fieldErrors.RequestTypeCode)}
                />
              </FormField>

              <FormField
                label={t('issues.category', 'Service Category')}
                id="ModalServiceCategoryID"
                required
                icon={Layers}
                error={fieldErrors.ServiceCategoryID}
              >
                <SelectDropdown
                  id="ModalServiceCategoryID"
                  value={form.ServiceCategoryID}
                  onChange={handleCategorySelect}
                  options={categoryOptions}
                  placeholder={t('issues.chooseCategory', 'Select service category')}
                  searchPlaceholder={t('issues.searchCategoryPlaceholder', 'Search categories...')}
                  error={Boolean(fieldErrors.ServiceCategoryID)}
                />
              </FormField>
            </div>

            {/* Qualified Dropdowns: Priority & Optional Catalog Service */}
            <div className={filteredServices.length > 0 ? 'grid grid-cols-1 md:grid-cols-2 gap-4' : 'grid grid-cols-1 gap-4'}>
              <FormField
                label={t('issues.priority', 'Priority')}
                id="ModalPriorityCode"
                required
                icon={Clock}
                error={fieldErrors.PriorityCode}
              >
                <SelectDropdown
                  id="ModalPriorityCode"
                  value={form.PriorityCode}
                  onChange={(val) => handleFieldChange('PriorityCode', val)}
                  options={priorityOptions}
                  placeholder="Select priority"
                  searchable={false}
                  error={Boolean(fieldErrors.PriorityCode)}
                />
              </FormField>

              {filteredServices.length > 0 && (
                <FormField
                  label={`${t('issues.serviceItem', 'Catalog Service')} (${t('businessPark.optional', 'Optional')})`}
                  id="ModalServiceID"
                  icon={FileText}
                >
                  <SelectDropdown
                    id="ModalServiceID"
                    value={form.ServiceID}
                    onChange={handleServiceSelect}
                    options={serviceOptions}
                    placeholder={t('issues.chooseServiceOptional', 'General Issue (No Specific Service)')}
                    clearable
                    clearLabel={t('issues.chooseServiceOptional', 'General Issue (No Specific Service)')}
                  />
                </FormField>
              )}
            </div>

            {/* Subject & Description */}
            <FormField
              label={t('issues.requestTitle', 'Subject')}
              id="ModalTitle"
              required
              icon={Sparkles}
              error={fieldErrors.Title}
            >
              <input
                id="ModalTitle"
                type="text"
                maxLength={255}
                value={form.Title}
                onChange={(e) => handleFieldChange('Title', e.target.value)}
                placeholder={t('issues.titlePlaceholder', 'e.g. Executive Boardroom AC not cooling / Network outlet down')}
                className={`enterprise-input ${fieldErrors.Title ? 'input-error' : ''}`}
              />
            </FormField>

            <FormField
              label={t('issues.descriptionDetails', 'Description')}
              id="ModalDescription"
              required
              icon={FileText}
              error={fieldErrors.Description}
            >
              <textarea
                id="ModalDescription"
                rows={4}
                maxLength={2000}
                value={form.Description}
                onChange={(e) => handleFieldChange('Description', e.target.value)}
                placeholder={t('issues.descPlaceholder', 'Provide clear details about the issue, specific room or equipment location, error messages, or affected items...')}
                className={`enterprise-input ${fieldErrors.Description ? 'input-error' : ''}`}
                style={{ resize: 'vertical' }}
              />
            </FormField>

            {/* Admin Override: Department & Major Incident */}
            {(isSuperAdmin || isDeptManager) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4" style={{ paddingTop: '12px', borderTop: '1px dashed var(--color-border)' }}>
                <FormField
                  label={t('issues.assignedDeptOverride', 'Manual Department Override')}
                  id="ModalAssignedDepartmentID"
                  icon={Building2}
                >
                  <SelectDropdown
                    id="ModalAssignedDepartmentID"
                    value={form.AssignedDepartmentID}
                    onChange={(val) => {
                      handleFieldChange('AssignedDepartmentID', val);
                      handleFieldChange('manualDepartmentOverride', Boolean(val));
                    }}
                    options={departmentOptions}
                    placeholder="Default auto-routing"
                    clearable
                    clearLabel="Default auto-routing"
                  />
                </FormField>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '24px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.875rem', fontWeight: 700, color: form.IsMajorIncident ? 'var(--color-error)' : 'var(--color-text-secondary)' }}>
                    <input
                      type="checkbox"
                      checked={form.IsMajorIncident === 1}
                      onChange={(e) => handleFieldChange('IsMajorIncident', e.target.checked ? 1 : 0)}
                      style={{ accentColor: 'var(--color-error)', width: '16px', height: '16px', cursor: 'pointer' }}
                    />
                    <Flame size={15} color="var(--color-error)" />
                    <span>{t('issues.flagMajorIncident', 'Flag as Major Incident')}</span>
                  </label>
                </div>
              </div>
            )}

            {/* Supporting Attachments */}
            <div style={{ borderTop: '1px dashed var(--color-border)', paddingTop: '14px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.875rem', fontWeight: 600, marginBottom: '8px', color: 'var(--color-text)' }}>
                <Paperclip size={15} color="var(--color-primary)" />
                <span>{t('issues.attachments', 'Attachments')}</span>
              </label>

              <input
                type="file"
                multiple
                ref={fileInputRef}
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />

              <div
                className={`enterprise-dropzone ${isDragging ? 'dragover' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileInputRef.current?.click()}
                style={{ padding: '18px' }}
              >
                <Upload size={20} color="var(--color-primary)" className="dropzone-icon" style={{ marginBottom: '6px' }} />
                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--color-text)' }}>
                  {t('issues.dragDropBrowse', 'Browse files or drag & drop here')}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginTop: '3px' }}>
                  Images, PDFs, logs (up to 5 files, 10MB each)
                </div>
              </div>

              {filePreviews.length > 0 && (
                <div style={{ marginTop: '10px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '8px' }}>
                  {filePreviews.map((item, idx) => (
                    <div key={`${item.name}-${idx}`} className="req-attachment-card" style={{ padding: '8px 10px' }}>
                      {item.isImage && item.url ? (
                        <img
                          src={item.url}
                          alt={item.name}
                          style={{ width: '32px', height: '32px', borderRadius: '6px', objectFit: 'cover', flexShrink: 0 }}
                        />
                      ) : (
                        <FileText size={16} color="var(--color-primary)" style={{ flexShrink: 0 }} />
                      )}
                      <span style={{ fontWeight: 600, fontSize: '0.82rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--color-text)', flex: 1 }}>
                        {item.name}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleRemoveFile(idx); }}
                        style={{ background: 'none', border: 'none', color: 'var(--color-error)', cursor: 'pointer', padding: '2px' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ── Modal Footer (Pinned) ────────────────────────────────────────── */}
          <div style={{
            padding: '14px 24px',
            borderTop: '1px solid var(--color-border-subtle)',
            background: 'var(--color-elevated)',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            flexWrap: 'wrap', gap: '12px',
            flexShrink: 0
          }}>
            <div style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, color: routedDepartment ? 'var(--color-primary)' : 'var(--color-text-secondary)' }}>
                {routedDepartment ? `→ ${routedDepartment.DepartmentName}` : 'Central Dispatch'}
              </span>
              <span>•</span>
              <span style={{ fontWeight: 700, color: activePriorityObj.color }}>
                {selectedServiceMeta?.SLATargetHours || activePriorityObj.slaHours}h SLA
              </span>
            </div>

            <div style={{ display: 'flex', gap: '10px', marginLeft: 'auto' }}>
              <button
                type="button"
                onClick={onClose}
                className="btn btn-secondary touch-target-sm"
                disabled={submitting}
              >
                {t('common.cancel', 'Cancel')}
              </button>
              <button
                type="submit"
                className="btn btn-primary touch-target-sm"
                disabled={submitting}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}
              >
                <Send size={15} />
                {submitting ? t('issues.submitting', 'Submitting...') : t('issues.submitBtn', 'Submit Request')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateIssueModal;
