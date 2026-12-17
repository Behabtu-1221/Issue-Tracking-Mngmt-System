import React from 'react';
import { Network, Users, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import { useTranslation } from '../../../../i18n';
import ReportDataTable from '../ReportDataTable';

export default function DepartmentsTab({ data, loading, filters }) {
  const { t } = useTranslation();
  const departments = Array.isArray(data) ? data : [];

  const columns = [
    {
      key: 'DepartmentName',
      label: t('reporting.departments.department', 'Department'),
      sortable: true,
      render: (val, row) => (
        <div>
          <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{val}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Code: {row.DepartmentCode}</div>
        </div>
      )
    },
    { key: 'OrganizationUnitName', label: t('reporting.departments.orgUnit', 'Org Unit / Division'), sortable: true },
    { key: 'TotalAssignedRequests', label: t('reporting.departments.totalVolume', 'Total Volume'), sortable: true },
    {
      key: 'ActiveWorkload',
      label: t('reporting.departments.activeOpen', 'Active Open'),
      sortable: true,
      render: (val) => (
        <span style={{ padding: '2px 8px', borderRadius: '10px', fontSize: '0.75rem', fontWeight: 800, background: val > 5 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(14, 165, 233, 0.15)', color: val > 5 ? '#ef4444' : '#0ea5e9' }}>
          {val || 0} active
        </span>
      )
    },
    {
      key: 'ResolvedRequests',
      label: t('reporting.departments.resolved', 'Resolved'),
      sortable: true,
      render: (val) => <span style={{ color: '#10b981', fontWeight: 700 }}>{val || 0}</span>
    },
    {
      key: 'CompletionRatePct',
      label: t('reporting.departments.completionRate', 'Completion Rate'),
      sortable: true,
      render: (val) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ width: '60px', height: '6px', borderRadius: '4px', background: 'rgba(148, 163, 184, 0.15)', overflow: 'hidden' }}>
            <div style={{ width: `${Math.min(val || 0, 100)}%`, height: '100%', background: '#10b981' }} />
          </div>
          <span style={{ fontWeight: 700, fontSize: '0.78rem' }}>{val || 0}%</span>
        </div>
      )
    },
    {
      key: 'AvgResolutionHours',
      label: t('reporting.departments.avgTurnaround', 'Avg Turnaround'),
      sortable: true,
      render: (val) => `${val || 0} hrs`
    },
    {
      key: 'SLABreaches',
      label: t('reporting.departments.slaBreaches', 'SLA Breaches'),
      sortable: true,
      render: (val) => (
        <span style={{ fontWeight: 700, color: val > 0 ? '#ef4444' : 'var(--text-muted)' }}>
          {val || 0}
        </span>
      )
    },
    { key: 'TotalTeamsCount', label: t('reporting.workload.totalMembers', 'Teams Count'), sortable: true }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <ReportDataTable
        title={t('reporting.tabs.departments', 'Department Operational Efficiency & Capacity')}
        columns={columns}
        data={departments}
        reportType="DEPARTMENT_ANALYTICS"
        filters={filters}
        loading={loading}
      />
    </div>
  );
}
