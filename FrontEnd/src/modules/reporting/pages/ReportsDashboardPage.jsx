import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  BarChart3, Activity, ListChecks, Users, Clock, Building2,
  Network, CheckSquare, Shield, BookOpen, Bookmark, Calendar,
  Download, RefreshCw, AlertTriangle, CheckCircle2, AlertCircle
} from 'lucide-react';
import { useTranslation } from '../../../i18n';
import { usePermissionContext } from '../../role-permission-management/contexts/PermissionContext';
import AccessDeniedPage from '../../role-permission-management/components/AccessDeniedPage';
import reportingApi from '../api/reportingApi';
import { tenantApi } from '../../tenant/api/tenantApi';
import { orgApi } from '../../organization/api/orgApi';
import { serviceCatalogApi } from '../../service-catalog/api/serviceCatalogApi';
import ReportingFilterBar from '../components/ReportingFilterBar';
import ExportDropdown from '../components/ExportDropdown';
import SavedReportModal from '../components/SavedReportModal';
import ScheduleReportModal from '../components/ScheduleReportModal';

// Tab Views
import ExecutiveTab from '../components/tabs/ExecutiveTab';
import RequestsTab from '../components/tabs/RequestsTab';
import WorkloadTab from '../components/tabs/WorkloadTab';
import SlaTab from '../components/tabs/SlaTab';
import TenantsTab from '../components/tabs/TenantsTab';
import DepartmentsTab from '../components/tabs/DepartmentsTab';
import ApprovalsTab from '../components/tabs/ApprovalsTab';
import AuditTab from '../components/tabs/AuditTab';
import SavedReportsTab from '../components/tabs/SavedReportsTab';
import SchedulesTab from '../components/tabs/SchedulesTab';

