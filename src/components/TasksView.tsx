import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  Edit2,
  FolderOpen,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  MaintenanceProject,
  PriorityLevel,
  Project,
  ProjectCategory,
  ProjectTaskCategory,
  Task,
  TaskStatus,
  WorkTrack,
} from '../types';
import {
  compareOptionalDateAsc,
  diffDaysFromToday,
  formatFullDate,
  formatRelativeDeadline,
  formatShortDate,
  formatTaskPlanDates,
  getTaskPlanDates,
  getTodayISO,
  groupProjectsByCategory,
  isValidISODate,
  normalizePlanDates,
  priorityLabel,
  sortMaintenanceProjects,
  taskStatusLabel,
  trackLabel,
} from '../utils/format';
import { createDefaultProjectCategories } from '../data/seedData';
import { useNotifications } from '../utils/notifications';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface TasksViewProps {
  projects: Project[];
  projectCategories?: ProjectCategory[];
  projectTaskCategories?: ProjectTaskCategory[];
  maintenanceProjects?: MaintenanceProject[];
  tasks: Task[];
  deadlineLeadDays: number;
  isReadOnly?: boolean;
  externalCalendarSyncEnabled: boolean;
  onOpenNewTask: (projectId?: string) => void;
  onQuickCreateTask: (data: Omit<Task, 'id' | 'createdAt'>) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onQuickUpdateTask: (
    task: Task,
    updates: Partial<Pick<Task, 'status' | 'priority' | 'planDate' | 'planDates' | 'deadlineDate'>>
  ) => void;
  onSyncTaskCalendar: (task: Task) => void;
  onSelectProject: (projectId: string) => void;
}

type FocusFilter = 'open' | 'all' | 'overdue' | 'due_soon' | 'done';
type SortKey = 'deadline' | 'plan' | 'priority' | 'project';

