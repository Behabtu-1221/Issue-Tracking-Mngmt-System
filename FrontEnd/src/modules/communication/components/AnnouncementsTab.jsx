import React, { useState, useEffect, useMemo } from 'react';
import {
  Megaphone, Plus, X, Clock, User, Send, Zap, Trash2,
  Search, Building, Eye, RefreshCw, AlertCircle, Calendar,
  ShieldAlert, Globe, CheckCircle2, AlertTriangle, Layers,
  ChevronRight, Building2, Flame
} from 'lucide-react';
import communicationApi from '../api/communicationApi';
import { tenantApi } from '../../tenant/api/tenantApi';
import { usePermissionContext } from '../../role-permission-management/contexts/PermissionContext';
import ConfirmDialogModal from '../../../components/common/ConfirmDialogModal';
import AlertDialogModal from '../../../components/common/AlertDialogModal';
import { FormField } from '../../../components/common/FormField';
import { ActionButton } from '../../../components/common/ActionButton';
import { SelectDropdown } from '../../../components/common/SelectDropdown';

export default function AnnouncementsTab() {
  const { user, isParkAdmin, isCompanyAdmin, hasPermission } = usePermissionContext();
  const canPublish = isParkAdmin || isCompanyAdmin || hasPermission('Communication.Manage') || hasPermission('Building.Read');

  const [announcements, setAnnouncements] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [showModal, setShowModal] = useState(false);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [form, setForm] = useState({
    Title: '',
    Message: '',
    Priority: 'NORMAL',
    Category: 'GENERAL',
    TargetTenantID: ''
  });
  const [formErrors, setFormErrors] = useState({});

  // Glass Modal States
  const [confirmConfig, setConfirmConfig] = useState({
    isOpen: false, title: '', message: '', type: 'danger', confirmText: 'Delete', onConfirm: null
  });
  const [alertConfig, setAlertConfig] = useState({
    isOpen: false, title: '', message: '', type: 'error'
  });

  const showAlert = (title, message, type = 'error') => {
    setAlertConfig({ isOpen: true, title, message, type });
  };

  const loadAnnouncements = async () => {
    setLoading(true);
    try {
      const res = await communicationApi.getAnnouncements();
      const raw = res.data?.data;
      const list = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.announcements)
          ? raw.announcements
          : [];
      setAnnouncements(list);
    } catch (e) {
      console.error('Failed to load announcements:', e);
      setAnnouncements([]);
    } finally {
      setLoading(false);
    }
  };

  const loadTenants = async () => {
    if (!canPublish) return;
    try {
      const res = await tenantApi.getTenants({ limit: 100 });
      const list = res.data?.data?.tenants || res.data?.data || [];
      setTenants(Array.isArray(list) ? list : []);
    } catch (e) {
      console.warn('Could not load tenants for announcement targeting:', e);
    }
  };

  useEffect(() => {
    loadAnnouncements();
    loadTenants();
  }, [canPublish]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (selectedAnnouncement) setSelectedAnnouncement(null);
        if (showModal) setShowModal(false);
      }
    };
    if (selectedAnnouncement || showModal) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedAnnouncement, showModal]);

  const handleCreate = async (e) => {
    e?.preventDefault();
    const errors = {};
    if (!form.Title.trim()) errors.Title = 'Announcement headline is required';
    if (!form.Message.trim()) errors.Message = 'Announcement body content is required';

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setSubmitting(true);
    setFormErrors({});
    try {
      await communicationApi.createAnnouncement({
        Title: form.Title.trim(),
        Message: form.Message.trim(),
        Priority: form.Priority,
        Category: form.Category,
        TargetTenantID: form.TargetTenantID ? parseInt(form.TargetTenantID) : null
      });

      setForm({ Title: '', Message: '', Priority: 'NORMAL', Category: 'GENERAL', TargetTenantID: '' });
      setShowModal(false);
      await loadAnnouncements();
    } catch (e) {
      const msg = e.response?.data?.message || 'Failed to publish broadcast announcement';
      showAlert('Publish Failed', msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (id, title, e) => {
    e?.stopPropagation();
    setConfirmConfig({
      isOpen: true,
      title: 'Delete Broadcast Announcement',
      message: `Are you sure you want to permanently remove announcement "${title}"? This cannot be undone.`,
      type: 'danger',
      confirmText: 'Delete Announcement',
      onConfirm: async () => {
        try {
          setConfirmConfig(prev => ({ ...prev, isOpen: false }));
          await communicationApi.deleteAnnouncement(id);
          if (selectedAnnouncement?.AnnouncementID === id) {
            setSelectedAnnouncement(null);
          }
          await loadAnnouncements();
        } catch (e) {
          const msg = e.response?.data?.message || 'Failed to delete announcement';
          showAlert('Action Failed', msg, 'error');
        }
      }
    });
  };

  const formatDate = (d) => {
    if (!d) return '';
    return new Date(d).toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  };

  const safeList = Array.isArray(announcements) ? announcements : [];

  const criticalAnnouncements = useMemo(() => {
    return safeList.filter(a => {
      const p = (a.Priority || '').toUpperCase();
      const t = (a.Title || '').toUpperCase();
      return p === 'CRITICAL' || p === 'EMERGENCY' || t.includes('EMERGENCY') || t.includes('CRITICAL');
    });
  }, [safeList]);

  const filteredAnnouncements = useMemo(() => {
    return safeList.filter((a) => {
      if (selectedCategory !== 'ALL') {
        const cat = (a.Category || '').toUpperCase();
        const p = (a.Priority || '').toUpperCase();
        if (selectedCategory === 'URGENT' && p !== 'CRITICAL' && p !== 'HIGH') return false;
        if (selectedCategory === 'MAINTENANCE' && !cat.includes('MAINT') && !a.Title.toUpperCase().includes('MAINT')) return false;
        if (selectedCategory === 'POLICY' && !cat.includes('POLICY')) return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        (a.Title || '').toLowerCase().includes(q) ||
        (a.Message || '').toLowerCase().includes(q) ||
        (a.AuthorName || '').toLowerCase().includes(q) ||
        (a.TargetTenantName || '').toLowerCase().includes(q)
      );
    });
  }, [safeList, selectedCategory, searchQuery]);

  const getPriorityBadge = (p, title = '') => {
    const priority = (p || '').toUpperCase();
    const t = (title || '').toUpperCase();
    if (priority === 'CRITICAL' || t.includes('EMERGENCY') || t.includes('CRITICAL')) {
      return { label: 'CRITICAL', color: 'var(--color-error)', bg: 'var(--color-error-bg)', border: 'var(--color-error-border)' };
    }
    if (priority === 'HIGH' || t.includes('URGENT')) {
      return { label: 'IMPORTANT', color: 'var(--color-warning)', bg: 'var(--color-warning-bg)', border: 'var(--color-warning-border)' };
    }
    if (priority === 'INFO' || t.includes('NOTICE')) {
      return { label: 'INFO', color: 'var(--color-info)', bg: 'var(--color-info-bg)', border: 'var(--color-info-border)' };
    }
    return { label: 'GENERAL', color: 'var(--color-primary)', bg: 'var(--color-primary-subtle)', border: 'var(--color-primary-border)' };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* ── Emergency Broadcast Alert (if critical announcement exists) ── */}
      {criticalAnnouncements.length > 0 && (
        <div style={{
          padding: '16px 20px', borderRadius: '14px',
          background: 'var(--color-error-bg)',
          border: '1px solid var(--color-error-border)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexWrap: 'wrap', gap: '14px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: '1 1 260px' }}>
            <div style={{
              padding: '10px', borderRadius: '11px', background: 'var(--color-surface)',
              border: '1px solid var(--color-error-border)',
              color: 'var(--color-error)', display: 'flex', alignItems: 'center', flexShrink: 0
            }}>
              <Flame size={20} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{
                display: 'flex', alignItems: 'center', gap: '8px',
                fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-error)', textTransform: 'uppercase', letterSpacing: '0.04em'
              }}>
                <span style={{
                  width: '8px', height: '8px', borderRadius: '50%', background: 'var(--color-error)',
                  display: 'inline-block'
                }} />
                Urgent Notice Active
              </div>
              <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--color-text)', marginTop: '2px', fontFamily: "'Outfit', sans-serif" }}>
                {criticalAnnouncements[0].Title}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSelectedAnnouncement(criticalAnnouncements[0])}
            style={{
              padding: '9px 16px', borderRadius: '10px',
              background: 'var(--color-error)', color: '#ffffff', border: 'none',
              fontWeight: 600, fontSize: '0.875rem', cursor: 'pointer', flexShrink: 0
            }}
          >
            Review Notice
          </button>
        </div>
      )}

      {/* ── Action & Filter Bar ── */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        flexWrap: 'wrap', gap: '14px'
      }}>
        {/* Search */}
        <div style={{ position: 'relative', width: '100%', maxWidth: '380px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)', pointerEvents: 'none' }} />
          <input
            type="text"
            className="enterprise-input search-input"
            placeholder="Search announcements, author, content..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ width: '100%', paddingLeft: '36px', paddingRight: searchQuery ? '34px' : '14px', fontSize: '0.875rem' }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              style={{
                position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)',
                background: 'none', border: 'none', color: 'var(--color-text-muted)', cursor: 'pointer'
              }}
            >
              ✕
            </button>
          )}
        </div>

        {/* Actions (Create + Refresh) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={loadAnnouncements}
            disabled={loading}
            className="btn btn-secondary"
            style={{ minHeight: '40px', padding: '0 16px', fontSize: '0.875rem', gap: '6px' }}
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </button>

          {canPublish && (
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="btn btn-primary"
              style={{ minHeight: '40px', padding: '0 18px', fontSize: '0.875rem', gap: '8px' }}
            >
              <Plus size={17} /> Publish Announcement
            </button>
          )}
        </div>
      </div>

      {/* ── Category Filter Pills ── */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {[
          { id: 'ALL', label: 'All Notices' },
          { id: 'URGENT', label: 'Urgent & Critical' },
          { id: 'MAINTENANCE', label: 'Campus Maintenance' },
          { id: 'POLICY', label: 'Policy & Safety' }
        ].map(cat => {
          const isSelected = selectedCategory === cat.id;
          return (
            <button
              type="button"
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              style={{
                padding: '7px 14px', borderRadius: '999px', border: '1px solid',
                fontSize: '0.8125rem', fontWeight: isSelected ? 600 : 500,
                cursor: 'pointer', transition: 'all 0.16s ease',
                background: isSelected ? 'var(--color-primary)' : 'var(--color-surface)',
                borderColor: isSelected ? 'var(--color-primary)' : 'var(--color-border)',
                color: isSelected ? '#ffffff' : 'var(--color-text-secondary)'
              }}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* ── Announcements Grid ── */}
      {loading && safeList.length === 0 ? (
        <div className="req-composer-card" style={{ padding: '56px', textAlign: 'center', color: 'var(--color-text-muted)', fontSize: '0.875rem' }}>
          Loading announcements...
        </div>
      ) : filteredAnnouncements.length === 0 ? (
        <div className="req-composer-card" style={{
          padding: '56px 20px', textAlign: 'center',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'
        }}>
          <div style={{
            padding: '16px', borderRadius: '50%', background: 'var(--color-warning-bg)',
            border: '1px solid var(--color-warning-border)',
            color: 'var(--color-warning)', marginBottom: '14px'
          }}>
            <Megaphone size={32} />
          </div>
          <div style={{ fontWeight: 700, fontSize: '1.0625rem', color: 'var(--color-text)', fontFamily: "'Outfit', sans-serif" }}>
            {searchQuery ? 'No matching announcements' : 'No announcements published'}
          </div>
          <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)', marginTop: '6px', maxWidth: '380px' }}>
            {canPublish
              ? 'Publish a park-wide or tenant-specific announcement to share operational updates.'
              : 'There are currently no active notices for your campus.'}
          </div>
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))',
          gap: '16px'
        }}>
          {filteredAnnouncements.map((a) => {
            const badge = getPriorityBadge(a.Priority, a.Title);
            const isParkWide = !a.TargetTenantID;

            return (
              <div
                key={a.AnnouncementID}
                onClick={() => setSelectedAnnouncement(a)}
                className="req-composer-card transition-all"
                style={{
                  padding: '20px',
                  display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
                  cursor: 'pointer', position: 'relative'
                }}
              >
                <div>
                  {/* Top Tags: Priority + Target Scope */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{
                        padding: '3px 9px', borderRadius: '6px', fontSize: '0.75rem',
                        fontWeight: 700, color: badge.color, background: badge.bg,
                        border: `1px solid ${badge.border}`
                      }}>
                        {badge.label}
                      </span>

                      <span style={{
                        padding: '3px 9px', borderRadius: '6px', fontSize: '0.75rem',
                        fontWeight: 600,
                        color: isParkWide ? 'var(--color-info)' : 'var(--color-primary)',
                        background: isParkWide ? 'var(--color-info-bg)' : 'var(--color-primary-subtle)',
                        border: `1px solid ${isParkWide ? 'var(--color-info-border)' : 'var(--color-primary-border)'}`,
                        display: 'inline-flex', alignItems: 'center', gap: '4px'
                      }}>
                        {isParkWide ? <Globe size={12} /> : <Building2 size={12} />}
                        {isParkWide ? 'Park-Wide' : (a.TargetTenantName || 'Tenant Target')}
                      </span>
                    </div>

                    {canPublish && (
                      <ActionButton
                        variant="delete"
                        onClick={(e) => handleDelete(a.AnnouncementID, a.Title, e)}
                        title="Delete Announcement"
                      />
                    )}
                  </div>

                  {/* Title */}
                  <h3 style={{
                    margin: '0 0 8px 0', fontSize: '1.0625rem', fontWeight: 700,
                    color: 'var(--color-text)', lineHeight: 1.4, fontFamily: "'Outfit', sans-serif"
                  }}>
                    {a.Title}
                  </h3>

                  {/* Body Preview */}
                  <p style={{
                    margin: '0 0 18px 0', fontSize: '0.875rem', color: 'var(--color-text-secondary)',
                    lineHeight: 1.55, display: '-webkit-box', WebkitLineClamp: 3,
                    WebkitBoxOrient: 'vertical', overflow: 'hidden'
                  }}>
                    {a.Message}
                  </p>
                </div>

                {/* Footer: Author & Date */}
                <div style={{
                  paddingTop: '14px', borderTop: '1px solid var(--color-border-subtle)',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  fontSize: '0.8125rem', color: 'var(--color-text-muted)', gap: '8px', flexWrap: 'wrap'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{
                      width: '24px', height: '24px', borderRadius: '50%',
                      background: 'var(--color-primary-subtle)', color: 'var(--color-primary)',
                      border: '1px solid var(--color-primary-border)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 700, fontSize: '0.75rem'
                    }}>
                      {(a.AuthorName || 'A')[0]}
                    </div>
                    <span>{a.AuthorName || 'Park Operations'}</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Clock size={13} />
                    <span>{formatDate(a.CreatedDate)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Modal 1: Read Full Announcement Modal ── */}
      {selectedAnnouncement && (
        <div
          onClick={() => setSelectedAnnouncement(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 9999,
            background: 'var(--modal-backdrop, rgba(16, 20, 24, 0.72))', backdropFilter: 'blur(8px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="announcement-detail-title"
            className="modal-card req-composer-card"
            style={{
              width: '100%', maxWidth: '640px', background: 'var(--color-surface)',
              borderRadius: '16px', border: '1px solid var(--color-border)',
              padding: '28px', boxShadow: 'var(--shadow-lg)',
              maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', position: 'relative'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {(() => {
                  const b = getPriorityBadge(selectedAnnouncement.Priority, selectedAnnouncement.Title);
                  return (
                    <span style={{
                      padding: '4px 10px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700,
                      color: b.color, background: b.bg, border: `1px solid ${b.border}`
                    }}>
                      {b.label}
                    </span>
                  );
                })()}
                <span style={{
                  padding: '4px 10px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 600,
                  background: 'var(--color-info-bg)', color: 'var(--color-info)', border: '1px solid var(--color-info-border)'
                }}>
                  {selectedAnnouncement.TargetTenantName ? selectedAnnouncement.TargetTenantName : 'Park-Wide Notice'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAnnouncement(null)}
                aria-label="Close modal"
                style={{
                  background: 'none', border: 'none', color: 'var(--color-text-muted)',
                  cursor: 'pointer', fontSize: '1.15rem', padding: '4px'
                }}
              >
                ✕
              </button>
            </div>

            <h2 id="announcement-detail-title" style={{ margin: '0 0 12px 0', fontSize: '1.375rem', fontWeight: 700, color: 'var(--color-text)', fontFamily: "'Outfit', sans-serif" }}>
              {selectedAnnouncement.Title}
            </h2>

            <div style={{
              display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap',
              fontSize: '0.8125rem', color: 'var(--color-text-muted)', marginBottom: '20px',
              paddingBottom: '14px', borderBottom: '1px solid var(--color-border-subtle)'
            }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <User size={14} /> Published by <strong style={{ color: 'var(--color-text)' }}>{selectedAnnouncement.AuthorName || 'Park Operations'}</strong>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <Calendar size={14} /> {formatDate(selectedAnnouncement.CreatedDate)}
              </span>
            </div>

            <div style={{
              fontSize: '0.9375rem', color: 'var(--color-text)', lineHeight: 1.7,
              whiteSpace: 'pre-wrap', marginBottom: '24px'
            }}>
              {selectedAnnouncement.Message}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setSelectedAnnouncement(null)}
                className="btn btn-primary"
                style={{ minHeight: '40px', padding: '0 20px', fontSize: '0.875rem' }}
              >
                Close Notice
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal 2: Publish Broadcast Announcement Modal (Admin/Manager) ── */}
      {showModal && canPublish && (
        <div
          onClick={() => setShowModal(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 9999,
            background: 'var(--modal-backdrop, rgba(16, 20, 24, 0.72))', backdropFilter: 'blur(8px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="announcement-publish-title"
            className="modal-card req-composer-card"
            style={{
              width: '100%', maxWidth: '580px', background: 'var(--color-surface)',
              borderRadius: '16px', border: '1px solid var(--color-border)',
              padding: '28px', boxShadow: 'var(--shadow-lg)',
              maxHeight: '90vh', overflowY: 'auto', position: 'relative'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div>
                <h3 id="announcement-publish-title" style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-text)', fontFamily: "'Outfit', sans-serif" }}>
                  Publish Announcement
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                  Broadcast a notice park-wide or to a specific tenant company.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close dialog"
                style={{
                  background: 'none', border: 'none', color: 'var(--color-text-muted)',
                  cursor: 'pointer', fontSize: '1.15rem'
                }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Title */}
              <FormField
                label="Announcement Headline"
                id="Title"
                required
                icon={Megaphone}
                error={formErrors.Title}
              >
                <input
                  id="Title"
                  type="text"
                  className="enterprise-input"
                  placeholder="e.g. Campus Water Line Repair Scheduled"
                  value={form.Title}
                  onChange={(e) => setForm({ ...form, Title: e.target.value })}
                />
              </FormField>

              {/* Priority & Category Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
                <FormField label="Priority Level" id="Priority" icon={Flame}>
                  <SelectDropdown
                    id="Priority"
                    value={form.Priority}
                    onChange={(val) => setForm({ ...form, Priority: val })}
                    options={[
                      { value: 'NORMAL', label: 'Normal / General', dotColor: 'var(--color-primary)' },
                      { value: 'HIGH', label: 'High / Important', dotColor: 'var(--color-warning)' },
                      { value: 'CRITICAL', label: 'Critical / Emergency', dotColor: 'var(--color-error)' },
                      { value: 'INFO', label: 'Informational Only', dotColor: 'var(--color-info)' }
                    ]}
                  />
                </FormField>

                <FormField label="Category Type" id="Category" icon={Layers}>
                  <SelectDropdown
                    id="Category"
                    value={form.Category}
                    onChange={(val) => setForm({ ...form, Category: val })}
                    options={[
                      { value: 'GENERAL', label: 'General Operations' },
                      { value: 'MAINTENANCE', label: 'Facilities Maintenance' },
                      { value: 'SAFETY', label: 'Safety & Security' },
                      { value: 'POLICY', label: 'Policy & Administrative' }
                    ]}
                  />
                </FormField>
              </div>

              {/* Target Scope */}
              <FormField
                label="Target Audience Scope"
                id="TargetTenantID"
                icon={Globe}
              >
                <SelectDropdown
                  id="TargetTenantID"
                  value={form.TargetTenantID}
                  onChange={(val) => setForm({ ...form, TargetTenantID: val || '' })}
                  searchable={tenants.length > 6}
                  options={[
                    { value: '', label: 'Global (Park-Wide to All Campuses & Tenants)' },
                    ...tenants.map(t => ({
                      value: String(t.TenantID),
                      label: `${t.CompanyName} (${t.TenantCode || 'TNT'})`
                    }))
                  ]}
                />
              </FormField>

              {/* Message Content */}
              <FormField
                label="Announcement Content"
                id="Message"
                required
                icon={Send}
                error={formErrors.Message}
              >
                <textarea
                  id="Message"
                  rows={5}
                  className="enterprise-input"
                  placeholder="Write complete notice details, timeline, and action items..."
                  value={form.Message}
                  onChange={(e) => setForm({ ...form, Message: e.target.value })}
                  style={{ resize: 'vertical', minHeight: '110px' }}
                />
              </FormField>

              {/* Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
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
                  disabled={submitting}
                  className="btn btn-primary"
                  style={{ minHeight: '40px', padding: '0 20px', fontSize: '0.875rem' }}
                >
                  {submitting ? 'Publishing...' : 'Publish Announcement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Glass Modals ── */}
      <ConfirmDialogModal
        isOpen={confirmConfig.isOpen}
        title={confirmConfig.title}
        message={confirmConfig.message}
        type={confirmConfig.type}
        confirmText={confirmConfig.confirmText}
        cancelText="Cancel"
        onConfirm={confirmConfig.onConfirm}
        onClose={() => setConfirmConfig(prev => ({ ...prev, isOpen: false }))}
      />

      <AlertDialogModal
        isOpen={alertConfig.isOpen}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
        onClose={() => setAlertConfig(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