export default function ReportsDashboardPage({ defaultTab = 'executive' }) {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isParkAdmin, isCompanyAdmin, hasAnyPermission, loading: permLoading } = usePermissionContext();

  const userType = (user?.userTypeCode || user?.UserTypeCode || '').toUpperCase();
  const hasTenant = Boolean(user?.tenantId || user?.TenantID);
  const hasDept = Boolean(user?.departmentId || user?.DepartmentID);
  const isDeptManager = !isParkAdmin && !hasTenant && (
    ['DEPARTMENT_MANAGER', 'MANAGER', 'DISPATCHER', 'FACILITY_MANAGER'].includes(userType) || hasDept
  );
  const isTenantRepUser = !isParkAdmin && (isCompanyAdmin || hasTenant);
  const isTechnicianUser = !isParkAdmin && !isTenantRepUser && !isDeptManager && ['TECHNICIAN', 'PARK_TECHNICIAN'].includes(userType);
  const isEmployeeUser = !isParkAdmin && !isTenantRepUser && !isDeptManager && !isTechnicianUser;

  const canFilterTenants = isParkAdmin || isDeptManager;
  const canFilterDepartments = !isDeptManager;

  const TAB_REPORT_TYPE_MAP = {
    executive: 'EXECUTIVE_SUMMARY',
    requests: 'REQUEST_ANALYTICS',
    workload: 'WORKLOAD_ANALYTICS',
    sla: 'SLA_ANALYTICS',
    tenants: 'TENANT_ANALYTICS',
    departments: 'DEPARTMENT_ANALYTICS',
    approvals: 'APPROVAL_ANALYTICS',
    audit: 'AUDIT_ANALYTICS'
  };

  const tabs = [
    { id: 'executive', label: t('reporting.tabs.executive', isTenantRepUser ? 'Company Overview' : 'Executive BI'), icon: BarChart3 },
    { id: 'requests', label: t('reporting.tabs.requests', 'Requests Analytics'), icon: ListChecks },
    ...((isParkAdmin || isDeptManager || isTechnicianUser)
      ? [{ id: 'workload', label: t('reporting.tabs.workload', 'Workload Balance'), icon: Users }]
      : []),
    { id: 'sla', label: t('reporting.tabs.sla', 'SLA Performance'), icon: Clock },
    ...(canFilterTenants ? [{ id: 'tenants', label: t('reporting.tabs.tenants', 'Tenant Benchmarks'), icon: Building2 }] : []),
    ...(!isEmployeeUser ? [{ id: 'departments', label: t('reporting.tabs.departments', 'Departments'), icon: Network }] : []),
    ...((isParkAdmin || isDeptManager || hasAnyPermission(['Issue.Approve', 'Approval.Decide'])) && !isTenantRepUser
      ? [{ id: 'approvals', label: t('reporting.tabs.approvals', 'Approvals'), icon: CheckSquare }]
      : []),
    ...((isParkAdmin || (hasAnyPermission(['Audit.Read', 'Audit.Export']) && !isTenantRepUser && !isEmployeeUser && !isTechnicianUser))
      ? [{ id: 'audit', label: t('reporting.tabs.audit', 'Audit Telemetry'), icon: Shield }]
      : []),
    ...(!isEmployeeUser ? [
      { id: 'saved', label: t('reporting.tabs.saved', 'Saved Reports'), icon: Bookmark },
      { id: 'schedules', label: t('reporting.tabs.schedules', 'Schedules'), icon: Calendar }
    ] : [])
  ];

  const requestedTab = searchParams.get('tab') || defaultTab;
  const currentTab = tabs.some(tab => tab.id === requestedTab) ? requestedTab : 'executive';

  // Filter State
  const [filters, setFilters] = useState({
    dateRange: 'ALL',
    startDate: '',
    endDate: '',
    tenantId: '',
    departmentId: '',
    categoryId: '',
    serviceCategoryId: '',
    priority: '',
    status: '',
    search: ''
  });

  // Pagination & Sorting State for Requests Tab
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortBy, setSortBy] = useState('CreatedDate');
  const [sortOrder, setSortOrder] = useState('DESC');

  // Data States
  const [tabData, setTabData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savedReports, setSavedReports] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [executions, setExecutions] = useState([]);

  // Toast Notification State
  const [toastMessage, setToastMessage] = useState(null);
  const showToast = useCallback((message, type = 'success') => {
    setToastMessage({ message, type });
    setTimeout(() => {
      setToastMessage(prev => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  // Modals
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);

  // Lookups (Integrated from Tenant, Org & Service Catalog modules)
  const [tenants, setTenants] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);

  // Set active tab
  const handleTabChange = (tabId) => {
    setSearchParams({ tab: tabId });
  };

  // Load Tenants, Departments & Categories from cross-module APIs according to role access
  useEffect(() => {
    if (permLoading || isTenantRepUser) return;
    async function loadLookups() {
      try {
        const [tenantRes, deptRes, catRes] = await Promise.all([
          canFilterTenants
            ? tenantApi.getTenants({ limit: 100 }).catch(() => reportingApi.getTenantPerformance({ limit: 100 }).catch(() => ({ data: { data: [] } })))
            : Promise.resolve({ data: { data: [] } }),
          canFilterDepartments
            ? orgApi.getDepartments({ limit: 100 }).catch(() => reportingApi.getDepartmentPerformance({}).catch(() => ({ data: { data: [] } })))
            : Promise.resolve({ data: { data: [] } }),
          serviceCatalogApi.getCategories({ limit: 100 }).catch(() => ({ data: { data: [] } }))
        ]);

        const rawTenants = tenantRes.data?.data?.tenants || tenantRes.data?.data || tenantRes.data || [];
        const rawDepts = deptRes.data?.data?.departments || deptRes.data?.data || deptRes.data || [];
        const rawCats = catRes.data?.data?.categories || catRes.data?.data || catRes.data || [];

        setTenants(Array.isArray(rawTenants) ? rawTenants : []);
        setDepartments(Array.isArray(rawDepts) ? rawDepts : []);
        setCategories(Array.isArray(rawCats) ? rawCats : []);
      } catch (err) {
        console.error('Error loading filter lookups:', err);
      }
    }
    loadLookups();
  }, [canFilterTenants, canFilterDepartments, isTenantRepUser, permLoading]);

  // Fetch Active Tab Data
  const fetchData = useCallback(async () => {
    if (permLoading) return;
    if (isTenantRepUser) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setTabData(null);
      const cleanFilterParams = Object.fromEntries(
        Object.entries(filters).filter(([, v]) => v !== '' && v !== undefined && v !== null)
      );
      const queryParams = {
        ...cleanFilterParams,
        page,
        limit: pageSize,
        sortBy,
        sortOrder
      };

      let res;
      switch (currentTab) {
        case 'executive':
          res = await reportingApi.getExecutiveOverview(queryParams);
          break;
        case 'requests':
          res = await reportingApi.getRequestAnalytics(queryParams);
          break;
        case 'workload':
          res = await reportingApi.getAssignmentAnalytics(queryParams);
          break;
        case 'sla':
          res = await reportingApi.getSLAAnalytics(queryParams);
          break;
        case 'tenants':
          res = await reportingApi.getTenantPerformance(queryParams);
          break;
        case 'departments':
          res = await reportingApi.getDepartmentPerformance(queryParams);
          break;
        case 'approvals':
          res = await reportingApi.getApprovalAnalytics(queryParams);
          break;
        case 'audit':
          res = await reportingApi.getAuditAnalytics(queryParams);
          break;
        case 'saved': {
          const [savedRes] = await Promise.all([reportingApi.getSavedReports()]);
          setSavedReports(savedRes.data?.data || []);
          break;
        }
        case 'schedules': {
          const [schedRes, execRes] = await Promise.all([
            reportingApi.getReportSchedules(),
            reportingApi.getExecutionHistory()
          ]);
          setSchedules(schedRes.data?.data || []);
          setExecutions(execRes.data?.data || []);
          break;
        }
        default:
          res = await reportingApi.getExecutiveOverview(queryParams);
      }

      if (res?.data?.data) {
        setTabData(res.data.data);
      }
    } catch (err) {
      console.error(`Failed to fetch report data for tab [${currentTab}]:`, err);
      setTabData(null);
      showToast(err?.response?.data?.message || t('reporting.fetchError', 'Unable to load analytics for this view.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [currentTab, filters, page, pageSize, sortBy, sortOrder, showToast, t, isTenantRepUser, permLoading]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleFiltersChange = (nextFilters) => {
    setFilters(nextFilters);
    setPage(1);
  };

  // Run Saved Report preset
  const handleRunSavedReport = (savedReport) => {
    let cfg = {};
    try {
      cfg = typeof savedReport.ConfigJson === 'string' ? JSON.parse(savedReport.ConfigJson) : savedReport.ConfigJson || {};
    } catch (e) { cfg = {}; }

    setFilters(prev => ({ ...prev, ...cfg }));
    setPage(1);
    const reportToTab = {
      EXECUTIVE_SUMMARY: 'executive',
      REQUEST_ANALYTICS: 'requests',
      WORKLOAD_ANALYTICS: 'workload',
      SLA_ANALYTICS: 'sla',
      TENANT_ANALYTICS: 'tenants',
      DEPARTMENT_ANALYTICS: 'departments',
      APPROVAL_ANALYTICS: 'approvals',
      AUDIT_ANALYTICS: 'audit'
    };
    const nextTab = reportToTab[savedReport.ReportTypeCode] || 'executive';
    handleTabChange(tabs.some(tb => tb.id === nextTab) ? nextTab : 'executive');
  };

  if (permLoading) {
    return (
      <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
        {t('common.loading', 'Loading reporting intelligence...')}
      </div>
    );
  }

  if (isTenantRepUser) {
    return (
      <AccessDeniedPage
        requiredPermission="Reports & BI Analytics"
        onBack={() => navigate('/dashboard')}
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Header Banner */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '16px',
        marginBottom: '4px'
      }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.3rem, 3.5vw, 1.8rem)', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '12px' }}>
            {t('reporting.title', 'Analysis & Reporting Intelligence')}
          </h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            {t('reporting.subtitle', 'Multi-tenant executive performance dashboards, operational SLA telemetry, and cross-module reporting')}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 14px',
            borderRadius: '20px',
            background: 'rgba(59, 130, 246, 0.15)',
            border: '1px solid rgba(59, 130, 246, 0.3)',
            color: '#3b82f6',
            fontSize: '0.78rem',
            fontWeight: 700
          }}>
            <Activity size={14} /> {t('reporting.liveTelemetry', 'Live Telemetry')}
          </span>

          {currentTab !== 'saved' && currentTab !== 'schedules' && (
            <ExportDropdown
              reportType={TAB_REPORT_TYPE_MAP[currentTab] || 'EXECUTIVE_SUMMARY'}
              filters={filters}
              buttonLabel={t('reporting.exportActiveView', 'Export Active View')}
              showToast={showToast}
            />
          )}
        </div>
      </div>

      {/* Floating Modern Toast Notification Banner */}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          top: '24px',
          right: '24px',
          zIndex: 10000,
          background: toastMessage.type === 'error'
            ? 'linear-gradient(135deg, rgba(239, 68, 68, 0.95), rgba(185, 28, 28, 0.95))'
            : toastMessage.type === 'warning'
            ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.95), rgba(180, 83, 9, 0.95))'
            : 'linear-gradient(135deg, rgba(16, 185, 129, 0.95), rgba(5, 150, 105, 0.95))',
          color: '#ffffff',
          padding: '12px 20px',
          borderRadius: '14px',
          boxShadow: '0 12px 32px rgba(0, 0, 0, 0.25)',
          fontWeight: 700,
          fontSize: '0.88rem',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          backdropFilter: 'blur(12px)',
          animation: 'slideDown 0.3s ease-out',
          border: '1px solid rgba(255, 255, 255, 0.2)'
        }}>
          {toastMessage.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{toastMessage.message}</span>
        </div>
      )}

      {/* Unified Filter Bar (Hidden on Saved & Schedules tabs) */}
      {currentTab !== 'saved' && currentTab !== 'schedules' && (
        <ReportingFilterBar
          filters={filters}
          onChange={handleFiltersChange}
          onApply={fetchData}
          onReset={() => {
            setFilters({
              dateRange: 'ALL',
              startDate: '',
              endDate: '',
              tenantId: '',
              departmentId: '',
              categoryId: '',
              serviceCategoryId: '',
              priority: '',
              status: '',
              search: ''
            });
            setPage(1);
          }}
          onSavePreset={() => setShowSavedModal(true)}
          loading={loading}
          isParkAdmin={isParkAdmin}
          canFilterTenants={canFilterTenants}
          canFilterDepartments={canFilterDepartments}
          tenants={tenants}
          departments={departments}
          categories={categories}
        />
      )}

      {/* Tab Navigation Pill Bar */}
      <div className="glass-panel" style={{
        padding: '6px',
        borderRadius: '14px',
        display: 'flex',
        overflowX: 'auto',
        gap: '6px',
        WebkitOverflowScrolling: 'touch',
        border: '1px solid var(--glass-border, rgba(148, 163, 184, 0.2))'
      }}>
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = currentTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                borderRadius: '10px',
                fontSize: '0.82rem',
                fontWeight: 700,
                border: 'none',
                background: isActive ? 'var(--accent-primary, #3b82f6)' : 'transparent',
                color: isActive ? '#ffffff' : 'var(--text-muted)',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                whiteSpace: 'nowrap'
              }}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content Display */}
      <div>
        {currentTab === 'executive' && (
          <ExecutiveTab data={tabData} loading={loading} />
        )}

        {currentTab === 'requests' && (
          <RequestsTab
            data={tabData}
            loading={loading}
            filters={filters}
            page={page}
            pageSize={pageSize}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            onSortChange={(col, ord) => { setSortBy(col); setSortOrder(ord); }}
          />
        )}

        {currentTab === 'workload' && (
          <WorkloadTab data={tabData} loading={loading} filters={filters} />
        )}

        {currentTab === 'sla' && (
          <SlaTab data={tabData} loading={loading} filters={filters} />
        )}

        {currentTab === 'tenants' && (
          <TenantsTab data={tabData} loading={loading} filters={filters} />
        )}

        {currentTab === 'departments' && (
          <DepartmentsTab data={tabData} loading={loading} filters={filters} />
        )}

        {currentTab === 'approvals' && (
          <ApprovalsTab data={tabData} loading={loading} filters={filters} />
        )}

        {currentTab === 'audit' && (
          <AuditTab data={tabData} loading={loading} filters={filters} />
        )}

        {currentTab === 'saved' && (
          <SavedReportsTab
            savedReports={savedReports}
            loading={loading}
            onRunReport={handleRunSavedReport}
            onOpenCreateModal={() => setShowSavedModal(true)}
            onRefresh={fetchData}
            showToast={showToast}
          />
        )}

        {currentTab === 'schedules' && (
          <SchedulesTab
            schedules={schedules}
            executions={executions}
            loading={loading}
            onOpenCreateModal={() => setShowScheduleModal(true)}
            onRefresh={fetchData}
            showToast={showToast}
          />
        )}
      </div>

      {/* Modals */}
      <SavedReportModal
        isOpen={showSavedModal}
        onClose={() => setShowSavedModal(false)}
        activeFilters={filters}
        reportType={TAB_REPORT_TYPE_MAP[currentTab] || 'EXECUTIVE_SUMMARY'}
        onSuccess={() => {
          if (currentTab === 'saved') fetchData();
        }}
      />

      <ScheduleReportModal
        isOpen={showScheduleModal}
        onClose={() => setShowScheduleModal(false)}
        savedReports={savedReports}
        onSuccess={() => {
          if (currentTab === 'schedules') fetchData();
        }}
      />
    </div>
  );
}
