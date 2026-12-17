import React, { useState, useEffect } from 'react';
import {
  Clock, Plus, CheckCircle2, Calendar, User, X,
  Search, Filter, AlertTriangle, ArrowRight, Loader2,
  FileText, ChevronDown, Check, Sparkles, RefreshCw
} from 'lucide-react';
import notificationApi from '../api/notificationApi';
import issueManagementApi from '../../issue-management/api/issueManagementApi';
import { SelectDropdown } from '../../../components/common/SelectDropdown';
import { useAuth } from '../../authentication/contexts/AuthContext';
import { usePermissionContext } from '../../role-permission-management/contexts/PermissionContext';

const saasSurface = {
  background: 'var(--color-surface)',
  border: '1px solid var(--color-border)',
  borderRadius: '16px',
  padding: '22px',
  boxShadow: 'var(--shadow-sm)'
};

export default function NotifRemindersTab({ onRefreshMetrics }) {
  const { user } = useAuth();
  const { isParkAdmin, isTechnician, hasPermission } = usePermissionContext();
  const [reminders, setReminders] = useState([]);
  const [requestsList, setRequestsList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [completingId, setCompletingId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [activeFilter, setActiveFilter] = useState('ALL'); // ALL, PENDING, DUE_SOON, OVERDUE, COMPLETED
  const [searchQuery, setSearchQuery] = useState('');

  const [form, setForm] = useState({
    Title: '',
    MessageText: '',
    ReminderDateTime: '',
    LinkedIssueRequestID: ''
  });
  const [submitting, setSubmitting] = useState(false);

  const currentUserId = user?.UserID || user?.userId || user?.id;

  const loadReminders = async () => {
    setLoading(true);
    try {
      const res = await notificationApi.getReminders();
      const raw = res.data?.data || [];
      const list = Array.isArray(raw) ? raw : [];
      // Scope UI view strictly to the active session user who created the reminder
      const scoped = currentUserId
        ? list.filter(r => !r.CreatedBy || Number(r.CreatedBy) === Number(currentUserId))
        : list;
      setReminders(scoped);
    } catch (e) {
      console.error('Failed to load reminders:', e);
      setReminders([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReminders();
  }, [currentUserId]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && showModal) {
        setShowModal(false);
      }
    };
    if (showModal) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showModal]);

  // Fetch requests list for the dropdown (scoped for Employees/Tenant Reps)
  useEffect(() => {
    const fetchIssues = async () => {
      try {
        const isStaff = Boolean(isParkAdmin || isTechnician || hasPermission?.('ISSUE.VIEW_ALL') || hasPermission?.('DISPATCH.VIEW'));
        const userId = user?.UserID || user?.userId || user?.id;
        const params = { limit: 100 };
        if (!isStaff && userId) {
          params.requesterUserId = userId;
        }
        const res = await issueManagementApi.getIssues(params);
        const list = res.data?.data?.issues || res.data?.data || [];
        setRequestsList(Array.isArray(list) ? list : []);
      } catch (err) {
        console.error('Failed to load requests for reminder selector:', err);
      }
    };
    fetchIssues();
  }, [isParkAdmin, isTechnician, hasPermission, user]);

  const handleCreate = async (e) => {
    e?.preventDefault();
    if (!form.Title.trim() || !form.ReminderDateTime || submitting) return;
    setSubmitting(true);
    try {
      await notificationApi.createReminder({
        Title: form.Title.trim(),
        MessageText: form.MessageText.trim(),
        ReminderDateTime: form.ReminderDateTime.replace('T', ' '),
        LinkedIssueRequestID: form.LinkedIssueRequestID ? Number(form.LinkedIssueRequestID) : null
      });
      setForm({ Title: '', MessageText: '', ReminderDateTime: '', LinkedIssueRequestID: '' });
      setShowModal(false);
      await loadReminders();
      if (onRefreshMetrics) onRefreshMetrics();
    } catch (e) {
      console.error('Failed to create reminder:', e);
    } finally {
      setSubmitting(false);
    }
  };

  const handleComplete = async (id) => {
    setCompletingId(id);
    try {
      await notificationApi.completeReminder(id);
      await loadReminders();
      if (onRefreshMetrics) onRefreshMetrics();
    } catch (e) {
      console.error('Failed to complete reminder:', e);
    } finally {
      setCompletingId(null);
    }
  };

  const formatDate = (d) => {
    if (!d) return '';
    return new Date(d).toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  };

  const getUrgencyStatus = (reminder) => {
    if (reminder.Status === 'COMPLETED') {
      return {
        label: 'COMPLETED',
        color: 'var(--color-success)',
        bg: 'var(--color-success-bg)',
        border: 'var(--color-success-border)'
      };
    }
    const due = new Date(reminder.ReminderDateTime);
    const now = new Date();
    const diffHours = (due - now) / (1000 * 60 * 60);

    if (diffHours < 0) {
      return {
        label: 'OVERDUE',
        color: 'var(--color-error)',
        bg: 'var(--color-error-bg)',
        border: 'var(--color-error-border)',
        pulse: true
      };
    }
    if (diffHours <= 24) {
      return {
        label: 'DUE TODAY',
        color: 'var(--color-warning)',
        bg: 'var(--color-warning-bg)',
        border: 'var(--color-warning-border)'
      };
    }
    return {
      label: 'UPCOMING',
      color: 'var(--color-primary)',
      bg: 'var(--color-primary-subtle)',
      border: 'var(--color-primary-border)'
    };
  };

  // Filter reminders
  const filteredReminders = reminders.filter(r => {
    const isCompleted = r.Status === 'COMPLETED';
    const due = new Date(r.ReminderDateTime);
    const now = new Date();
    const isOverdue = !isCompleted && due < now;
    const isDueSoon = !isCompleted && !isOverdue && (due - now) <= 24 * 3600 * 1000;

    if (activeFilter === 'PENDING' && isCompleted) return false;
    if (activeFilter === 'COMPLETED' && !isCompleted) return false;
    if (activeFilter === 'OVERDUE' && !isOverdue) return false;
    if (activeFilter === 'DUE_SOON' && !isDueSoon && !isOverdue) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = (r.Title || '').toLowerCase().includes(q);
      const matchMsg = (r.MessageText || '').toLowerCase().includes(q);
      const matchActor = (r.CreatorName || '').toLowerCase().includes(q);
      return matchTitle || matchMsg || matchActor;
    }
    return true;
  });

  const pendingCount = reminders.filter(r => r.Status !== 'COMPLETED').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header Bar */}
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
            background: 'var(--color-warning-bg)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--color-warning)', border: '1px solid var(--color-warning-border)'
          }}>
            <Clock size={20} />
          </div>

          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, color: 'var(--color-text)', fontSize: '1.0625rem', fontWeight: 700, fontFamily: "'Outfit', sans-serif" }}>
                Task & Follow-up Reminders
              </h3>
              <span style={{
                background: 'var(--color-warning-bg)', color: 'var(--color-warning)',
                padding: '2px 9px', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 700,
                border: '1px solid var(--color-warning-border)'
              }}>
                {pendingCount} Active
              </span>
            </div>
            <p style={{ margin: '2px 0 0', color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>
              Schedule personal reminders for request follow-ups and key deadlines
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Search Box */}
          <div style={{ position: 'relative', width: '220px', maxWidth: '100%' }}>
            <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)', pointerEvents: 'none' }} />
            <input
              type="text"
              className="enterprise-input search-input"
              placeholder="Search reminders..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ width: '100%', paddingLeft: '36px', fontSize: '0.875rem', minHeight: '38px' }}
            />
          </div>

          <button
            type="button"
            onClick={loadReminders}
            disabled={loading}
            className="btn btn-secondary"
            style={{ minHeight: '38px', padding: '0 14px', fontSize: '0.875rem', gap: '6px' }}
          >
            <RefreshCw size={14} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="btn btn-primary"
            style={{ minHeight: '38px', padding: '0 16px', fontSize: '0.875rem', gap: '6px' }}
          >
            <Plus size={16} />
            <span>New Reminder</span>
          </button>
        </div>
      </div>

      {/* Filter Chips */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        {[
          { id: 'ALL', label: 'All Reminders', count: reminders.length },
          { id: 'PENDING', label: 'Pending', count: pendingCount },
          { id: 'DUE_SOON', label: 'Due Today', count: reminders.filter(r => r.Status !== 'COMPLETED' && (new Date(r.ReminderDateTime) - new Date()) <= 24 * 3600 * 1000).length },
          { id: 'COMPLETED', label: 'Completed', count: reminders.filter(r => r.Status === 'COMPLETED').length }
        ].map(chip => {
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

      {/* Reminders Cards Grid */}
      {loading ? (
        <div className="req-composer-card" style={{ ...saasSurface, textAlign: 'center', color: 'var(--color-text-muted)', padding: '56px 0' }}>
          <RefreshCw size={26} style={{ animation: 'spin 1s linear infinite', margin: '0 auto 12px', color: 'var(--color-primary)' }} />
          <span style={{ fontSize: '0.875rem' }}>Loading reminders...</span>
        </div>
      ) : filteredReminders.length === 0 ? (
        <div className="req-composer-card" style={{ ...saasSurface, textAlign: 'center', padding: '56px 20px', color: 'var(--color-text-muted)' }}>
          <Clock size={40} style={{ margin: '0 auto 12px', opacity: 0.45 }} />
          <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--color-text)' }}>
            No reminders found in this category
          </div>
          <div style={{ fontSize: '0.875rem', marginTop: '4px', color: 'var(--color-text-secondary)' }}>
            Click &ldquo;New Reminder&rdquo; above to schedule a follow-up alert.
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: '16px' }}>
          {filteredReminders.map((r, i) => {
            const urgency = getUrgencyStatus(r);
            const isCompleted = r.Status === 'COMPLETED';

            return (
              <div
                key={r.NotificationReminderID || i}
                className="req-composer-card transition-all"
                style={{
                  ...saasSurface,
                  position: 'relative',
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  border: isCompleted ? '1px solid var(--color-border)' : `1px solid ${urgency.border}`,
                  opacity: isCompleted ? 0.72 : 1,
                  animation: `fadeInUp 0.22s ease-out ${Math.min(i * 0.04, 0.3)}s both`
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', marginBottom: '10px' }}>
                    <h4 style={{
                      margin: 0, color: 'var(--color-text)',
                      fontSize: '1rem', fontWeight: 700,
                      textDecoration: isCompleted ? 'line-through' : 'none'
                    }}>
                      {r.Title}
                    </h4>

                    <span style={{
                      background: urgency.bg, color: urgency.color,
                      border: `1px solid ${urgency.border}`,
                      padding: '2px 8px', borderRadius: '6px', fontSize: '0.75rem',
                      fontWeight: 700, whiteSpace: 'nowrap'
                    }}>
                      {urgency.label}
                    </span>
                  </div>

                  {r.MessageText && (
                    <p style={{
                      margin: '0 0 14px', color: 'var(--color-text-secondary)',
                      fontSize: '0.875rem', lineHeight: 1.55,
                      whiteSpace: 'pre-wrap'
                    }}>
                      {r.MessageText}
                    </p>
                  )}
                </div>

                <div style={{
                  paddingTop: '14px',
                  borderTop: '1px solid var(--color-border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px'
                }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span style={{
                      fontSize: '0.8125rem', color: urgency.color, fontWeight: 600,
                      display: 'flex', alignItems: 'center', gap: '5px'
                    }}>
                      <Calendar size={13} />
                      <span>{formatDate(r.ReminderDateTime)}</span>
                    </span>

                    {r.LinkedIssueRequestID && (
                      <span style={{
                        fontSize: '0.8125rem', color: 'var(--color-primary)', fontWeight: 600,
                        display: 'flex', alignItems: 'center', gap: '4px'
                      }}>
                        <FileText size={12} />
                        <span>Linked Request #{r.LinkedIssueRequestID}</span>
                      </span>
                    )}
                  </div>

                  {!isCompleted && (
                    <button
                      type="button"
                      onClick={() => handleComplete(r.NotificationReminderID)}
                      disabled={completingId === r.NotificationReminderID}
                      style={{
                        padding: '6px 14px', borderRadius: '8px',
                        background: 'var(--color-success-bg)', color: 'var(--color-success)',
                        border: '1px solid var(--color-success-border)',
                        fontSize: '0.8125rem', fontWeight: 600, cursor: 'pointer',
                        display: 'inline-flex', alignItems: 'center', gap: '5px',
                        transition: 'all 0.16s'
                      }}
                    >
                      {completingId === r.NotificationReminderID ? (
                        <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                      ) : (
                        <Check size={14} />
                      )}
                      <span>Mark Done</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Reminder Modal */}
      {showModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'var(--modal-backdrop, rgba(16, 20, 24, 0.72))',
          backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center',
          justifyContent: 'center', zIndex: 10000, padding: '20px'
        }} onClick={() => setShowModal(false)}>
          <div style={{
            ...saasSurface, width: '500px', maxWidth: '100%',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-lg)',
            animation: 'fadeInUp 0.22s ease-out'
          }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '40px', height: '40px', borderRadius: '10px',
                  background: 'var(--color-primary-subtle)', color: 'var(--color-primary)',
                  border: '1px solid var(--color-primary-border)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <Clock size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, color: 'var(--color-text)', fontSize: '1.125rem', fontWeight: 700, fontFamily: "'Outfit', sans-serif" }}>
                    Schedule Reminder
                  </h3>
                  <span style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
                    Set a date and time for a follow-up alert
                  </span>
                </div>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="btn-icon touch-target-sm"
                aria-label="Close dialog"
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '6px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: 'var(--color-text)', marginBottom: '6px' }}>
                  Reminder Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Check UPS battery backup voltage"
                  value={form.Title}
                  onChange={(e) => setForm({ ...form, Title: e.target.value })}
                  className="enterprise-input"
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: 'var(--color-text)', marginBottom: '6px' }}>
                  Scheduled Trigger Date & Time *
                </label>
                <input
                  type="datetime-local"
                  required
                  value={form.ReminderDateTime}
                  onChange={(e) => setForm({ ...form, ReminderDateTime: e.target.value })}
                  className="enterprise-input"
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: 'var(--color-text)', marginBottom: '6px' }}>
                  Link to Ticket / Service Request (Optional)
                </label>
                <SelectDropdown
                  value={form.LinkedIssueRequestID}
                  onChange={(val) => setForm({ ...form, LinkedIssueRequestID: val })}
                  options={requestsList.map(r => {
                    const id = String(r.IssueRequestID || r.RequestID);
                    const code = r.IssueRequestCode || r.RequestCode || `REQ-${id}`;
                    return {
                      value: id,
                      label: (r.Title || '').slice(0, 60),
                      badge: code
                    };
                  })}
                  placeholder="No linked ticket (General Reminder)"
                  clearable
                  clearLabel="No linked ticket (General Reminder)"
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: 'var(--color-text)', marginBottom: '6px' }}>
                  Notes / Detailed Description
                </label>
                <textarea
                  rows={3}
                  placeholder="Additional context or follow-up notes..."
                  value={form.MessageText}
                  onChange={(e) => setForm({ ...form, MessageText: e.target.value })}
                  className="enterprise-input"
                  style={{ resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn btn-secondary"
                  style={{ minHeight: '40px', padding: '0 18px', fontSize: '0.875rem' }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting || !form.Title.trim() || !form.ReminderDateTime}
                  className="btn btn-primary"
                  style={{
                    minHeight: '40px',
                    padding: '0 20px',
                    fontSize: '0.875rem',
                    gap: '8px'
                  }}
                >
                  {submitting ? (
                    <>
                      <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} />
                      <span>Scheduling...</span>
                    </>
                  ) : (
                    <>
                      <Check size={16} />
                      <span>Create Reminder</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
