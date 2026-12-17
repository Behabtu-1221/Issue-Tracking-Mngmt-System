import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell, Check, CheckCheck, Clock, ShieldAlert, LifeBuoy,
  CheckSquare, Sparkles, Search, Filter, RefreshCw, ExternalLink,
  Wrench, CheckCircle2, AlertTriangle, ArrowRight, Trash2, Eye
} from 'lucide-react';
import notificationApi from '../api/notificationApi';
import NotificationDetailModal from './NotificationDetailModal';
import { useAuth } from '../../authentication/contexts/AuthContext';
import { usePermissionContext } from '../../role-permission-management/contexts/PermissionContext';
import { useTranslation } from '../../../i18n/LanguageContext';

const saasSurface = {
  background: 'var(--color-surface)',
  border: '1px solid var(--color-border)',
  borderRadius: '16px',
  padding: '22px',
  boxShadow: 'var(--shadow-sm)'
};

export default function NotifInboxTab({ onRefreshMetrics }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isParkAdmin, isTechnician, hasPermission } = usePermissionContext();
  const { t } = useTranslation();
  const [notifications, setNotifications] = useState([]);
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedNotif, setSelectedNotif] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const userRole = (user?.role || user?.RoleName || '').toUpperCase();
  const isTech = Boolean(isTechnician || userRole.includes('TECH'));
  const canViewApprovals = Boolean(isParkAdmin || hasPermission?.('APPROVAL.VIEW'));
  const canViewDispatch = Boolean(isParkAdmin || hasPermission?.('DISPATCH.VIEW') || isTech);
  const canViewSla = Boolean(isParkAdmin || hasPermission?.('SLA.VIEW'));
  const isStaffRole = Boolean(isParkAdmin || isTech || canViewApprovals || canViewDispatch || canViewSla);

  const loadInbox = async () => {
    setLoading(true);
    try {
      const res = await notificationApi.getInbox({
        unreadOnly: activeFilter === 'UNREAD'
      });
      const list = res.data?.data || res.data?.notifications || (Array.isArray(res.data) ? res.data : []);
      setNotifications(Array.isArray(list) ? list : []);
    } catch (e) {
      console.error('Failed to load inbox:', e);
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInbox();
  }, [activeFilter]);

  const handleMarkRead = async (id) => {
    try {
      await notificationApi.markAsRead(id);
      setNotifications(prev => prev.map(n => n.UserNotificationID === id ? { ...n, IsRead: 1 } : n));
      if (onRefreshMetrics) onRefreshMetrics();
    } catch (e) {
      console.error('Failed to mark notification read:', e);
    }
  };

  const handleMarkUnread = async (id) => {
    try {
      await notificationApi.markAsUnread(id);
      setNotifications(prev => prev.map(n => n.UserNotificationID === id ? { ...n, IsRead: 0 } : n));
      if (onRefreshMetrics) onRefreshMetrics();
    } catch (e) {
      console.error('Failed to mark notification unread:', e);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await notificationApi.markAllRead();
      setNotifications(prev => prev.map(n => ({ ...n, IsRead: 1 })));
      if (onRefreshMetrics) onRefreshMetrics();
    } catch (e) {
      console.error('Failed to mark all read:', e);
    } finally {
      setMarkingAll(false);
    }
  };

  const formatRelativeTime = (d) => {
    if (!d) return '';
    const now = new Date();
    const date = new Date(d);
    const diffSec = Math.floor((now - date) / 1000);
    if (diffSec < 60) return t('common.justNow', 'Just now');
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 172800) return t('common.yesterday', 'Yesterday');
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const formatFullDate = (d) => {
    if (!d) return '';
    return new Date(d).toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  };

  const getTypeMeta = (code = '') => {
    switch (code) {
      case 'ISSUE_APPROVED_FOR_DISPATCH':
        return {
          icon: Wrench,
          label: t('notifications.typeDispatchReady', 'Ready to Dispatch'),
          color: 'var(--color-info)',
          bg: 'var(--color-info-bg)',
          border: 'var(--color-info-border)'
        };
      case 'ISSUE_ASSIGNED':
      case 'ASSIGNMENT_REASSIGNED':
        return {
          icon: Wrench,
          label: t('notifications.typeDispatch', 'Work Dispatch'),
          color: 'var(--color-info)',
          bg: 'var(--color-info-bg)',
          border: 'var(--color-info-border)'
        };
      case 'SLA_BREACH':
      case 'SLA_WARNING':
        return {
          icon: ShieldAlert,
          label: t('notifications.typeSla', 'SLA Escalation'),
          color: 'var(--color-error)',
          bg: 'var(--color-error-bg)',
          border: 'var(--color-error-border)'
        };
      case 'APPROVAL_REQUIRED':
      case 'HIGHER_APPROVAL_REQUIRED':
        return {
          icon: CheckSquare,
          label: t('notifications.typeApproval', 'Approval Action'),
          color: 'var(--color-warning)',
          bg: 'var(--color-warning-bg)',
          border: 'var(--color-warning-border)'
        };
      case 'DEPARTMENT_APPROVED':
      case 'APPROVAL_COMPLETED':
      case 'ISSUE_RESOLVED':
        return {
          icon: CheckCircle2,
          label: t('notifications.typeCompleted', 'Completed / Approved'),
          color: 'var(--color-success)',
          bg: 'var(--color-success-bg)',
          border: 'var(--color-success-border)'
        };
      case 'ISSUE_CREATED':
      case 'REQUEST_SUBMITTED':
        return {
          icon: LifeBuoy,
          label: t('notifications.typeTicket', 'Request Update'),
          color: 'var(--color-primary)',
          bg: 'var(--color-primary-subtle)',
          border: 'var(--color-primary-border)'
        };
      default:
        return {
          icon: Bell,
          label: t('notifications.typeSystem', 'System Alert'),
          color: 'var(--color-primary)',
          bg: 'var(--color-primary-subtle)',
          border: 'var(--color-primary-border)'
        };
    }
  };

  const handleItemClick = (n) => {
    if (!n.IsRead) {
      handleMarkRead(n.UserNotificationID);
    }
    setSelectedNotif({ ...n, IsRead: 1 });
  };

  const handleNavigateToResource = (n) => {
    setSelectedNotif(null);
    const type = n?.TypeCode || '';
    const table = n?.TriggeredByTable || '';
    const resourceId = n?.TriggeredByID || '';
    const param = resourceId ? `?id=${resourceId}` : '';

    if (!isStaffRole) {
      navigate(resourceId ? `/issues/my-requests?requestId=${resourceId}` : '/issues/my-requests');
      return;
    }

    if ((type.startsWith('APPROVAL') || type === 'HIGHER_APPROVAL_REQUIRED' || table === 'Approval') && canViewApprovals) {
      navigate(`/approvals/queue${param}`);
    } else if ((type === 'ISSUE_APPROVED_FOR_DISPATCH' || type === 'APPROVAL_COMPLETED') && canViewDispatch) {
      navigate(`/dispatch/queue${param}`);
    } else if ((type === 'ISSUE_ASSIGNED' || type === 'ASSIGNMENT_REASSIGNED') && isTech) {
      navigate(resourceId ? `/technician/request/${resourceId}` : '/technician/assigned');
    } else if ((table === 'SLAClock' || type.startsWith('SLA')) && canViewSla) {
      navigate('/sla/clocks');
    } else {
      navigate(`/issues/tracker${param}`);
    }
  };

  // Filtered list
  const filteredNotifications = notifications.filter(n => {
    if (activeFilter === 'UNREAD' && n.IsRead) return false;
    if (activeFilter === 'DISPATCH' && !n.TypeCode?.includes('ASSIGN') && n.TypeCode !== 'ISSUE_APPROVED_FOR_DISPATCH') return false;
    if (activeFilter === 'APPROVAL' && !n.TypeCode?.includes('APPROVAL')) return false;
    if (activeFilter === 'SLA' && !n.TypeCode?.includes('SLA')) return false;
    if (activeFilter === 'RESOLVED' && !n.TypeCode?.includes('RESOLV') && n.StatusCode !== 'RESOLVED') return false;
    if (activeFilter === 'TICKET' && (!n.TypeCode?.includes('ISSUE') || n.TypeCode?.includes('ASSIGN'))) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = (n.Title || '').toLowerCase().includes(q);
      const matchMsg = (n.MessageText || '').toLowerCase().includes(q);
      const matchType = (n.TypeName || n.TypeCode || '').toLowerCase().includes(q);
      const matchReq = (n.RequestNumber || '').toLowerCase().includes(q);
      return matchTitle || matchMsg || matchType || matchReq;
    }
    return true;
  });

  const unreadTotal = notifications.filter(n => !n.IsRead).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Search & Action Bar */}
      <div className="req-composer-card" style={{
        ...saasSurface,
        padding: '18px 22px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '16px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flex: '1 1 280px', minWidth: 0 }}>
          <div style={{
            width: '42px', height: '42px', borderRadius: '12px', flexShrink: 0,
            background: unreadTotal > 0 ? 'var(--color-error-bg)' : 'var(--color-primary-subtle)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: unreadTotal > 0 ? 'var(--color-error)' : 'var(--color-primary)',
            border: `1px solid ${unreadTotal > 0 ? 'var(--color-error-border)' : 'var(--color-primary-border)'}`
          }}>
            <Bell size={20} />
          </div>

          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, color: 'var(--color-text)', fontSize: '1.0625rem', fontWeight: 700, fontFamily: "'Outfit', sans-serif" }}>
                {t('notifications.inboxTab.title', 'Notification Inbox')}
              </h3>
              {unreadTotal > 0 && (
                <span style={{
                  background: 'var(--color-error)', color: '#fff',
                  padding: '2px 9px', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 700
                }}>
                  {unreadTotal} {t('notifications.unread', 'Unread')}
                </span>
              )}
            </div>
            <p style={{ margin: '2px 0 0', color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>
              {t('notifications.inboxTab.subtitle', 'Ticket status changes, technician updates, and service alerts')}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Search Box */}
          <div style={{ position: 'relative', width: '240px', maxWidth: '100%' }}>
            <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)', pointerEvents: 'none' }} />
            <input
              type="text"
              className="enterprise-input search-input"
              placeholder={t('notifications.inboxTab.searchPlaceholder', 'Search notifications...')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ width: '100%', paddingLeft: '36px', fontSize: '0.875rem', minHeight: '38px' }}
            />
          </div>

          <button
            type="button"
            onClick={loadInbox}
            disabled={loading}
            className="btn btn-secondary"
            style={{ minHeight: '38px', padding: '0 14px', fontSize: '0.875rem', gap: '6px' }}
          >
            <RefreshCw size={14} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            <span>{t('common.refresh', 'Refresh')}</span>
          </button>

          {unreadTotal > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={markingAll}
              className="btn btn-primary"
              style={{ minHeight: '38px', padding: '0 16px', fontSize: '0.875rem', gap: '6px' }}
            >
              <CheckCheck size={15} />
              <span>{t('notifications.inboxTab.markAllRead', 'Mark All Read')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Chips Bar */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        {[
          { id: 'ALL', label: t('notifications.inboxTab.allFilter', 'All Alerts'), count: notifications.length, show: true },
          { id: 'UNREAD', label: t('notifications.inboxTab.unreadOnly', 'Unread Only'), count: unreadTotal, show: true },
          { id: 'TICKET', label: t('notifications.typeTicket', 'Request Updates'), count: notifications.filter(n => n.TypeCode?.includes('ISSUE') && !n.TypeCode?.includes('ASSIGN')).length, show: true },
          { id: 'RESOLVED', label: t('notifications.typeCompleted', 'Resolved'), count: notifications.filter(n => n.TypeCode?.includes('RESOLV') || n.StatusCode === 'RESOLVED').length, show: true },
          { id: 'DISPATCH', label: t('notifications.typeDispatch', 'Work Dispatches'), count: notifications.filter(n => n.TypeCode?.includes('ASSIGN') || n.TypeCode === 'ISSUE_APPROVED_FOR_DISPATCH').length, show: canViewDispatch },
          { id: 'APPROVAL', label: t('nav.approvals', 'Approvals'), count: notifications.filter(n => n.TypeCode?.includes('APPROVAL')).length, show: canViewApprovals },
          { id: 'SLA', label: t('nav.sla', 'SLA Escalations'), count: notifications.filter(n => n.TypeCode?.includes('SLA')).length, show: canViewSla }
        ].filter(chip => chip.show).map(chip => {
          const isActive = activeFilter === chip.id;
          return (
            <button
              type="button"
              key={chip.id}
              onClick={() => setActiveFilter(chip.id)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '8px',
                padding: '7px 14px', borderRadius: '999px',
                fontSize: '0.8125rem', fontWeight: isActive ? 600 : 500,
                background: isActive ? 'var(--color-primary)' : 'var(--color-surface)',
                border: `1px solid ${isActive ? 'var(--color-primary)' : 'var(--color-border)'}`,
                color: isActive ? '#ffffff' : 'var(--color-text-secondary)',
                cursor: 'pointer', transition: 'all 0.16s ease', whiteSpace: 'nowrap'
              }}
            >
              <span>{chip.label}</span>
              <span style={{
                fontSize: '0.75rem', padding: '1px 7px', borderRadius: '999px',
                background: isActive ? 'rgba(255,255,255,0.22)' : 'var(--color-elevated)',
                color: isActive ? '#ffffff' : 'var(--color-text-muted)', fontWeight: 600
              }}>
                {chip.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Notification Items List */}
      <div className="req-composer-card" style={{ ...saasSurface, padding: '18px 20px' }}>
        {loading ? (
          <div style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: '56px 0' }}>
            <RefreshCw size={26} style={{ animation: 'spin 1s linear infinite', margin: '0 auto 12px', color: 'var(--color-primary)' }} />
            <span style={{ fontSize: '0.875rem' }}>{t('notifications.loadingInbox', 'Loading notification inbox...')}</span>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: '56px 20px' }}>
            <Bell size={40} style={{ margin: '0 auto 12px', color: 'var(--color-text-muted)', opacity: 0.45 }} />
            <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--color-text)' }}>
              {t('notifications.inboxTab.emptyTitle', 'No notifications in this view')}
            </div>
            <div style={{ fontSize: '0.875rem', marginTop: '4px', color: 'var(--color-text-secondary)' }}>
              {searchQuery ? t('notifications.tryClearingSearch', 'Try clearing your search query') : t('notifications.inboxTab.emptyDesc', 'You are all caught up! No alerts awaiting response.')}
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {filteredNotifications.map((n, i) => {
              const meta = getTypeMeta(n.TypeCode);
              const IconComp = meta.icon;
              const isUnread = !n.IsRead;

              return (
                <div
                  key={n.UserNotificationID || i}
                  onClick={() => handleItemClick(n)}
                  className="transition-all"
                  style={{
                    background: isUnread ? 'var(--color-primary-subtle)' : 'var(--color-elevated)',
                    border: `1px solid ${isUnread ? 'var(--color-primary-border)' : 'var(--color-border)'}`,
                    borderLeft: isUnread ? '4px solid var(--color-primary)' : '1px solid var(--color-border)',
                    borderRadius: '14px',
                    padding: '16px 18px',
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '14px',
                    cursor: 'pointer',
                    animation: `fadeInUp 0.22s ease-out ${Math.min(i * 0.03, 0.3)}s both`
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', flex: '1 1 320px', minWidth: 0 }}>
                    {/* Event Icon Badge */}
                    <div style={{
                      width: '40px', height: '40px', borderRadius: '11px',
                      background: meta.bg, border: `1px solid ${meta.border}`,
                      color: meta.color, display: 'flex', alignItems: 'center',
                      justifyContent: 'center', flexShrink: 0, marginTop: '2px'
                    }}>
                      <IconComp size={18} />
                    </div>

                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                        <h4 style={{
                          margin: 0,
                          color: isUnread ? 'var(--color-text)' : 'var(--color-text-secondary)',
                          fontSize: '0.9375rem',
                          fontWeight: isUnread ? 700 : 600
                        }}>
                          {n.Title}
                        </h4>

                        <span style={{
                          background: meta.bg, color: meta.color,
                          padding: '2px 8px', borderRadius: '6px', fontSize: '0.75rem',
                          fontWeight: 600, border: `1px solid ${meta.border}`
                        }}>
                          {meta.label}
                        </span>

                        {n.PriorityCode && (
                          <span style={{
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: '6px',
                            background: n.PriorityCode === 'CRITICAL' ? 'var(--color-error-bg)' : n.PriorityCode === 'HIGH' ? 'var(--color-warning-bg)' : 'var(--color-info-bg)',
                            color: n.PriorityCode === 'CRITICAL' ? 'var(--color-error)' : n.PriorityCode === 'HIGH' ? 'var(--color-warning)' : 'var(--color-info)',
                            border: `1px solid ${n.PriorityCode === 'CRITICAL' ? 'var(--color-error-border)' : n.PriorityCode === 'HIGH' ? 'var(--color-warning-border)' : 'var(--color-info-border)'}`
                          }}>
                            {n.PriorityCode}
                          </span>
                        )}

                        {isUnread && (
                          <span style={{
                            width: '8px', height: '8px', borderRadius: '50%',
                            background: 'var(--color-primary)'
                          }} />
                        )}
                      </div>

                      <p style={{
                        margin: '0 0 10px', color: 'var(--color-text-secondary)',
                        fontSize: '0.875rem', lineHeight: 1.5,
                        display: '-webkit-box', WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical', overflow: 'hidden'
                      }}>
                        {n.MessageText}
                      </p>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--color-text-muted)', fontSize: '0.8125rem' }}>
                          <Clock size={13} />
                          <span title={formatFullDate(n.NotificationDate || n.CreatedDate)}>
                            {formatRelativeTime(n.NotificationDate || n.CreatedDate)}
                          </span>
                        </span>

                        {(n.RequestNumber || n.TriggeredByID) && (
                          <span style={{
                            color: 'var(--color-primary)', fontSize: '0.8125rem', fontWeight: 600,
                            display: 'inline-flex', alignItems: 'center', gap: '4px',
                            background: 'var(--color-primary-subtle)', padding: '2px 8px',
                            borderRadius: '6px', border: '1px solid var(--color-primary-border)'
                          }}>
                            <span>{n.RequestNumber ? `#${n.RequestNumber}` : `Ref #${n.TriggeredByID}`}</span>
                          </span>
                        )}

                        {n.DepartmentName && (
                          <span style={{ color: 'var(--color-text-muted)', fontSize: '0.8125rem', fontWeight: 500 }}>
                            {n.DepartmentName}
                          </span>
                        )}

                        <span style={{ color: 'var(--color-primary)', fontSize: '0.8125rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Eye size={13} /> {t('notifications.viewDetails', 'View Details')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions Column */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    {isUnread && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMarkRead(n.UserNotificationID);
                        }}
                        title={t('notifications.markReadTitle', 'Mark as Read')}
                        style={{
                          background: 'var(--color-primary-subtle)',
                          border: '1px solid var(--color-primary-border)',
                          borderRadius: '8px',
                          padding: '6px 12px',
                          color: 'var(--color-primary)',
                          fontSize: '0.8125rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}
                      >
                        <Check size={14} />
                        <span>{t('notifications.readBtn', 'Mark Read')}</span>
                      </button>
                    )}

                    {(n.TriggeredByID || n.RequestNumber) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleNavigateToResource(n);
                        }}
                        title="Open Resource Directly"
                        className="btn btn-secondary"
                        style={{
                          padding: '6px 12px',
                          minHeight: '34px',
                          fontSize: '0.8125rem',
                          gap: '6px'
                        }}
                      >
                        <span>Open</span>
                        <ExternalLink size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Detail Modal */}
      <NotificationDetailModal
        isOpen={!!selectedNotif}
        notification={selectedNotif}
        onClose={() => setSelectedNotif(null)}
        onMarkRead={handleMarkRead}
        onMarkUnread={handleMarkUnread}
        onNavigateToResource={handleNavigateToResource}
      />

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
