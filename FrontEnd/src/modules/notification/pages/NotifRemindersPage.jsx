import React, { useState } from 'react';
import { Clock, RefreshCw } from 'lucide-react';
import NotifRemindersTab from '../components/NotifRemindersTab';
import { useTranslation } from '../../../i18n/LanguageContext';

export default function NotifRemindersPage() {
  const { t } = useTranslation();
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
            <Clock size={26} color="var(--color-warning)" />
            {t('notifications.remindersTab.title', 'Scheduled Reminders')}
          </h1>
          <p style={{ margin: '6px 0 0', color: 'var(--color-text-secondary)', fontSize: '0.9375rem', lineHeight: 1.5 }}>
            {t('notifications.remindersTab.subtitle', 'Follow-up deadlines and scheduled task reminders')}
          </p>
        </div>

        <button
          onClick={() => setRefreshKey(prev => prev + 1)}
          className="btn btn-secondary btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <RefreshCw size={14} />
          <span>{t('common.refresh', 'Refresh')}</span>
        </button>
      </div>

      <NotifRemindersTab key={refreshKey} />
    </div>
  );
}
