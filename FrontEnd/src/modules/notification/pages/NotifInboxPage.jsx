import React, { useState } from 'react';
import { Inbox, Send, RefreshCw } from 'lucide-react';
import NotifInboxTab from '../components/NotifInboxTab';
import SendNotificationModal from '../components/SendNotificationModal';
import { usePermissionContext } from '../../role-permission-management/contexts/PermissionContext';
import { useTranslation } from '../../../i18n/LanguageContext';

export default function NotifInboxPage() {
  const { isParkAdmin, hasPermission } = usePermissionContext();
  const { t } = useTranslation();
  const canDispatchAlerts = Boolean(isParkAdmin || hasPermission('Notification.Manage'));

  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <div style={{ maxWidth: '1600px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{
            fontFamily: "'Outfit', 'Inter', 'Noto Sans Ethiopic', sans-serif",
            fontSize: 'clamp(1.55rem, 2.5vw, 1.95rem)',
            fontWeight: 800,
            margin: 0,
            color: 'var(--color-text)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px'
          }}>
            <Inbox size={26} color="var(--color-primary)" />
            {t('notifications.inboxTab.title', 'Inbox & Notifications')}
          </h1>
          <p style={{ margin: '6px 0 0', color: 'var(--color-text-secondary)', fontSize: '0.9375rem', lineHeight: 1.5 }}>
            {t('notifications.inboxTab.subtitle', 'Ticket updates, assignments, and action alerts')}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {canDispatchAlerts && (
            <button
              onClick={() => setShowDispatchModal(true)}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}
            >
              <Send size={15} />
              <span>{t('notifications.sendNotifBtn', 'Dispatch / Test Alert')}</span>
            </button>
          )}

          <button
            onClick={() => setRefreshKey(prev => prev + 1)}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={14} />
            <span>{t('common.refresh', 'Refresh')}</span>
          </button>
        </div>
      </div>

      {/* Main Tab View */}
      <NotifInboxTab key={refreshKey} />

      {/* Dispatch Modal (Admin / Notification Managers only) */}
      {canDispatchAlerts && (
        <SendNotificationModal
          isOpen={showDispatchModal}
          onClose={() => setShowDispatchModal(false)}
          onSuccess={() => setRefreshKey(prev => prev + 1)}
        />
      )}
    </div>
  );
}
