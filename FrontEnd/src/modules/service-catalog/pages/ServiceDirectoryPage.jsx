import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Layers, Search, Filter, BookOpen, Clock, ArrowRight, ShieldCheck,
  Building, DollarSign, FileText, CheckCircle2, Plus, Sparkles, RefreshCw
} from 'lucide-react';
import { useTranslation } from '../../../i18n/LanguageContext';
import serviceCatalogApi from '../api/serviceCatalogApi';
import ServicesTab from '../components/ServicesTab';
import { SelectDropdown } from '../../../components/common/SelectDropdown';
import { usePermissionContext } from '../../role-permission-management/contexts/PermissionContext';

export default function ServiceDirectoryPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const categoryParam = searchParams.get('category');
  const { user, isParkAdmin, isCompanyAdmin, hasPermission } = usePermissionContext();

  const roleCode = (user?.userTypeCode || user?.UserTypeCode || (user?.roles && user?.roles[0]?.RoleCode) || '').toUpperCase();
  const isTenantOrRequester = Boolean(
    isCompanyAdmin ||
    user?.TenantID != null ||
    user?.tenantId != null ||
    ['EMPLOYEE', 'TECHNICIAN', 'PARK_TECHNICIAN', 'TENANT_REPRESENTATIVE', 'TENANT_ADMIN', 'COMPANY_ADMIN'].includes(roleCode)
  );
  const canManageCatalog = !isTenantOrRequester && (
    isParkAdmin ||
    hasPermission('Service.Create') ||
    hasPermission('Service.Update') ||
    hasPermission('Service.Delete')
  );
  const isCatalogConsumer = !canManageCatalog;

  const [categories, setCategories] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(categoryParam || 'ALL');

  useEffect(() => {
    setSelectedCategory(categoryParam || 'ALL');
  }, [categoryParam]);

  useEffect(() => {
    fetchCatalog();
  }, []);

  const fetchCatalog = async () => {
    try {
      setLoading(true);
      const [catRes, svcRes] = await Promise.all([
        serviceCatalogApi.getCategories(),
        serviceCatalogApi.getServices()
      ]);

      const catList = catRes.data?.data?.categories || catRes.data?.data || [];
      const svcList = svcRes.data?.data?.services || svcRes.data?.data || [];

      setCategories(Array.isArray(catList) ? catList : []);
      setServices(Array.isArray(svcList) ? svcList : []);
    } catch (err) {
      console.error('Failed to load service catalog:', err);
    } finally {
      setLoading(false);
    }
  };

  // Filtering for Employee View
  const filteredServices = services.filter(svc => {
    if (selectedCategory !== 'ALL' && String(svc.ServiceCategoryID) !== String(selectedCategory)) {
      return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      const nameMatch = (svc.ServiceName || '').toLowerCase().includes(q);
      const codeMatch = (svc.ServiceCode || '').toLowerCase().includes(q);
      const descMatch = (svc.Description || '').toLowerCase().includes(q);
      return nameMatch || codeMatch || descMatch;
    }
    return true;
  });

  // Admin View fallback only if user has Park/Catalog management permissions (never Tenant Representative)
  if (!isCatalogConsumer) {
    return (
      <div>
        <div style={{ marginBottom: '24px' }}>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 800, margin: 0 }}>
            {t('catalog.title', 'Service Directory & Offerings')}
          </h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            {t('catalog.directorySubtitle', 'Registered service definitions, SLA tiers, fulfillment workflows, and publication status')}
          </p>
        </div>
        <ServicesTab categories={categories} />
      </div>
    );
  }

  // Active categories visible to Tenant Representative & Employee (read-only)
  const visibleCategories = categories.filter(c => Number(c.IsActive) !== 0);

  // Consumer Browse & Request Services Portal (Employee & Tenant Representative)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header Banner */}
      <div className="req-studio-hero" style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '16px'
      }}>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <h1 style={{ fontFamily: "'Outfit', 'Inter', 'Noto Sans Ethiopic', sans-serif", fontSize: 'clamp(1.65rem, 2.8vw, 2.1rem)', fontWeight: 800, margin: 0, color: 'var(--color-text)' }}>
            {t('catalog.browseServices', 'Service Catalog')}
          </h1>
          <p style={{ margin: '6px 0 0', color: 'var(--color-text-secondary)', fontSize: '0.9375rem', lineHeight: 1.55 }}>
            {t('catalog.browseServicesSubtitle', 'Browse service categories and select a service below to submit a request.')}
          </p>
        </div>

        <button
          onClick={() => navigate(selectedCategory !== 'ALL' ? `/issues/create?categoryId=${selectedCategory}` : '/issues/create')}
          className="btn btn-primary"
          style={{
            position: 'relative', zIndex: 1,
            padding: '11px 22px',
            borderRadius: '12px',
            fontWeight: 700,
            fontSize: '0.9rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 4px 14px rgba(37, 99, 235, 0.3)'
          }}
        >
          <Plus size={18} /> {t('catalog.generalRequest', 'New Service Request')}
        </button>
      </div>

      {/* Filter & Search Controls + Read-Only Category Chips */}
      <div className="req-composer-card" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', flex: 1 }}>
            <div style={{ minWidth: '240px', maxWidth: '320px', flex: '1 1 240px' }}>
              <SelectDropdown
                value={selectedCategory}
                onChange={setSelectedCategory}
                options={[
                  { value: 'ALL', label: `${t('catalog.allServices', 'All Services')} (${services.length})` },
                  ...visibleCategories.map(c => ({
                    value: String(c.ServiceCategoryID),
                    label: c.CategoryName,
                    badge: c.CategoryCode
                  }))
                ]}
                placeholder={t('catalog.allServices', 'All Services')}
              />
            </div>

            <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '320px' }}>
              <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)', zIndex: 1, pointerEvents: 'none' }} />
              <input
                type="text"
                placeholder={t('catalog.searchCatalog', 'Search catalog services...')}
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="search-input enterprise-input"
              />
            </div>
          </div>

          <button
            onClick={fetchCatalog}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            title={t('catalog.refreshBtn', 'Refresh Catalog')}
          >
            <RefreshCw size={15} />
            <span>{t('common.refresh', 'Refresh')}</span>
          </button>
        </div>

        {/* Read-only Service Category Chips for quick category browsing */}
        {visibleCategories.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', paddingTop: '6px', borderTop: '1px solid var(--color-border-subtle)' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginRight: '4px' }}>
              {t('catalog.tabs.categories', 'Categories')}:
            </span>
            <button
              type="button"
              onClick={() => setSelectedCategory('ALL')}
              style={{
                padding: '5px 12px',
                borderRadius: '999px',
                fontSize: '0.8125rem',
                fontWeight: selectedCategory === 'ALL' ? 600 : 500,
                background: selectedCategory === 'ALL' ? 'var(--color-primary)' : 'var(--color-elevated)',
                color: selectedCategory === 'ALL' ? '#ffffff' : 'var(--color-text-secondary)',
                border: `1px solid ${selectedCategory === 'ALL' ? 'var(--color-primary)' : 'var(--color-border)'}`,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              {t('catalog.allServices', 'All')} ({services.length})
            </button>
            {visibleCategories.map(cat => {
              const isSelected = String(selectedCategory) === String(cat.ServiceCategoryID);
              const catCount = services.filter(s => String(s.ServiceCategoryID) === String(cat.ServiceCategoryID)).length;
              return (
                <button
                  type="button"
                  key={cat.ServiceCategoryID}
                  onClick={() => setSelectedCategory(String(cat.ServiceCategoryID))}
                  style={{
                    padding: '5px 12px',
                    borderRadius: '999px',
                    fontSize: '0.8125rem',
                    fontWeight: isSelected ? 600 : 500,
                    background: isSelected ? 'var(--color-primary)' : 'var(--color-elevated)',
                    color: isSelected ? '#ffffff' : 'var(--color-text-secondary)',
                    border: `1px solid ${isSelected ? 'var(--color-primary)' : 'var(--color-border)'}`,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {cat.CategoryName} ({catCount})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Services Grid Cards */}
      {loading ? (
        <div style={{ padding: '60px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
          {t('catalog.loadingCatalog', 'Loading service catalog offerings...')}
        </div>
      ) : filteredServices.length === 0 ? (
        <div className="req-composer-card" style={{ padding: '48px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
          <Layers size={40} style={{ color: 'var(--color-primary)', margin: '0 auto 12px' }} />
          <h4 style={{ margin: '0 0 4px', fontSize: '1.05rem', fontWeight: 700, color: 'var(--color-text)' }}>
            {t('catalog.noServicesFound', 'No services found')}
          </h4>
          <p style={{ margin: 0, fontSize: '0.85rem' }}>
            {t('catalog.noServicesMatching', 'No catalog service matching your selected category or search keyword.')}
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '20px' }}>
          {filteredServices.map(svc => (
            <div
              key={svc.ServiceID}
              className="req-composer-card"
              style={{
                padding: '22px',
                borderRadius: '18px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '16px',
                transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
              }}
              onMouseEnter={e => {
                e.currentTarget.style.borderColor = 'var(--color-primary)';
                e.currentTarget.style.transform = 'translateY(-4px)';
                e.currentTarget.style.boxShadow = '0 14px 28px -8px rgba(37,99,235,0.2)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.borderColor = 'var(--color-border)';
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                  <span style={{
                    padding: '4px 11px',
                    borderRadius: '999px',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    background: 'var(--color-primary-subtle)',
                    color: 'var(--color-primary)',
                    border: '1px solid var(--color-primary-border)'
                  }}>
                    {svc.CategoryName || t('catalog.directory.generalService', 'General Service')}
                  </span>
                  <span style={{ fontSize: '0.78rem', fontFamily: "'Fira Code', monospace", fontWeight: 600, color: 'var(--color-text-secondary)' }}>
                    {svc.ServiceCode}
                  </span>
                </div>

                <h3 style={{ margin: '0 0 8px', fontSize: '1.1rem', fontWeight: 700, color: 'var(--color-text)', lineHeight: 1.35 }}>
                  {svc.ServiceName}
                </h3>

                <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-text-secondary)', lineHeight: 1.55, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {svc.Description || t('catalog.directory.defaultDesc', 'Standard tenant service offering across campus facilities.')}
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', borderTop: '1px solid var(--color-border-subtle)', paddingTop: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ color: 'var(--color-text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}>
                    <Clock size={14} color="var(--color-warning)" /> {t('catalog.directory.slaTarget', 'SLA Target:')}
                  </span>
                  <span style={{
                    fontWeight: 700, color: 'var(--color-warning)',
                    padding: '3px 10px', borderRadius: '999px', fontSize: '0.78rem',
                    background: 'var(--color-warning-bg)', border: '1px solid var(--color-warning-border)'
                  }}>
                    {t('catalog.directory.slaHours', `${svc.SLATargetHours || 24} hours`, { hours: svc.SLATargetHours || 24 })}
                  </span>
                </div>

                <button
                  onClick={() => navigate(`/issues/create?serviceId=${svc.ServiceID}`)}
                  className="btn btn-primary"
                  style={{
                    width: '100%',
                    padding: '10px 16px',
                    borderRadius: '11px',
                    fontWeight: 800,
                    fontSize: '0.85rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  {t('catalog.requestThisService', 'Request This Service')} <ArrowRight size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
