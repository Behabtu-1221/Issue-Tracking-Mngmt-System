import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2, FileText, Layers, LifeBuoy, CheckCircle2, Clock,
  AlertCircle, Plus, RefreshCw, Search, ArrowRight, ArrowUpRight,
  MapPin, Users, ShieldCheck, Megaphone, Bell, TrendingUp, BookOpen,
  Eye, Calendar, Activity
} from 'lucide-react';
import { usePermissionContext } from '../../role-permission-management/contexts/PermissionContext';
import { useTranslation } from '../../../i18n';
import tenantApi from '../api/tenantApi';
import issueManagementApi from '../../issue-management/api/issueManagementApi';
import communicationApi from '../../communication/api/communicationApi';
import notificationApi from '../../notification/api/notificationApi';
import { IssueDetailView } from '../../issue-management/components/IssueDetailView';

export default function TenantRepresentativeDashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = usePermissionContext();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [tenantProfile, setTenantProfile] = useState(null);
  const [tenantMetrics, setTenantMetrics] = useState(null);
  const [leases, setLeases] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [issues, setIssues] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [reminders, setReminders] = useState([]);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIssue, setSelectedIssue] = useState(null);

  const repName = user?.FirstName
    ? `${user.FirstName} ${user.LastName || ''}`.trim()
    : (user?.name || user?.Username || 'Representative');
  const sessionTenantId = user?.TenantID || user?.tenantId || null;
  const currentUserId = user?.UserID || user?.userId || user?.id;

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return t('dashboard.goodMorning', 'Good morning');
    if (hour < 17) return t('dashboard.goodAfternoon', 'Good afternoon');
    return t('dashboard.goodEvening', 'Good evening');
  };

  const loadDashboardData = async (isManual = false) => {
    try {
      if (isManual) setRefreshing(true);
      else setLoading(true);

      const [
        tenantsRes,
        metricsRes,
        leasesRes,
        allocRes,
        contactsRes,
        issuesRes,
        annRes,
        remRes
      ] = await Promise.allSettled([
        tenantApi.getTenants({ limit: 5 }),
        tenantApi.getTenantMetrics(),
        tenantApi.getLeases({ limit: 20 }),
        tenantApi.getAllocations({ limit: 20 }),
        tenantApi.getContacts({ limit: 20 }),
        issueManagementApi.getIssues({
          ...(sessionTenantId ? { tenantId: sessionTenantId } : {}),
          limit: 100
        }),
        communicationApi.getAnnouncements(),
        notificationApi.getReminders()
      ]);

      if (tenantsRes.status === 'fulfilled') {
        const list = tenantsRes.value.data?.data?.tenants || tenantsRes.value.data?.data || [];
        const arr = Array.isArray(list) ? list : [list];
        const matched = sessionTenantId
          ? (arr.find(item => Number(item?.TenantID) === Number(sessionTenantId)) || arr[0])
          : arr[0];
        setTenantProfile(matched || null);
      }

      if (metricsRes.status === 'fulfilled') {
        setTenantMetrics(metricsRes.value.data?.data || null);
      }

      if (leasesRes.status === 'fulfilled') {
        const l = leasesRes.value.data?.data?.leases || leasesRes.value.data?.data || [];
        setLeases(Array.isArray(l) ? l : []);
      }

      if (allocRes.status === 'fulfilled') {
        const a = allocRes.value.data?.data?.allocations || allocRes.value.data?.data || [];
        setAllocations(Array.isArray(a) ? a : []);
      }

      if (contactsRes.status === 'fulfilled') {
        const c = contactsRes.value.data?.data?.contacts || contactsRes.value.data?.data || [];
        setContacts(Array.isArray(c) ? c : []);
      }

      if (issuesRes.status === 'fulfilled') {
        const iss = issuesRes.value.data?.data?.issues || issuesRes.value.data?.data || [];
        setIssues(Array.isArray(iss) ? iss : []);
      }

      if (annRes.status === 'fulfilled') {
        const ann = annRes.value.data?.data?.announcements || annRes.value.data?.data || [];
        setAnnouncements(Array.isArray(ann) ? ann.slice(0, 3) : []);
      }

      if (remRes.status === 'fulfilled') {
        const rem = remRes.value.data?.data || [];
        const own = Array.isArray(rem)
          ? rem.filter(r => !currentUserId || !r.CreatedBy || Number(r.CreatedBy) === Number(currentUserId))
          : [];
        setReminders(own.slice(0, 4));
      }
    } catch (err) {
      console.error('Failed to load tenant representative dashboard:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDashboardData(false);
  }, [sessionTenantId, currentUserId]);

  // Derived Tenant-Scoped Metrics
  const totalRequests = issues.length;
  const openRequests = useMemo(() =>
    issues.filter(i => ['NEW', 'PENDING', 'PENDING_APPROVAL', 'APPROVED', 'ASSIGNED', 'IN_PROGRESS', 'PAUSED'].includes((i.StatusCode || '').toUpperCase())),
    [issues]
  );
  const inProgressRequests = useMemo(() =>
    issues.filter(i => ['ASSIGNED', 'IN_PROGRESS', 'APPROVED'].includes((i.StatusCode || '').toUpperCase())),
    [issues]
  );
  const awaitingConfirmation = useMemo(() =>
    issues.filter(i => (i.StatusCode || '').toUpperCase() === 'RESOLVED'),
    [issues]
  );
  const closedRequests = useMemo(() =>
    issues.filter(i => ['RESOLVED', 'CLOSED'].includes((i.StatusCode || '').toUpperCase())),
    [issues]
  );

  const resolutionRatePct = totalRequests > 0 ? Math.round((closedRequests.length / totalRequests) * 100) : 0;
  const slaCompliancePct = useMemo(() => {
    const withTarget = issues.filter(i => i.TargetResolutionDateTime);
    if (withTarget.length === 0) return 100;
    const now = Date.now();
    const breached = withTarget.filter(i => {
      const target = new Date(i.TargetResolutionDateTime).getTime();
      const resolvedAt = i.ActualResolutionDateTime || i.ClosedDateTime;
      if (resolvedAt) return new Date(resolvedAt).getTime() > target;
      return !['RESOLVED', 'CLOSED', 'CANCELLED'].includes((i.StatusCode || '').toUpperCase()) && now > target;
    }).length;
    return Math.round(((withTarget.length - breached) / withTarget.length) * 100);
  }, [issues]);

  const avgResolutionHours = useMemo(() => {
    const durations = issues
      .map(i => {
        const end = i.ActualResolutionDateTime || i.ClosedDateTime;
        if (!i.CreatedDate || !end) return null;
        const hrs = (new Date(end).getTime() - new Date(i.CreatedDate).getTime()) / (1000 * 60 * 60);
        return hrs >= 0 ? hrs : null;
      })
      .filter(v => v !== null);
    if (durations.length === 0) return null;
    const sum = durations.reduce((a, b) => a + b, 0);
    return (sum / durations.length).toFixed(1);
  }, [issues]);

  const activeLeasesList = leases.filter(l => (l.Status || '').toUpperCase() === 'ACTIVE');
  const activeAllocationsList = allocations.filter(a => (a.Status || '').toUpperCase() === 'ACTIVE');
  const activeLeaseCount = tenantMetrics?.leases?.activeLeases ?? activeLeasesList.length;
  const activeSpaceCount = tenantMetrics?.allocations?.activeAllocations ?? activeAllocationsList.length;

  const filteredIssues = useMemo(() => {
    return issues.filter(item => {
      const st = (item.StatusCode || '').toUpperCase();
      if (statusFilter === 'OPEN' && !['NEW', 'PENDING', 'PENDING_APPROVAL', 'APPROVED', 'ASSIGNED', 'IN_PROGRESS', 'PAUSED'].includes(st)) return false;
      if (statusFilter === 'IN_PROGRESS' && !['ASSIGNED', 'IN_PROGRESS'].includes(st)) return false;
      if (statusFilter === 'CONFIRM' && st !== 'RESOLVED') return false;
      if (statusFilter === 'RESOLVED' && !['RESOLVED', 'CLOSED'].includes(st)) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          (item.Title || '').toLowerCase().includes(q) ||
          (item.RequestNumber || '').toLowerCase().includes(q) ||
          (item.ServiceName || '').toLowerCase().includes(q) ||
          (item.RequesterName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [issues, statusFilter, searchQuery]);

  const getStatusStyle = (statusCode = '') => {
    const st = statusCode.toUpperCase();
    if (st === 'CLOSED' || st === 'RESOLVED') {
      return { bg: 'var(--color-success-bg)', color: 'var(--color-success)', border: 'var(--color-success-border)' };
    }
    if (st === 'IN_PROGRESS' || st === 'ASSIGNED') {
      return { bg: 'var(--color-primary-subtle)', color: 'var(--color-primary)', border: 'var(--color-primary-border)' };
    }
    if (st === 'CANCELLED' || st === 'REJECTED') {
      return { bg: 'var(--color-error-bg)', color: 'var(--color-error)', border: 'var(--color-error-border)' };
    }
    return { bg: 'var(--color-warning-bg)', color: 'var(--color-warning)', border: 'var(--color-warning-border)' };
  };

  const getPriorityStyle = (priorityCode = '') => {
    const p = priorityCode.toUpperCase();
    if (p === 'CRITICAL') return { bg: 'var(--color-error-bg)', color: 'var(--color-error)', border: 'var(--color-error-border)' };
    if (p === 'HIGH') return { bg: 'var(--color-warning-bg)', color: 'var(--color-warning)', border: 'var(--color-warning-border)' };
    if (p === 'MEDIUM') return { bg: 'var(--color-info-bg)', color: 'var(--color-info)', border: 'var(--color-info-border)' };
    return { bg: 'var(--color-elevated)', color: 'var(--color-text-secondary)', border: 'var(--color-border)' };
  };

  const formatDateShort = (val) => {
    if (!val) return '—';
    return new Date(val).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  if (selectedIssue) {
    return (
      <IssueDetailView
        issue={selectedIssue}
        onBack={() => {
          setSelectedIssue(null);
          loadDashboardData(true);
        }}
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '1600px', margin: '0 auto' }}>
      {/* ── Hero Banner: Tenant Company Context ── */}
      <div className="req-studio-hero" style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '18px'
      }}>
        <div style={{ position: 'relative', zIndex: 1, minWidth: 0, flex: '1 1 360px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '8px' }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              padding: '4px 12px', borderRadius: '999px',
              background: 'var(--color-primary-subtle)',
              border: '1px solid var(--color-primary-border)',
              color: 'var(--color-primary)',
              fontSize: '0.75rem', fontWeight: 700
            }}>
              <Building2 size={13} />
              {tenantProfile?.CompanyName || t('dashboard.tenantPortal', 'Tenant Representative Portal')}
            </span>

            {tenantProfile?.TenantCode && (
              <span style={{
                padding: '4px 10px', borderRadius: '999px',
                background: 'var(--color-elevated)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-text-secondary)',
                fontSize: '0.75rem', fontFamily: "'Fira Code', monospace", fontWeight: 600
              }}>
                {tenantProfile.TenantCode}
              </span>
            )}

            {tenantProfile?.Status && (
              <span style={{
                padding: '4px 10px', borderRadius: '999px',
                background: tenantProfile.Status === 'ACTIVE' ? 'var(--color-success-bg)' : 'var(--color-warning-bg)',
                border: `1px solid ${tenantProfile.Status === 'ACTIVE' ? 'var(--color-success-border)' : 'var(--color-warning-border)'}`,
                color: tenantProfile.Status === 'ACTIVE' ? 'var(--color-success)' : 'var(--color-warning)',
                fontSize: '0.75rem', fontWeight: 700
              }}>
                {tenantProfile.Status}
              </span>
            )}
          </div>

          <h1 style={{
            fontFamily: "'Outfit', 'Inter', 'Noto Sans Ethiopic', sans-serif",
            fontSize: 'clamp(1.55rem, 2.6vw, 2.05rem)',
            fontWeight: 800,
            margin: 0,
            color: 'var(--color-text)',
            lineHeight: 1.2
          }}>
            {getGreeting()}, {repName}
          </h1>

          <p style={{ margin: '6px 0 0', color: 'var(--color-text-secondary)', fontSize: '0.9375rem', lineHeight: 1.5 }}>
            {tenantProfile?.CompanyName
              ? `Real-time requests, leases, office spaces, and SLA performance for ${tenantProfile.CompanyName}.`
              : 'Track your company issue requests, leases, allocated spaces, and SLA performance.'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', position: 'relative', zIndex: 1 }}>
          <button
            type="button"
            onClick={() => loadDashboardData(true)}
            disabled={refreshing}
            className="btn btn-secondary"
            style={{ minHeight: '42px', padding: '0 14px', fontSize: '0.875rem', gap: '6px' }}
          >
            <RefreshCw size={15} style={{ animation: refreshing ? 'spin 1s linear infinite' : 'none' }} />
            <span>{t('common.refresh', 'Refresh')}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/services/directory')}
            className="btn btn-secondary"
            style={{ minHeight: '42px', padding: '0 16px', fontSize: '0.875rem', gap: '6px' }}
          >
            <BookOpen size={15} />
            <span>{t('nav.serviceDirectory', 'Service Catalog')}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/issues/create')}
            className="btn btn-primary"
            style={{ minHeight: '42px', padding: '0 18px', fontSize: '0.875rem', gap: '7px' }}
          >
            <Plus size={17} />
            <span>{t('nav.createRequest', 'New Service Request')}</span>
          </button>
        </div>
      </div>

      {/* ── 4 Tenant-Scoped KPI Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Total Company Requests */}
        <div
          onClick={() => navigate('/issues/tracker')}
          className="req-composer-card transition-all"
          style={{ padding: '20px', cursor: 'pointer', borderRadius: '16px' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Company Requests
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--color-text)', margin: '6px 0 4px', fontFamily: "'Outfit', sans-serif", lineHeight: 1.1 }}>
                {loading ? '—' : totalRequests}
              </div>
              <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)', fontWeight: 500 }}>
                {resolutionRatePct}% resolved ({closedRequests.length} completed)
              </div>
            </div>
            <div style={{
              width: '42px', height: '42px', borderRadius: '12px', flexShrink: 0,
              background: 'var(--color-primary-subtle)', border: '1px solid var(--color-primary-border)',
              color: 'var(--color-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <LifeBuoy size={20} />
            </div>
          </div>
        </div>

        {/* Card 2: Active Work / Confirmation Needed */}
        <div
          onClick={() => setStatusFilter(awaitingConfirmation.length > 0 ? 'CONFIRM' : 'OPEN')}
          className="req-composer-card transition-all"
          style={{ padding: '20px', cursor: 'pointer', borderRadius: '16px' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                {awaitingConfirmation.length > 0 ? 'Awaiting Confirmation' : 'Active Requests'}
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--color-text)', margin: '6px 0 4px', fontFamily: "'Outfit', sans-serif", lineHeight: 1.1 }}>
                {loading ? '—' : (awaitingConfirmation.length > 0 ? awaitingConfirmation.length : openRequests.length)}
              </div>
              <div style={{ fontSize: '0.8125rem', color: awaitingConfirmation.length > 0 ? 'var(--color-warning)' : 'var(--color-info)', fontWeight: 600 }}>
                {awaitingConfirmation.length > 0
                  ? `${openRequests.length} open • click to confirm resolved`
                  : `${inProgressRequests.length} assigned or in progress`}
              </div>
            </div>
            <div style={{
              width: '42px', height: '42px', borderRadius: '12px', flexShrink: 0,
              background: 'var(--color-warning-bg)', border: '1px solid var(--color-warning-border)',
              color: 'var(--color-warning)', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <Clock size={20} />
            </div>
          </div>
        </div>

        {/* Card 3: Tenant Service SLA Health */}
        <div
          onClick={() => navigate('/issues/tracker')}
          className="req-composer-card transition-all"
          style={{ padding: '20px', cursor: 'pointer', borderRadius: '16px' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                SLA Compliance
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--color-text)', margin: '6px 0 4px', fontFamily: "'Outfit', sans-serif", lineHeight: 1.1 }}>
                {loading ? '—' : `${slaCompliancePct}%`}
              </div>
              <div style={{ fontSize: '0.8125rem', color: 'var(--color-success)', fontWeight: 600 }}>
                {avgResolutionHours ? `Avg resolution: ${avgResolutionHours} hrs` : 'Target benchmark >= 90%'}
              </div>
            </div>
            <div style={{
              width: '42px', height: '42px', borderRadius: '12px', flexShrink: 0,
              background: 'var(--color-success-bg)', border: '1px solid var(--color-success-border)',
              color: 'var(--color-success)', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <ShieldCheck size={20} />
            </div>
          </div>
        </div>

        {/* Card 4: Leases & Space Allocations */}
        <div
          onClick={() => navigate('/tenants/allocations')}
          className="req-composer-card transition-all"
          style={{ padding: '20px', cursor: 'pointer', borderRadius: '16px' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Leases & Office Units
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--color-text)', margin: '6px 0 4px', fontFamily: "'Outfit', sans-serif", lineHeight: 1.1 }}>
                {loading ? '—' : `${activeLeaseCount} / ${activeSpaceCount}`}
              </div>
              <div style={{ fontSize: '0.8125rem', color: 'var(--color-info)', fontWeight: 600 }}>
                {activeLeaseCount} active lease • {activeSpaceCount} allocated units
              </div>
            </div>
            <div style={{
              width: '42px', height: '42px', borderRadius: '12px', flexShrink: 0,
              background: 'var(--color-info-bg)', border: '1px solid var(--color-info-border)',
              color: 'var(--color-info)', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <Building2 size={20} />
            </div>
          </div>
        </div>
      </div>

      {/* ── Main Two-Column Content ── */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        {/* Left Column: Tenant Requests Feed */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 }}>
          {/* Company Requests Tracker Card */}
          <div className="req-composer-card" style={{ padding: '20px 22px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 700, color: 'var(--color-text)', fontFamily: "'Outfit', sans-serif" }}>
                  Company Service & Issue Requests
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                  Click any request to view progress updates, comments, or confirm completion.
                </p>
              </div>

              <button
                type="button"
                onClick={() => navigate('/issues/tracker')}
                className="btn btn-secondary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.8125rem' }}
              >
                <span>View Full Tracker</span>
                <ArrowUpRight size={14} />
              </button>
            </div>

            {/* Filter & Search Row */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {[
                  { id: 'ALL', label: `All (${totalRequests})` },
                  { id: 'OPEN', label: `Open (${openRequests.length})` },
                  { id: 'IN_PROGRESS', label: `In Progress (${inProgressRequests.length})` },
                  { id: 'CONFIRM', label: `Confirm Resolved (${awaitingConfirmation.length})` },
                  { id: 'RESOLVED', label: `Completed (${closedRequests.length})` }
                ].map(pill => {
                  const active = statusFilter === pill.id;
                  return (
                    <button
                      type="button"
                      key={pill.id}
                      onClick={() => setStatusFilter(pill.id)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '999px',
                        fontSize: '0.8125rem',
                        fontWeight: active ? 600 : 500,
                        background: active ? 'var(--color-primary)' : 'var(--color-elevated)',
                        color: active ? '#ffffff' : 'var(--color-text-secondary)',
                        border: `1px solid ${active ? 'var(--color-primary)' : 'var(--color-border)'}`,
                        cursor: 'pointer'
                      }}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              <div style={{ position: 'relative', width: '230px', maxWidth: '100%' }}>
                <Search size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)', pointerEvents: 'none' }} />
                <input
                  type="text"
                  className="enterprise-input search-input"
                  placeholder="Search ticket, service..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  style={{ width: '100%', paddingLeft: '33px', minHeight: '36px', fontSize: '0.8125rem' }}
                />
              </div>
            </div>

            {/* Requests List */}
            {loading ? (
              <div style={{ textAlign: 'center', padding: '44px 0', color: 'var(--color-text-muted)', fontSize: '0.875rem' }}>
                Loading company requests...
              </div>
            ) : filteredIssues.length === 0 ? (
              <div style={{
                textAlign: 'center', padding: '44px 20px', borderRadius: '12px',
                background: 'var(--color-elevated)', border: '1px dashed var(--color-border)'
              }}>
                <LifeBuoy size={32} style={{ margin: '0 auto 10px', color: 'var(--color-text-muted)', opacity: 0.5 }} />
                <div style={{ fontWeight: 700, fontSize: '0.9375rem', color: 'var(--color-text)' }}>
                  No matching company requests
                </div>
                <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)', marginTop: '4px', marginBottom: '14px' }}>
                  {searchQuery || statusFilter !== 'ALL'
                    ? 'Try clearing your search or status filter.'
                    : 'Submit your first facility or IT service request for your company.'}
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/issues/create')}
                  className="btn btn-primary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Plus size={14} /> Create Service Request
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {filteredIssues.slice(0, 8).map(req => {
                  const st = getStatusStyle(req.StatusCode);
                  const pr = getPriorityStyle(req.PriorityCode);
                  return (
                    <div
                      key={req.IssueRequestID}
                      onClick={() => setSelectedIssue(req)}
                      style={{
                        padding: '14px 16px',
                        borderRadius: '12px',
                        background: 'var(--color-elevated)',
                        border: '1px solid var(--color-border)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '12px',
                        cursor: 'pointer',
                        transition: 'border-color 0.15s ease'
                      }}
                    >
                      <div style={{ minWidth: 0, flex: '1 1 280px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                          <span style={{
                            fontFamily: "'Fira Code', monospace",
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            color: 'var(--color-primary)',
                            background: 'var(--color-primary-subtle)',
                            border: '1px solid var(--color-primary-border)',
                            padding: '1px 7px',
                            borderRadius: '5px'
                          }}>
                            {req.RequestNumber || `#${req.IssueRequestID}`}
                          </span>
                          <span style={{
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            padding: '1px 8px',
                            borderRadius: '5px',
                            background: pr.bg,
                            color: pr.color,
                            border: `1px solid ${pr.border}`
                          }}>
                            {req.PriorityCode || 'MEDIUM'}
                          </span>
                          <span style={{
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            padding: '1px 8px',
                            borderRadius: '5px',
                            background: st.bg,
                            color: st.color,
                            border: `1px solid ${st.border}`
                          }}>
                            {(req.StatusCode || 'NEW').replace(/_/g, ' ')}
                          </span>
                        </div>

                        <div style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--color-text)', marginBottom: '3px' }}>
                          {req.Title}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', fontSize: '0.8125rem', color: 'var(--color-text-muted)' }}>
                          {req.ServiceName && <span>{req.ServiceName}</span>}
                          {req.AssignedDepartmentName && <span>Dept: {req.AssignedDepartmentName}</span>}
                          <span>{formatDateShort(req.CreatedDate)}</span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', gap: '5px',
                          fontSize: '0.8125rem', fontWeight: 600, color: 'var(--color-primary)'
                        }}>
                          <Eye size={14} />
                          <span>{req.StatusCode === 'RESOLVED' ? 'Confirm / Rate' : 'Details'}</span>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Rail: Tenant Leases, Spaces, Notices & Shortcuts */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Company Leases & Office Allocations */}
          <div className="req-composer-card" style={{ padding: '20px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--color-text)', fontFamily: "'Outfit', sans-serif", display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Building2 size={17} color="var(--color-primary)" />
                <span>Company Spaces & Leases</span>
              </h3>
              <button
                type="button"
                onClick={() => navigate('/tenants/dashboard')}
                style={{ background: 'none', border: 'none', color: 'var(--color-primary)', fontSize: '0.8125rem', fontWeight: 600, cursor: 'pointer' }}
              >
                Overview →
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
              {activeLeasesList.length === 0 ? (
                <div style={{ padding: '12px', borderRadius: '10px', background: 'var(--color-elevated)', fontSize: '0.8125rem', color: 'var(--color-text-muted)' }}>
                  No active lease records found.
                </div>
              ) : (
                activeLeasesList.slice(0, 2).map(lease => (
                  <div
                    key={lease.LeaseAgreementID}
                    onClick={() => navigate('/tenants/leases')}
                    style={{
                      padding: '12px 14px', borderRadius: '10px', cursor: 'pointer',
                      background: 'var(--color-elevated)', border: '1px solid var(--color-border)'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--color-text)' }}>
                        {lease.LeaseNumber || `Lease #${lease.LeaseAgreementID}`}
                      </span>
                      <span style={{
                        fontSize: '0.75rem', fontWeight: 600, padding: '1px 7px', borderRadius: '999px',
                        background: 'var(--color-success-bg)', color: 'var(--color-success)', border: '1px solid var(--color-success-border)'
                      }}>
                        {lease.Status}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
                      {lease.StartDate ? `${formatDateShort(lease.StartDate)} – ${formatDateShort(lease.EndDate)}` : 'Active Agreement'}
                    </div>
                  </div>
                ))
              )}

              {activeAllocationsList.slice(0, 3).map(alloc => (
                <div
                  key={alloc.TenantOfficeAllocationID}
                  onClick={() => navigate('/tenants/allocations')}
                  style={{
                    padding: '10px 14px', borderRadius: '10px', cursor: 'pointer',
                    background: 'var(--color-elevated)', border: '1px solid var(--color-border)',
                    display: 'flex', alignItems: 'center', gap: '10px'
                  }}
                >
                  <MapPin size={15} color="var(--color-info)" style={{ flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--color-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {alloc.OfficeName || alloc.OfficeNumber || `Unit #${alloc.OfficeID}`}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      {[alloc.BuildingName, alloc.FloorName].filter(Boolean).join(' • ') || 'Allocated Office Space'}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => navigate('/tenants/leases')}
                className="btn btn-secondary btn-sm"
                style={{ flex: 1, fontSize: '0.8125rem' }}
              >
                Leases ({leases.length})
              </button>
              <button
                type="button"
                onClick={() => navigate('/tenants/contacts')}
                className="btn btn-secondary btn-sm"
                style={{ flex: 1, fontSize: '0.8125rem' }}
              >
                Contacts ({contacts.length})
              </button>
            </div>
          </div>

          {/* Announcements Card */}
          <div className="req-composer-card" style={{ padding: '20px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--color-text)', fontFamily: "'Outfit', sans-serif", display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Megaphone size={17} color="var(--color-warning)" />
                <span>Park & Tenant Notices</span>
              </h3>
              <button
                type="button"
                onClick={() => navigate('/communication/announcements')}
                style={{ background: 'none', border: 'none', color: 'var(--color-primary)', fontSize: '0.8125rem', fontWeight: 600, cursor: 'pointer' }}
              >
                View All →
              </button>
            </div>

            {announcements.length === 0 ? (
              <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)', padding: '8px 0' }}>
                No active broadcast announcements.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {announcements.map(a => (
                  <div
                    key={a.AnnouncementID}
                    onClick={() => navigate('/communication/announcements')}
                    style={{
                      padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                      background: 'var(--color-elevated)', border: '1px solid var(--color-border)'
                    }}
                  >
                    <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--color-text)', marginBottom: '3px' }}>
                      {a.Title}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      {formatDateShort(a.CreatedDate)} • {a.TargetTenantID ? 'Company Notice' : 'Park-Wide'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Personal Reminders Card */}
          <div className="req-composer-card" style={{ padding: '20px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--color-text)', fontFamily: "'Outfit', sans-serif", display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Bell size={17} color="var(--color-info)" />
                <span>My Reminders</span>
              </h3>
              <button
                type="button"
                onClick={() => navigate('/notifications/reminders')}
                style={{ background: 'none', border: 'none', color: 'var(--color-primary)', fontSize: '0.8125rem', fontWeight: 600, cursor: 'pointer' }}
              >
                Manage →
              </button>
            </div>

            {reminders.length === 0 ? (
              <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)', padding: '8px 0' }}>
                No personal reminders scheduled.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {reminders.map(rem => (
                  <div
                    key={rem.NotificationReminderID}
                    onClick={() => navigate('/notifications/reminders')}
                    style={{
                      padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                      background: 'var(--color-elevated)', border: '1px solid var(--color-border)',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px'
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--color-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {rem.Title}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                        {formatDateShort(rem.ReminderDateTime)}
                      </div>
                    </div>
                    <span style={{
                      fontSize: '0.75rem', fontWeight: 600, padding: '1px 7px', borderRadius: '6px',
                      background: rem.Status === 'COMPLETED' ? 'var(--color-success-bg)' : 'var(--color-warning-bg)',
                      color: rem.Status === 'COMPLETED' ? 'var(--color-success)' : 'var(--color-warning)'
                    }}>
                      {rem.Status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
