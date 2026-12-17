import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  UserCheck,
  FileText,
  Building2,
  Home,
  ChevronRight,
  TrendingUp,
  Activity,
  Layers,
  Building,
  Plus,
  ArrowUpRight,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Briefcase,
  Calendar,
  CheckCircle2,
  MapPin,
  Mail,
  Phone,
  LifeBuoy,
  RefreshCw
} from 'lucide-react';
import tenantApi from '../api/tenantApi';
import issueManagementApi from '../../issue-management/api/issueManagementApi';
import { usePermissionContext } from '../../role-permission-management/contexts/PermissionContext';

const interactiveCard = (extra = {}) => ({
  padding: '22px',
  position: 'relative',
  overflow: 'hidden',
  cursor: 'pointer',
  transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
  ...extra
});

import { useTranslation } from '../../../i18n';

export default function TenantDashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, isParkAdmin, isCompanyAdmin } = usePermissionContext();
  const roleCode = (user?.userTypeCode || user?.UserTypeCode || (user?.roles && user?.roles[0]?.RoleCode) || '').toUpperCase();
  const isTenantRepView = !isParkAdmin && (isCompanyAdmin || ['TENANT_REPRESENTATIVE', 'TENANT_ADMIN', 'COMPANY_ADMIN'].includes(roleCode) || Boolean(user?.TenantID));

  const [metrics, setMetrics] = useState(null);
  const [companyProfile, setCompanyProfile] = useState(null);
  const [leases, setLeases] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [companyIssueStats, setCompanyIssueStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hoveredCard, setHoveredCard] = useState(null);

  useEffect(() => {
    fetchMetrics();
  }, [isTenantRepView, user?.TenantID]);

  const fetchMetrics = async () => {
    try {
      setLoading(true);
      if (isTenantRepView) {
        const [metricsRes, tenantsRes, leasesRes, allocRes, contactsRes, issueRes] = await Promise.allSettled([
          tenantApi.getTenantMetrics(),
          tenantApi.getTenants({ limit: 5 }),
          tenantApi.getLeases({ limit: 20 }),
          tenantApi.getAllocations({ limit: 20 }),
          tenantApi.getContacts({ limit: 20 }),
          issueManagementApi.getOverviewMetrics(user?.TenantID || user?.tenantId)
        ]);

        if (metricsRes.status === 'fulfilled' && metricsRes.value.data?.data) {
          setMetrics(metricsRes.value.data.data);
        }
        if (tenantsRes.status === 'fulfilled') {
          const list = tenantsRes.value.data?.data?.tenants || tenantsRes.value.data?.data || [];
          const arr = Array.isArray(list) ? list : [list];
          setCompanyProfile(arr[0] || null);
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
        if (issueRes.status === 'fulfilled') {
          setCompanyIssueStats(issueRes.value.data?.data || null);
        }
      } else {
        const res = await tenantApi.getTenantMetrics();
        if (res.data && res.data.data) {
          setMetrics(res.data.data);
        }
      }
    } catch (err) {
      console.error('Failed to load tenant metrics:', err);
    } finally {
      setLoading(false);
    }
  };

  const tenantStats = metrics?.tenants || {};
  const leaseStats = metrics?.leases || {};
  const allocStats = metrics?.allocations || {};

  const totalTenants = tenantStats.totalTenants || 0;
  const activeTenants = tenantStats.activeTenants || 0;
  const activeLeases = leaseStats.activeLeases || 0;
  const activeAllocations = allocStats.activeAllocations || 0;

  const kpiCards = [
    {
      key: 'directory',
      label: 'Registered Companies',
      value: `${totalTenants} Tenants`,
      sub: `${activeTenants} Active & Verified`,
      subColor: 'var(--color-success)',
      icon: Users,
      iconBg: 'rgba(138, 75, 255, 0.15)',
      iconColor: 'var(--accent-primary)',
      borderAccent: 'var(--accent-primary)',
      route: '/tenants/directory'
    },
    {
      key: 'contacts',
      label: 'Contacts & Addresses',
      value: `${totalTenants} Organizations`,
      sub: 'Company Points of Contact',
      subColor: 'var(--color-info)',
      icon: Building,
      iconBg: 'rgba(16, 185, 129, 0.15)',
      iconColor: 'var(--color-success)',
      borderAccent: 'var(--color-success)',
      route: '/tenants/contacts'
    },
    {
      key: 'leases',
      label: 'Lease Contracts',
      value: `${activeLeases} Active Leases`,
      sub: 'Binding Commercial Agreements',
      subColor: 'var(--color-info)',
      icon: FileText,
      iconBg: 'rgba(59, 130, 246, 0.15)',
      iconColor: '#3b82f6',
      borderAccent: '#3b82f6',
      route: '/tenants/leases'
    },
    {
      key: 'allocations',
      label: 'Space Allocations',
      value: `${activeAllocations} Leased Spaces`,
      sub: 'Occupied Office Units',
      subColor: 'var(--color-warning)',
      icon: Building2,
      iconBg: 'rgba(245, 158, 11, 0.15)',
      iconColor: 'var(--color-warning)',
      borderAccent: 'var(--color-warning)',
      route: '/tenants/allocations'
    }
  ];

  if (isTenantRepView) {
    const activeLeasesList = leases.filter(l => (l.Status || '').toUpperCase() === 'ACTIVE');
    const activeAllocList = allocations.filter(a => (a.Status || '').toUpperCase() === 'ACTIVE');
    const openIssueCount = companyIssueStats?.openIssues ?? companyIssueStats?.open ?? 0;
    const totalIssueCount = companyIssueStats?.totalIssues ?? companyIssueStats?.total ?? 0;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {/* Company Overview Hero */}
        <div className="req-studio-hero" style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px'
        }}>
          <div style={{ position: 'relative', zIndex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
              <span style={{
                padding: '3px 10px', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 700,
                background: 'var(--color-primary-subtle)', border: '1px solid var(--color-primary-border)',
                color: 'var(--color-primary)'
              }}>
                My Company Profile
              </span>
              {companyProfile?.TenantCode && (
                <span style={{
                  padding: '3px 10px', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 600,
                  fontFamily: "'Fira Code', monospace",
                  background: 'var(--color-elevated)', border: '1px solid var(--color-border)', color: 'var(--color-text-secondary)'
                }}>
                  {companyProfile.TenantCode}
                </span>
              )}
              {companyProfile?.Status && (
                <span style={{
                  padding: '3px 10px', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 700,
                  background: companyProfile.Status === 'ACTIVE' ? 'var(--color-success-bg)' : 'var(--color-warning-bg)',
                  color: companyProfile.Status === 'ACTIVE' ? 'var(--color-success)' : 'var(--color-warning)',
                  border: `1px solid ${companyProfile.Status === 'ACTIVE' ? 'var(--color-success-border)' : 'var(--color-warning-border)'}`
                }}>
                  {companyProfile.Status}
                </span>
              )}
            </div>

            <h1 style={{
              fontFamily: "'Outfit', 'Inter', 'Noto Sans Ethiopic', sans-serif",
              fontSize: 'clamp(1.5rem, 2.6vw, 2rem)',
              fontWeight: 800,
              margin: 0,
              color: 'var(--color-text)'
            }}>
              {companyProfile?.CompanyName || t('nav.tenantOverview', 'Company Overview')}
            </h1>
            <p style={{ margin: '6px 0 0', color: 'var(--color-text-secondary)', fontSize: '0.9375rem' }}>
              {[companyProfile?.IndustryName, companyProfile?.BusinessParkName, companyProfile?.Email].filter(Boolean).join(' • ') || 'Tenant organization leases, occupied units, and authorized contacts.'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', position: 'relative', zIndex: 1 }}>
            <button
              type="button"
              onClick={fetchMetrics}
              className="btn btn-secondary"
              style={{ minHeight: '40px', padding: '0 14px', fontSize: '0.875rem', gap: '6px' }}
            >
              <RefreshCw size={15} /> Refresh
            </button>
            <button
              type="button"
              onClick={() => navigate('/issues/create')}
              className="btn btn-primary"
              style={{ minHeight: '40px', padding: '0 18px', fontSize: '0.875rem', gap: '7px' }}
            >
              <Plus size={16} /> New Service Request
            </button>
          </div>
        </div>

        {/* 4 Company-Scoped KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div onClick={() => navigate('/tenants/leases')} className="req-composer-card" style={{ padding: '20px', borderRadius: '16px', cursor: 'pointer' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Active Leases
            </div>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--color-text)', margin: '6px 0 4px', fontFamily: "'Outfit', sans-serif" }}>
              {loading ? '—' : activeLeases}
            </div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--color-success)', fontWeight: 600 }}>
              {leases.length} total lease agreements
            </div>
          </div>

          <div onClick={() => navigate('/tenants/allocations')} className="req-composer-card" style={{ padding: '20px', borderRadius: '16px', cursor: 'pointer' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Space Allocations
            </div>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--color-text)', margin: '6px 0 4px', fontFamily: "'Outfit', sans-serif" }}>
              {loading ? '—' : activeAllocations}
            </div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--color-info)', fontWeight: 600 }}>
              {activeAllocList.length} occupied office units
            </div>
          </div>

          <div onClick={() => navigate('/tenants/contacts')} className="req-composer-card" style={{ padding: '20px', borderRadius: '16px', cursor: 'pointer' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Company Contacts
            </div>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--color-text)', margin: '6px 0 4px', fontFamily: "'Outfit', sans-serif" }}>
              {loading ? '—' : contacts.length}
            </div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--color-primary)', fontWeight: 600 }}>
              Authorized points of contact
            </div>
          </div>

          <div onClick={() => navigate('/issues/tracker')} className="req-composer-card" style={{ padding: '20px', borderRadius: '16px', cursor: 'pointer' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Company Issue Requests
            </div>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--color-text)', margin: '6px 0 4px', fontFamily: "'Outfit', sans-serif" }}>
              {loading ? '—' : totalIssueCount}
            </div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--color-warning)', fontWeight: 600 }}>
              {openIssueCount} active / open requests
            </div>
          </div>
        </div>

        {/* Leases & Space Allocations Details */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Commercial Leases List */}
          <div className="req-composer-card" style={{ padding: '22px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--color-text)', fontFamily: "'Outfit', sans-serif" }}>
                  Lease Agreements
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
                  Your company commercial lease contracts & validity dates
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/tenants/leases')}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.8125rem', gap: '4px' }}
              >
                View All <ArrowUpRight size={13} />
              </button>
            </div>

            {activeLeasesList.length === 0 && leases.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', borderRadius: '12px', background: 'var(--color-elevated)', color: 'var(--color-text-muted)', fontSize: '0.875rem' }}>
                No lease agreements recorded for your company.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {leases.slice(0, 4).map(lease => (
                  <div
                    key={lease.LeaseAgreementID}
                    onClick={() => navigate('/tenants/leases')}
                    style={{
                      padding: '14px 16px', borderRadius: '12px', cursor: 'pointer',
                      background: 'var(--color-elevated)', border: '1px solid var(--color-border)',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                      <div style={{ padding: '9px', borderRadius: '10px', background: 'var(--color-info-bg)', color: 'var(--color-info)' }}>
                        <FileText size={18} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.9375rem', color: 'var(--color-text)' }}>
                          {lease.LeaseNumber || `Lease #${lease.LeaseAgreementID}`}
                        </div>
                        <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)' }}>
                          {lease.StartDate ? `${new Date(lease.StartDate).toLocaleDateString()} – ${lease.EndDate ? new Date(lease.EndDate).toLocaleDateString() : 'Ongoing'}` : 'Active Contract'}
                        </div>
                      </div>
                    </div>
                    <span style={{
                      fontSize: '0.75rem', fontWeight: 700, padding: '3px 9px', borderRadius: '999px',
                      background: lease.Status === 'ACTIVE' ? 'var(--color-success-bg)' : 'var(--color-warning-bg)',
                      color: lease.Status === 'ACTIVE' ? 'var(--color-success)' : 'var(--color-warning)',
                      border: `1px solid ${lease.Status === 'ACTIVE' ? 'var(--color-success-border)' : 'var(--color-warning-border)'}`
                    }}>
                      {lease.Status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Office Units & Contacts */}
          <div className="req-composer-card" style={{ padding: '22px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--color-text)', fontFamily: "'Outfit', sans-serif" }}>
                  Occupied Office Units & Contacts
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
                  Allocated park spaces and registered company contacts
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/tenants/allocations')}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.8125rem', gap: '4px' }}
              >
                Spaces <ArrowUpRight size={13} />
              </button>
            </div>

            {allocations.length === 0 && contacts.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', borderRadius: '12px', background: 'var(--color-elevated)', color: 'var(--color-text-muted)', fontSize: '0.875rem' }}>
                No office allocations or contacts recorded yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {allocations.slice(0, 3).map(alloc => (
                  <div
                    key={alloc.TenantOfficeAllocationID}
                    onClick={() => navigate('/tenants/allocations')}
                    style={{
                      padding: '12px 14px', borderRadius: '12px', cursor: 'pointer',
                      background: 'var(--color-elevated)', border: '1px solid var(--color-border)',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <MapPin size={16} color="var(--color-warning)" />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--color-text)' }}>
                          {alloc.OfficeName || alloc.OfficeNumber || `Office Unit #${alloc.OfficeID}`}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                          {[alloc.BuildingName, alloc.FloorName].filter(Boolean).join(' • ') || 'Assigned Facility Unit'}
                        </div>
                      </div>
                    </div>
                    <span style={{
                      fontSize: '0.75rem', fontWeight: 600, padding: '2px 8px', borderRadius: '999px',
                      background: 'var(--color-primary-subtle)', color: 'var(--color-primary)', border: '1px solid var(--color-primary-border)'
                    }}>
                      {alloc.Status || 'ACTIVE'}
                    </span>
                  </div>
                ))}

                {contacts.slice(0, 2).map(c => (
                  <div
                    key={c.TenantContactID || c.ContactID}
                    onClick={() => navigate('/tenants/contacts')}
                    style={{
                      padding: '12px 14px', borderRadius: '12px', cursor: 'pointer',
                      background: 'var(--color-elevated)', border: '1px solid var(--color-border)',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <Users size={16} color="var(--color-success)" />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--color-text)' }}>
                          {c.FullName || c.ContactName || 'Company Contact'}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                          {[c.Email, c.PhoneNumber].filter(Boolean).join(' • ') || c.ContactType || 'Contact'}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Company Quick Navigation */}
        <div className="req-composer-card p-4 sm:p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 rounded-2xl">
          <div style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--color-text)', fontFamily: "'Outfit', sans-serif" }}>
            Company Workspace Shortcuts
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {[
              { label: 'Lease Agreements', icon: FileText, route: '/tenants/leases' },
              { label: 'Space Allocations', icon: Building2, route: '/tenants/allocations' },
              { label: 'Company Contacts', icon: Users, route: '/tenants/contacts' },
              { label: 'Company Requests', icon: LifeBuoy, route: '/issues/tracker' },
              { label: 'New Service Request', icon: Plus, route: '/issues/create' }
            ].map(sc => {
              const Icon = sc.icon;
              return (
                <button
                  type="button"
                  key={sc.route}
                  onClick={() => navigate(sc.route)}
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8125rem' }}
                >
                  <Icon size={14} /> {sc.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-[var(--text-primary)] m-0 flex items-center gap-2.5">
              {t('nav.tenantOverview')}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[var(--text-muted)]">
              {t('tenant.overviewSubtitle')}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '20px',
              background: 'rgba(138, 75, 255, 0.15)',
              border: '1px solid rgba(138, 75, 255, 0.3)',
              color: 'var(--accent-primary)',
              fontSize: '0.78rem',
              fontWeight: 700
            }}>
              <Activity size={14} /> Tenant Telemetry Active
            </span>
          </div>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
        gap: '14px',
        marginBottom: '24px'
      }}>
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const isHovered = hoveredCard === card.key;
          return (
            <div
              key={card.key}
              className="glass-panel"
              onClick={() => navigate(card.route)}
              onMouseEnter={() => setHoveredCard(card.key)}
              onMouseLeave={() => setHoveredCard(null)}
              style={{
                ...interactiveCard(),
                transform: isHovered ? 'translateY(-4px) scale(1.02)' : 'translateY(0) scale(1)',
                boxShadow: isHovered ? `0 12px 28px -6px ${card.borderAccent}33` : 'none',
                borderTop: isHovered ? `2px solid ${card.borderAccent}` : '2px solid transparent'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', fontWeight: 600 }}>{card.label}</div>
                  <div style={{ fontSize: '1.65rem', fontWeight: '800', color: 'var(--text-primary)', margin: '6px 0 3px', lineHeight: 1.1 }}>
                    {card.value}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: card.subColor, fontWeight: 500 }}>
                    {card.sub}
                  </div>
                </div>
                <div style={{
                  padding: '10px',
                  borderRadius: '12px',
                  background: card.iconBg,
                  color: card.iconColor,
                  transition: 'transform 0.3s',
                  transform: isHovered ? 'rotate(-8deg) scale(1.1)' : 'rotate(0) scale(1)'
                }}>
                  <Icon size={22} />
                </div>
              </div>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                marginTop: '12px',
                fontSize: '0.72rem',
                fontWeight: 600,
                color: card.iconColor,
                opacity: isHovered ? 1 : 0.5,
                transition: 'opacity 0.3s'
              }}>
                <ExternalLink size={11} /> Click to view details
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-7">
        {/* Lease Portfolio Telemetry */}
        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Lease Contract Portfolio
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Active commercial contracts & lease renewal telemetry
              </p>
            </div>
            <button
              onClick={() => navigate('/tenants/leases')}
              style={{
                background: 'rgba(59, 130, 246, 0.1)',
                border: '1px solid rgba(59, 130, 246, 0.3)',
                color: '#3b82f6',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 12px',
                borderRadius: '8px',
                transition: 'all 0.2s'
              }}
            >
              View Leases <ArrowUpRight size={13} />
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div
              onClick={() => navigate('/tenants/leases')}
              style={{ padding: '16px', borderRadius: '12px', background: 'var(--bg-tertiary)', border: '1px solid var(--glass-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', transition: 'all 0.25s' }}
              onMouseEnter={e => { e.currentTarget.style.transform = 'translateX(4px)'; e.currentTarget.style.borderColor = '#3b82f6'; }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'translateX(0)'; e.currentTarget.style.borderColor = 'var(--glass-border)'; }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ padding: '10px', borderRadius: '10px', background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6' }}>
                  <FileText size={20} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Active Commercial Leases</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>{activeLeases} Verified Contracts Active</div>
                </div>
              </div>
              <span className="badge badge-success">Active</span>
            </div>

            <div
              onClick={() => navigate('/tenants/allocations')}
              style={{ padding: '16px', borderRadius: '12px', background: 'var(--bg-tertiary)', border: '1px solid var(--glass-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', transition: 'all 0.25s' }}
              onMouseEnter={e => { e.currentTarget.style.transform = 'translateX(4px)'; e.currentTarget.style.borderColor = 'var(--color-warning)'; }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'translateX(0)'; e.currentTarget.style.borderColor = 'var(--glass-border)'; }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ padding: '10px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.15)', color: 'var(--color-warning)' }}>
                  <Building2 size={20} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Office Space Allocations</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>{activeAllocations} Occupied Office Spaces</div>
                </div>
              </div>
              <span className="badge badge-warning">Allocated</span>
            </div>
          </div>
        </div>

        {/* Tenant Structure & Representatives */}
        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Tenant Organization Hierarchy
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Company representatives, sub-tenant branches, and contact nodes
              </p>
            </div>
            <button
              onClick={() => navigate('/tenants/directory')}
              style={{
                background: 'rgba(138, 75, 255, 0.1)',
                border: '1px solid rgba(138, 75, 255, 0.3)',
                color: 'var(--accent-primary)',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 12px',
                borderRadius: '8px',
                transition: 'all 0.2s'
              }}
            >
              View Directory <ArrowUpRight size={13} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              onClick={() => navigate('/tenants/contacts')}
              style={{ padding: '16px', borderRadius: '12px', background: 'var(--bg-tertiary)', border: '1px solid var(--glass-border)', cursor: 'pointer', transition: 'all 0.25s' }}
              onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-3px)'; e.currentTarget.style.borderColor = 'var(--color-success)'; }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = 'var(--glass-border)'; }}
            >
              <div style={{ padding: '8px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.15)', color: 'var(--color-success)', width: 'fit-content', marginBottom: '10px' }}>
                <Building size={18} />
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Tenant Contacts</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: '2px' }}>Points of Contact</div>
            </div>

            <div
              onClick={() => navigate('/tenants/sub-tenants')}
              style={{ padding: '16px', borderRadius: '12px', background: 'var(--bg-tertiary)', border: '1px solid var(--glass-border)', cursor: 'pointer', transition: 'all 0.25s' }}
              onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-3px)'; e.currentTarget.style.borderColor = 'var(--accent-primary)'; }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = 'var(--glass-border)'; }}
            >
              <div style={{ padding: '8px', borderRadius: '10px', background: 'rgba(138, 75, 255, 0.15)', color: 'var(--accent-primary)', width: 'fit-content', marginBottom: '10px' }}>
                <Layers size={18} />
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Sub-Tenants</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: '2px' }}>Sub-Lease Tree</div>
            </div>
          </div>
        </div>
      </div>

      {/* Shortcuts Bar */}
      <div className="p-3.5 sm:p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl">
        <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
          Tenant Management Shortcuts
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {[
            { label: 'Tenants Directory', icon: Users, route: '/tenants/directory' },
            { label: 'Lease Contracts', icon: FileText, route: '/tenants/leases' },
            { label: 'Space Allocations', icon: Building2, route: '/tenants/allocations' },
            { label: 'Sub-Tenants Tree', icon: Layers, route: '/tenants/sub-tenants' },
            { label: 'Contacts & Addresses', icon: Building, route: '/tenants/contacts' }
          ].map((shortcut) => {
            const ShortIcon = shortcut.icon;
            return (
              <button
                key={shortcut.label}
                onClick={() => navigate(shortcut.route)}
                className="touch-target-sm shrink-0"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.78rem',
                  padding: '7px 13px',
                  borderRadius: '8px',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--bg-tertiary)',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontWeight: 600,
                  transition: 'all 0.2s',
                  whiteSpace: 'nowrap'
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--accent-gradient)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'transparent'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'var(--bg-tertiary)'; e.currentTarget.style.color = 'var(--text-secondary)'; e.currentTarget.style.borderColor = 'var(--glass-border)'; }}
              >
                <ShortIcon size={14} /> {shortcut.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