const PRIORITY_RANK: Record<PriorityLevel, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export const TasksView: React.FC<TasksViewProps> = ({
  projects,
  projectCategories,
  projectTaskCategories = [],
  maintenanceProjects = [],
  tasks,
  deadlineLeadDays,
  isReadOnly = false,
  externalCalendarSyncEnabled,
  onOpenNewTask,
  onQuickCreateTask,
  onEditTask,
  onDeleteTask,
  onQuickUpdateTask,
  onSyncTaskCalendar,
  onSelectProject,
}) => {
  const { notifyFilterChange, pulseProgress } = useNotifications();
  const todayISO = getTodayISO();

  const categories = useMemo(
    () =>
      projectCategories && projectCategories.length > 0
        ? projectCategories
        : createDefaultProjectCategories(),
    [projectCategories]
  );

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const taskCategoryMap = useMemo(
    () => new Map(projectTaskCategories.map((c) => [c.id, c])),
    [projectTaskCategories]
  );
  const maintenanceMap = useMemo(
    () => new Map(maintenanceProjects.map((m) => [m.id, m])),
    [maintenanceProjects]
  );

  const sortedMaintenanceProjects = useMemo(
    () => sortMaintenanceProjects(maintenanceProjects),
    [maintenanceProjects]
  );

  const groupedAllProjectGroups = useMemo(
    () => groupProjectsByCategory(projects, categories),
    [projects, categories]
  );

  const orderedAllProjects = useMemo(
    () => groupedAllProjectGroups.flatMap((g) => g.projects),
    [groupedAllProjectGroups]
  );

  const activeProjects = useMemo(
    () => orderedAllProjects.filter((p) => p.status !== 'archived'),
    [orderedAllProjects]
  );

  // Filters & sorting
  const [focusFilter, setFocusFilter] = useState<FocusFilter>('open');
  const [trackFilter, setTrackFilter] = useState<'all' | WorkTrack | 'maintenance'>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityLevel>('all');
  const [includeArchivedProjects, setIncludeArchivedProjects] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('deadline');
  const [search, setSearch] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileSelectedTaskId, setMobileSelectedTaskId] = useState<string | null>(null);
  const searchMountedRef = useRef(false);

  useBodyScrollLock(mobileFiltersOpen);

  useEffect(() => {
    if (!searchMountedRef.current) {
      searchMountedRef.current = true;
      return;
    }
    pulseProgress(180);
    const trimmed = search.trim();
    const timer = window.setTimeout(() => {
      notifyFilterChange(
        trimmed ? 'Task search applied' : 'Task search cleared',
        trimmed ? `Matching "${trimmed}"` : 'Showing all tasks in current filters'
      );
    }, 450);
    return () => window.clearTimeout(timer);
  }, [search, notifyFilterChange, pulseProgress]);

  const groupedFilterProjectGroups = useMemo(
    () =>
      groupProjectsByCategory(
        projects.filter((p) => includeArchivedProjects || p.status !== 'archived'),
        categories
      ),
    [projects, includeArchivedProjects, categories]
  );

  // Quick Add inline bar (desktop)
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [qaProjectId, setQaProjectId] = useState('');
  const [qaMaintenanceProjectId, setQaMaintenanceProjectId] = useState('');
  const [qaTitle, setQaTitle] = useState('');
  const [qaPlanDates, setQaPlanDates] = useState<string[]>([]);
  const [qaPendingPlanDate, setQaPendingPlanDate] = useState('');
  const [qaDeadlineDate, setQaDeadlineDate] = useState('');
  const [qaPriority, setQaPriority] = useState<PriorityLevel>('medium');
  const [qaStatus, setQaStatus] = useState<TaskStatus>('todo');
  const [qaError, setQaError] = useState('');
  const [dateNotice, setDateNotice] = useState<string | null>(null);

  const openQuickAdd = () => {
    const isFilteringMaintenance =
      projectFilter !== 'all' && maintenanceMap.has(projectFilter);
    const defaultProj = isFilteringMaintenance
      ? '__maintenance__'
      : (projectFilter !== 'all'
          ? projectFilter
          : activeProjects[0]?.id ||
            orderedAllProjects[0]?.id ||
            (sortedMaintenanceProjects.length > 0 ? '__maintenance__' : '')) ?? '';
    setQaProjectId(defaultProj);
    setQaMaintenanceProjectId(
      isFilteringMaintenance
        ? projectFilter
        : sortedMaintenanceProjects[0]?.id ?? ''
    );
    setQaTitle('');
    setQaPlanDates([]);
    setQaPendingPlanDate('');
    setQaDeadlineDate('');
    setQaPriority('medium');
    setQaStatus('todo');
    setQaError('');
    setQuickAddOpen(true);
  };

  const handleAddQuickPlanDate = () => {
    if (!isValidISODate(qaPendingPlanDate)) return;
    setQaPlanDates((prev) => normalizePlanDates([...prev, qaPendingPlanDate]));
    setQaPendingPlanDate('');
    setQaError('');
  };

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const isMaintenance = qaProjectId === '__maintenance__';
    if (!qaProjectId) {
      setQaError('Please select or create a project first.');
      return;
    }
    if (isMaintenance && !qaMaintenanceProjectId) {
      setQaError('Please select a maintenance project (or add one in Settings).');
      return;
    }
    if (!qaTitle.trim()) {
      setQaError('Task title is required.');
      return;
    }

    const finalPlanDates = normalizePlanDates([
      ...qaPlanDates,
      ...(isValidISODate(qaPendingPlanDate) ? [qaPendingPlanDate] : []),
    ]);
    const finalDeadlineDate = isValidISODate(qaDeadlineDate) ? qaDeadlineDate.trim() : '';

    if (finalDeadlineDate && finalPlanDates.some((d) => d > finalDeadlineDate)) {
      setQaError('Deadline date cannot be earlier than a planned date.');
      return;
    }

    onQuickCreateTask({
      projectId: isMaintenance ? '' : qaProjectId,
      maintenanceProjectId: isMaintenance ? qaMaintenanceProjectId : undefined,
      title: qaTitle.trim(),
      notes: '',
      priority: qaPriority,
      status: qaStatus,
      planDate: finalPlanDates[0] ?? '',
      planDates: finalPlanDates,
      deadlineDate: finalDeadlineDate,
      completedAt: qaStatus === 'done' ? todayISO : undefined,
    });

    setQaTitle('');
    setQaPlanDates([]);
    setQaPendingPlanDate('');
    setQaDeadlineDate('');
    setQaError('');
    setQuickAddOpen(false);
  };

  const handleAddInlinePlanDate = (task: Task, nextPlanDate: string) => {
    if (isReadOnly || !isValidISODate(nextPlanDate)) return;
    const nextPlanDates = normalizePlanDates([...getTaskPlanDates(task), nextPlanDate]);
    if (isValidISODate(task.deadlineDate) && nextPlanDate > task.deadlineDate) {
      onQuickUpdateTask(task, {
        planDates: nextPlanDates,
        planDate: nextPlanDates[0] ?? '',
        deadlineDate: nextPlanDate,
      });
      setDateNotice(
        `Aligned "${task.title}" deadline to ${nextPlanDate} so it stays on or after the planned date.`
      );
      return;
    }
    setDateNotice(null);
    onQuickUpdateTask(task, {
      planDates: nextPlanDates,
      planDate: nextPlanDates[0] ?? '',
    });
  };

  const handleRemoveInlinePlanDate = (task: Task, dateToRemove: string) => {
    if (isReadOnly) return;
    const nextPlanDates = getTaskPlanDates(task).filter((d) => d !== dateToRemove);
    setDateNotice(null);
    onQuickUpdateTask(task, {
      planDates: nextPlanDates,
      planDate: nextPlanDates[0] ?? '',
    });
  };

  const handleInlineDeadlineChange = (task: Task, nextDeadlineDate: string) => {
    if (isReadOnly) return;
    if (!nextDeadlineDate) {
      setDateNotice(null);
      onQuickUpdateTask(task, { deadlineDate: '' });
      return;
    }
    if (!isValidISODate(nextDeadlineDate)) return;

    const currentPlanDates = getTaskPlanDates(task);
    if (currentPlanDates.some((d) => d > nextDeadlineDate)) {
      const clampedPlanDates = normalizePlanDates(
        currentPlanDates.map((d) => (d > nextDeadlineDate ? nextDeadlineDate : d))
      );
      onQuickUpdateTask(task, {
        planDates: clampedPlanDates,
        planDate: clampedPlanDates[0] ?? '',
        deadlineDate: nextDeadlineDate,
      });
      setDateNotice(
        `Aligned "${task.title}" planned dates to ${nextDeadlineDate} to match the earlier deadline.`
      );
      return;
    }
    setDateNotice(null);
    onQuickUpdateTask(task, { deadlineDate: nextDeadlineDate });
  };

  const scopedTasksBase = useMemo(() => {
    return tasks.filter((task) => {
      const proj = task.projectId ? projectMap.get(task.projectId) : undefined;
      const mnt = task.maintenanceProjectId
        ? maintenanceMap.get(task.maintenanceProjectId)
        : undefined;
      if (!includeArchivedProjects && proj?.status === 'archived') return false;
      if (trackFilter === 'maintenance') {
        if (!task.maintenanceProjectId) return false;
      } else if (trackFilter !== 'all') {
        if (proj?.track !== trackFilter) return false;
      }
      if (
        projectFilter !== 'all' &&
        task.projectId !== projectFilter &&
        task.maintenanceProjectId !== projectFilter
      ) {
        return false;
      }
      void mnt;
      return true;
    });
  }, [
    tasks,
    projectMap,
    maintenanceMap,
    includeArchivedProjects,
    trackFilter,
    projectFilter,
  ]);

  const stats = useMemo(() => {
    const total = scopedTasksBase.length;
    const done = scopedTasksBase.filter((t) => t.status === 'done').length;
    const inProgress = scopedTasksBase.filter((t) => t.status === 'in_progress').length;
    const todo = scopedTasksBase.filter((t) => t.status === 'todo').length;
    const overdue = scopedTasksBase.filter(
      (t) => t.status !== 'done' && isValidISODate(t.deadlineDate) && t.deadlineDate < todayISO
    ).length;
    const dueSoon = scopedTasksBase.filter((t) => {
      if (t.status === 'done' || !isValidISODate(t.deadlineDate)) return false;
      const diff = diffDaysFromToday(t.deadlineDate, todayISO);
      return diff >= 0 && diff <= deadlineLeadDays;
    }).length;
    const donePct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, inProgress, todo, overdue, dueSoon, donePct };
  }, [scopedTasksBase, todayISO, deadlineLeadDays]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = scopedTasksBase.filter((task) => {
      const isDone = task.status === 'done';
      const hasDeadline = isValidISODate(task.deadlineDate);
      const isOverdue = !isDone && hasDeadline && task.deadlineDate < todayISO;
      const diff = hasDeadline ? diffDaysFromToday(task.deadlineDate, todayISO) : Number.NaN;
      const isDueSoon = !isDone && hasDeadline && diff >= 0 && diff <= deadlineLeadDays;

      if (focusFilter === 'open' && isDone) return false;
      if (focusFilter === 'overdue' && !isOverdue) return false;
      if (focusFilter === 'due_soon' && !isDueSoon) return false;
      if (focusFilter === 'done' && !isDone) return false;

      if (statusFilter !== 'all' && task.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;

      if (q) {
        const proj = task.projectId ? projectMap.get(task.projectId) : undefined;
        const mnt = task.maintenanceProjectId
          ? maintenanceMap.get(task.maintenanceProjectId)
          : undefined;
        const tcat = task.taskCategoryId
          ? taskCategoryMap.get(task.taskCategoryId)
          : undefined;
        const matches =
          task.title.toLowerCase().includes(q) ||
          task.notes.toLowerCase().includes(q) ||
          (tcat?.name.toLowerCase().includes(q) ?? false) ||
          (proj?.code.toLowerCase().includes(q) ?? false) ||
          (proj?.name.toLowerCase().includes(q) ?? false) ||
          (proj?.clientOrDept.toLowerCase().includes(q) ?? false) ||
          (mnt?.code.toLowerCase().includes(q) ?? false) ||
          (mnt?.name.toLowerCase().includes(q) ?? false) ||
          (mnt?.clientOrSite.toLowerCase().includes(q) ?? false) ||
          (mnt ? 'maintenance'.includes(q) : false);
        if (!matches) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (a.status === 'done' && b.status !== 'done') return 1;
      if (a.status !== 'done' && b.status === 'done') return -1;

      if (sortBy === 'plan') {
        const byPlan = compareOptionalDateAsc(
          getTaskPlanDates(a)[0],
          getTaskPlanDates(b)[0]
        );
        return byPlan !== 0
          ? byPlan
          : compareOptionalDateAsc(a.deadlineDate, b.deadlineDate);
      }
      if (sortBy === 'priority') {
        const byPrio = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        return byPrio !== 0
          ? byPrio
          : compareOptionalDateAsc(a.deadlineDate, b.deadlineDate);
      }
      if (sortBy === 'project') {
        const pA =
          projectMap.get(a.projectId)?.code ??
          maintenanceMap.get(a.maintenanceProjectId ?? '')?.code ??
          '';
        const pB =
          projectMap.get(b.projectId)?.code ??
          maintenanceMap.get(b.maintenanceProjectId ?? '')?.code ??
          '';
        const byProj = pA.localeCompare(pB);
        return byProj !== 0
          ? byProj
          : compareOptionalDateAsc(a.deadlineDate, b.deadlineDate);
      }
      const byDeadline = compareOptionalDateAsc(a.deadlineDate, b.deadlineDate);
      return byDeadline !== 0 ? byDeadline : PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    });
  }, [
    scopedTasksBase,
    focusFilter,
    statusFilter,
    priorityFilter,
    search,
    sortBy,
    projectMap,
    taskCategoryMap,
    maintenanceMap,
    todayISO,
    deadlineLeadDays,
  ]);

  const hasCustomFilters =
    focusFilter !== 'open' ||
    trackFilter !== 'all' ||
    projectFilter !== 'all' ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    includeArchivedProjects ||
    search.trim() !== '';

  const applyFocusFilter = (next: FocusFilter) => {
    setFocusFilter(next);
    const labels: Record<FocusFilter, string> = {
      open: 'All Open Tasks',
      all: 'All Tasks',
      overdue: 'Overdue Tasks',
      due_soon: `Due Soon (${deadlineLeadDays}d)`,
      done: 'Completed Tasks',
    };
    notifyFilterChange('Task focus updated', labels[next]);
  };

  const resetFilters = () => {
    setFocusFilter('open');
    setTrackFilter('all');
    setProjectFilter('all');
    setStatusFilter('all');
    setPriorityFilter('all');
    setIncludeArchivedProjects(false);
    setSearch('');
    notifyFilterChange('Task filters reset', 'Showing all open tasks');
  };

  const archivedProjectsCount = useMemo(
    () => projects.filter((p) => p.status === 'archived').length,
    [projects]
  );

  const mobileSelectedTask = mobileSelectedTaskId
    ? tasks.find((t) => t.id === mobileSelectedTaskId) ?? null
    : null;

  const activeMobileFilterCount = [
    projectFilter !== 'all',
    trackFilter !== 'all',
    statusFilter !== 'all',
    priorityFilter !== 'all',
    includeArchivedProjects,
    sortBy !== 'deadline',
    search.trim() !== '',
  ].filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Mobile Task Detail Subpage */}
      {mobileSelectedTask && (() => {
        const proj = mobileSelectedTask.projectId
          ? projectMap.get(mobileSelectedTask.projectId)
          : undefined;
        const mnt = mobileSelectedTask.maintenanceProjectId
          ? maintenanceMap.get(mobileSelectedTask.maintenanceProjectId)
          : undefined;
        const mobileTaskCat = mobileSelectedTask.taskCategoryId
          ? taskCategoryMap.get(mobileSelectedTask.taskCategoryId)
          : undefined;
        const isDone = mobileSelectedTask.status === 'done';
        const rel = formatRelativeDeadline(mobileSelectedTask.deadlineDate);
        const planDates = getTaskPlanDates(mobileSelectedTask);

        return (
          <div className="md:hidden space-y-4">
            <button
              type="button"
              onClick={() => setMobileSelectedTaskId(null)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Tasks</span>
            </button>

            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span
                    className={`font-semibold ${
                      isDone
                        ? 'text-emerald-700'
                        : rel.tone === 'overdue'
                          ? 'text-red-600'
                          : rel.tone === 'soon'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                    }`}
                  >
                    {isDone ? 'Completed' : rel.label}
                  </span>
                  <span className="font-mono text-slate-500">
                    {taskStatusLabel(mobileSelectedTask.status)}
                  </span>
                </div>
                <h2
                  className={`mt-1.5 font-display text-lg font-bold break-words ${
                    isDone ? 'text-slate-400 line-through' : 'text-slate-900'
                  }`}
                >
                  {mobileSelectedTask.title}
                </h2>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Project</span>
                  <span className="font-medium text-slate-900 text-right truncate">
                    {proj
                      ? `${proj.code} · ${proj.name} (${trackLabel(proj.track, categories)})`
                      : mnt
                        ? `${mnt.code} · ${mnt.name} (Maintenance)`
                        : 'Unassigned'}
                  </span>
                </div>
                {mobileTaskCat && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Task Category</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                      <span
                        className="h-2 w-2 rounded-xs shrink-0"
                        style={{ backgroundColor: mobileTaskCat.color }}
                        aria-hidden="true"
                      />
                      <span>{mobileTaskCat.name}</span>
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Plan Dates</span>
                  <span className="font-mono text-slate-900">
                    {planDates.length > 0
                      ? planDates.map((d) => formatShortDate(d)).join(', ')
                      : 'Not planned'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Deadline</span>
                  <span className="font-mono text-slate-900">
                    {isValidISODate(mobileSelectedTask.deadlineDate)
                      ? formatFullDate(mobileSelectedTask.deadlineDate)
                      : 'No deadline'}
                  </span>
                </div>
              </div>

              {mobileSelectedTask.notes && (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {mobileSelectedTask.notes}
                </div>
              )}

              <div>
                <span className="block text-xs font-medium text-slate-500 mb-1.5">
                  Status
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['todo', 'in_progress', 'done'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => onQuickUpdateTask(mobileSelectedTask, { status: st })}
                      className={`min-h-[40px] rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                        mobileSelectedTask.status === st
                          ? st === 'done'
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                            : st === 'in_progress'
                              ? 'border-blue-600 bg-blue-50 text-blue-800'
                              : 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {st === 'done' ? 'Done' : taskStatusLabel(st)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-500 mb-1.5">
                  Priority
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['low', 'medium', 'high', 'urgent'] as const).map((pr) => (
                    <button
                      key={pr}
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => onQuickUpdateTask(mobileSelectedTask, { priority: pr })}
                      className={`min-h-[38px] rounded-md border px-1.5 py-1 text-xs font-medium transition-colors disabled:opacity-60 ${
                        mobileSelectedTask.priority === pr
                          ? pr === 'urgent'
                            ? 'border-red-600 bg-red-50 text-red-700 font-semibold'
                            : pr === 'high'
                              ? 'border-amber-600 bg-amber-50 text-amber-800 font-semibold'
                              : 'border-blue-600 bg-blue-50 text-blue-700 font-semibold'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {priorityLabel(pr)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap gap-2">
                  {proj && (
                    <button
                      type="button"
                      onClick={() => onSelectProject(proj.id)}
                      className="flex-1 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                    >
                      <FolderOpen className="h-3.5 w-3.5 text-slate-500" />
                      <span>Open Project</span>
                    </button>
                  )}
                  {!isReadOnly &&
                    externalCalendarSyncEnabled &&
                    isValidISODate(mobileSelectedTask.deadlineDate) && (
                      <button
                        type="button"
                        onClick={() => onSyncTaskCalendar(mobileSelectedTask)}
                        className={`flex-1 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold ${
                          mobileSelectedTask.googleEventId ||
                          mobileSelectedTask.outlookEventId
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        <span>
                          {mobileSelectedTask.googleEventId ||
                          mobileSelectedTask.outlookEventId
                            ? 'Calendar Synced'
                            : 'Sync Calendar'}
                        </span>
                      </button>
                    )}
                </div>

                {!isReadOnly && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onEditTask(mobileSelectedTask)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      <span>Edit Task &amp; Dates</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteTask(mobileSelectedTask);
                        setMobileSelectedTaskId(null);
                      }}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Main Page Content (hidden on < md when mobile detail subpage is open) */}
      <div className={mobileSelectedTask ? 'hidden md:block space-y-6' : 'space-y-6'}>
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            All Tasks & Tracker
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Maintain and track tasks across every project with inline status, plan date, and deadline controls.
          </p>
        </div>

        <div className="flex w-full sm:w-auto items-center gap-2 shrink-0 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className={`md:hidden inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold ${
              activeMobileFilterCount > 0
                ? 'border-blue-200 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filter</span>
            {activeMobileFilterCount > 0 && (
              <span className="rounded-full bg-blue-600 px-1.5 py-0.5 font-mono text-[10px] leading-none text-white">
                {activeMobileFilterCount}
              </span>
            )}
          </button>

          {!isReadOnly && (
            <>
              <button
                type="button"
                onClick={() => (quickAddOpen ? setQuickAddOpen(false) : openQuickAdd())}
                className={`hidden md:inline-flex items-center justify-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  quickAddOpen
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Quick Add</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenNewTask(projectFilter !== 'all' ? projectFilter : undefined)
                }
                className="inline-flex min-h-[42px] sm:min-h-0 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>New Task</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Inline Quick Add Form (desktop/tablet only) */}
      {quickAddOpen && !isReadOnly && (
        <form
          onSubmit={handleQuickAddSubmit}
          className="hidden md:block rounded-lg border border-blue-200 bg-blue-50/40 p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-900">
              Quick Create Task
            </span>
            <button
              type="button"
              onClick={() => setQuickAddOpen(false)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-white hover:text-slate-800"
              aria-label="Close quick add form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {qaError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {qaError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="block text-xs font-medium text-slate-700 lg:col-span-3 space-y-2">
              <label className="block">
                Project
                <select
                  value={qaProjectId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setQaProjectId(val);
                    if (val === '__maintenance__' && !qaMaintenanceProjectId) {
                      setQaMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
                    }
                  }}
                  required
                  className="mt-1 w-full min-h-[40px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="__maintenance__">Maintenance Project</option>
                  {groupedAllProjectGroups.map((group) => (
                    <optgroup key={group.categoryId} label={`${group.label} Projects`}>
                      {group.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} · {p.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>

              {qaProjectId === '__maintenance__' && (
                <label className="block">
                  Maintenance Project
                  <select
                    value={qaMaintenanceProjectId}
                    onChange={(e) => setQaMaintenanceProjectId(e.target.value)}
                    required
                    className="mt-1 w-full min-h-[40px] sm:min-h-0 rounded-md border border-amber-200 bg-amber-50/50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {sortedMaintenanceProjects.length === 0 ? (
                      <option value="">No maintenance projects (configure in Settings)</option>
                    ) : (
                      sortedMaintenanceProjects.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.code} · {m.name}
                        </option>
                      ))
                    )}
                  </select>
                </label>
              )}
            </div>

            <label className="block text-xs font-medium text-slate-700 lg:col-span-3">
              Task Title
              <input
                type="text"
                value={qaTitle}
                onChange={(e) => setQaTitle(e.target.value)}
                placeholder="What needs to be done?"
                required
                className="mt-1 w-full min-h-[40px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <div className="block text-xs font-medium text-slate-700 lg:col-span-2 space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <span>
                  Plan Dates <span className="font-normal text-slate-400">(Opt.)</span>
                </span>
                {qaPlanDates.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setQaPlanDates([]);
                      setQaPendingPlanDate('');
                    }}
                    className="text-[10px] font-medium text-slate-500 hover:text-red-600"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="date"
                  value={qaPendingPlanDate}
                  onChange={(e) => setQaPendingPlanDate(e.target.value)}
                  aria-label="Add planned date"
                  className="min-w-0 flex-1 min-h-[40px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddQuickPlanDate}
                  disabled={!isValidISODate(qaPendingPlanDate)}
                  className="inline-flex shrink-0 min-h-[40px] sm:min-h-0 items-center justify-center rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  title="Add planned date"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              {qaPlanDates.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {qaPlanDates.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-blue-800"
                    >
                      <span>{formatShortDate(d)}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setQaPlanDates((prev) => prev.filter((item) => item !== d))
                        }
                        className="text-blue-600 hover:text-blue-900"
                        aria-label={`Remove planned date ${d}`}
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="block text-xs font-medium text-slate-700 lg:col-span-2 space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <label htmlFor="qa-deadline-input">
                  Deadline <span className="font-normal text-slate-400">(Opt.)</span>
                </label>
                {qaDeadlineDate && (
                  <button
                    type="button"
                    onClick={() => setQaDeadlineDate('')}
                    className="text-[10px] font-medium text-slate-500 hover:text-red-600"
                  >
                    Clear
                  </button>
                )}
              </div>
              <input
                id="qa-deadline-input"
                type="date"
                value={qaDeadlineDate}
                onChange={(e) => setQaDeadlineDate(e.target.value)}
                className="w-full min-h-[40px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700">
                Priority
                <select
                  value={qaPriority}
                  onChange={(e) => setQaPriority(e.target.value as PriorityLevel)}
                  className="mt-1 w-full min-h-[40px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Status
                <select
                  value={qaStatus}
                  onChange={(e) => setQaStatus(e.target.value as TaskStatus)}
                  className="mt-1 w-full min-h-[40px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="todo">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="done">Completed</option>
                </select>
              </label>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={() => setQuickAddOpen(false)}
              className="inline-flex min-h-[40px] sm:min-h-0 items-center justify-center rounded-md border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[40px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Task</span>
            </button>
          </div>
        </form>
      )}

      {/* Summary Stats (desktop/tablet) */}
      <section
        aria-label="Tasks summary statistics"
        className="hidden sm:block rounded-lg border border-slate-200 bg-white overflow-hidden"
      >
        <div className="grid grid-cols-2 lg:grid-cols-4">
          <div className="border-b border-r border-slate-200 lg:border-b-0 p-3.5 sm:p-5 min-w-0">
            <div className="text-[11px] sm:text-xs font-medium text-slate-500">Scoped Tasks</div>
            <div className="mt-1 font-mono text-xl sm:text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {stats.total}
            </div>
            <div className="mt-0.5 text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
              {stats.done} done ({stats.donePct}%)
            </div>
          </div>

          <div className="border-b border-slate-200 lg:border-b-0 lg:border-r p-3.5 sm:p-5 min-w-0">
            <div className="text-[11px] sm:text-xs font-medium text-slate-500">Active Work</div>
            <div className="mt-1 font-mono text-xl sm:text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {stats.inProgress + stats.todo}
            </div>
            <div className="mt-0.5 text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
              {stats.inProgress} doing · {stats.todo} to do
            </div>
          </div>

          <button
            type="button"
            onClick={() => applyFocusFilter('due_soon')}
            className="border-r border-slate-200 p-3.5 sm:p-5 min-w-0 text-left hover:bg-slate-50/70 transition-colors"
          >
            <div className="text-[11px] sm:text-xs font-medium text-slate-500">
              Due Soon ({deadlineLeadDays}d)
            </div>
            <div
              className={`mt-1 font-mono text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                stats.dueSoon > 0 ? 'text-amber-600' : 'text-slate-900'
              }`}
            >
              {stats.dueSoon}
            </div>
            <div className="mt-0.5 text-[11px] sm:text-xs text-slate-500 truncate">
              Tap to focus upcoming
            </div>
          </button>

          <button
            type="button"
            onClick={() => applyFocusFilter('overdue')}
            className="p-3.5 sm:p-5 min-w-0 text-left hover:bg-slate-50/70 transition-colors"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500">
              <span className="truncate">Overdue</span>
              {stats.overdue > 0 && <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />}
            </div>
            <div
              className={`mt-1 font-mono text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                stats.overdue > 0 ? 'text-red-600' : 'text-slate-900'
              }`}
            >
              {stats.overdue}
            </div>
            <div className="mt-0.5 text-[11px] sm:text-xs text-slate-500 truncate">
              {stats.overdue > 0 ? 'Needs attention' : 'All on track'}
            </div>
          </button>
        </div>
      </section>

      {dateNotice && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
          <span>{dateNotice}</span>
          <button
            type="button"
            onClick={() => setDateNotice(null)}
            className="shrink-0 rounded p-1 text-blue-700 hover:bg-blue-100"
            aria-label="Dismiss notice"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Focus & Filter Toolbar */}
      <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-1 overflow-x-auto sm:flex-wrap rounded-md bg-slate-100 p-1">
            {(
              [
                { id: 'open', label: 'All Open' },
                { id: 'all', label: 'All Tasks' },
                { id: 'overdue', label: `Overdue (${stats.overdue})` },
                { id: 'due_soon', label: `Due Soon (${stats.dueSoon})` },
                { id: 'done', label: `Done (${stats.done})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => applyFocusFilter(tab.id)}
                className={`shrink-0 min-h-[34px] sm:min-h-0 rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  focusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="hidden md:flex items-center gap-2 w-auto">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search task, project..."
                className="w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="hidden md:flex md:flex-wrap items-center gap-2">
          <select
            value={projectFilter}
            onChange={(e) => {
              const val = e.target.value;
              setProjectFilter(val);
              const proj = projectMap.get(val);
              const mnt = maintenanceMap.get(val);
              notifyFilterChange(
                'Project filter updated',
                val === 'all'
                  ? 'All projects'
                  : proj
                    ? `${proj.code} · ${proj.name}`
                    : mnt
                      ? `${mnt.code} · ${mnt.name}`
                      : undefined
              );
            }}
            aria-label="Filter tasks by project"
            className="md:max-w-[220px] rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Projects</option>
            {sortedMaintenanceProjects.length > 0 && (
              <optgroup label="Maintenance Projects">
                {sortedMaintenanceProjects.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} · {m.name}
                  </option>
                ))}
              </optgroup>
            )}
            {groupedFilterProjectGroups.map((group) => (
              <optgroup key={group.categoryId} label={`${group.label} Projects`}>
                {group.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          <select
            value={trackFilter}
            onChange={(e) => {
              const val = e.target.value as 'all' | WorkTrack | 'maintenance';
              setTrackFilter(val);
              notifyFilterChange(
                'Category filter updated',
                val === 'all'
                  ? 'All categories'
                  : val === 'maintenance'
                    ? 'Maintenance'
                    : trackLabel(val, categories)
              );
            }}
            aria-label="Filter tasks by category"
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
            <option value="maintenance">Maintenance</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              const val = e.target.value as 'all' | TaskStatus;
              setStatusFilter(val);
              notifyFilterChange(
                'Status filter updated',
                val === 'all' ? 'All statuses' : taskStatusLabel(val)
              );
            }}
            aria-label="Filter tasks by status"
            className="min-h-[40px] md:min-h-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="todo">To Do</option>
            <option value="in_progress">In Progress</option>
            <option value="done">Completed</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => {
              const val = e.target.value as 'all' | PriorityLevel;
              setPriorityFilter(val);
              notifyFilterChange(
                'Priority filter updated',
                val === 'all' ? 'All priorities' : priorityLabel(val)
              );
            }}
            aria-label="Filter tasks by priority"
            className="min-h-[40px] md:min-h-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => {
              const val = e.target.value as SortKey;
              setSortBy(val);
              const sortNames: Record<SortKey, string> = {
                deadline: 'Deadline',
                plan: 'Plan Date',
                priority: 'Priority',
                project: 'Project',
              };
              notifyFilterChange('Task sort updated', `Sorted by ${sortNames[val]}`);
            }}
            aria-label="Sort tasks"
            className="min-h-[40px] md:min-h-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="deadline">Sort: Deadline</option>
            <option value="plan">Sort: Plan Date</option>
            <option value="priority">Sort: Priority</option>
            <option value="project">Sort: Project</option>
          </select>

          {archivedProjectsCount > 0 && (
            <label className="col-span-2 md:col-span-1 inline-flex min-h-[36px] md:min-h-0 items-center gap-1.5 px-1 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeArchivedProjects}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIncludeArchivedProjects(checked);
                  notifyFilterChange(
                    checked ? 'Archived projects included' : 'Archived projects hidden'
                  );
                }}
                className="h-4 w-4 md:h-3.5 md:w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>Archived projects ({archivedProjectsCount})</span>
            </label>
          )}

          {hasCustomFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="col-span-2 md:col-span-1 inline-flex min-h-[40px] md:min-h-0 items-center justify-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
            >
              <X className="h-3 w-3" />
              <span>Reset Filters</span>
            </button>
          )}

          <span className="col-span-2 md:ml-auto font-mono text-[11px] text-slate-500 tabular-nums">
            Showing {filteredTasks.length} of {scopedTasksBase.length} tasks
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 md:hidden">
          <span className="font-mono tabular-nums">
            {filteredTasks.length} of {scopedTasksBase.length} tasks
          </span>
          {hasCustomFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="font-medium text-blue-600 hover:text-blue-800"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Tasks List */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-slate-900">
            No tasks match your current view
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {tasks.length === 0
              ? 'Create your first project task to begin tracking plan dates and deadlines.'
              : 'Adjust your filters or create a new task across any project.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {hasCustomFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" />
                <span>Reset Filters</span>
              </button>
            )}
            {!isReadOnly && (
              <button
                type="button"
                onClick={() =>
                  onOpenNewTask(projectFilter !== 'all' ? projectFilter : undefined)
                }
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Task</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          {/* Mobile Clean Listing View (tapping row opens dedicated detail subpage) */}
          <div className="md:hidden divide-y divide-slate-200">
            {filteredTasks.map((task) => {
              const proj = task.projectId ? projectMap.get(task.projectId) : undefined;
              const mnt = task.maintenanceProjectId
                ? maintenanceMap.get(task.maintenanceProjectId)
                : undefined;
              const tcat = task.taskCategoryId
                ? taskCategoryMap.get(task.taskCategoryId)
                : undefined;
              const isDone = task.status === 'done';
              const rel = formatRelativeDeadline(task.deadlineDate);

              return (
                <div key={task.id} className="bg-white p-3.5 flex items-start gap-2 hover:bg-slate-50/70">
                  <button
                    type="button"
                    disabled={isReadOnly}
                    onClick={() =>
                      onQuickUpdateTask(task, { status: isDone ? 'todo' : 'done' })
                    }
                    className="flex h-10 w-10 -ml-2 -mt-1.5 shrink-0 items-center justify-center rounded-md transition-colors disabled:opacity-50"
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

                  <button
                    type="button"
                    onClick={() => setMobileSelectedTaskId(task.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className={`text-sm font-semibold leading-snug break-words ${
                          isDone ? 'text-slate-400 line-through' : 'text-slate-900'
                        }`}
                      >
                        {task.title}
                      </div>
                      <span
                        className={`font-mono text-[11px] tabular-nums shrink-0 pt-0.5 ${
                          isDone
                            ? 'text-emerald-700 font-medium'
                            : rel.tone === 'overdue'
                              ? 'font-semibold text-red-600'
                              : rel.tone === 'soon'
                                ? 'font-semibold text-amber-700'
                                : 'text-slate-500'
                        }`}
                      >
                        {isDone ? 'Done' : rel.label}
                      </span>
                    </div>

                    {proj ? (
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-600 min-w-0">
                        <span
                          className="h-2 w-2 rounded-xs shrink-0"
                          style={{ backgroundColor: proj.accentColor }}
                          aria-hidden="true"
                        />
                        <span className="font-mono font-semibold text-slate-700 shrink-0">
                          {proj.code}
                        </span>
                        <span className="truncate">{proj.name}</span>
                        {tcat && (
                          <>
                            <span className="text-slate-300 shrink-0" aria-hidden="true">·</span>
                            <span
                              className="h-1.5 w-1.5 rounded-xs shrink-0"
                              style={{ backgroundColor: tcat.color }}
                              aria-hidden="true"
                            />
                            <span className="shrink-0 font-medium text-slate-700">
                              {tcat.name}
                            </span>
                          </>
                        )}
                      </div>
                    ) : mnt ? (
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-amber-800 min-w-0">
                        <Wrench className="h-3 w-3 text-amber-600 shrink-0" />
                        <span className="font-mono font-semibold shrink-0">
                          {mnt.code}
                        </span>
                        <span className="truncate">{mnt.name}</span>
                        <span className="shrink-0 text-[10px] font-medium text-amber-700">
                          · Maintenance
                        </span>
                      </div>
                    ) : null}

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span
                        className={`rounded px-1.5 py-0.5 font-medium ${
                          task.status === 'done'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : task.status === 'in_progress'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {taskStatusLabel(task.status)}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-medium ${
                          task.priority === 'urgent'
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : task.priority === 'high'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-white text-slate-600 border border-slate-200'
                        }`}
                      >
                        {priorityLabel(task.priority)}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {(() => {
                          const taskPlans = getTaskPlanDates(task);
                          const planStr = formatTaskPlanDates(taskPlans, 'No plan');
                          const dueStr = isValidISODate(task.deadlineDate)
                            ? formatShortDate(task.deadlineDate)
                            : 'No deadline';
                          return `${planStr} → ${dueStr}`;
                        })()}
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="w-10 px-4 py-3 font-medium">
                    <span className="sr-only">Done</span>
                  </th>
                  <th className="px-3 py-3 font-medium">Task & Project</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">Priority</th>
                  <th className="px-3 py-3 font-medium">Plan Date</th>
                  <th className="px-3 py-3 font-medium">Deadline</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredTasks.map((task) => {
                  const proj = task.projectId ? projectMap.get(task.projectId) : undefined;
                  const mnt = task.maintenanceProjectId
                    ? maintenanceMap.get(task.maintenanceProjectId)
                    : undefined;
                  const tcat = task.taskCategoryId
                    ? taskCategoryMap.get(task.taskCategoryId)
                    : undefined;
                  const isDone = task.status === 'done';
                  const rel = formatRelativeDeadline(task.deadlineDate);

                  return (
                    <tr key={task.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-4 py-3 align-top">
                        <button
                          type="button"
                          disabled={isReadOnly}
                          onClick={() =>
                            onQuickUpdateTask(task, { status: isDone ? 'todo' : 'done' })
                          }
                          className={`mt-0.5 flex h-5 w-5 items-center justify-center rounded border transition-colors disabled:opacity-50 ${
                            isDone
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 bg-white text-transparent hover:border-blue-600'
                          }`}
                          aria-label={isDone ? 'Reopen task' : 'Complete task'}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </td>

                      <td className="px-3 py-3 align-top min-w-[240px] max-w-[360px]">
                        <div
                          className={`text-sm font-medium break-words ${
                            isDone ? 'text-slate-400 line-through' : 'text-slate-900'
                          }`}
                        >
                          {task.title}
                        </div>
                        {proj ? (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                            <span
                              className="h-2 w-2 rounded-xs shrink-0"
                              style={{ backgroundColor: proj.accentColor }}
                              aria-hidden="true"
                            />
                            <button
                              type="button"
                              onClick={() => onSelectProject(proj.id)}
                              className="inline-flex items-center gap-1 hover:text-blue-600 truncate"
                              title={`Open ${proj.name} in Projects`}
                            >
                              <span className="font-mono font-semibold text-slate-700">
                                {proj.code}
                              </span>
                              <span>·</span>
                              <span className="truncate">{proj.name}</span>
                              <FolderOpen className="h-3 w-3 shrink-0 opacity-60" />
                            </button>
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0">{trackLabel(proj.track, categories)}</span>
                            {tcat && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 shrink-0 text-slate-700 font-medium">
                                  <span
                                    className="h-2 w-2 rounded-xs shrink-0"
                                    style={{ backgroundColor: tcat.color }}
                                    aria-hidden="true"
                                  />
                                  <span>{tcat.name}</span>
                                </span>
                              </>
                            )}
                          </div>
                        ) : mnt ? (
                          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-amber-800">
                            <Wrench className="h-3 w-3 text-amber-600 shrink-0" />
                            <span className="font-mono font-semibold">{mnt.code}</span>
                            <span>·</span>
                            <span className="truncate">{mnt.name}</span>
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0 text-amber-700 font-medium">
                              Maintenance
                            </span>
                          </div>
                        ) : null}
                        {task.notes && (
                          <div className="mt-1 text-[11px] text-slate-500 line-clamp-1">
                            {task.notes}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 align-top">
                        <select
                          value={task.status}
                          disabled={isReadOnly}
                          onChange={(e) =>
                            onQuickUpdateTask(task, { status: e.target.value as TaskStatus })
                          }
                          aria-label={`Status for ${task.title}`}
                          className={`rounded-md border px-2 py-1 text-xs font-medium focus:border-blue-600 focus:outline-none disabled:opacity-60 ${
                            task.status === 'done'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : task.status === 'in_progress'
                                ? 'border-blue-200 bg-blue-50 text-blue-800'
                                : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <option value="todo">To Do</option>
                          <option value="in_progress">In Progress</option>
                          <option value="done">Completed</option>
                        </select>
                      </td>

                      <td className="px-3 py-3 align-top">
                        <select
                          value={task.priority}
                          disabled={isReadOnly}
                          onChange={(e) =>
                            onQuickUpdateTask(task, { priority: e.target.value as PriorityLevel })
                          }
                          aria-label={`Priority for ${task.title}`}
                          className={`rounded-md border px-2 py-1 text-xs font-medium focus:border-blue-600 focus:outline-none disabled:opacity-60 ${
                            task.priority === 'urgent'
                              ? 'border-red-200 bg-red-50 text-red-700'
                              : task.priority === 'high'
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <option value="low">{priorityLabel('low')}</option>
                          <option value="medium">{priorityLabel('medium')}</option>
                          <option value="high">{priorityLabel('high')}</option>
                          <option value="urgent">{priorityLabel('urgent')}</option>
                        </select>
                      </td>

                      <td className="px-3 py-3 align-top">
                        <div className="space-y-1.5 min-w-[140px]">
                          {getTaskPlanDates(task).length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {getTaskPlanDates(task).map((d) => (
                                <span
                                  key={d}
                                  className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-blue-800"
                                >
                                  <span>{formatShortDate(d)}</span>
                                  {!isReadOnly && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveInlinePlanDate(task, d)}
                                      className="text-blue-600 hover:text-blue-900"
                                      aria-label={`Remove planned date ${d} for ${task.title}`}
                                      title="Remove planned date"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  )}
                                </span>
                              ))}
                            </div>
                          )}
                          {!isReadOnly && (
                            <div className="flex items-center gap-1">
                              <input
                                type="date"
                                value=""
                                disabled={isReadOnly}
                                onChange={(e) => {
                                  if (isValidISODate(e.target.value)) {
                                    handleAddInlinePlanDate(task, e.target.value);
                                  }
                                }}
                                aria-label={`Add planned date for ${task.title}`}
                                title="Add planned date"
                                className="w-[128px] rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-700 focus:border-blue-600 focus:outline-none disabled:opacity-60"
                              />
                              {getTaskPlanDates(task).length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onQuickUpdateTask(task, { planDates: [], planDate: '' })
                                  }
                                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                  title="Clear all planned dates"
                                  aria-label={`Clear all planned dates for ${task.title}`}
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          )}
                          {isReadOnly && getTaskPlanDates(task).length === 0 && (
                            <span className="text-[11px] text-slate-400">No plan date</span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-3 align-top">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1">
                            <input
                              type="date"
                              value={task.deadlineDate}
                              disabled={isReadOnly}
                              onChange={(e) => handleInlineDeadlineChange(task, e.target.value)}
                              aria-label={`Deadline date for ${task.title}`}
                              className={`rounded-md border bg-white px-2 py-1 font-mono text-xs focus:border-blue-600 focus:outline-none disabled:opacity-60 ${
                                !isDone &&
                                isValidISODate(task.deadlineDate) &&
                                task.deadlineDate < todayISO
                                  ? 'border-red-200 text-red-700 font-semibold'
                                  : 'border-slate-200 text-slate-800'
                              }`}
                            />
                            {!isReadOnly && task.deadlineDate && (
                              <button
                                type="button"
                                onClick={() => handleInlineDeadlineChange(task, '')}
                                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                title="Clear deadline date"
                                aria-label={`Clear deadline date for ${task.title}`}
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                          {!isDone && (
                            <div
                              className={`font-mono text-[11px] tabular-nums ${
                                rel.tone === 'overdue'
                                  ? 'font-semibold text-red-600'
                                  : rel.tone === 'soon'
                                    ? 'font-semibold text-amber-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {rel.label}
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 align-top text-right">
                        {!isReadOnly && (
                          <div className="inline-flex items-center justify-end gap-1">
                            {externalCalendarSyncEnabled && isValidISODate(task.deadlineDate) && (
                              <button
                                type="button"
                                onClick={() => onSyncTaskCalendar(task)}
                                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium ${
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
                                  {task.googleEventId || task.outlookEventId ? 'Synced' : 'Sync'}
                                </span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onEditTask(task)}
                              className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              aria-label={`Edit ${task.title}`}
                              title="Edit details"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTask(task)}
                              className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              aria-label={`Delete ${task.title}`}
                              title="Delete task"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </div>

      {/* Mobile Fullscreen Filter Tasks Modal */}
      {mobileFiltersOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4 overflow-hidden md:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tasks-filter-modal-title"
        >
          <div className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-md sm:rounded-xl sm:border sm:border-slate-200">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <h2
                id="tasks-filter-modal-title"
                className="font-display text-base font-semibold text-slate-900"
              >
                Filter &amp; Sort Tasks
              </h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
                aria-label="Close task filters"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 space-y-4">
              <label className="block text-xs font-medium text-slate-700">
                Search Tasks
                <div className="relative mt-1.5">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search task, project..."
                    className="w-full min-h-[42px] rounded-md border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Project
                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="mt-1.5 w-full min-h-[42px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                >
                  <option value="all">All Projects</option>
                  {sortedMaintenanceProjects.length > 0 && (
                    <optgroup label="Maintenance Projects">
                      {sortedMaintenanceProjects.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.code} · {m.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {groupedFilterProjectGroups.map((group) => (
                    <optgroup key={group.categoryId} label={`${group.label} Projects`}>
                      {group.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} · {p.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-slate-700">
                  Category
                  <select
                    value={trackFilter}
                    onChange={(e) =>
                      setTrackFilter(e.target.value as 'all' | WorkTrack | 'maintenance')
                    }
                    className="mt-1.5 w-full min-h-[42px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                  >
                    <option value="all">All Categories</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                    <option value="maintenance">Maintenance</option>
                  </select>
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  Status
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'all' | TaskStatus)}
                    className="mt-1.5 w-full min-h-[42px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                  >
                    <option value="all">All Statuses</option>
                    <option value="todo">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="done">Completed</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-slate-700">
                  Priority
                  <select
                    value={priorityFilter}
                    onChange={(e) =>
                      setPriorityFilter(e.target.value as 'all' | PriorityLevel)
                    }
                    className="mt-1.5 w-full min-h-[42px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                  >
                    <option value="all">All Priorities</option>
                    <option value="urgent">Urgent</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  Sort By
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortKey)}
                    className="mt-1.5 w-full min-h-[42px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                  >
                    <option value="deadline">Deadline</option>
                    <option value="plan">Plan Date</option>
                    <option value="priority">Priority</option>
                    <option value="project">Project</option>
                  </select>
                </label>
              </div>

              {archivedProjectsCount > 0 && (
                <label className="flex min-h-[42px] items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800">
                  <span>Include archived projects ({archivedProjectsCount})</span>
                  <input
                    type="checkbox"
                    checked={includeArchivedProjects}
                    onChange={(e) => setIncludeArchivedProjects(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                  />
                </label>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2.5 border-t border-slate-200 bg-white px-4 py-3.5">
              <button
                type="button"
                onClick={() => {
                  resetFilters();
                  setMobileFiltersOpen(false);
                }}
                className="flex-1 min-h-[42px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
              >
                Reset All
              </button>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="flex-1 min-h-[42px] rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
