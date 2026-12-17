import api from '../../../api/client';

export const reportingApi = {
  // ── Core Domain Analytics ──
  getExecutiveOverview: (params) => api.get('/reports/dashboard/executive', { params }),
  getRequestAnalytics: (params) => api.get('/reports/requests', { params }),
  getAssignmentAnalytics: (params) => api.get('/reports/assignments', { params }),
  getSLAAnalytics: (params) => api.get('/reports/sla', { params }),
  getTenantPerformance: (params) => api.get('/reports/tenants', { params }),
  getDepartmentPerformance: (params) => api.get('/reports/departments', { params }),
  getApprovalAnalytics: (params) => api.get('/reports/approvals', { params }),
  getAuditAnalytics: (params) => api.get('/reports/audit', { params }),

  // ── Saved Reports CRUD ──
  getSavedReports: () => api.get('/reports/saved'),
  createSavedReport: (data) => api.post('/reports/saved', data),
  updateSavedReport: (id, data) => api.put(`/reports/saved/${id}`, data),
  deleteSavedReport: (id) => api.delete(`/reports/saved/${id}`),

  // ── Report Schedules & History ──
  getReportSchedules: () => api.get('/reports/schedules'),
  createReportSchedule: (data) => api.post('/reports/schedules', data),
  updateReportSchedule: (id, data) => api.put(`/reports/schedules/${id}`, data),
  deleteReportSchedule: (id) => api.delete(`/reports/schedules/${id}`),
  triggerReportSchedule: (id) => api.post(`/reports/schedules/${id}/trigger`),
  getExecutionHistory: () => api.get('/reports/executions'),

  // ── Universal Export Download ──
  downloadReport: async (reportType, format = 'CSV', params = {}) => {
    const fmt = String(format || 'CSV').toUpperCase();
    const cleanParams = Object.fromEntries(
      Object.entries({ ...params, format: fmt }).filter(
        ([k, v]) => k !== 'page' && k !== 'limit' && v !== '' && v !== undefined && v !== null
      )
    );

    let response;
    try {
      response = await api.get(`/reports/export/${reportType}`, {
        params: cleanParams,
        responseType: 'blob'
      });
    } catch (err) {
      if (err?.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          if (parsed?.message) {
            throw new Error(parsed.message);
          }
        } catch (parseErr) {
          if (parseErr instanceof Error && parseErr.message && !parseErr.message.includes('JSON')) {
            throw parseErr;
          }
        }
      }
      throw err;
    }

    const mimeMap = {
      EXCEL: 'application/vnd.ms-excel',
      XLSX: 'application/vnd.ms-excel',
      XLS: 'application/vnd.ms-excel',
      JSON: 'application/json;charset=utf-8;',
      PDF: 'text/html;charset=utf-8;',
      HTML: 'text/html;charset=utf-8;',
      CSV: 'text/csv;charset=utf-8;'
    };
    const extMap = {
      EXCEL: 'xls',
      XLSX: 'xls',
      XLS: 'xls',
      JSON: 'json',
      PDF: 'html',
      HTML: 'html',
      CSV: 'csv'
    };

    const mimeType = mimeMap[fmt] || 'text/csv;charset=utf-8;';
    const ext = extMap[fmt] || 'csv';

    const disposition = response.headers?.['content-disposition'] || '';
    const filenameMatch = disposition.match(/filename="?([^"]+)"?/i);
    const filename = filenameMatch?.[1] || `${reportType.toLowerCase()}_export_${new Date().toISOString().slice(0, 10)}.${ext}`;

    const blob = new Blob([response.data], { type: mimeType });
    const url = window.URL.createObjectURL(blob);

    if (fmt === 'PDF' || fmt === 'HTML') {
      const printWin = window.open(url, '_blank', 'noopener,noreferrer');
      if (printWin) {
        setTimeout(() => window.URL.revokeObjectURL(url), 60000);
        return;
      }
    }

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => window.URL.revokeObjectURL(url), 10000);
  }
};

export default reportingApi;
