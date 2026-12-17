import React, { useState, useEffect, useMemo } from 'react';
import {
  MessageSquare, Search, Filter, Clock, ChevronRight,
  Loader2, Inbox, AlertCircle, RefreshCw, CheckCircle2,
  AlertTriangle, Flame, Shield, Building2
} from 'lucide-react';
import communicationApi from '../api/communicationApi';

/**
 * ConversationListPanel — Professional Master List of Conversations
 * Filter by All, Unread, High Priority, Open Requests.
 * Instant search, active conversation indicator, priority badges, and unread counters.
 */
export default function ConversationListPanel({
  currentUserId,
  selectedConversationId,
  onSelectConversation
}) {
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('ALL'); // ALL, UNREAD, URGENT, OPEN
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 20;

  const loadConversations = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    try {
      const res = await communicationApi.getUserConversations({ page, limit });
      const raw = res.data?.data;
      const list = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.conversations)
          ? raw.conversations
          : [];
      setConversations(list);
      setTotal(raw?.total ?? list.length);
    } catch (err) {
      console.error('Failed to load conversations:', err);
      setConversations([]);
    } finally {
      if (!isSilent) setLoading(false);
    }
  };

  useEffect(() => {
    loadConversations();
  }, [page]);

  const safeConversations = Array.isArray(conversations) ? conversations : [];

  const filtered = useMemo(() => {
    return safeConversations.filter(c => {
      // Filter tab check
      if (activeFilter === 'UNREAD' && (c.UnreadCount || 0) <= 0) return false;
      if (activeFilter === 'URGENT') {
        const p = (c.RequestPriority || '').toUpperCase();
        if (p !== 'CRITICAL' && p !== 'HIGH') return false;
      }
      if (activeFilter === 'OPEN') {
        const s = (c.RequestStatus || '').toUpperCase();
        if (s === 'RESOLVED' || s === 'CLOSED' || s === 'CANCELLED') return false;
      }

      // Search query check
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        (c.Title || '').toLowerCase().includes(q) ||
        (c.IssueRequestCode || '').toLowerCase().includes(q) ||
        (c.RequestTitle || '').toLowerCase().includes(q) ||
        (c.TenantName || '').toLowerCase().includes(q) ||
        (c.RequesterName || '').toLowerCase().includes(q)
      );
    });
  }, [safeConversations, activeFilter, searchQuery]);

  const totalUnreadCount = useMemo(() => {
    return safeConversations.reduce((acc, curr) => acc + (curr.UnreadCount || 0), 0);
  }, [safeConversations]);

  const formatTime = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now - d;
    const diffMin = Math.floor(diffMs / 60000);
    const diffHrs = Math.floor(diffMin / 60);
    const diffDays = Math.floor(diffHrs / 24);

    if (diffMin < 1) return 'now';
    if (diffMin < 60) return `${diffMin}m`;
    if (diffHrs < 24) return `${diffHrs}h`;
    if (diffDays === 1) return 'Yday';
    if (diffDays < 7) return `${diffDays}d`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const getPriorityBadge = (p) => {
    const priority = (p || '').toUpperCase();
    if (priority === 'CRITICAL') return { color: 'var(--color-error)', bg: 'var(--color-error-bg)', border: 'var(--color-error-border)', label: 'Critical' };
    if (priority === 'HIGH') return { color: 'var(--color-warning)', bg: 'var(--color-warning-bg)', border: 'var(--color-warning-border)', label: 'High' };
    if (priority === 'MEDIUM') return { color: 'var(--color-info)', bg: 'var(--color-info-bg)', border: 'var(--color-info-border)', label: 'Med' };
    return { color: 'var(--color-success)', bg: 'var(--color-success-bg)', border: 'var(--color-success-border)', label: 'Low' };
  };

  const getStatusBadge = (s) => {
    const status = (s || '').toUpperCase();
    if (status === 'RESOLVED' || status === 'CLOSED') {
      return { bg: 'var(--color-success-bg)', color: 'var(--color-success)', border: 'var(--color-success-border)' };
    }
    if (status === 'IN_PROGRESS' || status === 'ASSIGNED') {
      return { bg: 'var(--color-primary-subtle)', color: 'var(--color-primary)', border: 'var(--color-primary-border)' };
    }
    if (status === 'CANCELLED') {
      return { bg: 'var(--color-error-bg)', color: 'var(--color-error)', border: 'var(--color-error-border)' };
    }
    return { bg: 'var(--color-warning-bg)', color: 'var(--color-warning)', border: 'var(--color-warning-border)' };
  };

  const getInitials = (name) => {
    if (!name) return 'REQ';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  return (
    <div className="req-composer-card" style={{
      display: 'flex', flexDirection: 'column', height: '100%',
      background: 'var(--color-surface)', border: '1px solid var(--color-border)',
      borderRadius: '16px', overflow: 'hidden', boxShadow: 'var(--shadow-sm)'
    }}>
      {/* ── Header ── */}
      <div style={{
        padding: '16px 18px', borderBottom: '1px solid var(--color-border-subtle)',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        background: 'var(--color-elevated)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            padding: '9px', borderRadius: '11px',
            background: 'var(--color-primary-subtle)', border: '1px solid var(--color-primary-border)',
            color: 'var(--color-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <Inbox size={18} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--color-text)', fontFamily: "'Outfit', sans-serif" }}>
              Discussions
            </div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)' }}>
              {safeConversations.length} active ticket thread{safeConversations.length !== 1 ? 's' : ''}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => loadConversations(false)}
          disabled={loading}
          title="Refresh discussions"
          className="btn btn-secondary"
          style={{
            padding: '7px 10px', minHeight: '34px'
          }}
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
        </button>
      </div>

      {/* ── Search Bar ── */}
      <div style={{
        padding: '12px 14px', borderBottom: '1px solid var(--color-border-subtle)',
        background: 'var(--color-surface)', position: 'relative'
      }}>
        <div style={{ position: 'relative' }}>
          <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)', pointerEvents: 'none' }} />
          <input
            type="text"
            className="enterprise-input search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search code, title, requester..."
            style={{ width: '100%', paddingLeft: '34px', paddingRight: searchQuery ? '30px' : '12px', fontSize: '0.875rem', minHeight: '38px' }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              style={{
                position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)',
                background: 'none', border: 'none', color: 'var(--color-text-muted)',
                cursor: 'pointer', fontSize: '0.8125rem', padding: '0 4px'
              }}
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* ── Filter Chips ── */}
      <div style={{
        padding: '10px 14px', display: 'flex', gap: '6px',
        borderBottom: '1px solid var(--color-border-subtle)', flexWrap: 'wrap',
        background: 'var(--color-elevated)'
      }}>
        {[
          { id: 'ALL', label: 'All' },
          { id: 'UNREAD', label: `Unread (${totalUnreadCount})`, highlight: totalUnreadCount > 0 },
          { id: 'URGENT', label: 'High Priority' },
          { id: 'OPEN', label: 'Open' }
        ].map((tab) => {
          const isActive = activeFilter === tab.id;
          return (
            <button
              type="button"
              key={tab.id}
              onClick={() => setActiveFilter(tab.id)}
              style={{
                padding: '5px 11px', borderRadius: '999px', border: '1px solid',
                fontSize: '0.78125rem', fontWeight: isActive ? 600 : 500,
                cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.15s ease',
                background: isActive ? 'var(--color-primary)' : 'var(--color-surface)',
                borderColor: isActive ? 'var(--color-primary)' : 'var(--color-border)',
                color: isActive ? '#ffffff' : (tab.highlight ? 'var(--color-error)' : 'var(--color-text-secondary)')
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ── Conversation Cards List ── */}
      <div style={{
        flex: 1, overflowY: 'auto', padding: '10px 12px',
        display: 'flex', flexDirection: 'column', gap: '8px'
      }}>
        {loading && safeConversations.length === 0 ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '50px' }}>
            <Loader2 size={24} className="spin" color="var(--color-primary)" />
          </div>
        ) : filtered.length === 0 ? (
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', padding: '50px 20px', textAlign: 'center'
          }}>
            <MessageSquare size={32} style={{ color: 'var(--color-text-muted)', opacity: 0.45 }} />
            <div style={{ fontWeight: 700, fontSize: '0.9375rem', color: 'var(--color-text)', marginTop: '12px' }}>
              {searchQuery ? 'No matching discussions' : 'No conversations found'}
            </div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)', marginTop: '4px', maxWidth: '240px' }}>
              {searchQuery ? 'Try modifying your search or clearing filters.' : 'Requests with active messages will appear here.'}
            </div>
          </div>
        ) : (
          filtered.map((conv) => {
            const isSelected = selectedConversationId && (
              Number(selectedConversationId) === Number(conv.ConversationID) ||
              Number(selectedConversationId) === Number(conv.ReferenceIssueRequestID)
            );
            const statusStyle = getStatusBadge(conv.RequestStatus);
            const priorityBadge = getPriorityBadge(conv.RequestPriority);
            const hasUnread = Number(conv.UnreadCount || 0) > 0;

            return (
              <div
                key={conv.ConversationID || conv.ReferenceIssueRequestID}
                onClick={() => onSelectConversation?.(conv)}
                style={{
                  padding: '13px 14px', borderRadius: '12px',
                  background: isSelected
                    ? 'var(--color-primary-subtle)'
                    : (hasUnread ? 'var(--color-elevated)' : 'var(--color-surface)'),
                  border: isSelected
                    ? '1.5px solid var(--color-primary)'
                    : (hasUnread ? '1px solid var(--color-primary-border)' : '1px solid var(--color-border)'),
                  cursor: 'pointer', transition: 'all 0.16s ease',
                  borderLeft: isSelected ? '4px solid var(--color-primary)' : undefined
                }}
              >
                {/* Top Row: Code, Priority, Status, Time */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    {conv.IssueRequestCode && (
                      <span style={{
                        fontFamily: "'Fira Code', monospace", fontWeight: 700, fontSize: '0.75rem',
                        padding: '2px 6px', borderRadius: '5px',
                        background: 'var(--color-primary-subtle)', color: 'var(--color-primary)',
                        border: '1px solid var(--color-primary-border)'
                      }}>
                        {conv.IssueRequestCode}
                      </span>
                    )}

                    {conv.RequestPriority && (
                      <span style={{
                        fontSize: '0.75rem', fontWeight: 600, padding: '2px 6px',
                        borderRadius: '5px', background: priorityBadge.bg, color: priorityBadge.color,
                        border: `1px solid ${priorityBadge.border}`
                      }}>
                        {priorityBadge.label}
                      </span>
                    )}

                    {conv.RequestStatus && (
                      <span style={{
                        fontSize: '0.75rem', fontWeight: 600, padding: '2px 6px',
                        borderRadius: '5px', background: statusStyle.bg, color: statusStyle.color,
                        border: `1px solid ${statusStyle.border}`
                      }}>
                        {conv.RequestStatus}
                      </span>
                    )}
                  </div>

                  <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>
                    {formatTime(conv.LastMessageAt || conv.CreatedDate)}
                  </span>
                </div>

                {/* Middle Row: Title */}
                <div style={{
                  fontWeight: hasUnread ? 700 : 600,
                  fontSize: '0.9375rem',
                  color: isSelected ? 'var(--color-primary)' : 'var(--color-text)',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  marginBottom: '6px'
                }}>
                  {conv.RequestTitle || conv.Title || 'Service Request'}
                </div>

                {/* Bottom Row: Context & Unread counter */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: '5px',
                    fontSize: '0.8125rem', color: 'var(--color-text-muted)',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                  }}>
                    {conv.TenantName && (
                      <span>{conv.TenantName}</span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    {hasUnread && (
                      <span style={{
                        padding: '2px 7px', borderRadius: '999px', fontSize: '0.75rem',
                        fontWeight: 700, background: 'var(--color-error)', color: '#ffffff'
                      }}>
                        {conv.UnreadCount} new
                      </span>
                    )}
                    <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      {conv.MessageCount || 0} msgs
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ── Pagination ── */}
      {total > limit && (
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '10px 14px', borderTop: '1px solid var(--color-border-subtle)',
          background: 'var(--color-elevated)', fontSize: '0.8125rem'
        }}>
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage(p => p - 1)}
            className="btn btn-secondary"
            style={{ padding: '4px 10px', minHeight: '30px', fontSize: '0.8125rem' }}
          >
            ← Prev
          </button>
          <span style={{ color: 'var(--color-text-muted)' }}>
            Page {page} of {Math.ceil(total / limit)}
          </span>
          <button
            type="button"
            disabled={page * limit >= total}
            onClick={() => setPage(p => p + 1)}
            className="btn btn-secondary"
            style={{ padding: '4px 10px', minHeight: '30px', fontSize: '0.8125rem' }}
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
