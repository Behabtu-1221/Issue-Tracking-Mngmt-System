import React from 'react';
import { CheckSquare, Clock, CheckCircle2, XCircle, RotateCcw, Zap } from 'lucide-react';
import { useTranslation } from '../../../../i18n';
import KPICard from '../KPICard';
import ReportDataTable from '../ReportDataTable';

export default function ApprovalsTab({ data, loading, filters }) {
  const { t } = useTranslation();
  const kpis = data?.kpis || {};
  const stageBreakdown = data?.stageBreakdown || [];

  const stageColumns = [
    {
      key: 'StageNumber',
      label: t('reporting.approvals.stageLevel', 'Approval Stage Level'),
      sortable: true,
      render: (val) => <span style={{ fontWeight: 700 }}>{t('reporting.approvals.stage', { stage: val }, `Stage ${val}`)}</span>
    },
    { key: 'TotalStages', label: t('reporting.approvals.totalInvocations', 'Total Invocations'), sortable: true },
    {
      key: 'PendingStages',
      label: t('reporting.approvals.pendingQueue', 'Pending In Queue'),
      sortable: true,
      render: (val) => (
        <span style={{ padding: '2px 8px', borderRadius: '10px', fontSize: '0.75rem', fontWeight: 800, background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
          {val || 0}
        </span>
      )
    },
    {
      key: 'ApprovedStages',
      label: t('reporting.approvals.approvedDecisions', 'Approved Decisions'),
      sortable: true,
      render: (val) => <span style={{ color: '#10b981', fontWeight: 700 }}>{val || 0}</span>
    },
    {
      key: 'RejectedStages',
      label: t('reporting.approvals.rejectedDecisions', 'Rejected Decisions'),
      sortable: true,
      render: (val) => <span style={{ color: '#ef4444', fontWeight: 700 }}>{val || 0}</span>
    }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
        <KPICard
          title={t('reporting.approvals.totalGovernance', 'Total Governance Requests')}
          value={loading ? '...' : kpis.totalApprovals || 0}
          subtext={t('reporting.approvals.workflowAuthorizations', 'Workflow authorizations')}
          icon={CheckSquare}
          iconBg="rgba(59, 130, 246, 0.15)"
          iconColor="#3b82f6"
          accentColor="#3b82f6"
        />

        <KPICard
          title={t('reporting.approvals.pendingQueueCard', 'Pending Approval Queue')}
          value={loading ? '...' : kpis.pendingApprovals || 0}
          subtext={t('reporting.approvals.awaitingSignoff', 'Awaiting manager sign-off')}
          icon={Clock}
          iconBg="rgba(245, 158, 11, 0.15)"
          iconColor="#f59e0b"
          accentColor="#f59e0b"
          badge={kpis.pendingApprovals > 0 ? { label: t('reporting.filters.active', 'Active'), bg: 'rgba(245, 158, 11, 0.2)', color: '#f59e0b' } : null}
        />

        <KPICard
          title={t('reporting.approvals.approvedDecisions', 'Approved Decisions')}
          value={loading ? '...' : kpis.approvedCount || 0}
          subtext="Authorized requests"
          icon={CheckCircle2}
          iconBg="rgba(16, 185, 129, 0.15)"
          iconColor="#10b981"
          accentColor="#10b981"
        />

        <KPICard
          title={t('reporting.approvals.rejectedDecisions', 'Rejected / Returned')}
          value={loading ? '...' : (kpis.rejectedCount || 0) + (kpis.returnedCount || 0)}
          subtext={`${kpis.rejectedCount || 0} rejected, ${kpis.returnedCount || 0} returned`}
          icon={XCircle}
          iconBg="rgba(239, 68, 68, 0.15)"
          iconColor="#ef4444"
          accentColor="#ef4444"
        />

        <KPICard
          title={t('reporting.approvals.approvalVelocity', 'Decision Velocity')}
          value={loading ? '...' : `${kpis.avgTurnaroundHours || 0} hrs`}
          subtext="Avg time to decision"
          icon={Zap}
          iconBg="rgba(168, 85, 247, 0.15)"
          iconColor="#a855f7"
          accentColor="#a855f7"
        />
      </div>

      {/* Stage Breakdown Matrix */}
      <ReportDataTable
        title={t('reporting.approvals.breakdownTitle', 'Multi-Stage Governance Workflow Bottlenecks')}
        columns={stageColumns}
        data={stageBreakdown}
        reportType="APPROVAL_ANALYTICS"
        filters={filters}
        loading={loading}
      />
    </div>
  );
}
