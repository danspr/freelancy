import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Plus,
} from 'lucide-react';
import {
  AppAlert,
  CustomerVisit,
  Expense,
  Project,
  Task,
  TaskStatus,
  WorkLog,
  WorkLogStatus,
  WorkspaceSection,
} from '../types';
import {
  diffDaysFromToday,
  formatCurrency,
  formatDuration,
  formatRelativeDeadline,
  formatShortDate,
  getTodayISO,
  priorityLabel,
  trackLabel,
} from '../utils/format';

interface DashboardViewProps {
  projects: Project[];
  tasks: Task[];
  expenses: Expense[];
  visits: CustomerVisit[];
  workLogs: WorkLog[];
  alerts: AppAlert[];
  externalCalendarSyncEnabled: boolean;
  googleConnected: boolean;
  outlookConnected: boolean;
  canOpenSettings: boolean;
  onNavigate: (section: WorkspaceSection) => void;
  onSelectProject: (projectId: string) => void;
  onToggleTaskStatus: (task: Task, nextStatus: TaskStatus) => void;
  onEditTask: (task: Task) => void;
  onSyncTaskCalendar: (task: Task) => void;
  onAddQuickWorkLog: (entry: {
    title: string;
    status: WorkLogStatus;
    projectId?: string;
    durationMinutes: number;
  }) => void;
  onToggleWorkLogStatus: (logId: string) => void;
  onOpenNewProject: () => void;
  onOpenNewTask: () => void;
  onOpenNewVisit: () => void;
  onOpenAlerts: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  projects,
  tasks,
  expenses,
  visits,
  workLogs,
  alerts,
  externalCalendarSyncEnabled,
  googleConnected,
  outlookConnected,
  canOpenSettings,
  onNavigate,
  onSelectProject,
  onToggleTaskStatus,
  onEditTask,
  onSyncTaskCalendar,
  onAddQuickWorkLog,
  onToggleWorkLogStatus,
  onOpenNewProject,
  onOpenNewTask,
  onOpenNewVisit,
  onOpenAlerts,
}) => {
  const [quickTitle, setQuickTitle] = useState('');
  const [quickProjectId, setQuickProjectId] = useState('');
  const [quickStatus, setQuickStatus] = useState<WorkLogStatus>('doing');
  const [quickMinutes, setQuickMinutes] = useState('45');
  const [showArchived, setShowArchived] = useState(false);

  const today = getTodayISO();
  const activeProjects = projects.filter((p) => p.status === 'active');
  const archivedProjects = projects.filter((p) => p.status === 'archived');
  const displayedProjects = showArchived
    ? [...activeProjects, ...archivedProjects]
    : activeProjects;
  const visibleProjectIds = new Set(
    projects.filter((p) => showArchived || p.status !== 'archived').map((p) => p.id)
  );
  const pendingTasks = tasks.filter(
    (t) => t.status !== 'done' && visibleProjectIds.has(t.projectId)
  );
  const urgentOrDueSoonTasks = pendingTasks
    .filter((t) => diffDaysFromToday(t.deadlineDate, today) <= 3)
    .sort((a, b) => a.deadlineDate.localeCompare(b.deadlineDate));

  const totalBudget = activeProjects.reduce((sum, p) => sum + p.budgetLimit, 0);
  const activeProjectIds = new Set(activeProjects.map((p) => p.id));
  const totalSpentActive = expenses
    .filter((e) => activeProjectIds.has(e.projectId))
    .reduce((sum, e) => sum + e.amount, 0);
  const totalSpentAll = expenses.reduce((sum, e) => sum + e.amount, 0);

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const spendByProject = new Map<string, number>();
  for (const exp of expenses) {
    spendByProject.set(exp.projectId, (spendByProject.get(exp.projectId) ?? 0) + exp.amount);
  }

  const upcomingTasks = [...pendingTasks]
    .sort((a, b) => a.deadlineDate.localeCompare(b.deadlineDate))
    .slice(0, 8);

  const todayLogs = workLogs.filter((l) => l.date === today);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    onAddQuickWorkLog({
      title: quickTitle.trim(),
      status: quickStatus,
      projectId: quickProjectId || undefined,
      durationMinutes: Math.max(5, Number(quickMinutes) || 30),
    });
    setQuickTitle('');
  };

  return (
    <div className="space-y-6">
      {/* Top headline + Google Calendar quick prompt when disconnected */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Productivity Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Active full-time and freelance projects, spending against allocation, and upcoming deadlines.
          </p>
        </div>

        {externalCalendarSyncEnabled &&
          !googleConnected &&
          !outlookConnected &&
          canOpenSettings && (
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="inline-flex items-center gap-2 self-start sm:self-auto rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Calendar className="h-3.5 w-3.5 text-slate-500" />
              <span>Connect Calendars in Settings</span>
            </button>
          )}
      </div>

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Active Projects</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {activeProjects.length}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {activeProjects.filter((p) => p.track === 'fulltime').length} Full-time ·{' '}
              {activeProjects.filter((p) => p.track === 'freelance').length} Freelance
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Pending Tasks</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {pendingTasks.length}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {pendingTasks.filter((t) => t.status === 'in_progress').length} in progress
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total Expenses</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {formatCurrency(totalSpentAll)}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              of {formatCurrency(totalBudget)} active cap
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Deadlines (Next 3 Days)</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                urgentOrDueSoonTasks.length > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {urgentOrDueSoonTasks.length}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
            >
              View timeline
            </button>
          </div>
        </div>
      </div>

      {/* Automated Alerts summary strip if any active alerts */}
      {alerts.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-5 py-3.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
            <div className="text-xs text-slate-800 min-w-0">
              <span className="font-semibold text-amber-900">
                {alerts.length} automated {alerts.length === 1 ? 'alert' : 'alerts'}:
              </span>{' '}
              <span className="text-slate-700">
                {alerts[0].title}
                {alerts.length > 1 ? ` (+${alerts.length - 1} more)` : ''}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAlerts}
            className="text-xs font-semibold text-amber-900 hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Review alerts
          </button>
        </div>
      )}

      {/* Main 2-column workspace grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left column: Active Projects + Pending Tasks */}
        <div className="space-y-6 xl:col-span-8">
          {/* Active Projects */}
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Active Projects & Budget Health
                </h2>
                <p className="text-xs text-slate-500">
                  {formatCurrency(totalSpentActive)} spent across active allocations
                </p>
              </div>
              <div className="flex items-center gap-3">
                {archivedProjects.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowArchived((v) => !v)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      showArchived
                        ? 'border-blue-200 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {showArchived
                      ? `Hide Archived (${archivedProjects.length})`
                      : `Show Archived (${archivedProjects.length})`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenNewProject}
                  className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
                >
                  + New Project
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('projects')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                >
                  <span>All projects</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {displayedProjects.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-slate-900">No active projects</p>
                <p className="mt-1 text-xs text-slate-500">
                  Create a full-time or freelance project to start assigning tasks and budgets.
                </p>
                <button
                  type="button"
                  onClick={onOpenNewProject}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create First Project</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {displayedProjects.map((project) => {
                  const spent = spendByProject.get(project.id) ?? 0;
                  const pct =
                    project.budgetLimit > 0
                      ? Math.min(100, Math.round((spent / project.budgetLimit) * 100))
                      : 0;
                  const rawPct =
                    project.budgetLimit > 0 ? Math.round((spent / project.budgetLimit) * 100) : 0;
                  const openCount = tasks.filter(
                    (t) => t.projectId === project.id && t.status !== 'done'
                  ).length;

                  return (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => onSelectProject(project.id)}
                      className="w-full px-5 py-4 text-left hover:bg-slate-50 transition-colors flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: project.accentColor }}
                            aria-hidden="true"
                          />
                          <span className="font-mono text-xs font-medium text-slate-500 shrink-0">
                            {project.code}
                          </span>
                          <span className="font-medium text-sm text-slate-900 truncate">
                            {project.name}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          {project.status === 'archived' && (
                            <>
                              <span className="font-medium text-slate-600">Archived</span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span>{trackLabel(project.track)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{project.clientOrDept}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{openCount} pending tasks</span>
                        </div>
                      </div>

                      <div className="sm:w-56 shrink-0">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="font-mono font-medium text-slate-900">
                            {formatCurrency(spent)}
                          </span>
                          <span
                            className={`font-mono ${
                              rawPct >= 100
                                ? 'text-red-600 font-semibold'
                                : rawPct >= 80
                                  ? 'text-amber-700 font-semibold'
                                  : 'text-slate-500'
                            }`}
                          >
                            {rawPct}% of {formatCurrency(project.budgetLimit)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              rawPct >= 100
                                ? 'bg-red-600'
                                : rawPct >= 80
                                  ? 'bg-amber-600'
                                  : 'bg-blue-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Pending Tasks */}
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Pending Tasks & Deadlines
                </h2>
                <p className="text-xs text-slate-500">
                  Ordered by closest deadline across all projects
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenNewTask}
                className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
              >
                + Add Task
              </button>
            </div>

            {upcomingTasks.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-slate-900">No pending tasks</p>
                <p className="mt-1 text-xs text-slate-500">
                  All assigned tasks are completed or none have been added yet.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {upcomingTasks.map((task) => {
                  const project = projectMap.get(task.projectId);
                  const deadlineInfo = formatRelativeDeadline(task.deadlineDate);

                  return (
                    <div
                      key={task.id}
                      className="flex flex-col gap-2 px-5 py-3.5 hover:bg-slate-50 transition-colors sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleTaskStatus(task, 'done')}
                          className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-slate-300 bg-white text-transparent hover:border-blue-600 hover:text-blue-600 transition-colors"
                          aria-label={`Mark ${task.title} as completed`}
                          title="Mark complete"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            className="text-left text-sm font-medium text-slate-900 hover:text-blue-600 truncate block max-w-full"
                          >
                            {task.title}
                          </button>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span>
                              {project ? `${project.code} · ${project.name}` : 'Project'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                task.priority === 'urgent'
                                  ? 'font-semibold text-red-600'
                                  : task.priority === 'high'
                                    ? 'font-medium text-amber-700'
                                    : ''
                              }
                            >
                              {priorityLabel(task.priority)} Priority
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Plan {formatShortDate(task.planDate)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 pl-8 sm:pl-0 shrink-0">
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            deadlineInfo.tone === 'overdue'
                              ? 'font-semibold text-red-600'
                              : deadlineInfo.tone === 'soon'
                                ? 'font-semibold text-amber-700'
                                : 'text-slate-600'
                          }`}
                        >
                          {deadlineInfo.label}
                        </span>

                        {externalCalendarSyncEnabled &&
                          (task.googleEventId || task.outlookEventId ? (
                            <span className="text-xs font-medium text-emerald-700">Synced</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSyncTaskCalendar(task)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                              title="Sync deadline to connected calendar"
                            >
                              <Calendar className="h-3 w-3" />
                              <span>Sync</span>
                            </button>
                          ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right column: Quick Daily Work Log + Today's Focus */}
        <div className="space-y-6 xl:col-span-4">
          {/* Quick Daily Work Log */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Daily Work Log
                </h2>
                <p className="text-xs text-slate-500">
                  Log what you are doing or finished today
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('logs')}
                className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
              >
                Reports
              </button>
            </div>

            <form onSubmit={handleQuickSubmit} className="mt-4 space-y-3">
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Add custom task you are doing or completed..."
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={quickProjectId}
                  onChange={(e) => setQuickProjectId(e.target.value)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                  aria-label="Project for work log"
                >
                  <option value="">Standalone Custom Task</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={5}
                    max={720}
                    step={5}
                    value={quickMinutes}
                    onChange={(e) => setQuickMinutes(e.target.value)}
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    aria-label="Duration in minutes"
                  />
                  <span className="text-xs text-slate-500 shrink-0">min</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setQuickStatus('doing')}
                    className={`rounded px-2.5 py-1 font-medium ${
                      quickStatus === 'doing'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Doing
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickStatus('done')}
                    className={`rounded px-2.5 py-1 font-medium ${
                      quickStatus === 'done'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Done
                  </button>
                </div>

                <button
                  type="submit"
                  className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  Log Entry
                </button>
              </div>
            </form>

            <div className="mt-5 border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-medium text-slate-700">Today ({formatShortDate(today)})</span>
                <span className="font-mono tabular-nums">
                  {formatDuration(todayLogs.reduce((sum, l) => sum + l.durationMinutes, 0))} logged
                </span>
              </div>

              {todayLogs.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  No daily entries logged yet for today.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-slate-100">
                  {todayLogs.slice(0, 5).map((log) => {
                    const proj = log.projectId ? projectMap.get(log.projectId) : undefined;
                    return (
                      <div key={log.id} className="py-2.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-900 truncate">
                            {log.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {proj ? proj.name : 'Custom Task'} ·{' '}
                            <span className="font-mono tabular-nums">
                              {formatDuration(log.durationMinutes)}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onToggleWorkLogStatus(log.id)}
                          className={`shrink-0 text-[11px] font-semibold ${
                            log.status === 'done' ? 'text-emerald-700' : 'text-blue-600'
                          }`}
                        >
                          {log.status === 'done' ? 'Done' : 'Doing'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Planned For Today */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Planned Schedule
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
              >
                Open Calendar
              </button>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Tasks with a planned start date today or tomorrow
            </p>

            <div className="mt-4 space-y-2.5">
              {pendingTasks
                .filter((t) => diffDaysFromToday(t.planDate, today) <= 1)
                .slice(0, 5)
                .map((task) => {
                  const proj = projectMap.get(task.projectId);
                  return (
                    <div
                      key={task.id}
                      className="flex items-start justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-900 truncate">
                          {task.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {proj?.name} · Plan {formatShortDate(task.planDate)}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600 shrink-0 tabular-nums">
                        <Clock className="h-3 w-3 text-slate-400" />
                        {formatShortDate(task.deadlineDate)}
                      </span>
                    </div>
                  );
                })}
              {pendingTasks.filter((t) => diffDaysFromToday(t.planDate, today) <= 1).length ===
                0 && (
                <p className="text-xs text-slate-500">
                  Nothing planned for today or tomorrow. Schedule tasks from Projects or Calendar.
                </p>
              )}
            </div>
          </section>

          {/* Upcoming Customer Visits */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Upcoming Customer Visits
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('visits')}
                className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
              >
                All visits
              </button>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Scheduled site visits & estimated trip costs
            </p>

            <div className="mt-4 space-y-2.5">
              {visits
                .filter(
                  (v) =>
                    v.status === 'scheduled' &&
                    visibleProjectIds.has(v.projectId) &&
                    diffDaysFromToday(v.visitDate, today) >= 0
                )
                .sort((a, b) => a.visitDate.localeCompare(b.visitDate))
                .slice(0, 4)
                .map((visit) => {
                  const proj = projectMap.get(visit.projectId);
                  return (
                    <div
                      key={visit.id}
                      className="flex items-start justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-900 truncate">
                          {visit.customerName}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {proj ? `${proj.code} · ` : ''}
                          {formatShortDate(visit.visitDate)} {visit.visitTime} ·{' '}
                          {visit.vehicleType === 'car' ? 'Car' : 'Motorcycle'}
                        </div>
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums shrink-0">
                        {formatCurrency(visit.gasCost + visit.tollCost)}
                      </span>
                    </div>
                  );
                })}
              {visits.filter(
                (v) =>
                  v.status === 'scheduled' &&
                  visibleProjectIds.has(v.projectId) &&
                  diffDaysFromToday(v.visitDate, today) >= 0
              ).length === 0 && (
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>No upcoming customer visits scheduled.</span>
                  <button
                    type="button"
                    onClick={onOpenNewVisit}
                    className="font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
                  >
                    + Schedule
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
