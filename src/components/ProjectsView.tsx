import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Calendar,
  CalendarRange,
  ChartGantt,
  Check,
  ChevronDown,
  ChevronRight,
  Edit2,
  Filter,
  FolderPlus,
  MoreHorizontal,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { createDefaultProjectCategories } from '../data/seedData';
import {
  CustomerVisit,
  Expense,
  PriorityLevel,
  Project,
  ProjectCategory,
  ProjectStatus,
  Task,
  TaskStatus,
  WorkLog,
  WorkTrack,
} from '../types';
import {
  compareOptionalDateAsc,
  expenseCategoryLabel,
  formatCurrency,
  formatDuration,
  formatFullDate,
  formatRelativeDeadline,
  formatShortDate,
  formatTaskPlanDates,
  formatTimeRange,
  getProjectBudgetBreakdown,
  getTaskPlanDates,
  groupProjectsByCategory,
  isValidISODate,
  priorityLabel,
  projectStatusLabel,
  taskStatusLabel,
  trackLabel,
} from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { useNotifications } from '../utils/notifications';
import { GlobalProjectsGanttModal } from './GlobalProjectsGanttModal';
import { ProjectsGanttModal } from './ProjectsGanttModal';

interface ProjectsViewProps {
  projects: Project[];
  projectCategories?: ProjectCategory[];
  tasks: Task[];
  expenses: Expense[];
  visits: CustomerVisit[];
  workLogs: WorkLog[];
  hoursPerManday?: number;
  selectedProjectId: string | null;
  onSelectProject: (id: string | null) => void;
  onOpenNewProject: () => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (project: Project) => void;
  onToggleArchiveProject: (project: Project) => void;
  onOpenNewTask: (projectId?: string) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onToggleTaskStatus: (task: Task, nextStatus: TaskStatus) => void;
  externalCalendarSyncEnabled: boolean;
  onSyncTaskCalendar: (task: Task) => void;
  onOpenNewExpense: (projectId?: string) => void;
  onOpenNewVisit: (projectId?: string) => void;
  onEditVisit: (visit: CustomerVisit) => void;
}

