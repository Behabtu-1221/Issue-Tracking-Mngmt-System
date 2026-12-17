import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  History, Search, Filter, RefreshCw, Calendar, CheckCircle2,
  XCircle, Clock, ChevronRight, FileText, ArrowLeft,
  LayoutGrid, List, MoveHorizontal, Eye
} from 'lucide-react';
import issueManagementApi from '../api/issueManagementApi';
import { usePermissionContext } from '../../role-permission-management/contexts/PermissionContext';
import { IssueDetailView } from '../components/IssueDetailView';
import { SelectDropdown } from '../../../components/common/SelectDropdown';
import { useTranslation } from '../../../i18n';

export default function RequestHistoryPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = usePermissionContext();

  const [historyItems, setHistoryItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL_HISTORY');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [viewMode, setViewMode] = useState('table');

  const currentUserId = user?.UserID || user?.userId;

  useEffect(() => {
    if (currentUserId) {
      fetchHistory();
    }
  }, [currentUserId]);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const res = await issueManagementApi.getIssues({ requesterUserId: currentUserId, limit: 200 });
      const data = res.data?.data?.issues || res.data?.data || [];
      setHistoryItems(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load request history:', err);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (statusStr) => {
    const status = (statusStr || '').toUpperCase();
    switch (status) {
      case 'RESOLVED':
        return { label: t('issues.statusResolved', 'Resolved'), className: 'status-badge status-resolved' };
      case 'CLOSED':
        return { label: t('issues.statusClosed', 'Closed'), className: 'status-badge status-closed' };
      case 'CANCELLED':
        return { label: t('issues.statusCancelled', 'Cancelled'), className: 'status-badge status-closed' };
      default:
        return { label: statusStr || t('issues.statusOpen', 'Active'), className: 'status-badge status-in-progress' };
    }
  };

  const getPriorityBadge = (priorityStr) => {
    const p = (priorityStr || '').toUpperCase();
    switch (p) {
      case 'CRITICAL':
      case 'URGENT':
        return { label: t('issues.priorityUrgent', 'Urgent'), className: 'priority-chip priority-critical' };
      case 'HIGH':
        return { label: t('issues.priorityHigh', 'High'), className: 'priority-chip priority-high' };
      case 'LOW':
        return { label: t('issues.priorityLow', 'Low'), className: 'priority-chip priority-low' };
      default:
        return { label: t('issues.priorityMedium', 'Medium'), className: 'priority-chip priority-medium' };
    }
  };

  const filteredItems = historyItems.filter(item => {
    const status = (item.StatusCode || item.StatusName || '').toUpperCase();

    if (statusFilter === 'CLOSED' && status !== 'CLOSED') return false;
    if (statusFilter === 'RESOLVED' && status !== 'RESOLVED') return false;
    if (statusFilter === 'CANCELLED' && status !== 'CANCELLED') return false;

    if (priorityFilter !== 'ALL') {
      const pCode = (item.PriorityCode || '').toUpperCase();
      if (priorityFilter === 'URGENT') {
        if (pCode !== 'URGENT' && pCode !== 'CRITICAL') return false;
      } else if (pCode !== priorityFilter) {
        return false;
      }
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const titleMatch = (item.Title || '').toLowerCase().includes(q);
      const codeMatch = (item.IssueRequestCode || '').toLowerCase().includes(q);
      const serviceMatch = (item.ServiceName || '').toLowerCase().includes(q);
      return titleMatch || codeMatch || serviceMatch;
    }
    return true;
  });

  const priorityFilterOptions = [
    { value: 'ALL', label: `${t('common.all', 'All')} ${t('common.priority', 'Priorities')}` },
    { value: 'LOW', label: t('issues.priorityLow', 'Low'), dotColor: '#64748b' },
    { value: 'MEDIUM', label: t('issues.priorityMedium', 'Medium'), dotColor: '#0284c7' },
    { value: 'HIGH', label: t('issues.priorityHigh', 'High'), dotColor: '#d97706' },
    { value: 'URGENT', label: t('issues.priorityUrgent', 'Urgent / Critical'), dotColor: '#dc2626' }
  ];

  if (selectedRequest) {
    return (
      <IssueDetailView
        issue={selectedRequest}
        onBack={() => {
          setSelectedRequest(null);
          fetchHistory();
        }}
        onRefresh={fetchHistory}
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontFamily: "'Outfit', 'Inter', 'Noto Sans Ethiopic', sans-serif", fontSize: 'clamp(1.6rem, 2.6vw, 2rem)', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--color-text)' }}>
            <History size={26} style={{ color: 'var(--color-primary)' }} /> {t('nav.requestHistory', 'Request History')}
          </h1>
          <p style={{ margin: '6px 0 0', color: 'var(--color-text-secondary)', fontSize: '0.9375rem', lineHeight: 1.5 }}>
            {t('issues.historySubtitle', 'Search and filter your submitted requests, resolved tickets, and closed records.')}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="enterprise-card" style={{ padding: '18px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
        
        {/* Status Filters */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { id: 'ALL_HISTORY', label: t('dashboard.allHistory', 'All History') },
            { id: 'RESOLVED', label: t('dashboard.resolvedTickets', 'Resolved Tickets') },
            { id: 'CLOSED', label: t('dashboard.closedTickets', 'Closed Tickets') },
            { id: 'CANCELLED', label: t('dashboard.cancelledRequests', 'Cancelled Requests') }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              style={{
                padding: '6px 14px',
                borderRadius: '16px',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                background: statusFilter === tab.id ? 'var(--color-primary)' : 'var(--color-elevated)',
                color: statusFilter === tab.id ? '#ffffff' : 'var(--color-text-secondary)',
                border: '1px solid ' + (statusFilter === tab.id ? 'var(--color-primary)' : 'var(--color-border)'),
                transition: 'all 0.2s'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Priority Filter & Search */}
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ minWidth: '175px' }}>
            <SelectDropdown
              value={priorityFilter}
              onChange={setPriorityFilter}
              options={priorityFilterOptions}
              searchable={false}
            />
          </div>

          <div style={{ position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)', zIndex: 1, pointerEvents: 'none' }} />
            <input
              type="text"
              placeholder={t('dashboard.searchRequests', 'Search historical tickets...')}
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="search-input enterprise-input"
              style={{ width: '240px' }}
            />
          </div>

          {/* View Mode Toggle */}
          <div style={{
            display: 'flex',
            background: 'var(--color-elevated)',
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
            padding: '3px',
            gap: '2px'
          }}>
            <button
              onClick={() => setViewMode('table')}
              title={t('issues.tableView', 'Table')}
              style={{
                padding: '5px 10px',
                borderRadius: '6px',
                border: 'none',
                background: viewMode === 'table' ? 'var(--color-primary)' : 'transparent',
                color: viewMode === 'table' ? '#fff' : 'var(--text-secondary)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '0.78rem',
                fontWeight: 600,
                transition: 'all 0.2s'
              }}
            >
              <List size={14} /> {t('issues.tableView', 'Table')}
            </button>
            <button
              onClick={() => setViewMode('cards')}
              title={t('issues.cardView', 'Cards')}
              style={{
                padding: '5px 10px',
                borderRadius: '6px',
                border: 'none',
                background: viewMode === 'cards' ? 'var(--color-primary)' : 'transparent',
                color: viewMode === 'cards' ? '#fff' : 'var(--text-secondary)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '0.78rem',
                fontWeight: 600,
                transition: 'all 0.2s'
              }}
            >
              <LayoutGrid size={14} /> {t('issues.cardView', 'Cards')}
            </button>
          </div>

          <button onClick={fetchHistory} className="btn-icon" style={{ padding: '8px', borderRadius: '8px' }} title={t('common.refresh', 'Refresh history')}>
            <RefreshCw size={16} />
          </button>
        </div>

      </div>

      {/* History Container */}
      {viewMode === 'table' ? (
        <div className="enterprise-card" style={{ padding: 0, overflow: 'hidden' }}>
          {/* Table Subheader Bar */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '13px 20px',
            borderBottom: '1px solid var(--color-border)',
            background: 'var(--color-surface)',
            fontSize: '0.875rem',
            color: 'var(--color-text-secondary)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontWeight: 700, color: 'var(--color-text)' }}>{t('nav.requestHistory', 'Request History')}</span>
              <span style={{
                background: 'var(--color-primary-subtle)',
                color: 'var(--color-primary)',
                padding: '2px 10px',
                borderRadius: '999px',
                fontSize: '0.78rem',
                fontWeight: 700
              }}>
                {filteredItems.length} {filteredItems.length === 1 ? t('issues.requestSingle', 'record') : t('issues.requestPlural', 'records')}
              </span>
            </div>
          </div>

          {/* Table with Horizontal Scrollbar */}
          <div className="table-scroll-container" tabIndex={0} role="region" aria-label="Request History Table">
            <table className="custom-table" style={{ width: '100%', minWidth: '1200px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)' }}>
                  <th style={{ padding: '14px 18px', color: 'var(--text-secondary)', fontWeight: '600', minWidth: '220px' }}>{t('issues.requestNumberAndTitle', 'Request # & Title')}</th>
                  <th style={{ padding: '14px 18px', color: 'var(--text-secondary)', fontWeight: '600', minWidth: '180px' }}>{t('issues.serviceAndCategory', 'Service & Category')}</th>
                  <th style={{ padding: '14px 18px', color: 'var(--text-secondary)', fontWeight: '600', minWidth: '130px' }}>{t('common.status', 'Status')}</th>
                  <th style={{ padding: '14px 18px', color: 'var(--text-secondary)', fontWeight: '600', minWidth: '110px' }}>{t('common.priority', 'Priority')}</th>
                  <th style={{ padding: '14px 18px', color: 'var(--text-secondary)', fontWeight: '600', minWidth: '160px' }}>{t('issues.assignedTech', 'Assigned Tech')}</th>
                  <th style={{ padding: '14px 18px', color: 'var(--text-secondary)', fontWeight: '600', minWidth: '130px' }}>{t('issues.submittedDate', 'Submitted Date')}</th>
                  <th style={{ padding: '14px 18px', color: 'var(--text-secondary)', fontWeight: '600', minWidth: '150px' }}>{t('issues.statusResolved', 'Resolved')} / {t('issues.statusClosed', 'Closed')}</th>
                  <th style={{ padding: '14px 18px', color: 'var(--text-secondary)', fontWeight: '600', minWidth: '160px', textAlign: 'right' }}>{t('common.actions', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={{ padding: '14px 18px' }}>
                        <div className="skeleton-box" style={{ width: '80px', height: '16px', marginBottom: '6px' }} />
                        <div className="skeleton-line" style={{ width: '180px', height: '14px' }} />
                      </td>
                      <td style={{ padding: '14px 18px' }}>
                        <div className="skeleton-line" style={{ width: '120px', height: '14px' }} />
                      </td>
                      <td style={{ padding: '14px 18px' }}>
                        <div className="skeleton-box" style={{ width: '80px', height: '22px', borderRadius: '12px' }} />
                      </td>
                      <td style={{ padding: '14px 18px' }}>
                        <div className="skeleton-box" style={{ width: '70px', height: '22px', borderRadius: '12px' }} />
                      </td>
                      <td style={{ padding: '14px 18px' }}>
                        <div className="skeleton-line" style={{ width: '110px', height: '14px' }} />
                      </td>
                      <td style={{ padding: '14px 18px' }}>
                        <div className="skeleton-line" style={{ width: '80px', height: '14px' }} />
                      </td>
                      <td style={{ padding: '14px 18px' }}>
                        <div className="skeleton-line" style={{ width: '60px', height: '14px' }} />
                      </td>
                      <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                        <div className="skeleton-box" style={{ width: '100px', height: '30px', borderRadius: '6px', marginLeft: 'auto' }} />
                      </td>
                    </tr>
                  ))
                ) : filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ padding: '48px 24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      <History size={36} style={{ color: 'var(--accent-primary)', marginBottom: '10px' }} />
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>{t('issues.noRequestsTitle', 'No historical requests found')}</div>
                      <div style={{ fontSize: '0.85rem' }}>
                        {t('issues.noRequestsSubtitle', 'No past records match your selected filters.')}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredItems.map(item => {
                    const badge = getStatusBadge(item.StatusCode || item.StatusName);

                    return (
                      <tr
                        key={item.IssueRequestID || item.id}
                        onClick={() => setSelectedRequest(item)}
                        style={{ borderBottom: '1px solid var(--color-border)', cursor: 'pointer', transition: 'background-color 0.15s ease' }}
                        className="table-row-hover"
                      >
                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ fontWeight: '800', color: 'var(--accent-primary)', fontFamily: 'monospace' }}>
                            {item.IssueRequestCode || `#${item.IssueRequestID}`}
                          </div>
                          <div style={{
                            fontWeight: '600',
                            color: 'var(--text-primary)',
                            marginTop: '2px',
                            maxWidth: '260px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }} title={item.Title}>
                            {item.Title}
                          </div>
                        </td>

                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{item.ServiceName || 'General Service'}</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{item.CategoryName || 'Standard'}</div>
                        </td>

                        <td style={{ padding: '14px 18px' }}>
                          <span className={badge.className}>
                            {badge.label}
                          </span>
                        </td>

                        <td style={{ padding: '14px 18px' }}>
                          <span className={getPriorityBadge(item.PriorityCode).className}>
                            {getPriorityBadge(item.PriorityCode).label}
                          </span>
                        </td>

                        <td style={{ padding: '14px 18px' }}>
                          <span style={{ color: item.AssignedTechnicianName ? 'var(--color-primary)' : 'var(--color-text-muted)', fontWeight: item.AssignedTechnicianName ? 600 : 400 }}>
                            {item.AssignedTechnicianName || '—'}
                          </span>
                        </td>

                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <Calendar size={13} style={{ color: 'var(--color-text-muted)' }} />
                            {new Date(item.CreatedAt || item.RequestDate || Date.now()).toLocaleDateString()}
                          </div>
                        </td>

                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ fontSize: '0.84rem', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <Clock size={13} />
                            {item.ResolvedDateTime ? new Date(item.ResolvedDateTime).toLocaleDateString() : (item.ClosedDateTime ? new Date(item.ClosedDateTime).toLocaleDateString() : '—')}
                          </div>
                        </td>

                        <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                          <button
                            onClick={(e) => { e.stopPropagation(); setSelectedRequest(item); }}
                            className="btn btn-secondary btn-sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                          >
                            <Eye size={14} /> {t('common.viewArchive', 'View Archive')}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Cards View */
        <div className="enterprise-card" style={{ padding: '24px' }}>
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {[1, 2, 3, 4].map(idx => (
                <div key={idx} className="enterprise-card" style={{ padding: '18px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '70%' }}>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <div className="skeleton-box" style={{ width: '80px', height: '18px', borderRadius: '4px' }} />
                      <div className="skeleton-box" style={{ width: '90px', height: '18px', borderRadius: '12px' }} />
                    </div>
                    <div className="skeleton-line" style={{ width: '60%', height: '16px' }} />
                    <div className="skeleton-line" style={{ width: '40%', height: '12px' }} />
                  </div>
                  <div className="skeleton-box" style={{ width: '120px', height: '32px', borderRadius: '8px' }} />
                </div>
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="empty-state-box" style={{ padding: '48px 24px' }}>
              <History size={42} style={{ color: 'var(--color-primary)', marginBottom: '12px' }} />
              <h4 style={{ margin: '0 0 4px', fontSize: '1.05rem', fontWeight: 800, color: 'var(--color-text-main)' }}>{t('issues.noRequestsTitle', 'No historical requests found')}</h4>
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-secondary)', maxWidth: '380px' }}>
                {t('issues.noRequestsSubtitle', 'No past records match your selected filters. Try clearing filter options.')}
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {filteredItems.map(item => {
                const badge = getStatusBadge(item.StatusCode || item.StatusName);

                return (
                  <div
                    key={item.IssueRequestID || item.id}
                    onClick={() => setSelectedRequest(item)}
                    className="enterprise-interactive-card"
                    style={{
                      borderLeft: `4px solid ${
                        item.StatusCode === 'RESOLVED' ? '#10b981' :
                        item.StatusCode === 'CLOSED' ? '#64748b' :
                        item.StatusCode === 'CANCELLED' ? '#ef4444' : '#3b82f6'
                      }`,
                      borderRadius: '14px',
                      padding: '18px 20px',
                      marginBottom: '2px'
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--accent-primary)', fontFamily: 'monospace' }}>
                          {item.IssueRequestCode || `#${item.IssueRequestID}`}
                        </span>

                        <span className={badge.className}>
                          {badge.label}
                        </span>

                        {item.ServiceName && (
                          <span style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)', background: 'var(--color-elevated)', border: '1px solid var(--color-border)', padding: '2px 9px', borderRadius: '6px', fontWeight: 600 }}>
                            {item.ServiceName}
                          </span>
                        )}
                      </div>

                      <h4 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700, color: 'var(--color-text)' }}>
                        {item.Title}
                      </h4>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '20px', fontSize: '0.84rem', color: 'var(--color-text-secondary)', flexWrap: 'wrap' }}>
                        <span>{t('issues.submittedOn', 'Submitted')}: {new Date(item.CreatedAt || item.RequestDate || Date.now()).toLocaleDateString()}</span>
                        <span>{t('issues.assignedTech', 'Assigned Tech')}: <strong style={{ color: item.AssignedTechnicianName ? 'var(--color-primary)' : 'var(--color-text-muted)' }}>{item.AssignedTechnicianName || '—'}</strong></span>
                        <span>{t('issues.statusResolved', 'Resolved')}: {item.ResolvedDateTime ? new Date(item.ResolvedDateTime).toLocaleDateString() : (item.ClosedDateTime ? new Date(item.ClosedDateTime).toLocaleDateString() : '—')}</span>
                      </div>
                    </div>

                    <div>
                      <button className="btn btn-secondary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        {t('common.viewArchive', 'View Archive')} <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
