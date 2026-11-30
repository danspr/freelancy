import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Download,
  FileSpreadsheet,
  Printer,
  Trash2,
} from 'lucide-react';
import {
  Project,
  WorkLog,
  WorkLogStatus,
  WorkTrack,
} from '../types';
import {
  addDaysISO,
  formatDuration,
  formatFullDate,
  formatShortDate,
  getTodayISO,
  trackLabel,
} from '../utils/format';
import {
  exportPeriodReportCSV,
  exportPeriodReportJSON,
} from '../utils/exportReports';

interface WorkLogReportsViewProps {
  projects: Project[];
  workLogs: WorkLog[];
  onAddWorkLog: (entry: Omit<WorkLog, 'id' | 'createdAt'>) => void;
  onToggleWorkLogStatus: (logId: string) => void;
  onDeleteWorkLog: (logId: string) => void;
}

export const WorkLogReportsView: React.FC<WorkLogReportsViewProps> = ({
  projects,
  workLogs,
  onAddWorkLog,
  onToggleWorkLogStatus,
  onDeleteWorkLog,
}) => {
  const today = getTodayISO();

  // Custom daily work log form state
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [status, setStatus] = useState<WorkLogStatus>('doing');
  const [date, setDate] = useState(today);
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [notes, setNotes] = useState('');

  // Report generator state
  const [reportStart, setReportStart] = useState(addDaysISO(today, -7));
  const [reportEnd, setReportEnd] = useState(addDaysISO(today, 7));
  const [reportTrackFilter, setReportTrackFilter] = useState<'all' | WorkTrack>('all');
  const [reportProjectId, setReportProjectId] = useState('all');

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  const reportSelectableProjects = useMemo(() => {
    if (reportTrackFilter === 'all') return projects;
    return projects.filter((p) => p.track === reportTrackFilter);
  }, [projects, reportTrackFilter]);

  const allowedReportProjectIds = useMemo(() => {
    return new Set(
      projects
        .filter((p) => {
          if (reportTrackFilter !== 'all' && p.track !== reportTrackFilter) return false;
          if (reportProjectId !== 'all' && p.id !== reportProjectId) return false;
          return true;
        })
        .map((p) => p.id)
    );
  }, [projects, reportTrackFilter, reportProjectId]);

  const reportLogs = useMemo(() => {
    return workLogs
      .filter((l) => {
        if (l.projectId) {
          if (!allowedReportProjectIds.has(l.projectId)) return false;
        } else if (reportTrackFilter !== 'all' || reportProjectId !== 'all') {
          return false;
        }
        return l.date >= reportStart && l.date <= reportEnd;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [workLogs, allowedReportProjectIds, reportTrackFilter, reportProjectId, reportStart, reportEnd]);

  const totalLoggedMinutes = reportLogs.reduce((sum, l) => sum + l.durationMinutes, 0);
  const completedLogsCount = reportLogs.filter((l) => l.status === 'done').length;
  const doingLogsCount = reportLogs.length - completedLogsCount;

  const handleLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddWorkLog({
      title: title.trim(),
      projectId: projectId || undefined,
      status,
      date,
      durationMinutes: Math.max(5, Number(durationMinutes) || 30),
      notes: notes.trim(),
    });
    setTitle('');
    setNotes('');
  };

  const applyPreset = (preset: 'this_week' | 'next_14' | 'last_30') => {
    if (preset === 'this_week') {
      setReportStart(addDaysISO(today, -6));
      setReportEnd(today);
    } else if (preset === 'next_14') {
      setReportStart(today);
      setReportEnd(addDaysISO(today, 14));
    } else {
      setReportStart(addDaysISO(today, -30));
      setReportEnd(addDaysISO(today, 7));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Daily Work Log & Report
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Record daily entry work logs and export filtered activity reports for any timeframe.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Daily Custom Task Logger */}
        <div className="xl:col-span-4">
          <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 no-print">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Add Custom Task / Work Log
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Log daily output across projects or standalone custom tasks.
            </p>

            <form onSubmit={handleLogSubmit} className="mt-4 space-y-3.5">
              <label className="block text-xs font-medium text-slate-700">
                What are you doing or have done?
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Sent weekly client progress update"
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  required
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-slate-700">
                  Project (Optional)
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="mt-1.5 w-full min-h-[38px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Standalone Custom Task</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} · {p.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  Date
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1.5 w-full min-h-[38px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    required
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs font-medium text-slate-700">Progress State</span>
                  <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setStatus('doing')}
                      className={`rounded py-2 sm:py-1.5 text-xs font-medium ${
                        status === 'doing'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Doing Now
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatus('done')}
                      className={`rounded py-2 sm:py-1.5 text-xs font-medium ${
                        status === 'done'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Done
                    </button>
                  </div>
                </div>

                <label className="block text-xs font-medium text-slate-700">
                  Duration (Minutes)
                  <input
                    type="number"
                    min={5}
                    max={720}
                    step={5}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    className="mt-1.5 w-full min-h-[38px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>
              </div>

              <label className="block text-xs font-medium text-slate-700">
                Notes
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Outcomes, blockers, or follow-ups..."
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <button
                type="submit"
                className="min-h-[44px] sm:min-h-0 w-full rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Save Daily Entry
              </button>
            </form>
          </section>
        </div>

        {/* Right: Work Log Report Generator & Export */}
        <div className="xl:col-span-8">
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 p-4 sm:p-5 space-y-4 no-print">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Work Log Export & Report
                  </h2>
                  <p className="text-xs text-slate-500">
                    Filter and export daily work log entries for your selected timeframe and project track.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => applyPreset('this_week')}
                    className="min-h-[36px] sm:min-h-0 rounded border border-slate-200 bg-slate-50 px-3 sm:px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    Last 7d
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('next_14')}
                    className="min-h-[36px] sm:min-h-0 rounded border border-slate-200 bg-slate-50 px-3 sm:px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    Next 14d
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('last_30')}
                    className="min-h-[36px] sm:min-h-0 rounded border border-slate-200 bg-slate-50 px-3 sm:px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    30d Window
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block text-xs font-medium text-slate-700">
                  From Date
                  <input
                    type="date"
                    value={reportStart}
                    onChange={(e) => setReportStart(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  To Date
                  <input
                    type="date"
                    value={reportEnd}
                    onChange={(e) => setReportEnd(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  Work Track
                  <select
                    value={reportTrackFilter}
                    onChange={(e) => {
                      const nextTrack = e.target.value as 'all' | WorkTrack;
                      setReportTrackFilter(nextTrack);
                      if (
                        nextTrack !== 'all' &&
                        reportProjectId !== 'all' &&
                        projectMap.get(reportProjectId)?.track !== nextTrack
                      ) {
                        setReportProjectId('all');
                      }
                    }}
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="all">All (Full-time & Freelance)</option>
                    <option value="fulltime">Full-time Only</option>
                    <option value="freelance">Freelance Only</option>
                  </select>
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  Specific Project
                  <select
                    value={reportProjectId}
                    onChange={(e) => setReportProjectId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="all">
                      {reportTrackFilter === 'all'
                        ? 'All Projects & Custom'
                        : `All ${trackLabel(reportTrackFilter)} Projects`}
                    </option>
                    {reportSelectableProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} · {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    exportPeriodReportCSV(projects, workLogs, {
                      startDate: reportStart,
                      endDate: reportEnd,
                      trackFilter: reportTrackFilter,
                      projectId: reportProjectId,
                    })
                  }
                  className="inline-flex min-h-[40px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportPeriodReportJSON(projects, workLogs, {
                      startDate: reportStart,
                      endDate: reportEnd,
                      trackFilter: reportTrackFilter,
                      projectId: reportProjectId,
                    })
                  }
                  className="inline-flex min-h-[40px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="col-span-2 sm:col-span-1 inline-flex min-h-[40px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print Report</span>
                </button>
              </div>
            </div>

            {/* Printable Report Body */}
            <div className="p-4 sm:p-6 space-y-5">
              <div className="flex flex-col gap-1.5 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Daily Work Log Report
                  </h3>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {formatFullDate(reportStart)} — {formatFullDate(reportEnd)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-slate-700">
                  <span>{reportLogs.length} entries</span>
                  <span>
                    {completedLogsCount} done · {doingLogsCount} doing
                  </span>
                  <span className="font-semibold text-slate-900">
                    {formatDuration(totalLoggedMinutes)} logged
                  </span>
                </div>
              </div>

              {/* Daily work logs table / mobile cards */}
              {reportLogs.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    No daily work log entries found
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Record a daily entry using the form or widen the report date range and filters.
                  </p>
                </div>
              ) : (
                <>
                  {/* Mobile cards */}
                  <div className="md:hidden space-y-3">
                    <div className="divide-y divide-slate-200 border-b border-slate-200">
                      {reportLogs.map((l) => {
                        const proj = l.projectId ? projectMap.get(l.projectId) : undefined;
                        return (
                          <div key={l.id} className="py-3.5 space-y-2">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-medium text-slate-900 break-words">
                                  {l.title}
                                </div>
                                {l.notes && (
                                  <div className="mt-0.5 text-xs text-slate-500 break-words">
                                    {l.notes}
                                  </div>
                                )}
                              </div>
                              <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums shrink-0 pt-0.5">
                                {formatDuration(l.durationMinutes)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 min-w-0">
                                <span className="font-mono tabular-nums">
                                  {formatShortDate(l.date)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="truncate max-w-[180px]">
                                  {proj ? `${proj.code} · ${proj.name}` : 'Standalone Custom Task'}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0 no-print">
                                <button
                                  type="button"
                                  onClick={() => onToggleWorkLogStatus(l.id)}
                                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                                    l.status === 'done'
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                      : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                                  }`}
                                  title="Toggle Doing / Done"
                                >
                                  {l.status === 'done' ? (
                                    <Check className="h-3.5 w-3.5" />
                                  ) : (
                                    <Clock className="h-3.5 w-3.5" />
                                  )}
                                  <span>{l.status === 'done' ? 'Done' : 'Doing'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteWorkLog(l.id)}
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                                  aria-label={`Delete log ${l.title}`}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700">
                      <span>Total ({reportLogs.length} entries)</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatDuration(totalLoggedMinutes)}
                      </span>
                    </div>
                  </div>

                  {/* Desktop table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2.5 pr-3 font-medium">Date</th>
                          <th className="py-2.5 pr-3 font-medium">Daily Entry</th>
                          <th className="py-2.5 pr-3 font-medium">Project / Track</th>
                          <th className="py-2.5 pr-3 font-medium">Status</th>
                          <th className="py-2.5 pr-2 text-right font-medium">Duration</th>
                          <th className="py-2.5 w-8 no-print">
                            <span className="sr-only">Actions</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {reportLogs.map((l) => {
                          const proj = l.projectId ? projectMap.get(l.projectId) : undefined;
                          return (
                            <tr key={l.id} className="hover:bg-slate-50/70">
                              <td className="py-3 pr-3 font-mono text-slate-500 tabular-nums whitespace-nowrap align-top">
                                {formatShortDate(l.date)}
                              </td>
                              <td className="py-3 pr-3 align-top">
                                <div className="font-medium text-slate-900">{l.title}</div>
                                {l.notes && (
                                  <div className="mt-0.5 text-[11px] text-slate-500">{l.notes}</div>
                                )}
                              </td>
                              <td className="py-3 pr-3 text-slate-600 align-top">
                                {proj ? (
                                  <span>
                                    <span className="font-mono text-[11px] text-slate-500">
                                      {proj.code}
                                    </span>{' '}
                                    · {proj.name}
                                  </span>
                                ) : (
                                  <span className="text-slate-500">Standalone Custom Task</span>
                                )}
                              </td>
                              <td className="py-3 pr-3 align-top whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => onToggleWorkLogStatus(l.id)}
                                  className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                    l.status === 'done'
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                      : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                                  }`}
                                  title="Toggle Doing / Done"
                                >
                                  {l.status === 'done' ? (
                                    <Check className="h-3 w-3" />
                                  ) : (
                                    <Clock className="h-3 w-3" />
                                  )}
                                  <span>{l.status === 'done' ? 'Done' : 'Doing'}</span>
                                </button>
                              </td>
                              <td className="py-3 pr-2 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap align-top">
                                {formatDuration(l.durationMinutes)}
                              </td>
                              <td className="py-3 text-right align-top no-print">
                                <button
                                  type="button"
                                  onClick={() => onDeleteWorkLog(l.id)}
                                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                  aria-label={`Delete log ${l.title}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="border-t border-slate-200 bg-slate-50/60 font-medium text-slate-900">
                          <td colSpan={4} className="py-2.5 px-2 text-xs text-slate-600">
                            Total ({reportLogs.length} daily work log entries)
                          </td>
                          <td className="py-2.5 pr-2 text-right font-mono text-xs font-semibold tabular-nums">
                            {formatDuration(totalLoggedMinutes)}
                          </td>
                          <td className="no-print" />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