function formatMandays(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  projectCategories,
  tasks,
  expenses,
  visits,
  workLogs,
  hoursPerManday = 8,
  selectedProjectId,
  onSelectProject,
  onOpenNewProject,
  onEditProject,
  onDeleteProject,
  onToggleArchiveProject,
  onOpenNewTask,
  onEditTask,
  onDeleteTask,
  onToggleTaskStatus,
  externalCalendarSyncEnabled,
  onSyncTaskCalendar,
  onOpenNewExpense,
  onOpenNewVisit,
  onEditVisit,
}) => {
  const { notifyFilterChange, pulseProgress } = useNotifications();
  const [trackFilter, setTrackFilter] = useState<'all' | WorkTrack>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [ganttProject, setGanttProject] = useState<Project | null>(null);
  const [isGlobalGanttOpen, setIsGlobalGanttOpen] = useState(false);
  const [projectActionsOpen, setProjectActionsOpen] = useState(false);
  const [mobileViewingDetail, setMobileViewingDetail] = useState(false);
  const [mobileFilterModalOpen, setMobileFilterModalOpen] = useState(false);
  const projectActionsRef = useRef<HTMLDivElement>(null);
  const [detailTab, setDetailTab] = useState<'tasks' | 'budget' | 'visits' | 'logs'>('tasks');
  const searchMountedRef = useRef(false);
  const [taskStatusFilter, setTaskStatusFilter] = useState<'all' | TaskStatus>('all');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState<'all' | PriorityLevel>('all');

  useBodyScrollLock(mobileFilterModalOpen);

  const categories = useMemo(
    () =>
      projectCategories && projectCategories.length > 0
        ? projectCategories
        : createDefaultProjectCategories(),
    [projectCategories]
  );

  useEffect(() => {
    if (!searchMountedRef.current) {
      searchMountedRef.current = true;
      return;
    }
    pulseProgress(180);
    const trimmed = search.trim();
    const timer = window.setTimeout(() => {
      notifyFilterChange(
        trimmed ? 'Project search applied' : 'Project search cleared',
        trimmed ? `Matching "${trimmed}"` : 'Showing all projects in current filters'
      );
    }, 450);
    return () => window.clearTimeout(timer);
  }, [search, notifyFilterChange, pulseProgress]);

  const activeProjectsTotal = useMemo(
    () => projects.filter((p) => p.status === 'active').length,
    [projects]
  );

  const archivedCount = useMemo(
    () => projects.filter((p) => p.status === 'archived').length,
    [projects]
  );

  const filteredProjects = useMemo(() => {
    const filtered = projects.filter((p) => {
      if (trackFilter !== 'all' && p.track !== trackFilter) return false;
      if (statusFilter !== 'all') {
        if (p.status !== statusFilter) return false;
      } else if (!showArchived && p.status === 'archived') {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          p.code.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.clientOrDept.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
    return groupProjectsByCategory(filtered, categories).flatMap((g) => g.projects);
  }, [projects, categories, trackFilter, statusFilter, showArchived, search]);

  const activeProject =
    filteredProjects.find((p) => p.id === selectedProjectId) ||
    filteredProjects[0] ||
    null;

  useEffect(() => {
    setProjectActionsOpen(false);
  }, [activeProject?.id]);

  useEffect(() => {
    if (!activeProject) {
      setMobileViewingDetail(false);
    }
  }, [activeProject]);

  useEffect(() => {
    if (!projectActionsOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        projectActionsRef.current &&
        !projectActionsRef.current.contains(event.target as Node)
      ) {
        setProjectActionsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProjectActionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [projectActionsOpen]);

  const projectTasks = useMemo(() => {
    if (!activeProject) return [];
    return tasks
      .filter((t) => t.projectId === activeProject.id)
      .sort((a, b) => {
        if (a.status === 'done' && b.status !== 'done') return 1;
        if (a.status !== 'done' && b.status === 'done') return -1;
        return compareOptionalDateAsc(a.deadlineDate, b.deadlineDate);
      });
  }, [tasks, activeProject]);

  const hasActiveTaskFilters = taskStatusFilter !== 'all' || taskPriorityFilter !== 'all';

  const filteredProjectTasks = useMemo(() => {
    return projectTasks.filter((t) => {
      if (taskStatusFilter !== 'all' && t.status !== taskStatusFilter) return false;
      if (taskPriorityFilter !== 'all' && t.priority !== taskPriorityFilter) return false;
      return true;
    });
  }, [projectTasks, taskStatusFilter, taskPriorityFilter]);

  const resetTaskFilters = () => {
    setTaskStatusFilter('all');
    setTaskPriorityFilter('all');
    notifyFilterChange('Project task filters reset', activeProject?.name);
  };

  const projectExpenses = useMemo(() => {
    if (!activeProject) return [];
    return expenses
      .filter((e) => e.projectId === activeProject.id)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, activeProject]);

  const projectLogs = useMemo(() => {
    if (!activeProject) return [];
    return workLogs
      .filter((l) => l.projectId === activeProject.id)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [workLogs, activeProject]);

  const projectVisits = useMemo(() => {
    if (!activeProject) return [];
    return visits
      .filter((v) => v.projectId === activeProject.id)
      .sort((a, b) => a.visitDate.localeCompare(b.visitDate));
  }, [visits, activeProject]);

  const spendMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of expenses) {
      map.set(e.projectId, (map.get(e.projectId) ?? 0) + e.amount);
    }
    return map;
  }, [expenses]);

  const summaryStats = useMemo(() => {
    const filteredIds = new Set(filteredProjects.map((p) => p.id));
    const scopedTasks = tasks.filter((t) => filteredIds.has(t.projectId));

    const totalTasksCount = scopedTasks.length;
    const completedTasksCount = scopedTasks.filter((t) => t.status === 'done').length;
    const inProgressTasksCount = scopedTasks.filter((t) => t.status === 'in_progress').length;
    const totalActiveTasks = totalTasksCount - completedTasksCount;

    const overallProgressPct =
      totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0;

    const totalBudgetLimit = filteredProjects.reduce((sum, p) => sum + p.budgetLimit, 0);
    const totalBudgetSpent = filteredProjects.reduce(
      (sum, p) => sum + (spendMap.get(p.id) ?? 0),
      0
    );
    const pendingBudget = totalBudgetLimit - totalBudgetSpent;
    const activeProjectsCount = filteredProjects.filter((p) => p.status === 'active').length;

    return {
      projectCount: filteredProjects.length,
      activeProjectsCount,
      totalTasksCount,
      completedTasksCount,
      inProgressTasksCount,
      totalActiveTasks,
      overallProgressPct,
      totalBudgetLimit,
      totalBudgetSpent,
      pendingBudget,
    };
  }, [filteredProjects, tasks, spendMap]);

  const activeBudgetBreakdown = useMemo(
    () => (activeProject ? getProjectBudgetBreakdown(activeProject, expenses) : null),
    [activeProject, expenses]
  );

  const activeSpent = activeProject ? spendMap.get(activeProject.id) ?? 0 : 0;
  const activeBudgetPct =
    activeProject && activeProject.budgetLimit > 0
      ? Math.round((activeSpent / activeProject.budgetLimit) * 100)
      : 0;

  const safeHoursPerManday = hoursPerManday > 0 ? hoursPerManday : 8;
  const activeLoggedMinutes = useMemo(
    () => projectLogs.reduce((sum, log) => sum + (log.durationMinutes || 0), 0),
    [projectLogs]
  );
  const activeLoggedHours = Math.round((activeLoggedMinutes / 60) * 10) / 10;
  const activeLoggedMandays = activeLoggedMinutes / 60 / safeHoursPerManday;
  const activeAllocatedMandays = activeProject?.allocatedMandays || 0;
  const activeMandayRawPct =
    activeAllocatedMandays > 0
      ? Math.round((activeLoggedMandays / activeAllocatedMandays) * 100)
      : 0;
  const activeMandayPct =
    activeAllocatedMandays > 0 ? Math.min(100, activeMandayRawPct) : 0;

  const activeMobileFilterCount =
    (trackFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (showArchived ? 1 : 0) +
    (search.trim() ? 1 : 0);

  return (
    <div className="space-y-6">
      {/* Header + filters (hidden on mobile when viewing mobile project detail page) */}
      <div className={mobileViewingDetail ? 'hidden lg:block space-y-6' : 'space-y-6'}>
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Projects & Task Assignments
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Organize project categories with dedicated task timelines, budgets, and mandays tracking.
            </p>
          </div>

          <div className="flex w-full sm:w-auto flex-wrap items-center gap-2 shrink-0 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setMobileFilterModalOpen(true)}
              className="lg:hidden inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
              <span>Filter{activeMobileFilterCount > 0 ? ` (${activeMobileFilterCount})` : ''}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                pulseProgress(240);
                setIsGlobalGanttOpen(true);
              }}
              className="hidden sm:inline-flex min-h-[42px] sm:min-h-0 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <ChartGantt className="h-4 w-4 text-emerald-600" />
              <span>Global Gantt ({activeProjectsTotal})</span>
            </button>

            <button
              type="button"
              onClick={onOpenNewProject}
              className="inline-flex min-h-[42px] sm:min-h-0 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <FolderPlus className="h-4 w-4" />
              <span>New Project</span>
            </button>
          </div>
        </div>

        {/* Portfolio Summary Stats Card (desktop/tablet) */}
        <section
          aria-label="Projects summary statistics"
          className="hidden sm:block rounded-lg border border-slate-200 bg-white overflow-hidden"
        >
          <div className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-2 lg:grid-cols-4 lg:divide-y-0 sm:divide-x">
            <div className="p-4 sm:p-5 min-w-0">
              <div className="text-xs font-medium text-slate-500">Scoped Projects</div>
              <div className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                {summaryStats.projectCount}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                {summaryStats.activeProjectsCount} active ·{' '}
                {summaryStats.projectCount - summaryStats.activeProjectsCount} other
              </div>
            </div>

            <div className="p-4 sm:p-5 min-w-0">
              <div className="text-xs font-medium text-slate-500">Total Active Tasks</div>
              <div className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                {summaryStats.totalActiveTasks}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                {summaryStats.inProgressTasksCount} in progress · {summaryStats.totalTasksCount} total
              </div>
            </div>

            <div className="p-4 sm:p-5 min-w-0">
              <div className="text-xs font-medium text-slate-500">Pending Budget</div>
              <div
                className={`mt-1.5 font-mono text-2xl font-bold tracking-tight tabular-nums ${
                  summaryStats.pendingBudget < 0 ? 'text-red-600' : 'text-slate-900'
                }`}
              >
                {formatCurrency(summaryStats.pendingBudget)}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums truncate">
                {formatCurrency(summaryStats.totalBudgetSpent)} spent of{' '}
                {formatCurrency(summaryStats.totalBudgetLimit)}
              </div>
            </div>

            <div className="p-4 sm:p-5 min-w-0">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Overall Progress</span>
                <span className="font-mono text-slate-700 tabular-nums">
                  {summaryStats.completedTasksCount}/{summaryStats.totalTasksCount} done
                </span>
              </div>
              <div className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                {summaryStats.overallProgressPct}%
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all"
                  style={{ width: `${summaryStats.overallProgressPct}%` }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Desktop Filter toolbar (hidden on < lg so mobile main page has zero form inputs) */}
        <div className="hidden lg:flex flex-row items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setTrackFilter('all');
                  notifyFilterChange('Category filter updated', 'All Categories');
                }}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  trackFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setTrackFilter(cat.id);
                    notifyFilterChange('Category filter updated', cat.name);
                  }}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    trackFilter === cat.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                const val = e.target.value as 'all' | ProjectStatus;
                setStatusFilter(val);
                notifyFilterChange(
                  'Project status filter updated',
                  val === 'all' ? 'All statuses' : projectStatusLabel(val)
                );
              }}
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              aria-label="Filter by project status"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="on_hold">On Hold</option>
              <option value="completed">Completed</option>
              <option value="archived">Archived</option>
            </select>

            {statusFilter === 'all' && (
              <button
                type="button"
                onClick={() => {
                  const next = !showArchived;
                  setShowArchived(next);
                  notifyFilterChange(
                    next ? 'Archived projects shown' : 'Archived projects hidden'
                  );
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  showArchived
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Archive className="h-3.5 w-3.5" />
                <span>
                  {showArchived
                    ? `Hide Archived (${archivedCount})`
                    : `Show Archived (${archivedCount})`}
                </span>
              </button>
            )}
          </div>

          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects..."
              className="w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Master-Detail Workspace */}
      {filteredProjects.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No matching projects found</p>
          <p className="mt-1 text-xs text-slate-500">
            Adjust your filters or create a new project.
          </p>
          <button
            type="button"
            onClick={onOpenNewProject}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Project</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left project list (hidden on < lg when viewing detail subpage) */}
          <div
            className={`min-w-0 lg:col-span-4 space-y-2.5 ${
              mobileViewingDetail ? 'hidden lg:block' : 'block'
            }`}
          >
            {filteredProjects.map((project) => {
              const isSelected = activeProject?.id === project.id;
              const spent = spendMap.get(project.id) ?? 0;
              const pending = tasks.filter(
                (t) => t.projectId === project.id && t.status !== 'done'
              ).length;

              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => {
                    pulseProgress(180);
                    onSelectProject(project.id);
                    setMobileViewingDetail(true);
                  }}
                  className={`w-full rounded-lg border p-4 text-left transition-colors ${
                    isSelected
                      ? 'lg:border-blue-600 lg:bg-blue-50/40 border-slate-200 bg-white hover:bg-slate-50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: project.accentColor }}
                        aria-hidden="true"
                      />
                      <span className="font-mono text-xs font-medium text-slate-500 shrink-0">
                        {project.code}
                      </span>
                      <span className="font-display text-sm font-semibold text-slate-900 truncate">
                        {project.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[11px] font-medium text-slate-500">
                        {projectStatusLabel(project.status)}
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-400 lg:hidden" />
                    </div>
                  </div>

                  <div className="mt-1.5 text-xs text-slate-500 truncate">
                    {trackLabel(project.track, categories)} · {project.clientOrDept}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs tabular-nums">
                    <span className="text-slate-600">{pending} open tasks</span>
                    <span className="font-mono font-medium text-slate-900">
                      {formatCurrency(spent)} / {formatCurrency(project.budgetLimit)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right selected project workspace (on < lg shown only when mobileViewingDetail is true) */}
          {activeProject && (
            <div
              className={`min-w-0 lg:col-span-8 rounded-lg border border-slate-200 bg-white ${
                mobileViewingDetail ? 'block' : 'hidden lg:block'
              }`}
            >
              {/* Project header */}
              <div className="border-b border-slate-200 p-4 sm:p-6">
                <div className="mb-3 flex items-center justify-between lg:hidden">
                  <button
                    type="button"
                    onClick={() => setMobileViewingDetail(false)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back to Projects</span>
                  </button>
                </div>

                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-700">
                        {activeProject.code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{trackLabel(activeProject.track, categories)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeProject.clientOrDept}</span>
                      <span aria-hidden="true">·</span>
                      <span>{projectStatusLabel(activeProject.status)}</span>
                    </div>
                    <h2 className="mt-1 font-display text-xl font-bold text-slate-900 break-words">
                      {activeProject.name}
                    </h2>
                    {activeProject.description && (
                      <p className="mt-1.5 text-sm text-slate-600 leading-relaxed max-w-2xl">
                        {activeProject.description}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 font-mono tabular-nums">
                      <span>Start: {formatFullDate(activeProject.startDate)}</span>
                      <span>Target End: {formatFullDate(activeProject.targetEndDate)}</span>
                    </div>
                  </div>

                  <div className="flex w-full sm:w-auto flex-wrap items-center gap-2 shrink-0">
                    <div
                      className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto items-center rounded-md border border-slate-200 bg-white divide-x divide-slate-200"
                      role="group"
                      aria-label="Project timeline and management actions"
                    >
                      <button
                        type="button"
                        onClick={() => setGanttProject(activeProject)}
                        className="inline-flex min-h-[42px] sm:min-h-0 items-center justify-center gap-1.5 rounded-l-md px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <CalendarRange className="h-3.5 w-3.5 text-blue-600" />
                        <span>Gantt Chart</span>
                      </button>

                      <div className="relative" ref={projectActionsRef}>
                        <button
                          type="button"
                          onClick={() => setProjectActionsOpen((v) => !v)}
                          aria-haspopup="menu"
                          aria-expanded={projectActionsOpen}
                          aria-label="Project actions"
                          className={`inline-flex w-full min-h-[42px] sm:min-h-0 items-center justify-center gap-1.5 rounded-r-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            projectActionsOpen
                              ? 'bg-slate-100 text-slate-900'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <MoreHorizontal className="h-3.5 w-3.5 text-slate-500" />
                          <span>Actions</span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                              projectActionsOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {projectActionsOpen && (
                          <div
                            role="menu"
                            aria-label={`Actions for ${activeProject.name}`}
                            className="absolute right-0 z-30 mt-1.5 w-48 rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setProjectActionsOpen(false);
                                onEditProject(activeProject);
                              }}
                              className="flex min-h-[42px] sm:min-h-0 w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Edit2 className="h-3.5 w-3.5 text-slate-500" />
                              <span>Edit Project</span>
                            </button>

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setProjectActionsOpen(false);
                                onToggleArchiveProject(activeProject);
                              }}
                              className="flex min-h-[42px] sm:min-h-0 w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              {activeProject.status === 'archived' ? (
                                <>
                                  <ArchiveRestore className="h-3.5 w-3.5 text-slate-500" />
                                  <span>Restore Project</span>
                                </>
                              ) : (
                                <>
                                  <Archive className="h-3.5 w-3.5 text-slate-500" />
                                  <span>Archive Project</span>
                                </>
                              )}
                            </button>

                            <div className="my-1 border-t border-slate-100" />

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setProjectActionsOpen(false);
                                onDeleteProject(activeProject);
                              }}
                              className="flex min-h-[42px] sm:min-h-0 w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete Project</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Budget & Mandays Utilization */}
                <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:p-4 space-y-3.5">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                      <span className="font-medium text-slate-700">Budget Utilization</span>
                      <span className="font-mono tabular-nums">
                        <strong className="text-slate-900">{formatCurrency(activeSpent)}</strong> spent
                        of {formatCurrency(activeProject.budgetLimit)} ({activeBudgetPct}%)
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full ${
                          activeBudgetPct >= 100
                            ? 'bg-red-600'
                            : activeBudgetPct >= 80
                              ? 'bg-amber-600'
                              : 'bg-blue-600'
                        }`}
                        style={{ width: `${Math.min(100, activeBudgetPct)}%` }}
                      />
                    </div>

                    {activeBudgetBreakdown && (
                      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        {[
                          {
                            label: 'Transport Budget',
                            spent: activeBudgetBreakdown.transportSpent,
                            allocated: activeBudgetBreakdown.transportAllocated,
                            tone: 'bg-amber-500',
                          },
                          {
                            label: 'Labour Cost Budget',
                            spent: activeBudgetBreakdown.labourSpent,
                            allocated: activeBudgetBreakdown.labourAllocated,
                            tone: 'bg-indigo-600',
                          },
                          {
                            label: 'Other / Operational',
                            spent: activeBudgetBreakdown.otherSpent,
                            allocated: activeBudgetBreakdown.otherAllocated,
                            tone: 'bg-slate-600',
                          },
                        ].map((item) => {
                          const itemPct =
                            item.allocated > 0
                              ? Math.round((item.spent / item.allocated) * 100)
                              : item.spent > 0
                                ? 100
                                : 0;
                          return (
                            <div
                              key={item.label}
                              className="rounded-md border border-slate-200 bg-white px-3 py-2"
                            >
                              <div className="flex items-center justify-between gap-1 text-[11px]">
                                <span className="font-medium text-slate-600 truncate">
                                  {item.label}
                                </span>
                                <span className="font-mono text-slate-500 tabular-nums shrink-0">
                                  {item.allocated > 0 ? `${itemPct}%` : '—'}
                                </span>
                              </div>
                              <div className="mt-1 font-mono text-[11px] font-semibold text-slate-900 tabular-nums truncate">
                                {formatCurrency(item.spent)}{' '}
                                <span className="font-normal text-slate-400">
                                  / {formatCurrency(item.allocated)}
                                </span>
                              </div>
                              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full ${
                                    item.allocated > 0 && itemPct >= 100
                                      ? 'bg-red-600'
                                      : item.tone
                                  }`}
                                  style={{
                                    width: `${
                                      item.allocated > 0
                                        ? Math.min(100, itemPct)
                                        : item.spent > 0
                                          ? 100
                                          : 0
                                    }%`,
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-200/80 pt-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                      <span className="font-medium text-slate-700">
                        Mandays Usage{' '}
                        <span className="font-normal text-slate-500">
                          ({safeHoursPerManday}h/md)
                        </span>
                      </span>
                      <span className="font-mono tabular-nums">
                        <strong className="text-slate-900">
                          {formatMandays(activeLoggedMandays)} md
                        </strong>{' '}
                        <span className="text-slate-500">({activeLoggedHours}h)</span>{' '}
                        {activeAllocatedMandays > 0 ? (
                          <span
                            className={
                              activeMandayRawPct >= 100
                                ? 'font-semibold text-red-600'
                                : activeMandayRawPct >= 80
                                  ? 'font-semibold text-amber-700'
                                  : 'text-slate-700'
                            }
                          >
                            of {formatMandays(activeAllocatedMandays)} md ({activeMandayRawPct}%)
                          </span>
                        ) : (
                          <span className="text-slate-400">· No mandays set</span>
                        )}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full ${
                          activeAllocatedMandays <= 0
                            ? activeLoggedMandays > 0
                              ? 'bg-slate-400'
                              : 'bg-slate-200'
                            : activeMandayRawPct >= 100
                              ? 'bg-red-600'
                              : activeMandayRawPct >= 80
                                ? 'bg-amber-600'
                                : 'bg-emerald-600'
                        }`}
                        style={{
                          width: `${
                            activeAllocatedMandays > 0
                              ? activeMandayPct
                              : activeLoggedMandays > 0
                                ? 100
                                : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Sub-tabs */}
                <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 border-t border-slate-200 pt-4">
                  <div className="grid grid-cols-2 sm:flex items-center gap-1 rounded-md bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        pulseProgress(180);
                        setDetailTab('tasks');
                      }}
                      className={`rounded px-3 py-2 sm:py-1.5 text-xs font-medium text-center whitespace-nowrap ${
                        detailTab === 'tasks'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Tasks ({projectTasks.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        pulseProgress(180);
                        setDetailTab('budget');
                      }}
                      className={`rounded px-3 py-2 sm:py-1.5 text-xs font-medium text-center whitespace-nowrap ${
                        detailTab === 'budget'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Expenses ({projectExpenses.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        pulseProgress(180);
                        setDetailTab('visits');
                      }}
                      className={`rounded px-3 py-2 sm:py-1.5 text-xs font-medium text-center whitespace-nowrap ${
                        detailTab === 'visits'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Visits ({projectVisits.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        pulseProgress(180);
                        setDetailTab('logs');
                      }}
                      className={`rounded px-3 py-2 sm:py-1.5 text-xs font-medium text-center whitespace-nowrap ${
                        detailTab === 'logs'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Work Logs ({projectLogs.length})
                    </button>
                  </div>

                  {detailTab === 'tasks' && (
                    <button
                      type="button"
                      onClick={() => onOpenNewTask(activeProject.id)}
                      className="inline-flex min-h-[42px] sm:min-h-0 w-full sm:w-auto items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Task</span>
                    </button>
                  )}

                  {detailTab === 'budget' && (
                    <button
                      type="button"
                      onClick={() => onOpenNewExpense(activeProject.id)}
                      className="inline-flex min-h-[42px] sm:min-h-0 w-full sm:w-auto items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Log Expense</span>
                    </button>
                  )}

                  {detailTab === 'visits' && (
                    <button
                      type="button"
                      onClick={() => onOpenNewVisit(activeProject.id)}
                      className="inline-flex min-h-[42px] sm:min-h-0 w-full sm:w-auto items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Schedule Visit</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Tab Content */}
              <div className="p-4 sm:p-6">
                {detailTab === 'tasks' && (
                  <div className="space-y-5">
                    {projectTasks.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                            <Filter className="h-3.5 w-3.5 text-slate-400" />
                            <span className="sr-only sm:not-sr-only">Filter:</span>
                          </span>
                          <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-200/70 p-0.5">
                            {(['all', 'todo', 'in_progress', 'done'] as const).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => {
                                  setTaskStatusFilter(st);
                                  notifyFilterChange(
                                    'Task status filter updated',
                                    st === 'all' ? 'All statuses' : taskStatusLabel(st)
                                  );
                                }}
                                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                  taskStatusFilter === st
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {st === 'all' ? 'All' : taskStatusLabel(st)}
                              </button>
                            ))}
                          </div>

                          <select
                            value={taskPriorityFilter}
                            onChange={(e) => {
                              const val = e.target.value as 'all' | PriorityLevel;
                              setTaskPriorityFilter(val);
                              notifyFilterChange(
                                'Task priority filter updated',
                                val === 'all' ? 'All priorities' : priorityLabel(val)
                              );
                            }}
                            aria-label="Filter project tasks by priority"
                            className="hidden md:inline-block rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                          >
                            <option value="all">All Priorities</option>
                            <option value="urgent">Urgent</option>
                            <option value="high">High</option>
                            <option value="medium">Medium</option>
                            <option value="low">Low</option>
                          </select>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                            {filteredProjectTasks.length} of {projectTasks.length} tasks
                          </span>
                          {hasActiveTaskFilters && (
                            <button
                              type="button"
                              onClick={resetTaskFilters}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
                            >
                              <X className="h-3 w-3" />
                              <span>Reset</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {projectTasks.length === 0 ? (
                      <div className="py-8 text-center">
                        <p className="text-sm font-medium text-slate-900">
                          No tasks assigned to this project
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Create a task with a planned work date, deadline, and priority level.
                        </p>
                        <button
                          type="button"
                          onClick={() => onOpenNewTask(activeProject.id)}
                          className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add First Task</span>
                        </button>
                      </div>
                    ) : filteredProjectTasks.length === 0 ? (
                      <div className="py-8 text-center">
                        <p className="text-sm font-medium text-slate-900">
                          No tasks match the active filters
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Adjust the status or priority filter to view tasks in {activeProject.name}.
                        </p>
                        <button
                          type="button"
                          onClick={resetTaskFilters}
                          className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Reset Task Filters</span>
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200">
                        {filteredProjectTasks.map((task) => {
                          const rel = formatRelativeDeadline(task.deadlineDate);
                          const isDone = task.status === 'done';
                          return (
                            <div
                              key={task.id}
                              className="py-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="flex items-start gap-2 sm:gap-3 min-w-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onToggleTaskStatus(task, isDone ? 'todo' : 'done')
                                  }
                                  className="flex h-10 w-10 -ml-2 -mt-2 sm:m-0 sm:mt-0.5 sm:h-5 sm:w-5 shrink-0 items-center justify-center rounded-md sm:rounded transition-colors"
                                  aria-label={isDone ? 'Reopen task' : 'Complete task'}
                                >
                                  <span
                                    className={`flex h-5 w-5 items-center justify-center rounded border transition-colors ${
                                      isDone
                                        ? 'border-emerald-600 bg-emerald-600 text-white'
                                        : 'border-slate-300 bg-white text-transparent hover:border-blue-600'
                                    }`}
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </span>
                                </button>
                                <div className="min-w-0 flex-1">
                                  <div
                                    className={`text-sm font-medium break-words ${
                                      isDone ? 'text-slate-400 line-through' : 'text-slate-900'
                                    }`}
                                  >
                                    {task.title}
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                                    <span>{taskStatusLabel(task.status)}</span>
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
                                      {priorityLabel(task.priority)}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums">
                                      Plan {formatTaskPlanDates(getTaskPlanDates(task), 'Unset')} →{' '}
                                      {isValidISODate(task.deadlineDate)
                                        ? `Due ${formatShortDate(task.deadlineDate)}`
                                        : 'No deadline'}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 pl-8 sm:pl-0 shrink-0">
                                {!isDone && (
                                  <span
                                    className={`font-mono text-xs tabular-nums mr-1 ${
                                      rel.tone === 'overdue'
                                        ? 'font-semibold text-red-600'
                                        : rel.tone === 'soon'
                                          ? 'font-semibold text-amber-700'
                                          : 'text-slate-500'
                                    }`}
                                  >
                                    {rel.label}
                                  </span>
                                )}
                                <div className="flex items-center gap-1.5">
                                  {externalCalendarSyncEnabled && isValidISODate(task.deadlineDate) && (
                                    <button
                                      type="button"
                                      onClick={() => onSyncTaskCalendar(task)}
                                      className={`inline-flex min-h-[36px] sm:min-h-0 items-center gap-1 rounded border px-2.5 sm:px-2 py-1 text-xs font-medium ${
                                        task.googleEventId || task.outlookEventId
                                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                      }`}
                                      title={
                                        task.googleEventId || task.outlookEventId
                                          ? 'Update linked external calendar event'
                                          : 'Sync deadline to connected calendar'
                                      }
                                    >
                                      <Calendar className="h-3 w-3" />
                                      <span>
                                        {task.googleEventId || task.outlookEventId
                                          ? 'Synced'
                                          : 'Sync'}
                                      </span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onEditTask(task)}
                                    className="inline-flex h-9 w-9 sm:h-auto sm:w-auto items-center justify-center rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                    aria-label="Edit task"
                                  >
                                    <Edit2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteTask(task)}
                                    className="inline-flex h-9 w-9 sm:h-auto sm:w-auto items-center justify-center rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                    aria-label="Delete task"
                                  >
                                    <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {detailTab === 'budget' && (
                  <>
                    {projectExpenses.length === 0 ? (
                      <div className="py-8 text-center">
                        <p className="text-sm font-medium text-slate-900">
                          No expenses logged for this project
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Track transport, labour, software, or operational costs against the{' '}
                          {formatCurrency(activeProject.budgetLimit)} allocation.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="md:hidden divide-y divide-slate-200">
                          {projectExpenses.map((exp) => (
                            <div
                              key={exp.id}
                              className="py-3 flex items-start justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-slate-900 break-words">
                                  {exp.title}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                                  <span className="font-mono tabular-nums">
                                    {formatShortDate(exp.date)}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{expenseCategoryLabel(exp.category)}</span>
                                </div>
                              </div>
                              <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums shrink-0 pt-0.5">
                                {formatCurrency(exp.amount)}
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="hidden md:block overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-500">
                                <th className="pb-2.5 font-medium">Date</th>
                                <th className="pb-2.5 font-medium">Item</th>
                                <th className="pb-2.5 font-medium">Category</th>
                                <th className="pb-2.5 text-right font-medium">Amount</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {projectExpenses.map((exp) => (
                                <tr key={exp.id} className="h-10">
                                  <td className="font-mono text-slate-500 tabular-nums">
                                    {formatShortDate(exp.date)}
                                  </td>
                                  <td className="font-medium text-slate-900">{exp.title}</td>
                                  <td className="text-slate-600">
                                    {expenseCategoryLabel(exp.category)}
                                  </td>
                                  <td className="text-right font-mono font-medium text-slate-900 tabular-nums">
                                    {formatCurrency(exp.amount)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </>
                )}

                {detailTab === 'visits' && (
                  <>
                    {projectVisits.length === 0 ? (
                      <div className="py-8 text-center">
                        <p className="text-sm font-medium text-slate-900">
                          No customer visits scheduled
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Schedule a site visit with car or motorcycle trip costs to automatically sync travel expenses.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200">
                        {projectVisits.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => onEditVisit(v)}
                            className="w-full py-3.5 text-left flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 hover:bg-slate-50 px-2 rounded"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-slate-900 truncate">
                                {v.customerName}
                              </div>
                              <div className="mt-0.5 text-xs text-slate-500">
                                {formatFullDate(v.visitDate)} {v.visitTime} ·{' '}
                                {v.vehicleType === 'car' ? 'Car' : 'Motorcycle'} ·{' '}
                                <span className="capitalize">{v.status}</span>
                              </div>
                            </div>
                            <div className="sm:text-right font-mono text-xs tabular-nums shrink-0">
                              <div className="font-semibold text-slate-900">
                                {formatCurrency(v.gasCost + v.tollCost)}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Gas {formatCurrency(v.gasCost)} · Toll {formatCurrency(v.tollCost)}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {detailTab === 'logs' && (
                  <>
                    {projectLogs.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">
                        No daily work logs linked to this project yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200">
                        {projectLogs.map((log) => {
                          const timeRange = formatTimeRange(
                            log.startTime,
                            log.durationMinutes,
                            log.endTime
                          );
                          return (
                            <div
                              key={log.id}
                              className="py-3 flex items-start sm:items-center justify-between gap-3 sm:gap-4"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-slate-900 break-words">
                                  {log.title}
                                </div>
                                <div className="mt-0.5 text-xs text-slate-500">
                                  {formatFullDate(log.date)}
                                  {timeRange ? (
                                    <>
                                      {' '}
                                      · <span className="font-mono tabular-nums">{timeRange}</span>
                                    </>
                                  ) : null}{' '}
                                  · {log.status === 'done' ? 'Completed' : 'In Progress'}
                                </div>
                              </div>
                              <span className="font-mono text-xs font-medium text-slate-700 tabular-nums shrink-0">
                                {formatDuration(log.durationMinutes)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Fullscreen Filter Projects Modal for Mobile */}
      {mobileFilterModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/45 p-0 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Filter Projects"
        >
          <div className="flex h-full w-full flex-col bg-white overflow-hidden">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Filter Projects
              </h2>
              <button
                type="button"
                onClick={() => setMobileFilterModalOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">
              <label className="block text-xs font-medium text-slate-700">
                Search Projects
                <div className="relative mt-1.5">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Code, name, client..."
                    className="w-full rounded-md border border-slate-200 bg-white pl-8 pr-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Project Category
                <select
                  value={trackFilter}
                  onChange={(e) => setTrackFilter(e.target.value as 'all' | WorkTrack)}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Project Status
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | ProjectStatus)
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="on_hold">On Hold</option>
                  <option value="completed">Completed</option>
                  <option value="archived">Archived</option>
                </select>
              </label>

              {statusFilter === 'all' && (
                <div className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
                  <span className="text-xs font-medium text-slate-700">
                    Show Archived ({archivedCount})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowArchived((v) => !v)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
                      showArchived
                        ? 'border-blue-200 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {showArchived ? 'Shown' : 'Hidden'}
                  </button>
                </div>
              )}

              <div className="flex flex-col gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setTrackFilter('all');
                    setStatusFilter('all');
                    setShowArchived(false);
                    setSearch('');
                    notifyFilterChange('Project filters reset');
                  }}
                  className="min-h-[42px] rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Reset Filters
                </button>
                <button
                  type="button"
                  onClick={() => setMobileFilterModalOpen(false)}
                  className="min-h-[42px] rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  Apply ({filteredProjects.length} projects)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ProjectsGanttModal
        project={ganttProject}
        projectCategories={categories}
        onClose={() => setGanttProject(null)}
        tasks={tasks}
        onEditTask={onEditTask}
        onOpenNewTask={onOpenNewTask}
      />

      <GlobalProjectsGanttModal
        isOpen={isGlobalGanttOpen}
        onClose={() => setIsGlobalGanttOpen(false)}
        projects={projects}
        projectCategories={categories}
        tasks={tasks}
      />
    </div>
  );
};
