import React, { useState, useRef, useEffect } from 'react';
import { Download, FileSpreadsheet, FileText, FileCode, Printer, ChevronDown, Check } from 'lucide-react';
import { useTranslation } from '../../../i18n';
import reportingApi from '../api/reportingApi';

export default function ExportDropdown({
  reportType = 'REQUEST_ANALYTICS',
  filters = {},
  buttonLabel = null,
  size = 'medium',
  showToast = null
}) {
  const { t } = useTranslation();
  const effectiveButtonLabel = buttonLabel || t('reporting.export.button', 'Export Report');
  const [isOpen, setIsOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [successFormat, setSuccessFormat] = useState(null);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleExport = async (format) => {
    try {
      setExporting(true);
      await reportingApi.downloadReport(reportType, format, filters);
      setSuccessFormat(format);
      setTimeout(() => setSuccessFormat(null), 2500);
      setIsOpen(false);
      if (showToast) {
        const msg = format === 'PDF'
          ? t('reporting.export.pdfReady', 'Print/PDF report opened with your filtered records.')
          : t('reporting.export.success', 'Export generated and downloaded successfully.');
        showToast(msg, 'success');
      }
    } catch (err) {
      console.error('Export download error:', err);
      const failMsg = err?.message || t('reporting.export.failed', 'Failed to generate export file. Please try again.');
      if (showToast) {
        showToast(failMsg, 'error');
      } else {
        alert(failMsg);
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div ref={menuRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        disabled={exporting}
        className="btn btn-outline"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: size === 'small' ? '4px 10px' : '7px 14px',
          fontSize: size === 'small' ? '0.78rem' : '0.85rem',
          borderRadius: '10px',
          fontWeight: 600
        }}
      >
        <Download size={14} />
        {exporting ? t('reporting.export.generating', 'Generating...') : effectiveButtonLabel}
        <ChevronDown size={13} style={{ opacity: 0.7 }} />
      </button>

      {isOpen && (
        <div style={{
          position: 'absolute',
          top: 'calc(100% + 6px)',
          right: 0,
          minWidth: '220px',
          background: 'var(--color-surface, #ffffff)',
          border: '1px solid var(--color-border, #cbd5e1)',
          borderRadius: '12px',
          boxShadow: 'var(--shadow-lg, 0 12px 32px rgba(15, 23, 42, 0.14))',
          padding: '6px',
          zIndex: 100,
          backdropFilter: 'blur(16px)'
        }}>
          <div style={{ padding: '6px 10px', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted, #64748b)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            {t('reporting.export.formatsTitle', 'Export Formats')}
          </div>

          <button
            type="button"
            onClick={() => handleExport('CSV')}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 10px',
              border: 'none',
              background: 'transparent',
              color: 'var(--text-primary, #0f172a)',
              borderRadius: '8px',
              fontSize: '0.82rem',
              fontWeight: 500,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--color-surface-hover, rgba(59, 130, 246, 0.1))'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileText size={15} color="#3b82f6" /> {t('reporting.export.csv', 'CSV Spreadsheet')}
            </span>
            {successFormat === 'CSV' && <Check size={14} color="#10b981" />}
          </button>

          <button
            type="button"
            onClick={() => handleExport('EXCEL')}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 10px',
              border: 'none',
              background: 'transparent',
              color: 'var(--text-primary, #0f172a)',
              borderRadius: '8px',
              fontSize: '0.82rem',
              fontWeight: 500,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--color-surface-hover, rgba(16, 185, 129, 0.1))'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileSpreadsheet size={15} color="#10b981" /> {t('reporting.export.excel', 'Microsoft Excel (.xls)')}
            </span>
            {successFormat === 'EXCEL' && <Check size={14} color="#10b981" />}
          </button>

          <button
            type="button"
            onClick={() => handleExport('JSON')}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 10px',
              border: 'none',
              background: 'transparent',
              color: 'var(--text-primary, #0f172a)',
              borderRadius: '8px',
              fontSize: '0.82rem',
              fontWeight: 500,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--color-surface-hover, rgba(245, 158, 11, 0.12))'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileCode size={15} color="#f59e0b" /> {t('reporting.export.json', 'JSON Data (.json)')}
            </span>
            {successFormat === 'JSON' && <Check size={14} color="#10b981" />}
          </button>

          <div style={{ height: '1px', background: 'var(--color-border, #cbd5e1)', opacity: 0.6, margin: '4px 0' }} />

          <button
            type="button"
            onClick={() => handleExport('PDF')}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 10px',
              border: 'none',
              background: 'transparent',
              color: 'var(--text-primary, #0f172a)',
              borderRadius: '8px',
              fontSize: '0.82rem',
              fontWeight: 500,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--color-surface-hover, rgba(168, 85, 247, 0.1))'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Printer size={15} color="#a855f7" /> {t('reporting.export.printPdf', 'Printable / PDF Report')}
            </span>
            {successFormat === 'PDF' && <Check size={14} color="#10b981" />}
          </button>
        </div>
      )}
    </div>
  );
}
