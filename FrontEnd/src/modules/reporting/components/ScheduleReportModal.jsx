import React, { useState } from 'react';
import { Calendar } from 'lucide-react';
import { useTranslation } from '../../../i18n';
import reportingApi from '../api/reportingApi';
import { ModalCard } from '../../../components/common/ModalCard';
import { FormField } from '../../../components/common/FormField';

export default function ScheduleReportModal({
  isOpen,
  onClose,
  savedReports = [],
  onSuccess
}) {
  const { t } = useTranslation();
  const [scheduleName, setScheduleName] = useState('');
  const [reportType, setReportType] = useState('EXECUTIVE_SUMMARY');
  const [savedReportId, setSavedReportId] = useState('');
  const [frequency, setFrequency] = useState('WEEKLY');
  const [format, setFormat] = useState('CSV');
  const [recipients, setRecipients] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!scheduleName.trim()) {
      setError(t('reporting.modals.scheduleNamePlaceholder', 'Please provide a schedule name.'));
      return;
    }

    const emailList = recipients
      .split(',')
      .map((e) => e.trim())
      .filter((e) => e.length > 0);

    if (emailList.length === 0) {
      setError(t('reporting.modals.recipientsHint', 'Please enter at least one recipient email address.'));
      return;
    }

    try {
      setSaving(true);
      setError('');
      await reportingApi.createReportSchedule({
        ScheduleName: scheduleName.trim(),
        ReportTypeCode: reportType,
        SavedReportID: savedReportId ? Number(savedReportId) : null,
        FrequencyCode: frequency,
        ExportFormat: format,
        RecipientsJson: emailList,
        Status: 'ACTIVE'
      });

      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      console.error('Failed to create report schedule:', err);
      setError(err.response?.data?.message || 'Failed to create schedule. Please verify inputs.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalCard
      isOpen={isOpen}
      onClose={onClose}
      title={t('reporting.modals.scheduleTitle', 'Schedule Automated Report')}
      subtitle={t('reporting.modals.scheduleSubtitle', 'Configure recurring email deliveries to key stakeholders')}
      icon={Calendar}
      accentStrip="purple"
      maxWidth="540px"
      onSubmit={handleSubmit}
      submitting={saving}
      submitText={t('reporting.modals.createScheduleButton', 'Create Schedule')}
      cancelText={t('reporting.modals.cancel', 'Cancel')}
      error={error}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <FormField
          label={t('reporting.modals.scheduleName', 'Schedule Name')}
          required
          hint="Descriptive name for this recurring scheduled job"
        >
          <input
            type="text"
            required
            placeholder={t('reporting.modals.scheduleNamePlaceholder', 'e.g. Weekly Management Operational Summary')}
            value={scheduleName}
            onChange={(e) => setScheduleName(e.target.value)}
            className="form-control"
          />
        </FormField>

        <div className="form-grid-2">
          <FormField label={t('reporting.modals.reportType', 'Report Domain')}>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="form-control"
            >
              <option value="EXECUTIVE_SUMMARY">{t('reporting.tabs.executive', 'Executive Overview')}</option>
              <option value="REQUEST_ANALYTICS">{t('reporting.tabs.requests', 'Issue & Request Analytics')}</option>
              <option value="WORKLOAD_ANALYTICS">{t('reporting.tabs.workload', 'Technician Workload')}</option>
              <option value="SLA_ANALYTICS">{t('reporting.tabs.sla', 'SLA & Breach Watch')}</option>
              <option value="TENANT_ANALYTICS">{t('reporting.tabs.tenants', 'Tenant Benchmarks')}</option>
              <option value="DEPARTMENT_ANALYTICS">{t('reporting.tabs.departments', 'Department Efficiency')}</option>
            </select>
          </FormField>

          <FormField label={t('reporting.modals.frequency', 'Delivery Frequency')}>
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value)}
              className="form-control"
            >
              <option value="DAILY">{t('reporting.modals.freqDaily', 'Daily Broadcast')}</option>
              <option value="WEEKLY">{t('reporting.modals.freqWeekly', 'Weekly Summary')}</option>
              <option value="MONTHLY">{t('reporting.modals.freqMonthly', 'Monthly Review')}</option>
              <option value="QUARTERLY">Quarterly</option>
            </select>
          </FormField>
        </div>

        <div className="form-grid-2">
          <FormField label={t('reporting.modals.savedPreset', 'Saved Report Template')}>
            <select
              value={savedReportId}
              onChange={(e) => setSavedReportId(e.target.value)}
              className="form-control"
            >
              <option value="">Default Parameters</option>
              {savedReports.map((r) => (
                <option key={r.SavedReportID} value={r.SavedReportID}>{r.ReportName}</option>
              ))}
            </select>
          </FormField>

          <FormField label={t('reporting.modals.exportFormat', 'Export Format')}>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              className="form-control"
            >
              <option value="CSV">CSV Spreadsheet (.csv)</option>
              <option value="EXCEL">Microsoft Excel (.xls)</option>
              <option value="PDF">Print / PDF Summary</option>
            </select>
          </FormField>
        </div>

        <FormField
          label={t('reporting.modals.recipients', 'Recipient Emails')}
          required
          hint={t('reporting.modals.recipientsHint', 'Comma-separated email addresses')}
        >
          <input
            type="text"
            required
            placeholder={t('reporting.modals.recipientsPlaceholder', 'manager@company.com, ops@park.gov.et')}
            value={recipients}
            onChange={(e) => setRecipients(e.target.value)}
            className="form-control"
          />
        </FormField>
      </div>
    </ModalCard>
  );
}
