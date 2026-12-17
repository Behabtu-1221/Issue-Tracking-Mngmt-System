import React from 'react';
import { useTranslation } from '../../../i18n/LanguageContext';
import { usePermissionContext } from '../../role-permission-management/contexts/PermissionContext';
import ServiceCategoriesTab from '../components/ServiceCategoriesTab';

export default function ServiceCategoriesPage() {
  const { t } = useTranslation();
  const { user, isParkAdmin, isCompanyAdmin, hasPermission } = usePermissionContext();
  const roleCode = (user?.userTypeCode || user?.UserTypeCode || (user?.roles && user?.roles[0]?.RoleCode) || '').toUpperCase();
  const isTenantOrRequester = Boolean(
    isCompanyAdmin ||
    user?.TenantID != null ||
    user?.tenantId != null ||
    ['EMPLOYEE', 'TECHNICIAN', 'PARK_TECHNICIAN', 'TENANT_REPRESENTATIVE', 'TENANT_ADMIN', 'COMPANY_ADMIN'].includes(roleCode)
  );
  const canManageCategories = !isTenantOrRequester && (
    isParkAdmin ||
    hasPermission('Service.Create') ||
    hasPermission('Service.Update') ||
    hasPermission('Service.Delete')
  );

  return (
    <div>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontFamily: "'Outfit', 'Inter', 'Noto Sans Ethiopic', sans-serif", fontSize: '1.8rem', fontWeight: 800, margin: 0, color: 'var(--color-text)' }}>
          {t('catalog.pages.categoriesTitle', 'Service Categories & Taxonomy')}
        </h1>
        <p style={{ margin: '6px 0 0', color: 'var(--color-text-secondary)', fontSize: '0.9375rem' }}>
          {canManageCategories
            ? t('catalog.pages.categoriesDesc', 'Organize services into logical categories and hierarchical taxonomy structures')
            : t('catalog.pages.categoriesReadOnlyDesc', 'View available service categories and browse or request services under each category.')}
        </p>
      </div>
      <ServiceCategoriesTab />
    </div>
  );
}

