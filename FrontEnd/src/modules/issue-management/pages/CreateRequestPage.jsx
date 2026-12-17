import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, Upload, Paperclip, CheckCircle2, FileText,
  Trash2, Shield, Clock, AlertCircle,
  Building2, Layers, ShieldCheck, Mail, Phone, Sparkles,
  AlertTriangle, Flame, Check, Briefcase,
  Tag, Send, BookOpen
} from 'lucide-react';
import issueManagementApi from '../api/issueManagementApi';
import serviceCatalogApi from '../../service-catalog/api/serviceCatalogApi';
import fileDocumentApi from '../../file-document/api/fileDocumentApi';
import orgApi from '../../organization/api/orgApi';
import parkApi from '../../business-park/api/parkApi';
import tenantApi from '../../tenant/api/tenantApi';
import { usePermissionContext } from '../../role-permission-management/contexts/PermissionContext';
import { requestSchemas, fileSchemas } from '../../../validation';
import { FormField } from '../../../components/common/FormField';
import { SelectDropdown } from '../../../components/common/SelectDropdown';
import { useTranslation } from '../../../i18n';

const REQUEST_TYPES = [
  { code: 'INCIDENT', label: 'Incident', desc: 'Fault, outage, or malfunction', accent: '#2563eb' },
  { code: 'SERVICE_REQUEST', label: 'Service Request', desc: 'New setup, badge, or catalog request', accent: '#7c3aed' },
  { code: 'MAINTENANCE', label: 'Maintenance', desc: 'Scheduled or physical upkeep', accent: '#0284c7' },
  { code: 'DISRUPTION', label: 'Utility Disruption', desc: 'Power, HVAC, or water outage', accent: '#d97706' },
  { code: 'COMPLAINT', label: 'Complaint', desc: 'Service quality escalation', accent: '#dc2626' }
];

const PRIORITY_LEVELS = [
  { code: 'LOW', labelKey: 'issues.priorityLow', fallbackLabel: 'Low', sla: '48h SLA', slaHours: 48, color: '#64748b' },
  { code: 'MEDIUM', labelKey: 'issues.priorityMedium', fallbackLabel: 'Medium', sla: '24h SLA', slaHours: 24, color: '#0284c7' },
  { code: 'HIGH', labelKey: 'issues.priorityHigh', fallbackLabel: 'High', sla: '8h SLA', slaHours: 8, color: '#d97706' },
  { code: 'CRITICAL', labelKey: 'issues.priorityCritical', fallbackLabel: 'Critical', sla: '2h SLA', slaHours: 2, color: '#dc2626' }
];

