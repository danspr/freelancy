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
  CustomerVisit,
  Expense,
  Project,
  Task,
  WorkLog,
  WorkLogStatus,
  WorkTrack,
} from '../types';
import {
  addDaysISO,
  formatCurrency,
  formatDuration,
  formatFullDate,
  formatShortDate,
  getTodayISO,
  priorityLabel,
  taskStatusLabel,
  trackLabel,
} from '../utils/format';
import {
  exportDeadlinesICS,
  exportPeriodReportCSV,
  exportPeriodReportJSON,
} from '../utils/exportReports';

interface WorkLogReportsViewProps {
  projects: Project[];
  tasks: Task[];
  visits: CustomerVisit[];
  workLogs: WorkLog[];
  expenses: Expense[];
  onAddWorkLog: (entry: Omit<WorkLog, 'id' | 'createdAt'>) => void;
  onToggleWorkLogStatus: (logId: string) => void;
  onDeleteWorkLog: (logId: string) => void;
}

export const WorkLogReportsView: React.FC<WorkLogReportsViewProps> = ({
  projects,
  tasks,
  visits,
  workLogs,
  expenses,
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

  const sortedLogs = useMemo(() => {
    return [...workLogs].sort((a, b) => b.date.localeCompare(a.date));
  }, [workLogs]);

  // Period report filtered items
  const reportTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        if (!allowedReportProjectIds.has(t.projectId)) return false;
        const inPlan = t.planDate >= reportStart && t.planDate <= reportEnd;
        const inDeadline = t.deadlineDate >= reportStart && t.deadlineDate <= reportEnd;
        return inPlan || inDeadline;
      })
      .sort((a, b) => a.deadlineDate.localeCompare(b.deadlineDate));
  }, [tasks, allowedReportProjectIds, reportStart, reportEnd]);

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

  const reportExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (!allowedReportProjectIds.has(e.projectId)) return false;
      return e.date >= reportStart && e.date <= reportEnd;
    });
  }, [expenses, allowedReportProjectIds, reportStart, reportEnd]);

  const totalLoggedMinutes = reportLogs.reduce((sum, l) => sum + l.durationMinutes, 0);
  const totalPeriodSpend = reportExpenses.reduce((sum, e) => sum + e.amount, 0);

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
          Daily Productivity Log & Period Reports
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Record custom tasks you are doing or have completed, then generate and export clear schedules for any timeframe.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Daily Custom Task Logger */}
        <div className="xl:col-span-5 space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-5 no-print">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Add Custom Task / Work Log
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Monitor daily output across projects or standalone custom tasks.
            </p>

            <form onSubmit={handleLogSubmit} className="mt-4 space-y-3.5">
              <label className="block text-xs font-medium text-slate-700">
                What are you doing or have done?
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Sent weekly client progress update & invoice"
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  required
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-slate-700">
                  Project (Optional)
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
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
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    required
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs font-medium text-slate-700">Progress State</span>
                  <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setStatus('doing')}
                      className={`rounded py-1.5 text-xs font-medium ${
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
                      className={`rounded py-1.5 text-xs font-medium ${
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
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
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
                className="w-full rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Save Daily Entry
              </button>
            </form>
          </section>

          {/* Recent Work Log Feed */}
          <section className="rounded-lg border border-slate-200 bg-white no-print">
            <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Activity Log ({sortedLogs.length})
              </h2>
            </div>

            {sortedLogs.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No custom tasks or work logs recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 max-h-[420px] overflow-y-auto">
                {sortedLogs.map((log) => {
                  const proj = log.projectId ? projectMap.get(log.projectId) : undefined;
                  return (
                    <div key={log.id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleWorkLogStatus(log.id)}
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            log.status === 'done'
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-blue-600 bg-blue-50 text-blue-600'
                          }`}
                          title="Toggle Doing / Done"
                          aria-label={`Toggle status for ${log.title}`}
                        >
                          {log.status === 'done' ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Clock className="h-2.5 w-2.5" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-900">{log.title}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {formatShortDate(log.date)} ·{' '}
                            {proj ? proj.name : 'Custom Task'} ·{' '}
                            <span className="font-mono tabular-nums">
                              {formatDuration(log.durationMinutes)}
                            </span>{' '}
                            ·{' '}
                            <span
                              className={
                                log.status === 'done'
                                  ? 'text-emerald-700 font-medium'
                                  : 'text-blue-600 font-medium'
                              }
                            >
                              {log.status === 'done' ? 'Done' : 'Doing'}
                            </span>
                          </div>
                          {log.notes && (
                            <div className="mt-1 text-[11px] text-slate-600">{log.notes}</div>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteWorkLog(log.id)}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 shrink-0"
                        aria-label={`Delete log ${log.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right: Period Report Generator & Export */}
        <div className="xl:col-span-7">
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 p-5 space-y-4 no-print">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Period Schedule & Productivity Report
                  </h2>
                  <p className="text-xs text-slate-500">
                    Preview and export tasks to do, deadlines, completed logs, and expenses in a date range.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => applyPreset('this_week')}
                    className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Last 7d
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('next_14')}
                    className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Next 14d
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('last_30')}
                    className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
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

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    exportPeriodReportCSV(projects, tasks, workLogs, expenses, {
                      startDate: reportStart,
                      endDate: reportEnd,
                      trackFilter: reportTrackFilter,
                      projectId: reportProjectId,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportPeriodReportJSON(projects, tasks, workLogs, expenses, {
                      startDate: reportStart,
                      endDate: reportEnd,
                      trackFilter: reportTrackFilter,
                      projectId: reportProjectId,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportDeadlinesICS(projects, tasks, visits)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export .ICS</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print Report</span>
                </button>
              </div>
            </div>

            {/* Printable Report Body */}
            <div className="p-6 space-y-6">
              <div className="flex flex-col gap-1 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Productivity & Action Report
                  </h3>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {formatFullDate(reportStart)} — {formatFullDate(reportEnd)}
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                  <span>{reportTasks.length} tasks</span>
                  <span>{formatDuration(totalLoggedMinutes)} logged</span>
                  <span>{formatCurrency(totalPeriodSpend)} spent</span>
                </div>
              </div>

              {/* Tasks in timeframe */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Tasks Scheduled or Due in Period ({reportTasks.length})
                </h4>
                {reportTasks.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No project tasks scheduled or due in this date range.
                  </p>
                ) : (
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 font-medium">Task</th>
                          <th className="py-2 font-medium">Project</th>
                          <th className="py-2 font-medium">Priority</th>
                          <th className="py-2 font-medium">Plan</th>
                          <th className="py-2 font-medium">Deadline</th>
                          <th className="py-2 text-right font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {reportTasks.map((t) => {
                          const proj = projectMap.get(t.projectId);
                          return (
                            <tr key={t.id}>
                              <td className="py-2.5 pr-3 font-medium text-slate-900">{t.title}</td>
                              <td className="py-2.5 pr-3 text-slate-600">
                                {proj ? (
                                  <span>
                                    <span className="font-mono text-[11px] text-slate-500">
                                      {proj.code}
                                    </span>{' '}
                                    · {proj.name}
                                  </span>
                                ) : (
                                  'Project'
                                )}
                              </td>
                            <td className="py-2.5 pr-3 text-slate-600">
                              {priorityLabel(t.priority)}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-slate-500 tabular-nums">
                              {formatShortDate(t.planDate)}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-slate-900 tabular-nums">
                              {formatShortDate(t.deadlineDate)}
                            </td>
                            <td className="py-2.5 text-right text-slate-700">
                              {taskStatusLabel(t.status)}
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Work logs in timeframe */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Logged Daily Work ({reportLogs.length})
                </h4>
                {reportLogs.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No daily work logs recorded in this date range.
                  </p>
                ) : (
                  <div className="mt-2 divide-y divide-slate-100 border-t border-slate-200">
                    {reportLogs.map((l) => (
                      <div key={l.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                        <div>
                          <span className="font-medium text-slate-900">{l.title}</span>
                          <span className="ml-2 text-slate-500">
                            ({l.projectId ? projectMap.get(l.projectId)?.name : 'Custom Task'} ·{' '}
                            {l.status === 'done' ? 'Done' : 'Doing'})
                          </span>
                        </div>
                        <div className="font-mono text-slate-600 tabular-nums shrink-0">
                          {formatShortDate(l.date)} · {formatDuration(l.durationMinutes)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
