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
  MaintenanceProject,
  Project,
  ProjectCategory,
  Task,
  TaskStatus,
  WorkLog,
  WorkspaceSection,
} from '../types';
import { createDefaultProjectCategories } from '../data/seedData';
import {
  compareOptionalDateAsc,
  diffDaysFromToday,
  formatCurrency,
  formatRelativeDeadline,
  formatShortDate,
  formatTaskPlanDates,
  getProjectMandaysBudgetUsage,
  getTaskPlanDates,
  getTodayISO,
  isValidISODate,
  priorityLabel,
  trackLabel,
} from '../utils/format';
import { useNotifications } from '../utils/notifications';

interface DashboardViewProps {
  projects: Project[];
  projectCategories?: ProjectCategory[];
  maintenanceProjects?: MaintenanceProject[];
  tasks: Task[];
  expenses: Expense[];
  visits: CustomerVisit[];
  workLogs?: WorkLog[];
  hoursPerManday?: number;
  defaultMandayCost?: number;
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
  onOpenNewProject: () => void;
  onOpenNewTask: () => void;
  onOpenNewVisit: () => void;
  onOpenAlerts: () => void;
}

function formatMandays(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  projects,
  projectCategories,
  maintenanceProjects = [],
  tasks,
  expenses,
  visits,
  workLogs = [],
  hoursPerManday = 8,
  defaultMandayCost = 850000,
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
  onOpenNewProject,
  onOpenNewTask,
  onOpenNewVisit,
  onOpenAlerts,
}) => {
  const { notifyFilterChange } = useNotifications();
  const [showArchived, setShowArchived] = useState(false);

  const today = getTodayISO();
  const categories =
    projectCategories && projectCategories.length > 0
      ? projectCategories
      : createDefaultProjectCategories();
  const safeHoursPerManday = hoursPerManday > 0 ? hoursPerManday : 8;
  const activeProjects = projects.filter((p) => p.status === 'active');
  const archivedProjects = projects.filter((p) => p.status === 'archived');
  const displayedProjects = showArchived
    ? [...activeProjects, ...archivedProjects]
    : activeProjects;
  const visibleProjectIds = new Set(
    projects.filter((p) => showArchived || p.status !== 'archived').map((p) => p.id)
  );
  const pendingTasks = tasks.filter(
    (t) =>
      t.status !== 'done' &&
      (t.maintenanceProjectId ? true : visibleProjectIds.has(t.projectId))
  );
  const urgentOrDueSoonTasks = pendingTasks
    .filter((t) => isValidISODate(t.deadlineDate) && diffDaysFromToday(t.deadlineDate, today) <= 3)
    .sort((a, b) => compareOptionalDateAsc(a.deadlineDate, b.deadlineDate));

  const totalBudget = activeProjects.reduce((sum, p) => sum + p.budgetLimit, 0);

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const maintenanceMap = new Map(maintenanceProjects.map((m) => [m.id, m]));
  const spendByProject = new Map<string, number>();
  for (const exp of expenses) {
    spendByProject.set(exp.projectId, (spendByProject.get(exp.projectId) ?? 0) + exp.amount);
  }
  for (const proj of projects) {
    const mandaysCost = getProjectMandaysBudgetUsage(
      proj,
      workLogs,
      safeHoursPerManday,
      defaultMandayCost
    ).totalCost;
    if (mandaysCost > 0) {
      spendByProject.set(proj.id, (spendByProject.get(proj.id) ?? 0) + mandaysCost);
    }
  }
  const totalSpentActive = activeProjects.reduce(
    (sum, p) => sum + (spendByProject.get(p.id) ?? 0),
    0
  );
  const totalSpentAll = Array.from(spendByProject.values()).reduce(
    (sum, val) => sum + val,
    0
  );
  const loggedMinutesByProject = new Map<string, number>();
  for (const log of workLogs) {
    if (log.projectId) {
      loggedMinutesByProject.set(
        log.projectId,
        (loggedMinutesByProject.get(log.projectId) ?? 0) + (log.durationMinutes || 0)
      );
    }
  }
  const totalLoggedActiveMandays = activeProjects.reduce(
    (sum, p) => sum + (loggedMinutesByProject.get(p.id) ?? 0) / 60 / safeHoursPerManday,
    0
  );
  const totalAllocatedActiveMandays = activeProjects.reduce(
    (sum, p) => sum + (p.allocatedMandays || 0),
    0
  );

  const upcomingTasks = [...pendingTasks]
    .sort((a, b) => compareOptionalDateAsc(a.deadlineDate, b.deadlineDate))
    .slice(0, 8);

  const plannedSoonTasks = pendingTasks
    .filter((t) => getTaskPlanDates(t).some((d) => diffDaysFromToday(d, today) <= 1))
    .sort((a, b) => compareOptionalDateAsc(getTaskPlanDates(a)[0], getTaskPlanDates(b)[0]));

  return (
    <div className="space-y-6">
      {/* Top headline + Google Calendar quick prompt when disconnected */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Productivity Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Active projects across categories, spending against allocation, and upcoming deadlines.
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

      {/* 4-column KPI strip (hidden on mobile so user sees interactive projects and tasks directly) */}
      <div className="hidden sm:grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Active Projects</div>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {activeProjects.length}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {categories
                .map(
                  (cat) =>
                    `${activeProjects.filter((p) => p.track === cat.id).length} ${cat.name}`
                )
                .join(' · ')}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Pending Tasks</div>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {pendingTasks.length}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {pendingTasks.filter((t) => t.status === 'in_progress').length} in progress
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Total Expenses</div>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {formatCurrency(totalSpentAll)}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              of {formatCurrency(totalBudget)} active cap
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Deadlines (Next 3 Days)</div>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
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
              className="py-1 sm:py-0 text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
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
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 px-4 py-4 sm:px-5">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Active Projects & Budget Health
                </h2>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {formatCurrency(totalSpentActive)} spent · {formatMandays(totalLoggedActiveMandays)}
                  {totalAllocatedActiveMandays > 0
                    ? ` / ${formatMandays(totalAllocatedActiveMandays)}`
                    : ''}{' '}
                  md logged ({safeHoursPerManday}h/md)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                {archivedProjects.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !showArchived;
                      setShowArchived(next);
                      notifyFilterChange(
                        next ? 'Archived projects shown' : 'Archived projects hidden'
                      );
                    }}
                    className={`rounded-md border px-2.5 py-1.5 sm:py-1 text-xs font-medium transition-colors whitespace-nowrap ${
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
                  className="py-1.5 sm:py-0 text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
                >
                  + New Project
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('projects')}
                  className="inline-flex items-center gap-1 py-1.5 sm:py-0 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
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
                  Create a project to start assigning tasks and budgets.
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
                  const loggedMinutes = loggedMinutesByProject.get(project.id) ?? 0;
                  const loggedHours = Math.round((loggedMinutes / 60) * 10) / 10;
                  const loggedMandays = loggedMinutes / 60 / safeHoursPerManday;
                  const allocatedMandays = project.allocatedMandays || 0;
                  const mandayRawPct =
                    allocatedMandays > 0
                      ? Math.round((loggedMandays / allocatedMandays) * 100)
                      : 0;
                  const mandayPct =
                    allocatedMandays > 0 ? Math.min(100, mandayRawPct) : 0;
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
                          <span>{trackLabel(project.track, categories)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{project.clientOrDept}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{openCount} pending tasks</span>
                        </div>
                      </div>

                      <div className="sm:w-64 shrink-0 space-y-2.5">
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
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
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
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

                        <div>
                          <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                            <span className="font-mono font-medium text-slate-700">
                              {formatMandays(loggedMandays)} md{' '}
                              <span className="text-slate-400 font-normal">({loggedHours}h)</span>
                            </span>
                            <span
                              className={`font-mono ${
                                allocatedMandays > 0
                                  ? mandayRawPct >= 100
                                    ? 'text-red-600 font-semibold'
                                    : mandayRawPct >= 80
                                      ? 'text-amber-700 font-semibold'
                                      : 'text-slate-500'
                                  : 'text-slate-400'
                              }`}
                            >
                              {allocatedMandays > 0
                                ? `${mandayRawPct}% of ${formatMandays(allocatedMandays)} md`
                                : 'No mandays set'}
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${
                                allocatedMandays <= 0
                                  ? loggedMandays > 0
                                    ? 'bg-slate-400'
                                    : 'bg-slate-200'
                                  : mandayRawPct >= 100
                                    ? 'bg-red-600'
                                    : mandayRawPct >= 80
                                      ? 'bg-amber-600'
                                      : 'bg-emerald-600'
                              }`}
                              style={{
                                width: `${
                                  allocatedMandays > 0
                                    ? mandayPct
                                    : loggedMandays > 0
                                      ? 100
                                      : 0
                                }%`,
                              }}
                            />
                          </div>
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
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
              <div className="min-w-0">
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
                className="py-1.5 sm:py-0 text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap shrink-0"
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
                  const project = task.projectId
                    ? projectMap.get(task.projectId)
                    : undefined;
                  const maintenance = task.maintenanceProjectId
                    ? maintenanceMap.get(task.maintenanceProjectId)
                    : undefined;
                  const deadlineInfo = formatRelativeDeadline(task.deadlineDate);

                  return (
                    <div
                      key={task.id}
                      className="flex flex-col gap-2.5 px-4 py-3.5 sm:px-5 hover:bg-slate-50 transition-colors sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-2 sm:gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleTaskStatus(task, 'done')}
                          className="flex h-10 w-10 -ml-2 -mt-2 sm:m-0 sm:mt-0.5 sm:h-5 sm:w-5 shrink-0 items-center justify-center rounded-md sm:rounded text-transparent hover:text-blue-600 transition-colors"
                          aria-label={`Mark ${task.title} as completed`}
                          title="Mark complete"
                        >
                          <span className="flex h-5 w-5 items-center justify-center rounded border border-slate-300 bg-white hover:border-blue-600">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        </button>
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            className="text-left text-sm font-medium text-slate-900 hover:text-blue-600 break-words sm:truncate block max-w-full"
                          >
                            {task.title}
                          </button>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                            <span>
                              {project
                                ? `${project.code} · ${project.name}`
                                : maintenance
                                  ? `${maintenance.code} · ${maintenance.name} (Maintenance)`
                                  : 'Project'}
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
                              Plan {formatTaskPlanDates(getTaskPlanDates(task), 'Unset')}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-3 pl-8 sm:pl-0 shrink-0">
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
                          isValidISODate(task.deadlineDate) &&
                          (task.googleEventId || task.outlookEventId ? (
                            <span className="text-xs font-medium text-emerald-700">Synced</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSyncTaskCalendar(task)}
                              className="inline-flex min-h-[36px] sm:min-h-0 items-center gap-1 rounded border border-slate-200 bg-white px-2.5 sm:px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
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

        {/* Right column: Planned Schedule + Upcoming Customer Visits (desktop/tablet; mobile uses Daily & Calendar nav) */}
        <div className="hidden md:block space-y-6 xl:col-span-4">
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
              {plannedSoonTasks.slice(0, 5).map((task) => {
                const proj = task.projectId
                  ? projectMap.get(task.projectId)
                  : undefined;
                const mnt = task.maintenanceProjectId
                  ? maintenanceMap.get(task.maintenanceProjectId)
                  : undefined;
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
                        {proj
                          ? proj.name
                          : mnt
                            ? `${mnt.code} · ${mnt.name} (Maintenance)`
                            : 'Project'}{' '}
                        · Plan {formatTaskPlanDates(getTaskPlanDates(task), 'Unset')}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600 shrink-0 tabular-nums">
                      <Clock className="h-3 w-3 text-slate-400" />
                      {isValidISODate(task.deadlineDate)
                        ? formatShortDate(task.deadlineDate)
                        : 'No due'}
                    </span>
                  </div>
                );
              })}
              {plannedSoonTasks.length === 0 && (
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
