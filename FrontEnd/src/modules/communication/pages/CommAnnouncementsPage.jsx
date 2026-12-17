import React from 'react';
import { useTranslation } from '../../../i18n/LanguageContext';
import { usePermissionContext } from '../../role-permission-management/contexts/PermissionContext';
import AnnouncementsTab from '../components/AnnouncementsTab';
import { Megaphone } from 'lucide-react';

export default function CommAnnouncementsPage() {
  const { t } = useTranslation();
  const { isParkAdmin, isCompanyAdmin, hasPermission } = usePermissionContext();
  const canPublish = isParkAdmin || isCompanyAdmin || hasPermission('Communication.Manage') || hasPermission('Building.Read');

  return (
    <div style={{ maxWidth: '1400px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div>
        <h1 style={{
          margin: 0,
          fontFamily: "'Outfit', 'Inter', 'Noto Sans Ethiopic', sans-serif",
          fontSize: 'clamp(1.55rem, 2.5vw, 1.95rem)',
          fontWeight: 800,
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          color: 'var(--color-text)'
        }}>
          <Megaphone size={26} color="var(--color-warning)" />
          {t('communication.tabs.announcements', 'Announcements')}
        </h1>
        <p style={{ margin: '6px 0 0', color: 'var(--color-text-secondary)', fontSize: '0.9375rem', lineHeight: 1.5 }}>
          {canPublish
            ? t('communication.subtitle', 'Publish and manage tenant-wide or park-wide announcements')
            : t('communication.employeeAnnouncementsSubtitle', 'Campus updates, scheduled maintenance notices, and operational advisories.')}
        </p>
      </div>
      <AnnouncementsTab />
    </div>
  );
}