export default function CreateRequestPage() {
  const { t, isRTL } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialServiceId = searchParams.get('serviceId') || '';
  const initialCategoryId = searchParams.get('categoryId') || '';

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

  // ── Async Metadata Lists ──────────────────────────────────────────────────────
  const [businessPark, setBusinessPark] = useState(null);
  const [categoriesList, setCategoriesList] = useState([]);
  const [servicesList, setServicesList] = useState([]);
  const [departmentsList, setDepartmentsList] = useState([]);
  const [tenantsList, setTenantsList] = useState([]);

  // ── Form State ────────────────────────────────────────────────────────────────
  const [form, setForm] = useState({
    RequestTypeCode: (initialServiceId || initialCategoryId) ? 'SERVICE_REQUEST' : 'INCIDENT',
    ServiceCategoryID: initialCategoryId,
    ServiceID: initialServiceId,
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

  const [selectedService, setSelectedService] = useState(null);
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [filePreviews, setFilePreviews] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const fileInputRef = useRef(null);

  // ── Load System Metadata ──────────────────────────────────────────────────────
  useEffect(() => {
    Promise.all([
      parkApi.getParks().catch(() => ({ data: { data: [] } })),
      serviceCatalogApi.getCategories().catch(() => ({ data: { data: [] } })),
      serviceCatalogApi.getServices().catch(() => ({ data: { data: { services: [] } } })),
      orgApi.getDepartments({ limit: 100 }).catch(() => ({ data: { data: [] } })),
      tenantApi.getTenants({ limit: 200 }).catch(() => ({ data: { data: [] } }))
    ])
      .then(([pkRes, catRes, svcRes, deptRes, tntRes]) => {
        const parks = pkRes.data?.data?.parks || pkRes.data?.data || [];
        if (Array.isArray(parks) && parks.length > 0) setBusinessPark(parks[0]);

        const cats = catRes.data?.data?.categories || catRes.data?.data || [];
        const svcs = svcRes.data?.data?.services || svcRes.data?.data || [];
        const depts = deptRes.data?.data?.departments || deptRes.data?.data || [];
        const tnts = tntRes.data?.data?.tenants || tntRes.data?.data || [];

        const catArray = Array.isArray(cats) ? cats : [];
        const svcArray = Array.isArray(svcs) ? svcs : [];
        setCategoriesList(catArray);
        setServicesList(svcArray);
        setDepartmentsList(Array.isArray(depts) ? depts : []);
        setTenantsList(Array.isArray(tnts) ? tnts : []);

        if (initialServiceId) {
          const found = svcArray.find(s => String(s.ServiceID) === String(initialServiceId));
          if (found) {
            setSelectedService(found);
            const matchedCat = catArray.find(c => String(c.ServiceCategoryID) === String(found.ServiceCategoryID));
            setForm(prev => ({
              ...prev,
              RequestTypeCode: 'SERVICE_REQUEST',
              ServiceID: String(found.ServiceID),
              ServiceCategoryID: found.ServiceCategoryID ? String(found.ServiceCategoryID) : prev.ServiceCategoryID,
              CategoryCode: found.CategoryCode || matchedCat?.CategoryCode || prev.CategoryCode,
              AssignedDepartmentID: matchedCat?.RoutedDepartmentID || found.RoutedDepartmentID || prev.AssignedDepartmentID,
              EstimatedCost: found.EstimatedCost ? Number(found.EstimatedCost) : prev.EstimatedCost
            }));
          }
        } else if (initialCategoryId) {
          const matchedCat = catArray.find(c => String(c.ServiceCategoryID) === String(initialCategoryId));
          if (matchedCat) {
            setForm(prev => ({
              ...prev,
              RequestTypeCode: 'SERVICE_REQUEST',
              ServiceCategoryID: String(matchedCat.ServiceCategoryID),
              CategoryCode: matchedCat.CategoryCode || prev.CategoryCode,
              AssignedDepartmentID: matchedCat.RoutedDepartmentID || prev.AssignedDepartmentID
            }));
          }
        }
      })
      .catch((err) => {
        console.error('Failed to load metadata in CreateRequestPage:', err);
      });
  }, [initialServiceId, initialCategoryId]);

  useEffect(() => {
    if (user) {
      setForm(prev => ({
        ...prev,
        TenantID: user.TenantID || user.tenantId || prev.TenantID,
        RequesterUserID: user.UserID || user.userId || prev.RequesterUserID,
        TargetScope: (user.TenantID || user.tenantId) ? 'TENANT' : prev.TargetScope
      }));
    }
  }, [user]);

  useEffect(() => {
    const urls = attachedFiles.map((file) => ({
      name: file.name,
      size: file.size,
      isImage: file.type.startsWith('image/'),
      url: file.type.startsWith('image/') ? URL.createObjectURL(file) : null
    }));
    setFilePreviews(urls);
    return () => {
      urls.forEach((item) => {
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
    if (selectedService?.RoutedDepartmentID) {
      const found = departmentsList.find(d => String(d.DepartmentID) === String(selectedService.RoutedDepartmentID));
      if (found) return found;
    }
    return null;
  }, [form.AssignedDepartmentID, activeCategoryObj, selectedService, departmentsList]);

  const activePriorityObj = useMemo(() => {
    return PRIORITY_LEVELS.find(p => p.code === form.PriorityCode) || PRIORITY_LEVELS[1];
  }, [form.PriorityCode]);

  const activeTypeObj = useMemo(() => {
    return REQUEST_TYPES.find(rt => rt.code === form.RequestTypeCode) || REQUEST_TYPES[0];
  }, [form.RequestTypeCode]);

  // ── Dropdown Options ──────────────────────────────────────────────────────────
  const requestTypeOptions = useMemo(() => {
    return REQUEST_TYPES.map((rt) => ({
      value: rt.code,
      label: rt.label,
      sublabel: rt.desc,
      dotColor: rt.accent
    }));
  }, []);

  const categoryOptions = useMemo(() => {
    return categoriesList.map((cat) => ({
      value: String(cat.ServiceCategoryID),
      label: cat.CategoryName,
      sublabel: cat.RoutedDepartmentName ? `Routed to ${cat.RoutedDepartmentName}` : 'Central Dispatch Queue',
      badge: cat.CategoryCode
    }));
  }, [categoriesList]);

  const serviceOptions = useMemo(() => {
    return filteredServices.map((svc) => ({
      value: String(svc.ServiceID),
      label: svc.ServiceName,
      sublabel: svc.ServiceCode || undefined,
      badge: `${svc.SLATargetHours || 24}h SLA`
    }));
  }, [filteredServices]);

  const priorityOptions = useMemo(() => {
    return PRIORITY_LEVELS.map((p) => ({
      value: p.code,
      label: t(p.labelKey, p.fallbackLabel),
      dotColor: p.color,
      badge: p.sla,
      badgeColor: p.color,
      badgeBg: `${p.color}18`,
      badgeBorder: `${p.color}40`
    }));
  }, [t]);

  const tenantOptions = useMemo(() => {
    return tenantsList.map((tnt) => ({
      value: String(tnt.TenantID),
      label: tnt.CompanyName,
      badge: tnt.TenantCode || `TNT #${tnt.TenantID}`
    }));
  }, [tenantsList]);

  const departmentOptions = useMemo(() => {
    return departmentsList.map((d) => ({
      value: String(d.DepartmentID),
      label: d.DepartmentName,
      badge: d.DepartmentCode || 'DEPT'
    }));
  }, [departmentsList]);

  // ── Form Input Handlers ───────────────────────────────────────────────────────
  const handleInputChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors(prev => ({ ...prev, [field]: null }));
    }
    if (error) setError(null);
  };

  const handleCategorySelect = (cId) => {
    const foundCat = categoriesList.find(c => String(c.ServiceCategoryID) === String(cId));
    const autoDeptId = foundCat?.RoutedDepartmentID || foundCat?.DepartmentID || '';
    setForm(prev => ({
      ...prev,
      ServiceCategoryID: String(cId || ''),
      ServiceID: '',
      CategoryCode: foundCat ? foundCat.CategoryCode : '',
      AssignedDepartmentID: prev.manualDepartmentOverride ? prev.AssignedDepartmentID : autoDeptId
    }));
    setSelectedService(null);
    setFormErrors(prev => ({ ...prev, ServiceCategoryID: null, ServiceID: null }));
    if (error) setError(null);
  };

  const handleServiceSelect = (sId) => {
    if (!sId) {
      setSelectedService(null);
      setForm(prev => ({ ...prev, ServiceID: '' }));
      return;
    }
    const found = servicesList.find(s => String(s.ServiceID) === String(sId));
    setSelectedService(found || null);

    const catId = found ? (found.ServiceCategoryID ? String(found.ServiceCategoryID) : form.ServiceCategoryID) : form.ServiceCategoryID;
    const foundCat = categoriesList.find(c => String(c.ServiceCategoryID) === String(catId));
    const autoDeptId = foundCat?.RoutedDepartmentID || foundCat?.DepartmentID || found?.RoutedDepartmentID || found?.DepartmentID || '';

    setForm(prev => ({
      ...prev,
      ServiceID: String(sId),
      ServiceCategoryID: catId,
      CategoryCode: found ? (found.CategoryCode || foundCat?.CategoryCode || prev.CategoryCode) : prev.CategoryCode,
      AssignedDepartmentID: prev.manualDepartmentOverride ? prev.AssignedDepartmentID : (autoDeptId || prev.AssignedDepartmentID),
      EstimatedCost: found?.EstimatedCost ? Number(found.EstimatedCost) : prev.EstimatedCost
    }));
    setFormErrors(prev => ({ ...prev, ServiceID: null, ServiceCategoryID: null }));
    if (error) setError(null);
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const newFiles = Array.from(e.target.files);
      const combined = [...attachedFiles, ...newFiles];
      const check = fileSchemas.validateAttachments(combined);
      if (!check.isValid) {
        setError(check.error);
        return;
      }
      setError(null);
      setAttachedFiles(combined);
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
      const newFiles = Array.from(e.dataTransfer.files);
      const combined = [...attachedFiles, ...newFiles];
      const check = fileSchemas.validateAttachments(combined);
      if (!check.isValid) {
        setError(check.error);
        return;
      }
      setError(null);
      setAttachedFiles(combined);
    }
  };

  const removeFile = (index) => {
    setAttachedFiles(prev => prev.filter((_, i) => i !== index));
  };

  // ── Form Submit ───────────────────────────────────────────────────────────────
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setError(null);
    setFormErrors({});

    const validation = requestSchemas.createIssueRequest({ ...form }, attachedFiles);

    if (!validation.isValid) {
      setFormErrors(validation.errors);
      setError(t('issues.validationError', 'Please review the highlighted fields before submitting.'));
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
      const createdIssue = res.data?.data;
      const issueId = createdIssue?.IssueRequestID || createdIssue?.id;

      if (attachedFiles.length > 0 && issueId) {
        for (const file of attachedFiles) {
          const formData = new FormData();
          formData.append('file', file);
          formData.append('title', `${form.Title} - Attachment`);
          formData.append('entityRefType', 'ISSUE_REQUEST');
          formData.append('entityRefId', issueId);
          formData.append('tags', 'issue_attachment, request');
          try {
            await fileDocumentApi.uploadFile(formData);
          } catch (fileErr) {
            console.warn('File upload failed:', fileErr);
          }
        }
      }

      setSuccessMsg(t('issues.requestCreatedSuccess', 'Your service request has been submitted successfully! Redirecting...'));
      setTimeout(() => {
        navigate('/issues/my-requests');
      }, 1500);
    } catch (err) {
      console.error('Failed to submit service request:', err);
      setError(err.response?.data?.message || 'Failed to submit service request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Requester identity displays
  const fName = user?.FirstName || user?.firstName || '';
  const lName = user?.LastName || user?.lastName || '';
  const requesterFullName = (fName || lName) ? `${fName} ${lName}`.trim() : (user?.Username || user?.username || 'Current User');
  const requesterInitials = requesterFullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join('') || 'U';
  const businessParkName = businessPark?.BusinessParkName || 'Ethiopian IT Park';
  const tenantNameDisplay = user?.TenantName || user?.tenantName || user?.CompanyName || null;
  const deptNameDisplay = user?.DepartmentName || user?.departmentName || null;

  let stepCounter = 1;
  const scopeStepNum = (isSuperAdmin || isDeptManager) ? stepCounter++ : null;
  const classificationStepNum = stepCounter++;
  const detailsStepNum = stepCounter++;
  const filesStepNum = stepCounter++;
  const adminStepNum = (isSuperAdmin || isDeptManager) ? stepCounter++ : null;

  const effectiveSlaHours = selectedService?.SLATargetHours || activePriorityObj.slaHours;

  return (
    <div className="req-studio-shell">
      {/* ── Page Header ────────────────────────────────────────────────────────── */}
      <div className="req-studio-hero" style={{ padding: 'clamp(18px, 2.5vw, 24px)' }}>
        <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <button
              type="button"
              onClick={() => navigate('/issues/my-requests')}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '6px 13px', borderRadius: '999px',
                background: 'var(--color-elevated)', border: '1px solid var(--color-border)',
                color: 'var(--color-text)', fontSize: '0.84rem', fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <ArrowLeft size={15} style={{ transform: isRTL ? 'rotate(180deg)' : 'none' }} />
              {t('issues.backToRequests', 'Back to My Requests')}
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '5px 12px', borderRadius: '999px',
                background: isSuperAdmin ? 'var(--color-error-bg)' : isDeptManager ? 'var(--color-info-bg)' : isTenantRep ? 'var(--color-success-bg)' : 'var(--color-primary-subtle)',
                color: isSuperAdmin ? 'var(--color-error)' : isDeptManager ? 'var(--color-info)' : isTenantRep ? 'var(--color-success)' : 'var(--color-primary)',
                border: `1px solid ${isSuperAdmin ? 'var(--color-error-border)' : isDeptManager ? 'var(--color-info-border)' : isTenantRep ? 'var(--color-success-border)' : 'var(--color-primary-border)'}`,
                fontSize: '0.8rem', fontWeight: 600
              }}>
                <ShieldCheck size={14} />
                {isSuperAdmin ? 'Super Administrator' : isDeptManager ? 'Department Manager' : isTech ? 'Technician' : isTenantRep ? 'Tenant Representative' : 'Park Employee'}
              </span>

              <button
                type="button"
                onClick={() => navigate('/services/directory')}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '6px',
                  padding: '6px 13px', borderRadius: '10px',
                  background: 'var(--color-elevated)', border: '1px solid var(--color-border)',
                  color: 'var(--color-text)', fontSize: '0.84rem', fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <BookOpen size={15} color="var(--color-primary)" />
                {t('dashboard.catalogButton', 'Service Catalog')}
              </button>
            </div>
          </div>

          <h1 style={{
            margin: 0,
            fontFamily: "'Outfit', 'Inter', 'Noto Sans Ethiopic', sans-serif",
            fontSize: 'clamp(1.65rem, 2.8vw, 2.1rem)',
            fontWeight: 800,
            lineHeight: 1.2,
            letterSpacing: '-0.025em',
            color: 'var(--color-text)'
          }}>
            {t('issues.createIssue', 'Create New Service Request')}
          </h1>
        </div>
      </div>

      {/* ── Status Feedback Banners ────────────────────────────────────────────── */}
      {successMsg && (
        <div style={{
          padding: '15px 20px', borderRadius: '14px',
          background: 'var(--color-success-bg)', border: '1px solid var(--color-success-border)',
          color: 'var(--color-success)', display: 'flex', alignItems: 'center', gap: '12px',
          fontSize: '0.94rem', fontWeight: 700
        }}>
          <CheckCircle2 size={20} />
          <span>{successMsg}</span>
        </div>
      )}
      {error && (
        <div style={{
          padding: '15px 20px', borderRadius: '14px',
          background: 'var(--color-error-bg)', border: '1px solid var(--color-error-border)',
          color: 'var(--color-error)', display: 'flex', alignItems: 'center', gap: '12px',
          fontSize: '0.94rem', fontWeight: 700
        }}>
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}

      {/* ── Split Layout ───────────────────────────────────────────────────────── */}
      <form id="create-request-form" onSubmit={handleSubmit} className="req-studio-grid">
        {/* ══ LEFT COLUMN: Request Form Sections ═══════════════════════════════ */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 }}>

          {/* Optional Section: Scope (Super Admin & Managers) */}
          {(isSuperAdmin || isDeptManager) && (
            <section className="req-composer-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '18px' }}>
                <span className="req-step-badge">{scopeStepNum}</span>
                <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 700, color: 'var(--color-text)' }}>
                  {t('issues.scopeSectionTitle', 'Request Scope & Client Affiliation')}
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField label={t('issues.scopeType', 'Target Entity Scope')} id="TargetScope" required icon={Briefcase}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <button
                      type="button"
                      onClick={() => handleInputChange('TargetScope', 'TENANT')}
                      className={`req-select-tile ${form.TargetScope === 'TENANT' ? 'is-selected' : ''}`}
                      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: '10px 12px', minHeight: '44px' }}
                    >
                      <Building2 size={16} color={form.TargetScope === 'TENANT' ? 'var(--color-primary)' : 'var(--color-text-muted)'} />
                      <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--color-text)' }}>Tenant Client</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleInputChange('TargetScope', 'PARK_INTERNAL');
                        handleInputChange('TenantID', '');
                      }}
                      className={`req-select-tile ${form.TargetScope === 'PARK_INTERNAL' ? 'is-selected' : ''}`}
                      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: '10px 12px', minHeight: '44px' }}
                    >
                      <Shield size={16} color={form.TargetScope === 'PARK_INTERNAL' ? 'var(--color-primary)' : 'var(--color-text-muted)'} />
                      <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--color-text)' }}>Park Facility</span>
                    </button>
                  </div>
                </FormField>

                {form.TargetScope === 'TENANT' && (
                  <FormField
                    label={t('issues.selectTenant', 'Tenant Organization')}
                    id="TenantID"
                    required
                    icon={Building2}
                    error={formErrors.TenantID}
                  >
                    <SelectDropdown
                      id="TenantID"
                      value={form.TenantID}
                      onChange={(val) => handleInputChange('TenantID', val)}
                      options={tenantOptions}
                      placeholder={t('issues.chooseTenant', 'Select tenant organization')}
                      error={Boolean(formErrors.TenantID)}
                      clearable
                    />
                  </FormField>
                )}
              </div>
            </section>
          )}

          {/* Section: Classification, Category & Priority */}
          <section className="req-composer-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '18px' }}>
              <span className="req-step-badge">{classificationStepNum}</span>
              <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 700, color: 'var(--color-text)' }}>
                {t('issues.classificationTitle', 'Classification & Priority')}
              </h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Qualified Dropdowns: Request Type & Service Category */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  label={t('issues.requestType', 'Request Type')}
                  id="RequestTypeCode"
                  required
                  icon={Tag}
                  error={formErrors.RequestTypeCode}
                >
                  <SelectDropdown
                    id="RequestTypeCode"
                    value={form.RequestTypeCode}
                    onChange={(val) => handleInputChange('RequestTypeCode', val)}
                    options={requestTypeOptions}
                    placeholder="Select request type"
                    searchable={false}
                    error={Boolean(formErrors.RequestTypeCode)}
                  />
                </FormField>

                <FormField
                  label={t('issues.category', 'Service Category')}
                  id="ServiceCategoryID"
                  required
                  icon={Layers}
                  error={formErrors.ServiceCategoryID}
                >
                  <SelectDropdown
                    id="ServiceCategoryID"
                    value={form.ServiceCategoryID}
                    onChange={handleCategorySelect}
                    options={categoryOptions}
                    placeholder={t('issues.chooseCategory', 'Select service category')}
                    searchPlaceholder={t('issues.searchCategoryPlaceholder', 'Search categories...')}
                    error={Boolean(formErrors.ServiceCategoryID)}
                  />
                </FormField>
              </div>

              {/* Qualified Dropdowns: Priority & Optional Catalog Service */}
              <div className={filteredServices.length > 0 ? 'grid grid-cols-1 md:grid-cols-2 gap-4' : 'grid grid-cols-1 gap-4'}>
                <FormField
                  label={t('issues.priority', 'Priority')}
                  id="PriorityCode"
                  required
                  icon={Clock}
                  error={formErrors.PriorityCode}
                >
                  <SelectDropdown
                    id="PriorityCode"
                    value={form.PriorityCode}
                    onChange={(val) => handleInputChange('PriorityCode', val)}
                    options={priorityOptions}
                    placeholder="Select priority"
                    searchable={false}
                    error={Boolean(formErrors.PriorityCode)}
                  />
                </FormField>

                {filteredServices.length > 0 && (
                  <FormField
                    label={`${t('issues.serviceItem', 'Catalog Service')} (${t('businessPark.optional', 'Optional')})`}
                    id="ServiceID"
                    icon={FileText}
                    error={formErrors.ServiceID}
                  >
                    <SelectDropdown
                      id="ServiceID"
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

              {(isSuperAdmin || isDeptManager) && (
                <div style={{
                  padding: '11px 14px', borderRadius: '11px',
                  background: form.IsMajorIncident ? 'var(--color-error-bg)' : 'var(--color-elevated)',
                  border: form.IsMajorIncident ? '1.5px solid var(--color-error)' : '1px solid var(--color-border)',
                  transition: 'all 0.2s ease'
                }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', margin: 0 }}>
                    <input
                      type="checkbox"
                      checked={form.IsMajorIncident === 1}
                      onChange={(e) => handleInputChange('IsMajorIncident', e.target.checked ? 1 : 0)}
                      style={{ width: '18px', height: '18px', accentColor: 'var(--color-error)', cursor: 'pointer' }}
                    />
                    <span style={{ fontSize: '0.875rem', fontWeight: 700, color: form.IsMajorIncident ? 'var(--color-error)' : 'var(--color-text)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Flame size={15} color="var(--color-error)" />
                      {t('issues.flagMajorIncident', 'Flag as Major Incident')}
                    </span>
                  </label>
                </div>
              )}
            </div>
          </section>

          {/* Section: Subject & Description */}
          <section className="req-composer-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '18px' }}>
              <span className="req-step-badge">{detailsStepNum}</span>
              <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 700, color: 'var(--color-text)' }}>
                {t('issues.requestDetailsTitle', 'Subject & Description')}
              </h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <FormField
                label={t('issues.requestTitle', 'Subject')}
                id="Title"
                required
                icon={Sparkles}
                error={formErrors.Title}
              >
                <input
                  id="Title"
                  type="text"
                  maxLength={255}
                  value={form.Title}
                  onChange={(e) => handleInputChange('Title', e.target.value)}
                  placeholder={t('issues.titlePlaceholder', 'e.g. Executive Boardroom AC not cooling / Network outlet down')}
                  className={`enterprise-input ${formErrors.Title ? 'input-error' : ''}`}
                  style={{ fontSize: '1rem', fontWeight: 500 }}
                />
              </FormField>

              <FormField
                label={t('issues.descriptionDetails', 'Description')}
                id="Description"
                required
                icon={FileText}
                error={formErrors.Description}
              >
                <textarea
                  id="Description"
                  rows={5}
                  maxLength={2000}
                  value={form.Description}
                  onChange={(e) => handleInputChange('Description', e.target.value)}
                  placeholder={t('issues.descPlaceholder', 'Provide clear details about the issue, specific room or equipment location, error messages, or affected items...')}
                  className={`enterprise-input ${formErrors.Description ? 'input-error' : ''}`}
                  style={{ resize: 'vertical', lineHeight: 1.55 }}
                />
              </FormField>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '-12px' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', fontFamily: "'Fira Code', monospace" }}>
                  {form.Description.length} / 2000
                </span>
              </div>
            </div>
          </section>

          {/* Section: Attachments */}
          <section className="req-composer-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <span className="req-step-badge">{filesStepNum}</span>
              <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 700, color: 'var(--color-text)' }}>
                {t('issues.attachments', 'Attachments')}
              </h3>
            </div>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              multiple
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
            >
              <div className="dropzone-icon" style={{
                width: '44px', height: '44px', borderRadius: '12px',
                background: 'var(--color-primary-subtle)', color: 'var(--color-primary)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                marginBottom: '10px'
              }}>
                <Upload size={20} />
              </div>
              <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: 'var(--color-text)' }}>
                {t('issues.dragDropBrowse', 'Drag and drop files here, or click to browse')}
              </div>
              <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)', marginTop: '4px' }}>
                {t('issues.fileSupportHint', 'PNG, JPG, PDF, DOCX up to 10MB each (max 5 files)')}
              </div>
            </div>

            {filePreviews.length > 0 && (
              <div style={{ marginTop: '14px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '10px' }}>
                {filePreviews.map((item, idx) => (
                  <div key={`${item.name}-${idx}`} className="req-attachment-card">
                    {item.isImage && item.url ? (
                      <img
                        src={item.url}
                        alt={item.name}
                        style={{ width: '40px', height: '40px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0, border: '1px solid var(--color-border)' }}
                      />
                    ) : (
                      <div style={{
                        width: '40px', height: '40px', borderRadius: '8px',
                        background: 'var(--color-primary-subtle)', color: 'var(--color-primary)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                      }}>
                        <FileText size={18} />
                      </div>
                    )}

                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.name}>
                        {item.name}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                        {(item.size / 1024).toFixed(1)} KB
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); removeFile(idx); }}
                      style={{
                        background: 'var(--color-error-bg)', border: '1px solid var(--color-error-border)',
                        borderRadius: '8px', color: 'var(--color-error)',
                        width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        cursor: 'pointer', flexShrink: 0
                      }}
                      title="Remove attachment"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Conditional Section: Admin & Dept Manager Dispatch Override */}
          {(isSuperAdmin || isDeptManager) && (
            <section className="req-composer-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                <span className="req-step-badge">{adminStepNum}</span>
                <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 700, color: 'var(--color-text)' }}>
                  {t('issues.dispatchSectionTitle', 'Department Assignment & Estimate')}
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  label={t('issues.assignedDeptOverride', 'Manual Department Override')}
                  id="AssignedDepartmentID"
                  icon={Building2}
                  error={formErrors.AssignedDepartmentID}
                >
                  <SelectDropdown
                    id="AssignedDepartmentID"
                    value={form.AssignedDepartmentID}
                    onChange={(val) => {
                      handleInputChange('AssignedDepartmentID', val);
                      setForm(prev => ({ ...prev, manualDepartmentOverride: Boolean(val) }));
                    }}
                    options={departmentOptions}
                    placeholder={t('issues.chooseDept', 'Default category auto-routing')}
                    clearable
                    clearLabel={t('issues.chooseDept', 'Default category auto-routing')}
                  />
                </FormField>

                <FormField
                  label={t('issues.estimatedCost', 'Estimated Cost (ETB)')}
                  id="EstimatedCost"
                  icon={Sparkles}
                  error={formErrors.EstimatedCost}
                >
                  <input
                    id="EstimatedCost"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.EstimatedCost}
                    onChange={(e) => handleInputChange('EstimatedCost', e.target.value)}
                    placeholder="0.00"
                    className="enterprise-input"
                  />
                </FormField>
              </div>
            </section>
          )}

          {/* Mobile / Bottom Submit Action Strip */}
          <div className="req-composer-card lg:hidden" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => navigate('/issues/my-requests')}
              className="btn btn-secondary touch-target-sm"
              disabled={submitting}
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="submit"
              className="btn btn-primary touch-target-sm"
              disabled={submitting}
              style={{ flex: 1, justifyContent: 'center', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <Send size={16} />
              {submitting ? t('issues.submitting', 'Submitting Request...') : t('issues.submitBtn', 'Submit Service Request')}
            </button>
          </div>
        </div>

        {/* ══ RIGHT COLUMN: Sticky Factual Ticket Summary & Routing ═════════════ */}
        <aside className="req-telemetry-sticky">
          {/* Requester Card */}
          <div className="req-telemetry-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
              <div style={{
                width: '44px', height: '44px', borderRadius: '12px',
                background: 'var(--accent-gradient)', color: '#ffffff',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontFamily: "'Outfit', sans-serif", fontWeight: 700, fontSize: '1rem',
                flexShrink: 0
              }}>
                {requesterInitials}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>
                  {t('issues.requester', 'Requester')}
                </div>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {requesterFullName}
                </div>
              </div>
            </div>

            <div style={{
              padding: '12px 13px', borderRadius: '11px',
              background: 'var(--color-elevated)', border: '1px solid var(--color-border-subtle)',
              display: 'flex', flexDirection: 'column', gap: '7px', fontSize: '0.84rem', color: 'var(--color-text-secondary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Briefcase size={14} color="var(--color-primary)" />
                <span style={{ fontWeight: 600 }}>
                  {isTenantRep ? (tenantNameDisplay || businessParkName) : (deptNameDisplay || businessParkName)}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Mail size={14} color="var(--color-text-muted)" />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.Email || user?.email || 'N/A'}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Phone size={14} color="var(--color-text-muted)" />
                <span>{user?.PhoneNumber || user?.phoneNumber || '+251-11-667-0000'}</span>
              </div>
            </div>
          </div>

          {/* Factual Request Summary & Routing */}
          <div className="req-telemetry-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--color-text)' }}>
              {t('issues.requestSummary', 'Request Summary')}
            </h4>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '11px', fontSize: '0.875rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>{t('issues.requestType', 'Type')}</span>
                <span style={{ fontWeight: 600, color: 'var(--color-text)' }}>{activeTypeObj.label}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>{t('issues.category', 'Category')}</span>
                <span style={{ fontWeight: 600, color: activeCategoryObj ? 'var(--color-text)' : 'var(--color-text-muted)', textAlign: 'right' }}>
                  {activeCategoryObj ? activeCategoryObj.CategoryName : '—'}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>{t('issues.assignedDept', 'Routed Department')}</span>
                <span style={{ fontWeight: 700, color: routedDepartment ? 'var(--color-primary)' : 'var(--color-text-muted)', textAlign: 'right' }}>
                  {routedDepartment ? routedDepartment.DepartmentName : t('issues.centralDispatch', 'Central Dispatch')}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>{t('issues.priority', 'Priority')}</span>
                <span style={{ fontWeight: 700, color: activePriorityObj.color }}>
                  {t(activePriorityObj.labelKey, activePriorityObj.fallbackLabel)} ({effectiveSlaHours}h SLA)
                </span>
              </div>

              {selectedService && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>{t('issues.service', 'Service')}</span>
                  <span style={{ fontWeight: 600, color: 'var(--color-text)', textAlign: 'right' }}>{selectedService.ServiceName}</span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>{t('issues.attachments', 'Attachments')}</span>
                <span style={{ fontWeight: 600, color: 'var(--color-text)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <Paperclip size={13} /> {attachedFiles.length}
                </span>
              </div>
            </div>

            <div style={{ height: '1px', background: 'var(--color-border-subtle)' }} />

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                type="submit"
                disabled={submitting}
                className="btn btn-primary"
                style={{
                  width: '100%', padding: '12px 20px', fontSize: '0.9375rem', fontWeight: 700,
                  borderRadius: '12px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                }}
              >
                <Send size={16} />
                {submitting ? t('issues.submitting', 'Submitting Request...') : t('issues.submitBtn', 'Submit Service Request')}
              </button>

              <button
                type="button"
                onClick={() => navigate('/issues/my-requests')}
                disabled={submitting}
                className="btn btn-secondary"
                style={{ width: '100%', justifyContent: 'center', borderRadius: '12px' }}
              >
                {t('common.cancel', 'Cancel')}
              </button>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}
