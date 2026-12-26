import React, { useState } from 'react';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import {
  FieldLabel,
  InlineAlert,
  SectionHeader,
  SkeletonRows,
  inputClassName,
  inputStyle,
} from '../UiPrimitives';
import { apiRequest } from '../../lib/api';
import { downloadCsv, downloadExcelXml, formatDate } from '../../lib/format';

const REPORT_TYPES = [
  { id: 'daily', label: 'Daily Executive Briefing' },
  { id: 'weekly', label: 'Weekly Executive Briefing' },
  { id: 'monthly', label: 'Monthly Executive Briefing' },
  { id: 'term', label: 'Termly Executive Report' },
  { id: 'annual', label: 'Annual Institutional Report' },
  { id: 'enrolment', label: 'Student Enrolment Report' },
  { id: 'admissions', label: 'Admissions Report' },
  { id: 'attendance', label: 'Attendance Report' },
  { id: 'academic', label: 'Academic Performance Report' },
  { id: 'pass-rate', label: 'Pass-Rate & Classification Report' },
  { id: 'teacher-activity', label: 'Teacher Activity & Coverage Report' },
  { id: 'finance', label: 'Finance & Expenditure Report' },
  { id: 'fee-collection', label: 'School Fee Collection Report' },
  { id: 'health', label: 'Approved Student Health Summary' },
  { id: 'library', label: 'Library Utilization Report' },
  { id: 'operations', label: 'Campus Operations Report' },
  { id: 'data-quality', label: 'Data Quality & Governance Report' },
];

interface ReportPayload {
  type: string;
  title: string;
  institutionName: string;
  institutionCode: string;
  periodLabel: string;
  dataSource: string;
  authorizedScope: string;
  generatedAt: string;
  scheduledDeliveryNote: string;
  note?: string;
  headers: string[];
  rows: (string | number)[][];
}

export const ExecReportsTab: React.FC = () => {
  const [reportType, setReportType] = useState('daily');
  const [period, setPeriod] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ period });
    if (period === 'custom' && startDate && endDate) {
      params.set('startDate', startDate);
      params.set('endDate', endDate);
    }
    try {
      const res = await apiRequest<{ report: ReportPayload }>(
        `/api/exec/reports/${encodeURIComponent(reportType)}?${params.toString()}`,
      );
      setReport(res.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate report.');
    } finally {
      setLoading(false);
    }
  };

  const handleExportCsv = () => {
    if (!report) return;
    downloadCsv(`${report.institutionCode || 'EDUPACE'}-${report.type}-report.csv`, report.headers, report.rows);
  };

  const handleExportExcel = () => {
    if (!report) return;
    downloadExcelXml(
      `${report.institutionCode || 'EDUPACE'}-${report.type}-report.xls`,
      report.title.slice(0, 30),
      report.headers,
      report.rows,
    );
  };

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="Automated Executive Reports Centre"
        subtitle="Generate 17 institutional reports directly from verified database records with Print/PDF, CSV, and Excel exports."
      />

      {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}

      <div
        className="p-5 sm:p-[28px] rounded-2xl border space-y-4"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <FieldLabel>Report type</FieldLabel>
            <select className={inputClassName} style={inputStyle} value={reportType} onChange={(e) => setReportType(e.target.value)}>
              {REPORT_TYPES.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel>Reporting period</FieldLabel>
            <select className={inputClassName} style={inputStyle} value={period} onChange={(e) => setPeriod(e.target.value)}>
              <option value="all">All recorded periods</option>
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="week">This week</option>
              <option value="month">This month</option>
              <option value="term">Academic term</option>
              <option value="year">Academic year</option>
              <option value="custom">Custom range</option>
            </select>
          </div>
        </div>
        {period === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel>Start date</FieldLabel>
              <input type="date" className={inputClassName} style={inputStyle} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div>
              <FieldLabel>End date</FieldLabel>
              <input type="date" className={inputClassName} style={inputStyle} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
            Automated email scheduling is pending SMTP delivery configuration.
          </span>
          <button
            type="button"
            onClick={() => void generate()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <FileText className="w-4 h-4" /> Generate report preview
          </button>
        </div>
      </div>

      {loading ? (
        <SkeletonRows rows={5} />
      ) : report ? (
        <div
          className="p-5 sm:p-[34px] rounded-2xl border space-y-6"
          style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
        >
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b" style={{ borderColor: 'var(--brand-border)' }}>
            <div className="space-y-1">
              <h3 className="text-lg font-bold">{report.title}</h3>
              <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                {report.institutionName} · Period: {report.periodLabel} · Scope: {report.authorizedScope}
              </p>
              <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                Source: {report.dataSource} · Generated {formatDate(report.generatedAt)}
              </p>
              {report.note && <p className="text-xs font-medium pt-1" style={{ color: 'var(--brand-primary)' }}>{report.note}</p>}
            </div>
            <div className="flex flex-wrap gap-2 shrink-0 print:hidden">
              <button type="button" onClick={handleExportCsv} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer" style={{ borderColor: 'var(--brand-border)' }}>
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button type="button" onClick={handleExportExcel} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer" style={{ borderColor: 'var(--brand-border)' }}>
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
              </button>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                <Printer className="w-3.5 h-3.5" /> Print / PDF
              </button>
            </div>
          </div>

          {report.rows.length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--brand-text-muted)' }}>
              No verified records match this report scope and period yet.
            </p>
          ) : (
            <>
              <div className="hidden md:block overflow-hidden">
                <table className="w-full table-fixed text-xs">
                  <thead>
                    <tr className="border-b" style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text-muted)' }}>
                      {report.headers.map((h) => (
                        <th key={h} className="py-2.5 px-2 text-left font-semibold break-words">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                    {report.rows.map((row, idx) => (
                      <tr key={idx}>
                        {row.map((cell, ci) => (
                          <td key={ci} className="py-2.5 px-2 break-words tabular-nums">{String(cell)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="md:hidden divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                {report.rows.map((row, idx) => (
                  <div key={idx} className="py-3 space-y-1 text-xs">
                    {row.map((cell, ci) => (
                      <div key={ci} className="flex justify-between gap-3">
                        <span style={{ color: 'var(--brand-text-muted)' }}>{report.headers[ci]}</span>
                        <span className="font-medium text-right break-words tabular-nums">{String(cell)}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
};
