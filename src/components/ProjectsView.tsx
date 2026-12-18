import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Bike,
  Calendar,
  CalendarRange,
  Car,
  ChartGantt,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit2,
  Filter,
  FolderPlus,
  Layers,
  MoreHorizontal,
  Plus,
  Search,
  SlidersHorizontal,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { createDefaultProjectCategories } from '../data/seedData';
import {
  CustomerVisit,
  Expense,
  PriorityLevel,
  Project,
  ProjectBudgetAllocation,
  ProjectCategory,
  ProjectDetailSection,
  ProjectStatus,
  ProjectTaskCategory,
  Task,
  TaskCategoryTemplate,
  TaskStatus,
  VisitStatus,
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
  getExpenseAllocationInfo,
  getProjectBudgetBreakdown,
  getProjectMandaysBudgetUsage,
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
import { FormattedNumberInput } from './FormattedNumberInput';
import { GlobalProjectsGanttModal } from './GlobalProjectsGanttModal';
import { ProjectsGanttModal } from './ProjectsGanttModal';

interface ProjectsViewProps {
  projects: Project[];
  projectCategories?: ProjectCategory[];
  projectTaskCategories?: ProjectTaskCategory[];
  projectBudgetAllocations?: ProjectBudgetAllocation[];
  taskCategoryTemplates?: TaskCategoryTemplate[];
  tasks: Task[];
  expenses: Expense[];
  visits: CustomerVisit[];
  workLogs: WorkLog[];
  hoursPerManday?: number;
  defaultMandayCost?: number;
  budgetWarningPercent?: number;
  isReadOnly?: boolean;
  selectedProjectId: string | null;
  onSelectProject: (id: string | null) => void;
  detailTab?: ProjectDetailSection;
  onChangeDetailTab?: (tab: ProjectDetailSection) => void;
  onOpenNewProject: () => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (project: Project) => void;
  onToggleArchiveProject: (project: Project) => void;
  onOpenNewTask: (projectId?: string, taskCategoryId?: string) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onToggleTaskStatus: (task: Task, nextStatus: TaskStatus) => void;
  onUpdateTaskCategory?: (task: Task, taskCategoryId: string | undefined) => void;
  onAddProjectTaskCategory?: (
    projectId: string,
    data: { name: string; color: string }
  ) => void;
  onUpdateProjectTaskCategory?: (
    id: string,
    data: { name: string; color: string }
  ) => void;
  onDeleteProjectTaskCategory?: (category: ProjectTaskCategory) => void;
  onApplyTaskCategoryTemplate?: (
    projectId: string,
    template: TaskCategoryTemplate
  ) => void;
  onOpenTemplateSettings?: () => void;
  externalCalendarSyncEnabled: boolean;
  onSyncTaskCalendar: (task: Task) => void;
  onOpenNewExpense: (projectId?: string, budgetAllocationId?: string) => void;
  onUpdateProjectBudget?: (
    projectId: string,
    data: { budgetLimit: number }
  ) => void;
  onUpdateProjectMandayBudget?: (
    projectId: string,
    data: {
      mandaysAsBudgetEnabled: boolean;
      mandaysBudgetAllocationId?: string;
      mandaysUnitCost: number;
    }
  ) => void;
  onUpdateExpenseAllocation?: (
    expense: Expense,
    budgetAllocationId: string | undefined
  ) => void;
  onAddProjectBudgetAllocation?: (
    projectId: string,
    data: { name: string; allocatedAmount: number; color: string }
  ) => void;
  onUpdateProjectBudgetAllocation?: (
    id: string,
    data: { name: string; allocatedAmount: number; color: string }
  ) => void;
  onDeleteProjectBudgetAllocation?: (allocation: ProjectBudgetAllocation) => void;
  onDeleteExpense?: (expenseId: string) => void;
  onOpenNewVisit: (projectId?: string) => void;
  onEditVisit: (visit: CustomerVisit) => void;
  onDeleteVisit?: (visit: CustomerVisit) => void;
  onUpdateVisitStatus?: (visit: CustomerVisit, nextStatus: VisitStatus) => void;
  onOpenNewWorkLog?: (projectId: string, taskCategoryId?: string) => void;
  onEditWorkLog?: (log: WorkLog) => void;
  onDuplicateWorkLog?: (log: WorkLog) => void;
  onUpdateWorkLogCategory?: (log: WorkLog, taskCategoryId: string | undefined) => void;
  onToggleWorkLogStatus?: (logId: string) => void;
  onDeleteWorkLog?: (logId: string) => void;
}

const TASK_CATEGORY_SWATCHES = [
  '#2563eb',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#e11d48',
  '#0891b2',
  '#475569',
];

function formatMandays(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  projectCategories,
  projectTaskCategories = [],
  projectBudgetAllocations = [],
  taskCategoryTemplates = [],
  tasks,
  expenses,
  visits,
  workLogs,
  hoursPerManday = 8,
  defaultMandayCost = 850000,
  budgetWarningPercent = 80,
  isReadOnly = false,
  selectedProjectId,
  onSelectProject,
  detailTab: controlledDetailTab,
  onChangeDetailTab,
  onOpenNewProject,
  onEditProject,
  onDeleteProject,
  onToggleArchiveProject,
  onOpenNewTask,
  onEditTask,
  onDeleteTask,
  onToggleTaskStatus,
  onUpdateTaskCategory,
  onAddProjectTaskCategory,
  onUpdateProjectTaskCategory,
  onDeleteProjectTaskCategory,
  onApplyTaskCategoryTemplate,
  onOpenTemplateSettings,
  externalCalendarSyncEnabled,
  onSyncTaskCalendar,
  onOpenNewExpense,
  onUpdateProjectBudget,
  onUpdateProjectMandayBudget,
  onUpdateExpenseAllocation,
  onAddProjectBudgetAllocation,
  onUpdateProjectBudgetAllocation,
  onDeleteProjectBudgetAllocation,
  onDeleteExpense,
  onOpenNewVisit,
  onEditVisit,
  onDeleteVisit,
  onUpdateVisitStatus,
  onOpenNewWorkLog,
  onEditWorkLog,
  onDuplicateWorkLog,
  onUpdateWorkLogCategory,
  onToggleWorkLogStatus,
  onDeleteWorkLog,
}) => {
  const { notifyFilterChange, pulseProgress } = useNotifications();
  const [trackFilter, setTrackFilter] = useState<'all' | WorkTrack>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [ganttProject, setGanttProject] = useState<Project | null>(null);
  const [isGlobalGanttOpen, setIsGlobalGanttOpen] = useState(false);
  const [projectActionsOpen, setProjectActionsOpen] = useState(false);
  const [mobileFilterModalOpen, setMobileFilterModalOpen] = useState(false);
  const projectActionsRef = useRef<HTMLDivElement>(null);
  const [internalDetailTab, setInternalDetailTab] =
    useState<ProjectDetailSection>('dashboard');
  const detailTab = controlledDetailTab ?? internalDetailTab;
  const searchMountedRef = useRef(false);
  const prevActiveProjectIdRef = useRef<string | null>(null);
  const [taskStatusFilter, setTaskStatusFilter] = useState<'all' | TaskStatus>('all');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState<'all' | PriorityLevel>('all');
  const [taskCategoryFilter, setTaskCategoryFilter] = useState<string>('all');
  const [taskViewMode, setTaskViewMode] = useState<'grouped' | 'list'>('grouped');
  const [budgetAllocationFilter, setBudgetAllocationFilter] = useState<string>('all');
  const [workLogCategoryFilter, setWorkLogCategoryFilter] = useState<string>('all');
  const [workLogViewMode, setWorkLogViewMode] = useState<'grouped' | 'list'>('grouped');
  const [showUnloggedTasksInMandays, setShowUnloggedTasksInMandays] = useState(false);
  const [mobileDashboardView, setMobileDashboardView] = useState<
    'budget_split' | 'open_tasks' | 'recent_logs'
  >('budget_split');
  const [mobileBudgetLookup, setMobileBudgetLookup] = useState<'expenses' | 'allocations'>(
    'expenses'
  );
  const [visitStatusFilter, setVisitStatusFilter] = useState<'all' | VisitStatus>('all');
  const [mobileWorkLogLookup, setMobileWorkLogLookup] = useState<
    'entries' | 'by_category' | 'by_task'
  >('entries');

  // Project Task Category create/edit modal state
  const [taskCatModalOpen, setTaskCatModalOpen] = useState(false);
  const [editingTaskCat, setEditingTaskCat] = useState<ProjectTaskCategory | null>(null);
  const [taskCatName, setTaskCatName] = useState('');
  const [taskCatColor, setTaskCatColor] = useState('#2563eb');
  const [taskCatError, setTaskCatError] = useState('');

  // Project Budget Allocation Category create/edit modal state
  const [budgetAllocModalOpen, setBudgetAllocModalOpen] = useState(false);
  const [editingBudgetAlloc, setEditingBudgetAlloc] =
    useState<ProjectBudgetAllocation | null>(null);
  const [budgetAllocName, setBudgetAllocName] = useState('');
  const [budgetAllocAmount, setBudgetAllocAmount] = useState<number | ''>('');
  const [budgetAllocColor, setBudgetAllocColor] = useState('#2563eb');
  const [budgetAllocError, setBudgetAllocError] = useState('');
  const [syncProjectBudgetCap, setSyncProjectBudgetCap] = useState(false);

  // Project Budget Cap modal state (Detail Project -> Budget)
  const [projectBudgetModalOpen, setProjectBudgetModalOpen] = useState(false);
  const [projBudgetLimit, setProjBudgetLimit] = useState<number | ''>('');
  const [projectBudgetError, setProjectBudgetError] = useState('');

  // Apply Task Category Template modal state
  const [applyTemplateModalOpen, setApplyTemplateModalOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');

  // Per-project Mandays as Budget Usage draft cost input
  const [mandaysUnitCostDraft, setMandaysUnitCostDraft] = useState<number | ''>(
    defaultMandayCost
  );

  useBodyScrollLock(
    mobileFilterModalOpen ||
      taskCatModalOpen ||
      budgetAllocModalOpen ||
      projectBudgetModalOpen ||
      applyTemplateModalOpen
  );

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

  const activeProject = useMemo(
    () =>
      selectedProjectId
        ? projects.find((p) => p.id === selectedProjectId) ?? null
        : null,
    [projects, selectedProjectId]
  );

  useEffect(() => {
    const nextId = activeProject?.id ?? null;
    if (prevActiveProjectIdRef.current !== nextId) {
      prevActiveProjectIdRef.current = nextId;
      setProjectActionsOpen(false);
      if (nextId) {
        if (onChangeDetailTab) {
          onChangeDetailTab('dashboard');
        } else {
          setInternalDetailTab('dashboard');
        }
        setTaskStatusFilter('all');
        setTaskPriorityFilter('all');
        setTaskCategoryFilter('all');
        setBudgetAllocationFilter('all');
        setWorkLogCategoryFilter('all');
        setShowUnloggedTasksInMandays(false);
        setMobileDashboardView('budget_split');
        setMobileBudgetLookup('expenses');
        setVisitStatusFilter('all');
        setMobileWorkLogLookup('entries');
      }
    }
  }, [activeProject?.id, onChangeDetailTab]);

  useEffect(() => {
    if (!activeProject) return;
    const rawUnitCost =
      typeof activeProject.mandaysUnitCost === 'number' &&
      Number.isFinite(activeProject.mandaysUnitCost)
        ? Math.max(0, Math.round(activeProject.mandaysUnitCost))
        : Math.max(0, Math.round(defaultMandayCost || 850000));
    setMandaysUnitCostDraft(rawUnitCost);
  }, [activeProject?.id, activeProject?.mandaysUnitCost, defaultMandayCost]);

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

  const activeProjectTaskCategories = useMemo(() => {
    if (!activeProject) return [];
    return projectTaskCategories.filter((c) => c.projectId === activeProject.id);
  }, [projectTaskCategories, activeProject]);

  const activeProjectTaskCategoryMap = useMemo(
    () => new Map(activeProjectTaskCategories.map((c) => [c.id, c])),
    [activeProjectTaskCategories]
  );

  const hasActiveTaskFilters =
    taskStatusFilter !== 'all' ||
    taskPriorityFilter !== 'all' ||
    taskCategoryFilter !== 'all';

  const filteredProjectTasks = useMemo(() => {
    return projectTasks.filter((t) => {
      if (taskStatusFilter !== 'all' && t.status !== taskStatusFilter) return false;
      if (taskPriorityFilter !== 'all' && t.priority !== taskPriorityFilter) return false;
      if (taskCategoryFilter === 'uncategorized') {
        if (t.taskCategoryId && activeProjectTaskCategoryMap.has(t.taskCategoryId)) {
          return false;
        }
      } else if (taskCategoryFilter !== 'all') {
        if (t.taskCategoryId !== taskCategoryFilter) return false;
      }
      return true;
    });
  }, [
    projectTasks,
    taskStatusFilter,
    taskPriorityFilter,
    taskCategoryFilter,
    activeProjectTaskCategoryMap,
  ]);

  const resetTaskFilters = () => {
    setTaskStatusFilter('all');
    setTaskPriorityFilter('all');
    setTaskCategoryFilter('all');
    notifyFilterChange('Project task filters reset', activeProject?.name);
  };

  const openNewTaskCategoryModal = () => {
    if (isReadOnly) return;
    setEditingTaskCat(null);
    setTaskCatName('');
    setTaskCatColor(
      TASK_CATEGORY_SWATCHES[
        activeProjectTaskCategories.length % TASK_CATEGORY_SWATCHES.length
      ] || '#2563eb'
    );
    setTaskCatError('');
    setTaskCatModalOpen(true);
  };

  const openEditTaskCategoryModal = (cat: ProjectTaskCategory) => {
    if (isReadOnly) return;
    setEditingTaskCat(cat);
    setTaskCatName(cat.name);
    setTaskCatColor(cat.color || '#2563eb');
    setTaskCatError('');
    setTaskCatModalOpen(true);
  };

  const closeTaskCategoryModal = () => {
    setTaskCatModalOpen(false);
    setEditingTaskCat(null);
    setTaskCatError('');
  };

  const handleTaskCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || isReadOnly) return;
    const cleanName = taskCatName.trim().slice(0, 60);
    if (!cleanName) {
      setTaskCatError('Category name is required.');
      return;
    }
    const duplicate = activeProjectTaskCategories.some(
      (c) =>
        c.id !== editingTaskCat?.id &&
        c.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      setTaskCatError(`"${cleanName}" already exists in this project.`);
      return;
    }

    if (editingTaskCat) {
      onUpdateProjectTaskCategory?.(editingTaskCat.id, {
        name: cleanName,
        color: taskCatColor,
      });
    } else {
      onAddProjectTaskCategory?.(activeProject.id, {
        name: cleanName,
        color: taskCatColor,
      });
    }
    closeTaskCategoryModal();
  };

  const openApplyTemplateModal = () => {
    if (isReadOnly) return;
    setSelectedTemplateId(taskCategoryTemplates[0]?.id ?? '');
    setApplyTemplateModalOpen(true);
  };

  const handleConfirmApplyTemplate = () => {
    if (!activeProject || isReadOnly) return;
    const tpl = taskCategoryTemplates.find((t) => t.id === selectedTemplateId);
    if (!tpl) return;
    onApplyTaskCategoryTemplate?.(activeProject.id, tpl);
    setApplyTemplateModalOpen(false);
  };

  const activeProjectBudgetAllocations = useMemo(() => {
    if (!activeProject) return [];
    return projectBudgetAllocations.filter((b) => b.projectId === activeProject.id);
  }, [projectBudgetAllocations, activeProject]);

  const openNewBudgetAllocationModal = () => {
    if (isReadOnly) return;
    setEditingBudgetAlloc(null);
    setBudgetAllocName('');
    setBudgetAllocAmount('');
    setBudgetAllocColor(
      TASK_CATEGORY_SWATCHES[
        activeProjectBudgetAllocations.length % TASK_CATEGORY_SWATCHES.length
      ] || '#2563eb'
    );
    setSyncProjectBudgetCap(Boolean(activeProject && activeProject.budgetLimit <= 0));
    setBudgetAllocError('');
    setBudgetAllocModalOpen(true);
  };

  const openEditBudgetAllocationModal = (alloc: ProjectBudgetAllocation) => {
    if (isReadOnly) return;
    setEditingBudgetAlloc(alloc);
    setBudgetAllocName(alloc.name);
    setBudgetAllocAmount(alloc.allocatedAmount > 0 ? alloc.allocatedAmount : 0);
    setBudgetAllocColor(alloc.color || '#2563eb');
    setSyncProjectBudgetCap(false);
    setBudgetAllocError('');
    setBudgetAllocModalOpen(true);
  };

  const closeBudgetAllocationModal = () => {
    setBudgetAllocModalOpen(false);
    setEditingBudgetAlloc(null);
    setBudgetAllocError('');
    setSyncProjectBudgetCap(false);
  };

  const handleBudgetAllocationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || isReadOnly) return;
    const cleanName = budgetAllocName.trim().slice(0, 60);
    if (!cleanName) {
      setBudgetAllocError('Allocation category name is required.');
      return;
    }
    const duplicate = activeProjectBudgetAllocations.some(
      (b) =>
        b.id !== editingBudgetAlloc?.id &&
        b.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      setBudgetAllocError(`"${cleanName}" already exists in this project.`);
      return;
    }
    const parsedAmount =
      budgetAllocAmount === '' ? 0 : Math.max(0, Number(budgetAllocAmount) || 0);
    const roundedAmt = Math.round(parsedAmount);

    const otherAllocatedSum = activeProjectBudgetAllocations
      .filter((b) => b.id !== editingBudgetAlloc?.id)
      .reduce((sum, b) => sum + Math.max(0, Number(b.allocatedAmount) || 0), 0);
    const projectedTotal = otherAllocatedSum + roundedAmt;

    if (editingBudgetAlloc) {
      onUpdateProjectBudgetAllocation?.(editingBudgetAlloc.id, {
        name: cleanName,
        allocatedAmount: roundedAmt,
        color: budgetAllocColor,
      });
    } else {
      onAddProjectBudgetAllocation?.(activeProject.id, {
        name: cleanName,
        allocatedAmount: roundedAmt,
        color: budgetAllocColor,
      });
    }

    if (
      syncProjectBudgetCap &&
      onUpdateProjectBudget &&
      projectedTotal > activeProject.budgetLimit
    ) {
      onUpdateProjectBudget(activeProject.id, {
        budgetLimit: Math.round(projectedTotal),
      });
    }
    closeBudgetAllocationModal();
  };

  const openProjectBudgetModal = () => {
    if (!activeProject || isReadOnly || !onUpdateProjectBudget) return;
    setProjBudgetLimit(
      activeProject.budgetLimit > 0 ? activeProject.budgetLimit : 0
    );
    setProjectBudgetError('');
    setProjectBudgetModalOpen(true);
  };

  const closeProjectBudgetModal = () => {
    setProjectBudgetModalOpen(false);
    setProjectBudgetError('');
  };

  const handleProjectBudgetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || isReadOnly || !onUpdateProjectBudget) return;
    const parsedLimit =
      projBudgetLimit === '' ? 0 : Math.max(0, Number(projBudgetLimit) || 0);
    if (!Number.isFinite(parsedLimit) || parsedLimit < 0) {
      setProjectBudgetError('Budget amount must be 0 or greater.');
      return;
    }
    onUpdateProjectBudget(activeProject.id, {
      budgetLimit: Math.round(parsedLimit),
    });
    closeProjectBudgetModal();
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
      .sort((a, b) => {
        const byDate = b.date.localeCompare(a.date);
        if (byDate !== 0) return byDate;
        return (b.startTime ?? '').localeCompare(a.startTime ?? '');
      });
  }, [workLogs, activeProject]);

  const projectVisits = useMemo(() => {
    if (!activeProject) return [];
    return visits
      .filter((v) => v.projectId === activeProject.id)
      .sort((a, b) => a.visitDate.localeCompare(b.visitDate));
  }, [visits, activeProject]);

  const safeHoursPerManday = hoursPerManday > 0 ? hoursPerManday : 8;

  const spendMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of expenses) {
      map.set(e.projectId, (map.get(e.projectId) ?? 0) + e.amount);
    }
    for (const proj of projects) {
      const mandaysCost = getProjectMandaysBudgetUsage(
        proj,
        workLogs,
        safeHoursPerManday,
        defaultMandayCost
      ).totalCost;
      if (mandaysCost > 0) {
        map.set(proj.id, (map.get(proj.id) ?? 0) + mandaysCost);
      }
    }
    return map;
  }, [expenses, projects, workLogs, safeHoursPerManday, defaultMandayCost]);

  const loggedMinutesMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of workLogs) {
      if (!l.projectId) continue;
      map.set(l.projectId, (map.get(l.projectId) ?? 0) + (l.durationMinutes || 0));
    }
    return map;
  }, [workLogs]);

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
    () =>
      activeProject
        ? getProjectBudgetBreakdown(
            activeProject,
            expenses,
            projectBudgetAllocations,
            {
              workLogs,
              hoursPerManday: safeHoursPerManday,
              defaultMandayCost,
            }
          )
        : null,
    [
      activeProject,
      expenses,
      projectBudgetAllocations,
      workLogs,
      safeHoursPerManday,
      defaultMandayCost,
    ]
  );

  const activeMandaysBudgetUsage = useMemo(
    () =>
      activeProject
        ? getProjectMandaysBudgetUsage(
            activeProject,
            workLogs,
            safeHoursPerManday,
            defaultMandayCost
          )
        : null,
    [activeProject, workLogs, safeHoursPerManday, defaultMandayCost]
  );

  const activeSpent = activeProject ? spendMap.get(activeProject.id) ?? 0 : 0;
  const activeRemainingBudget = activeProject
    ? activeProject.budgetLimit - activeSpent
    : 0;
  const activeBudgetPct =
    activeProject && activeProject.budgetLimit > 0
      ? Math.round((activeSpent / activeProject.budgetLimit) * 100)
      : 0;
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

  const projectTaskMap = useMemo(
    () => new Map(projectTasks.map((t) => [t.id, t])),
    [projectTasks]
  );

  const projectTaskByTitleLower = useMemo(() => {
    const map = new Map<string, Task>();
    for (const t of projectTasks) {
      const key = t.title.trim().toLowerCase();
      if (key && !map.has(key)) {
        map.set(key, t);
      }
    }
    return map;
  }, [projectTasks]);

  const enrichedProjectLogs = useMemo(() => {
    return projectLogs.map((log) => {
      const linkedTask = log.linkedTaskId
        ? projectTaskMap.get(log.linkedTaskId)
        : projectTaskByTitleLower.get(log.title.trim().toLowerCase());
      const resolvedCategoryId =
        log.taskCategoryId && activeProjectTaskCategoryMap.has(log.taskCategoryId)
          ? log.taskCategoryId
          : linkedTask?.taskCategoryId &&
              activeProjectTaskCategoryMap.has(linkedTask.taskCategoryId)
            ? linkedTask.taskCategoryId
            : undefined;
      const taskCategory = resolvedCategoryId
        ? activeProjectTaskCategoryMap.get(resolvedCategoryId)
        : undefined;
      return {
        log,
        linkedTask,
        resolvedCategoryId,
        taskCategory,
      };
    });
  }, [
    projectLogs,
    projectTaskMap,
    projectTaskByTitleLower,
    activeProjectTaskCategoryMap,
  ]);

  const workLogCategoryBreakdown = useMemo(() => {
    const bucketMap = new Map<string, { minutes: number; count: number }>();
    let uncategorizedMinutes = 0;
    let uncategorizedCount = 0;

    for (const item of enrichedProjectLogs) {
      const mins = item.log.durationMinutes || 0;
      if (item.resolvedCategoryId) {
        const prev = bucketMap.get(item.resolvedCategoryId) ?? {
          minutes: 0,
          count: 0,
        };
        bucketMap.set(item.resolvedCategoryId, {
          minutes: prev.minutes + mins,
          count: prev.count + 1,
        });
      } else {
        uncategorizedMinutes += mins;
        uncategorizedCount += 1;
      }
    }

    const categoriesList = activeProjectTaskCategories.map((cat) => {
      const stats = bucketMap.get(cat.id) ?? { minutes: 0, count: 0 };
      const mandays = stats.minutes / 60 / safeHoursPerManday;
      const sharePct =
        activeLoggedMinutes > 0
          ? Math.round((stats.minutes / activeLoggedMinutes) * 100)
          : 0;
      return {
        id: cat.id,
        name: cat.name,
        color: cat.color || '#2563eb',
        minutes: stats.minutes,
        count: stats.count,
        mandays,
        sharePct,
      };
    });

    const uncategorized = {
      id: 'uncategorized',
      name: 'Uncategorized',
      color: '#94a3b8',
      minutes: uncategorizedMinutes,
      count: uncategorizedCount,
      mandays: uncategorizedMinutes / 60 / safeHoursPerManday,
      sharePct:
        activeLoggedMinutes > 0
          ? Math.round((uncategorizedMinutes / activeLoggedMinutes) * 100)
          : 0,
    };

    return {
      categoriesList,
      uncategorized,
    };
  }, [
    enrichedProjectLogs,
    activeProjectTaskCategories,
    safeHoursPerManday,
    activeLoggedMinutes,
  ]);

  const workLogTaskBreakdown = useMemo(() => {
    const byTaskId = new Map<string, { minutes: number; count: number }>();
    let unlinkedMinutes = 0;
    let unlinkedCount = 0;

    for (const item of enrichedProjectLogs) {
      const mins = item.log.durationMinutes || 0;
      if (item.linkedTask) {
        const prev = byTaskId.get(item.linkedTask.id) ?? {
          minutes: 0,
          count: 0,
        };
        byTaskId.set(item.linkedTask.id, {
          minutes: prev.minutes + mins,
          count: prev.count + 1,
        });
      } else {
        unlinkedMinutes += mins;
        unlinkedCount += 1;
      }
    }

    const loggedTasks: Array<{
      task: Task;
      category?: ProjectTaskCategory;
      minutes: number;
      count: number;
      mandays: number;
      sharePct: number;
    }> = [];
    const unloggedTasks: Task[] = [];

    for (const t of projectTasks) {
      const stats = byTaskId.get(t.id);
      const cat = t.taskCategoryId
        ? activeProjectTaskCategoryMap.get(t.taskCategoryId)
        : undefined;
      if (stats && stats.count > 0) {
        loggedTasks.push({
          task: t,
          category: cat,
          minutes: stats.minutes,
          count: stats.count,
          mandays: stats.minutes / 60 / safeHoursPerManday,
          sharePct:
            activeLoggedMinutes > 0
              ? Math.round((stats.minutes / activeLoggedMinutes) * 100)
              : 0,
        });
      } else {
        unloggedTasks.push(t);
      }
    }

    loggedTasks.sort((a, b) => {
      if (b.minutes !== a.minutes) return b.minutes - a.minutes;
      return a.task.title.localeCompare(b.task.title);
    });

    return {
      loggedTasks,
      unloggedTasks,
      unlinked: {
        minutes: unlinkedMinutes,
        count: unlinkedCount,
        mandays: unlinkedMinutes / 60 / safeHoursPerManday,
        sharePct:
          activeLoggedMinutes > 0
            ? Math.round((unlinkedMinutes / activeLoggedMinutes) * 100)
            : 0,
      },
    };
  }, [
    enrichedProjectLogs,
    projectTasks,
    activeProjectTaskCategoryMap,
    safeHoursPerManday,
    activeLoggedMinutes,
  ]);

  const filteredProjectLogs = useMemo(() => {
    return enrichedProjectLogs.filter((item) => {
      if (workLogCategoryFilter === 'all') return true;
      if (workLogCategoryFilter === 'uncategorized') {
        return !item.resolvedCategoryId;
      }
      return item.resolvedCategoryId === workLogCategoryFilter;
    });
  }, [enrichedProjectLogs, workLogCategoryFilter]);

  const activeCompletedTasksCount = useMemo(
    () => projectTasks.filter((t) => t.status === 'done').length,
    [projectTasks]
  );
  const activeTaskProgressPct =
    projectTasks.length > 0
      ? Math.round((activeCompletedTasksCount / projectTasks.length) * 100)
      : 0;

  const visitStats = useMemo(() => {
    let totalCost = 0;
    let totalGas = 0;
    let totalToll = 0;
    let scheduledCount = 0;
    let completedCount = 0;
    let cancelledCount = 0;
    for (const v of projectVisits) {
      if (v.status !== 'cancelled') {
        totalCost += v.gasCost + v.tollCost;
        totalGas += v.gasCost;
        totalToll += v.tollCost;
      }
      if (v.status === 'scheduled') scheduledCount += 1;
      if (v.status === 'completed') completedCount += 1;
      if (v.status === 'cancelled') cancelledCount += 1;
    }
    return {
      totalCost,
      totalGas,
      totalToll,
      scheduledCount,
      completedCount,
      cancelledCount,
    };
  }, [projectVisits]);

  const filteredProjectVisits = useMemo(() => {
    if (visitStatusFilter === 'all') return projectVisits;
    return projectVisits.filter((v) => v.status === visitStatusFilter);
  }, [projectVisits, visitStatusFilter]);

  const activeMobileFilterCount =
    (trackFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (showArchived ? 1 : 0) +
    (search.trim() ? 1 : 0);

  const handleOpenProject = (projectId: string) => {
    pulseProgress(200);
    if (onChangeDetailTab) {
      onChangeDetailTab('dashboard');
    } else {
      setInternalDetailTab('dashboard');
    }
    onSelectProject(projectId);
  };

  const handleSelectDetailTab = (tab: ProjectDetailSection) => {
    if (onChangeDetailTab) {
      onChangeDetailTab(tab);
    } else {
      pulseProgress(160);
      setInternalDetailTab(tab);
    }
  };

  return (
    <div className="space-y-6">
      {!activeProject ? (
        /* ============================
           MAIN PROJECTS LIST PAGE
           ============================ */
        <>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                Projects
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Select any project from the list to open its dedicated dashboard, tasks, budget, visits, and work logs.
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

              {!isReadOnly && (
                <button
                  type="button"
                  onClick={onOpenNewProject}
                  className="inline-flex min-h-[42px] sm:min-h-0 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                >
                  <FolderPlus className="h-4 w-4" />
                  <span>New Project</span>
                </button>
              )}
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

          {/* Projects Listing */}
          {filteredProjects.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
              <p className="text-sm font-medium text-slate-900">No matching projects found</p>
              <p className="mt-1 text-xs text-slate-500">
                Adjust your filters or create a new project to start organizing tasks and budgets.
              </p>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={onOpenNewProject}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Project</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Project Listing Cards */}
              <div className="md:hidden space-y-2.5">
                {filteredProjects.map((project) => {
                  const spent = spendMap.get(project.id) ?? 0;
                  const projTasks = tasks.filter((t) => t.projectId === project.id);
                  const openCount = projTasks.filter((t) => t.status !== 'done').length;
                  const loggedMd =
                    (loggedMinutesMap.get(project.id) ?? 0) / 60 / safeHoursPerManday;

                  return (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => handleOpenProject(project.id)}
                      className="w-full rounded-lg border border-slate-200 bg-white p-4 text-left hover:bg-slate-50 transition-colors"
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
                          <span
                            className={`text-[11px] font-semibold ${
                              project.status === 'active'
                                ? 'text-emerald-700'
                                : project.status === 'on_hold'
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                            }`}
                          >
                            {projectStatusLabel(project.status)}
                          </span>
                          <ChevronRight className="h-4 w-4 text-slate-400" />
                        </div>
                      </div>

                      <div className="mt-1.5 text-xs text-slate-500 truncate">
                        {trackLabel(project.track, categories)} · {project.clientOrDept}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs tabular-nums">
                        <span className="text-slate-600">
                          {openCount} open · {formatMandays(loggedMd)} md
                        </span>
                        <span className="font-mono font-medium text-slate-900">
                          {formatCurrency(spent)} / {formatCurrency(project.budgetLimit)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Desktop / Tablet Projects Table */}
              <div className="hidden md:block rounded-lg border border-slate-200 bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                        <th className="px-5 py-3 font-medium">Project</th>
                        <th className="px-4 py-3 font-medium">Category</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium text-right">Tasks</th>
                        <th className="px-4 py-3 font-medium text-right">Mandays</th>
                        <th className="px-4 py-3 font-medium text-right">Budget</th>
                        <th className="px-4 py-3 font-medium">Target End</th>
                        <th className="px-4 py-3 text-right font-medium">
                          <span className="sr-only">Open</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredProjects.map((project) => {
                        const spent = spendMap.get(project.id) ?? 0;
                        const pct =
                          project.budgetLimit > 0
                            ? Math.round((spent / project.budgetLimit) * 100)
                            : 0;
                        const projTasks = tasks.filter((t) => t.projectId === project.id);
                        const openCount = projTasks.filter((t) => t.status !== 'done').length;
                        const loggedMd =
                          (loggedMinutesMap.get(project.id) ?? 0) / 60 / safeHoursPerManday;

                        return (
                          <tr
                            key={project.id}
                            onClick={() => handleOpenProject(project.id)}
                            className="group cursor-pointer hover:bg-slate-50/90 transition-colors"
                          >
                            <td className="px-5 py-3.5 max-w-[320px]">
                              <div className="flex items-start gap-2.5 min-w-0">
                                <span
                                  className="mt-1 h-2.5 w-2.5 rounded-sm shrink-0"
                                  style={{ backgroundColor: project.accentColor }}
                                  aria-hidden="true"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="font-mono text-[11px] font-semibold text-slate-500 shrink-0">
                                      {project.code}
                                    </span>
                                    <span className="font-display text-sm font-semibold text-slate-900 group-hover:text-blue-700 truncate">
                                      {project.name}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                                    {project.clientOrDept}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                              {trackLabel(project.track, categories)}
                            </td>

                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span
                                className={`font-medium ${
                                  project.status === 'active'
                                    ? 'text-emerald-700'
                                    : project.status === 'on_hold'
                                      ? 'text-amber-700'
                                      : project.status === 'completed'
                                        ? 'text-blue-700'
                                        : 'text-slate-500'
                                }`}
                              >
                                {projectStatusLabel(project.status)}
                              </span>
                            </td>

                            <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                              <span className="font-semibold text-slate-900">{openCount}</span>
                              <span className="text-slate-400"> / {projTasks.length}</span>
                            </td>

                            <td className="px-4 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                              <span className="font-semibold text-slate-900">
                                {formatMandays(loggedMd)}
                              </span>
                              <span className="text-slate-400">
                                {project.allocatedMandays > 0
                                  ? ` / ${formatMandays(project.allocatedMandays)} md`
                                  : ' md'}
                              </span>
                            </td>

                            <td className="px-4 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                              <div className="font-semibold text-slate-900">
                                {formatCurrency(spent)}{' '}
                                <span className="font-normal text-slate-400">
                                  ({pct}%)
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400">
                                of {formatCurrency(project.budgetLimit)}
                              </div>
                            </td>

                            <td className="px-4 py-3.5 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                              {formatShortDate(project.targetEndDate)}
                            </td>

                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 opacity-80 group-hover:opacity-100">
                                <span>Open</span>
                                <ChevronRight className="h-3.5 w-3.5" />
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      ) : (
        /* ============================
           DEDICATED PROJECT DETAIL PAGE
           (Detail sub-menu lives in the main left Sidebar & mobile Bottom Nav)
           ============================ */
        <div className="space-y-4 sm:space-y-6">
          {/* Active Detail Content Area */}
          <div className="min-w-0 space-y-4 sm:space-y-6">
            {/* 1. PROJECT DASHBOARD */}
            {detailTab === 'dashboard' && (
              <div className="space-y-4 sm:space-y-6">
                <section className="relative z-20 md:rounded-lg md:border md:border-slate-200 md:bg-white md:p-6">
                  <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start sm:justify-between">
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
                      <h1 className="mt-1 font-display text-xl sm:text-2xl font-bold text-slate-900 break-words">
                        {activeProject.name}
                      </h1>
                      {activeProject.description && (
                        <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-3xl">
                          {activeProject.description}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 font-mono tabular-nums">
                        <span>Start: {formatFullDate(activeProject.startDate)}</span>
                        <span>Target End: {formatFullDate(activeProject.targetEndDate)}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:flex-wrap sm:items-center shrink-0">
                      <button
                        type="button"
                        onClick={() => setGanttProject(activeProject)}
                        className="inline-flex min-h-[42px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <CalendarRange className="h-3.5 w-3.5 text-blue-600" />
                        <span>Gantt Chart</span>
                      </button>

                      {!isReadOnly && (
                        <div className="relative" ref={projectActionsRef}>
                          <button
                            type="button"
                            onClick={() => setProjectActionsOpen((v) => !v)}
                            aria-haspopup="menu"
                            aria-expanded={projectActionsOpen}
                            aria-label="Project actions"
                            className="inline-flex w-full sm:w-auto min-h-[42px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <MoreHorizontal className="h-4 w-4 text-slate-500" />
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
                              className="absolute right-0 z-40 mt-1.5 w-48 rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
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
                      )}

                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() => onOpenNewTask(activeProject.id)}
                          className="col-span-2 sm:col-span-1 inline-flex min-h-[42px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add Task</span>
                        </button>
                      )}
                    </div>
                  </div>
                </section>

                {/* 4-column KPI strip (2x2 on mobile for comfortable scanning) */}
                <section
                  aria-label="Project overview metrics"
                  className="rounded-lg border border-slate-200 bg-white overflow-hidden"
                >
                  <div className="grid grid-cols-2 xl:grid-cols-4 bg-slate-200 gap-px">
                    <div className="bg-white p-3.5 sm:p-5 min-w-0">
                      <div className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">
                        Task Completion
                      </div>
                      <div className="mt-1 sm:mt-1.5 font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
                        {activeTaskProgressPct}%
                      </div>
                      <div className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 font-mono tabular-nums truncate">
                        {activeCompletedTasksCount}/{projectTasks.length} tasks done
                      </div>
                    </div>

                    <div className="bg-white p-3.5 sm:p-5 min-w-0">
                      <div className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">
                        Budget Spent
                      </div>
                      <div
                        className={`mt-1 sm:mt-1.5 font-mono text-lg sm:text-2xl font-bold tabular-nums truncate ${
                          activeRemainingBudget < 0 ? 'text-red-600' : 'text-slate-900'
                        }`}
                      >
                        {formatCurrency(activeSpent)}
                      </div>
                      <div className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 font-mono tabular-nums truncate">
                        {formatCurrency(activeRemainingBudget)} left ({activeBudgetPct}%)
                      </div>
                    </div>

                    <div className="bg-white p-3.5 sm:p-5 min-w-0">
                      <div className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">
                        Mandays ({safeHoursPerManday}h/md)
                      </div>
                      <div className="mt-1 sm:mt-1.5 font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
                        {formatMandays(activeLoggedMandays)} md
                      </div>
                      <div className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 font-mono tabular-nums truncate">
                        {activeLoggedHours}h logged
                        {activeAllocatedMandays > 0
                          ? ` / ${formatMandays(activeAllocatedMandays)} md (${activeMandayRawPct}%)`
                          : ''}
                      </div>
                    </div>

                    <div className="bg-white p-3.5 sm:p-5 min-w-0">
                      <div className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">
                        Customer Visits
                      </div>
                      <div className="mt-1 sm:mt-1.5 font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
                        {projectVisits.length}
                      </div>
                      <div className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 font-mono tabular-nums truncate">
                        {visitStats.scheduledCount} upcoming · {formatCurrency(visitStats.totalCost)}
                      </div>
                    </div>
                  </div>
                </section>

                {/* Mobile Single-Lookup Panel (avoids duplicate KPI numbers & long vertical scroll) */}
                {(() => {
                  const openDashboardTasks = projectTasks.filter((t) => t.status !== 'done');
                  const budgetSplitItems = activeBudgetBreakdown
                    ? [
                        ...activeBudgetBreakdown.customItems.map((ci) => ({
                          key: ci.allocation.id,
                          label: ci.allocation.name,
                          spent: ci.spent,
                          mandaysCost: ci.mandaysCost,
                          allocated: Math.max(0, Number(ci.allocation.allocatedAmount) || 0),
                          color: ci.allocation.color || '#2563eb',
                        })),
                        ...(activeBudgetBreakdown.unallocatedSpent > 0
                          ? [
                              {
                                key: '__unallocated__',
                                label: 'Unallocation',
                                spent: activeBudgetBreakdown.unallocatedSpent,
                                mandaysCost: activeBudgetBreakdown.unallocatedMandaysCost,
                                allocated: 0,
                                color: '#94a3b8',
                              },
                            ]
                          : []),
                      ]
                    : [];

                  return (
                    <section className="md:hidden rounded-lg border border-slate-200 bg-white overflow-hidden">
                      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5">
                        <select
                          value={mobileDashboardView}
                          onChange={(e) =>
                            setMobileDashboardView(
                              e.target.value as 'budget_split' | 'open_tasks' | 'recent_logs'
                            )
                          }
                          aria-label="Choose dashboard breakdown view"
                          className="min-h-[38px] flex-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                        >
                          <option value="budget_split">Budget Allocation Split</option>
                          <option value="open_tasks">
                            Open Tasks ({openDashboardTasks.length})
                          </option>
                          <option value="recent_logs">
                            Recent Work Logs ({projectLogs.length})
                          </option>
                        </select>

                        <button
                          type="button"
                          onClick={() =>
                            handleSelectDetailTab(
                              mobileDashboardView === 'budget_split'
                                ? 'budget'
                                : mobileDashboardView === 'open_tasks'
                                  ? 'task'
                                  : 'work_log'
                            )
                          }
                          className="shrink-0 px-1 py-1 text-xs font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap"
                        >
                          {mobileDashboardView === 'budget_split'
                            ? 'Budget →'
                            : mobileDashboardView === 'open_tasks'
                              ? 'Tasks →'
                              : 'Logs →'}
                        </button>
                      </div>

                      {mobileDashboardView === 'budget_split' && (
                        budgetSplitItems.length === 0 ? (
                          <div className="px-3.5 py-6 text-center space-y-2">
                            <p className="text-xs text-slate-500">
                              No budget allocations created yet.
                            </p>
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectDetailTab('budget');
                                  setMobileBudgetLookup('allocations');
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-slate-50"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Create Allocation</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-200 px-3.5">
                            {budgetSplitItems.map((item) => {
                              const itemPct =
                                item.allocated > 0
                                  ? Math.round((item.spent / item.allocated) * 100)
                                  : item.spent > 0
                                    ? 100
                                    : 0;
                              return (
                                <div key={item.key} className="py-2.5 space-y-1.5">
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 truncate">
                                      <span
                                        className="h-2 w-2 rounded-xs shrink-0"
                                        style={{ backgroundColor: item.color }}
                                        aria-hidden="true"
                                      />
                                      <span className="truncate">{item.label}</span>
                                    </span>
                                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums shrink-0">
                                      {formatCurrency(item.spent)}
                                      <span className="font-normal text-slate-400">
                                        {' '}
                                        / {formatCurrency(item.allocated)}
                                      </span>
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                    <div
                                      className="h-full rounded-full"
                                      style={{
                                        width: `${
                                          item.allocated > 0
                                            ? Math.min(100, itemPct)
                                            : item.spent > 0
                                              ? 100
                                              : 0
                                        }%`,
                                        backgroundColor:
                                          item.allocated > 0 && itemPct >= 100
                                            ? '#dc2626'
                                            : item.color,
                                      }}
                                    />
                                  </div>
                                  {item.mandaysCost > 0 && (
                                    <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                                      incl. {formatMandays(activeBudgetBreakdown?.mandaysLogged ?? 0)} md work log ({formatCurrency(item.mandaysCost)})
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )
                      )}

                      {mobileDashboardView === 'open_tasks' && (
                        <>
                          {openDashboardTasks.length === 0 ? (
                            <div className="px-3.5 py-6 text-center text-xs text-slate-500">
                              No open tasks for this project.
                            </div>
                          ) : (
                            <div className="divide-y divide-slate-200 px-3.5">
                              {openDashboardTasks.slice(0, 5).map((task) => {
                                const rel = formatRelativeDeadline(task.deadlineDate);
                                const taskCat = task.taskCategoryId
                                  ? activeProjectTaskCategoryMap.get(task.taskCategoryId)
                                  : undefined;
                                return (
                                  <div
                                    key={task.id}
                                    className="py-2.5 flex items-center justify-between gap-2.5"
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <button
                                        type="button"
                                        disabled={isReadOnly}
                                        onClick={() => onToggleTaskStatus(task, 'done')}
                                        className="flex h-9 w-9 -ml-2 shrink-0 items-center justify-center rounded-md disabled:opacity-50"
                                        aria-label="Complete task"
                                      >
                                        <span className="flex h-5 w-5 items-center justify-center rounded border border-slate-300 bg-white text-transparent">
                                          <Check className="h-3.5 w-3.5" />
                                        </span>
                                      </button>
                                      <div className="min-w-0">
                                        <div className="text-xs font-medium text-slate-900 truncate">
                                          {task.title}
                                        </div>
                                        <div className="text-[11px] text-slate-500 truncate">
                                          {[
                                            taskCat?.name,
                                            priorityLabel(task.priority),
                                            taskStatusLabel(task.status),
                                          ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                        </div>
                                      </div>
                                    </div>
                                    <span
                                      className={`font-mono text-[11px] tabular-nums shrink-0 ${
                                        rel.tone === 'overdue'
                                          ? 'font-semibold text-red-600'
                                          : rel.tone === 'soon'
                                            ? 'font-semibold text-amber-700'
                                            : 'text-slate-500'
                                      }`}
                                    >
                                      {rel.label}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </>
                      )}

                      {mobileDashboardView === 'recent_logs' && (
                        <>
                          {projectLogs.length === 0 ? (
                            <div className="px-3.5 py-6 text-center text-xs text-slate-500">
                              No work logs linked to this project yet.
                            </div>
                          ) : (
                            <div className="divide-y divide-slate-200 px-3.5">
                              {projectLogs.slice(0, 5).map((log) => (
                                <div
                                  key={log.id}
                                  className="py-2.5 flex items-center justify-between gap-2.5"
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-medium text-slate-900 truncate">
                                      {log.title}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {formatShortDate(log.date)} ·{' '}
                                      {log.status === 'done' ? 'Completed' : 'In Progress'}
                                    </div>
                                  </div>
                                  <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums shrink-0">
                                    {formatDuration(log.durationMinutes)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </section>
                  );
                })()}

                {/* Desktop Budget Allocation, Mandays Usage & Activity Preview */}
                <div className="hidden md:block space-y-6">
                <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                      <span className="font-semibold text-slate-800">Budget Utilization</span>
                      <span className="font-mono tabular-nums">
                        <strong className="text-slate-900">{formatCurrency(activeSpent)}</strong> spent
                        of {formatCurrency(activeProject.budgetLimit)} ({activeBudgetPct}%)
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          activeBudgetPct >= 100
                            ? 'bg-red-600'
                            : activeBudgetPct >= budgetWarningPercent
                              ? 'bg-amber-600'
                              : 'bg-blue-600'
                        }`}
                        style={{ width: `${Math.min(100, activeBudgetPct)}%` }}
                      />
                    </div>

                    {activeBudgetBreakdown && (() => {
                      const desktopSplitItems = [
                        ...activeBudgetBreakdown.customItems.map((ci) => ({
                          key: ci.allocation.id,
                          label: ci.allocation.name,
                          spent: ci.spent,
                          mandaysCost: ci.mandaysCost,
                          allocated: Math.max(0, Number(ci.allocation.allocatedAmount) || 0),
                          tone: '',
                          color: ci.allocation.color || '#2563eb',
                        })),
                        ...(activeBudgetBreakdown.unallocatedSpent > 0
                          ? [
                              {
                                key: '__unallocated__',
                                label: 'Unallocation',
                                spent: activeBudgetBreakdown.unallocatedSpent,
                                mandaysCost: activeBudgetBreakdown.unallocatedMandaysCost,
                                allocated: 0,
                                tone: 'bg-slate-400',
                                color: '#94a3b8',
                              },
                            ]
                          : []),
                      ];

                      if (desktopSplitItems.length === 0) {
                        return (
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-500">
                            <span>
                              No budget allocation categories yet. Create allocations manually in the Budget section.
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSelectDetailTab('budget')}
                              className="font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap"
                            >
                              Manage Budget →
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          {desktopSplitItems.map((item) => {
                            const itemPct =
                              item.allocated > 0
                                ? Math.round((item.spent / item.allocated) * 100)
                                : item.spent > 0
                                  ? 100
                                  : 0;
                            return (
                              <div
                                key={item.key}
                                className="rounded-md border border-slate-200 bg-slate-50/60 px-3.5 py-2.5"
                              >
                                <div className="flex items-center justify-between gap-1.5 text-xs">
                                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 truncate">
                                    <span
                                      className="h-2 w-2 rounded-xs shrink-0"
                                      style={{ backgroundColor: item.color }}
                                      aria-hidden="true"
                                    />
                                    <span className="truncate">{item.label}</span>
                                  </span>
                                  <span className="font-mono text-slate-500 tabular-nums shrink-0">
                                    {item.allocated > 0 ? `${itemPct}%` : '—'}
                                  </span>
                                </div>
                                <div className="mt-1 font-mono text-xs font-semibold text-slate-900 tabular-nums truncate">
                                  {formatCurrency(item.spent)}{' '}
                                  <span className="font-normal text-slate-400">
                                    / {formatCurrency(item.allocated)}
                                  </span>
                                </div>
                                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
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
                                      ...(item.allocated > 0 && itemPct >= 100
                                        ? {}
                                        : !item.tone
                                          ? { backgroundColor: item.color }
                                          : {}),
                                    }}
                                  />
                                </div>
                                {item.mandaysCost > 0 && (
                                  <div className="mt-1 text-[11px] font-mono text-slate-500 tabular-nums">
                                    incl. {formatMandays(activeBudgetBreakdown.mandaysLogged)} md work log ({formatCurrency(item.mandaysCost)})
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="border-t border-slate-200 pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                      <span className="font-semibold text-slate-800">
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
                                : activeMandayRawPct >= budgetWarningPercent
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
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          activeAllocatedMandays <= 0
                            ? activeLoggedMandays > 0
                              ? 'bg-slate-400'
                              : 'bg-slate-200'
                            : activeMandayRawPct >= 100
                              ? 'bg-red-600'
                              : activeMandayRawPct >= budgetWarningPercent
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
                </section>

                {/* Recent Tasks & Recent Activity Preview */}
                <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-2">
                  <section className="rounded-lg border border-slate-200 bg-white">
                    <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5">
                      <h2 className="font-display text-sm font-semibold text-slate-900">
                        Open Project Tasks ({projectTasks.filter((t) => t.status !== 'done').length})
                      </h2>
                      <button
                        type="button"
                        onClick={() => handleSelectDetailTab('task')}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap py-1"
                      >
                        Open Tasks →
                      </button>
                    </div>
                    {projectTasks.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No tasks yet for this project.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200">
                        {projectTasks.slice(0, 5).map((task) => {
                          const rel = formatRelativeDeadline(task.deadlineDate);
                          const isDone = task.status === 'done';
                          const taskCat = task.taskCategoryId
                            ? activeProjectTaskCategoryMap.get(task.taskCategoryId)
                            : undefined;
                          return (
                            <div
                              key={task.id}
                              className="px-4 py-3 sm:px-5 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                                <button
                                  type="button"
                                  disabled={isReadOnly}
                                  onClick={() =>
                                    onToggleTaskStatus(task, isDone ? 'todo' : 'done')
                                  }
                                  className="flex h-10 w-10 -ml-2 sm:m-0 sm:h-5 sm:w-5 shrink-0 items-center justify-center rounded-md sm:rounded transition-colors disabled:opacity-50"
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
                                <div className="min-w-0">
                                  <div
                                    className={`text-xs sm:text-[13px] font-medium truncate ${
                                      isDone ? 'line-through text-slate-400' : 'text-slate-900'
                                    }`}
                                  >
                                    {task.title}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                                    {taskCat && (
                                      <>
                                        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                                          <span
                                            className="h-2 w-2 rounded-xs shrink-0"
                                            style={{ backgroundColor: taskCat.color }}
                                            aria-hidden="true"
                                          />
                                          <span>{taskCat.name}</span>
                                        </span>
                                        <span aria-hidden="true">·</span>
                                      </>
                                    )}
                                    <span>{priorityLabel(task.priority)}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{taskStatusLabel(task.status)}</span>
                                  </div>
                                </div>
                              </div>
                              {!isDone && (
                                <span
                                  className={`font-mono text-[11px] tabular-nums shrink-0 ${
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
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  <section className="rounded-lg border border-slate-200 bg-white">
                    <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5">
                      <h2 className="font-display text-sm font-semibold text-slate-900">
                        Recent Work Logs ({projectLogs.length})
                      </h2>
                      <button
                        type="button"
                        onClick={() => handleSelectDetailTab('work_log')}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap py-1"
                      >
                        Open Work Logs →
                      </button>
                    </div>
                    {projectLogs.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No work logs linked to this project yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200">
                        {projectLogs.slice(0, 5).map((log) => (
                          <div
                            key={log.id}
                            className="px-4 py-3 sm:px-5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-xs sm:text-[13px] font-medium text-slate-900 truncate">
                                {log.title}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {formatShortDate(log.date)} ·{' '}
                                {log.status === 'done' ? 'Completed' : 'In Progress'}
                              </div>
                            </div>
                            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums shrink-0">
                              {formatDuration(log.durationMinutes)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
                </div>
              </div>
            )}

            {/* 2. PROJECT TASK */}
            {detailTab === 'task' && (() => {
              const uncategorizedCount = filteredProjectTasks.filter(
                (t) => !t.taskCategoryId || !activeProjectTaskCategoryMap.has(t.taskCategoryId)
              ).length;
              const allUncategorizedCount = projectTasks.filter(
                (t) => !t.taskCategoryId || !activeProjectTaskCategoryMap.has(t.taskCategoryId)
              ).length;
              const showGrouped =
                taskViewMode === 'grouped' &&
                activeProjectTaskCategories.length > 0 &&
                taskCategoryFilter === 'all';
              const selectedFilterCategory =
                taskCategoryFilter !== 'all' && taskCategoryFilter !== 'uncategorized'
                  ? activeProjectTaskCategoryMap.get(taskCategoryFilter) ?? null
                  : null;

              const renderTaskRow = (task: Task, showCategoryMeta: boolean) => {
                const rel = formatRelativeDeadline(task.deadlineDate);
                const isDone = task.status === 'done';
                const taskCat = task.taskCategoryId
                  ? activeProjectTaskCategoryMap.get(task.taskCategoryId)
                  : undefined;

                return (
                  <div
                    key={task.id}
                    className="py-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-2 sm:gap-3 min-w-0">
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() =>
                          onToggleTaskStatus(task, isDone ? 'todo' : 'done')
                        }
                        className="flex h-10 w-10 -ml-2 -mt-2 sm:m-0 sm:mt-0.5 sm:h-5 sm:w-5 shrink-0 items-center justify-center rounded-md sm:rounded transition-colors disabled:opacity-50"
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
                          {showCategoryMeta && taskCat && (
                            <>
                              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                                <span
                                  className="h-2 w-2 rounded-xs shrink-0"
                                  style={{ backgroundColor: taskCat.color }}
                                  aria-hidden="true"
                                />
                                <span>{taskCat.name}</span>
                              </span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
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
                        {!isReadOnly &&
                          onUpdateTaskCategory &&
                          activeProjectTaskCategories.length > 0 && (
                            <select
                              value={
                                task.taskCategoryId &&
                                activeProjectTaskCategoryMap.has(task.taskCategoryId)
                                  ? task.taskCategoryId
                                  : ''
                              }
                              onChange={(e) =>
                                onUpdateTaskCategory(
                                  task,
                                  e.target.value ? e.target.value : undefined
                                )
                              }
                              aria-label={`Task category for ${task.title}`}
                              className="hidden md:inline-block max-w-[160px] rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                            >
                              <option value="">Uncategorized</option>
                              {activeProjectTaskCategories.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.name}
                                </option>
                              ))}
                            </select>
                          )}
                        {externalCalendarSyncEnabled &&
                          isValidISODate(task.deadlineDate) && (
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
                        {!isReadOnly && (
                          <>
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
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              };

              return (
                <section className="space-y-4 md:space-y-0 md:rounded-lg md:border md:border-slate-200 md:bg-white">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between md:border-b md:border-slate-200 md:p-6">
                    <div>
                      <h1 className="font-display text-lg font-bold text-slate-900">
                        Project Tasks ({projectTasks.length})
                      </h1>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Organize tasks into categories, apply templates, and track deadlines for{' '}
                        {activeProject.name}.
                      </p>
                    </div>
                    {!isReadOnly && (
                      <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:flex-wrap sm:items-center shrink-0">
                        {onAddProjectTaskCategory && (
                          <button
                            type="button"
                            onClick={openNewTaskCategoryModal}
                            className="inline-flex min-h-[40px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Tag className="h-3.5 w-3.5 text-slate-500" />
                            <span>+ Category</span>
                          </button>
                        )}
                        {onApplyTaskCategoryTemplate && (
                          <button
                            type="button"
                            onClick={openApplyTemplateModal}
                            className="inline-flex min-h-[40px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Layers className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Template</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onOpenNewTask(
                              activeProject.id,
                              selectedFilterCategory ? selectedFilterCategory.id : undefined
                            )
                          }
                          className="col-span-2 sm:col-span-1 inline-flex min-h-[42px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add Task</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Mobile Task Filters + Single Flat List (matches main menu density, no nested boxes) */}
                  <div className="md:hidden space-y-3">
                    {(activeProjectTaskCategories.length > 0 || projectTasks.length > 0) && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          {activeProjectTaskCategories.length > 0 && (
                            <select
                              value={taskCategoryFilter}
                              onChange={(e) => setTaskCategoryFilter(e.target.value)}
                              aria-label="Filter project tasks by category"
                              className="col-span-2 w-full min-h-[40px] rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                            >
                              <option value="all">
                                All Categories ({projectTasks.length})
                              </option>
                              {activeProjectTaskCategories.map((cat) => {
                                const count = projectTasks.filter(
                                  (t) => t.taskCategoryId === cat.id
                                ).length;
                                return (
                                  <option key={cat.id} value={cat.id}>
                                    {cat.name} ({count})
                                  </option>
                                );
                              })}
                              {allUncategorizedCount > 0 && (
                                <option value="uncategorized">
                                  Uncategorized ({allUncategorizedCount})
                                </option>
                              )}
                            </select>
                          )}

                          <select
                            value={taskStatusFilter}
                            onChange={(e) =>
                              setTaskStatusFilter(e.target.value as 'all' | TaskStatus)
                            }
                            aria-label="Filter project tasks by status"
                            className="w-full min-h-[40px] rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                          >
                            <option value="all">All Statuses</option>
                            <option value="todo">To Do</option>
                            <option value="in_progress">In Progress</option>
                            <option value="done">Done</option>
                          </select>

                          <select
                            value={taskPriorityFilter}
                            onChange={(e) =>
                              setTaskPriorityFilter(e.target.value as 'all' | PriorityLevel)
                            }
                            aria-label="Filter project tasks by priority"
                            className="w-full min-h-[40px] rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                          >
                            <option value="all">All Priorities</option>
                            <option value="urgent">Urgent</option>
                            <option value="high">High</option>
                            <option value="medium">Medium</option>
                            <option value="low">Low</option>
                          </select>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="font-mono text-[11px] tabular-nums">
                            Showing {filteredProjectTasks.length} of {projectTasks.length} tasks
                          </span>
                          {hasActiveTaskFilters && (
                            <button
                              type="button"
                              onClick={resetTaskFilters}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                            >
                              <X className="h-3 w-3" />
                              <span>Reset</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {selectedFilterCategory && !isReadOnly && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2">
                        <div className="flex items-center gap-2 text-xs min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: selectedFilterCategory.color }}
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-slate-900 truncate">
                            {selectedFilterCategory.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onUpdateProjectTaskCategory && (
                            <button
                              type="button"
                              onClick={() => openEditTaskCategoryModal(selectedFilterCategory)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                            >
                              <Edit2 className="h-3 w-3" />
                              <span>Edit</span>
                            </button>
                          )}
                          {onDeleteProjectTaskCategory && (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteProjectTaskCategory(selectedFilterCategory);
                                setTaskCategoryFilter('all');
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="rounded-lg border border-slate-200 bg-white">
                      {projectTasks.length === 0 ? (
                        <div className="px-4 py-8 text-center">
                          <p className="text-sm font-medium text-slate-900">
                            No tasks assigned to this project
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Add a task or create categories above to start tracking deadlines.
                          </p>
                          {!isReadOnly && (
                            <button
                              type="button"
                              onClick={() => onOpenNewTask(activeProject.id)}
                              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Add First Task</span>
                            </button>
                          )}
                        </div>
                      ) : filteredProjectTasks.length === 0 ? (
                        <div className="px-4 py-8 text-center">
                          <p className="text-sm font-medium text-slate-900">
                            No tasks match the selected filters
                          </p>
                          <button
                            type="button"
                            onClick={resetTaskFilters}
                            className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Reset Filters</span>
                          </button>
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-200 px-3.5">
                          {filteredProjectTasks.map((task) => renderTaskRow(task, true))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Desktop Task Category Tabs, Filter Strip & Grouped List */}
                  <div className="hidden md:block p-6 space-y-5">
                    {/* Task Category Tabs & View Switcher */}
                    {activeProjectTaskCategories.length > 0 && (
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-nowrap overflow-x-auto sm:flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1 max-w-full">
                          <button
                            type="button"
                            onClick={() => setTaskCategoryFilter('all')}
                            className={`inline-flex min-h-[34px] sm:min-h-0 shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                              taskCategoryFilter === 'all'
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <span>All Categories</span>
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                              ({projectTasks.length})
                            </span>
                          </button>
                          {activeProjectTaskCategories.map((cat) => {
                            const count = projectTasks.filter(
                              (t) => t.taskCategoryId === cat.id
                            ).length;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => setTaskCategoryFilter(cat.id)}
                                className={`inline-flex min-h-[34px] sm:min-h-0 shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                  taskCategoryFilter === cat.id
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                <span
                                  className="h-2 w-2 rounded-xs shrink-0"
                                  style={{ backgroundColor: cat.color }}
                                  aria-hidden="true"
                                />
                                <span>{cat.name}</span>
                                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                  ({count})
                                </span>
                              </button>
                            );
                          })}
                          {allUncategorizedCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setTaskCategoryFilter('uncategorized')}
                              className={`inline-flex min-h-[34px] sm:min-h-0 shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                taskCategoryFilter === 'uncategorized'
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              <span>Uncategorized</span>
                              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                ({allUncategorizedCount})
                              </span>
                            </button>
                          )}
                        </div>

                        {taskCategoryFilter === 'all' && (
                          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 rounded-md bg-slate-100 p-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setTaskViewMode('grouped')}
                              className={`min-h-[34px] sm:min-h-0 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                taskViewMode === 'grouped'
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Grouped
                            </button>
                            <button
                              type="button"
                              onClick={() => setTaskViewMode('list')}
                              className={`min-h-[34px] sm:min-h-0 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                taskViewMode === 'list'
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              List
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Selected single category quick edit/delete bar */}
                    {selectedFilterCategory && !isReadOnly && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                        <div className="flex items-center gap-2 text-xs">
                          <span
                            className="h-2.5 w-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: selectedFilterCategory.color }}
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-slate-900">
                            {selectedFilterCategory.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {onUpdateProjectTaskCategory && (
                            <button
                              type="button"
                              onClick={() =>
                                openEditTaskCategoryModal(selectedFilterCategory)
                              }
                              className="inline-flex min-h-[36px] sm:min-h-0 items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Edit2 className="h-3 w-3" />
                              <span>Edit Category</span>
                            </button>
                          )}
                          {onDeleteProjectTaskCategory && (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteProjectTaskCategory(selectedFilterCategory);
                                setTaskCategoryFilter('all');
                              }}
                              className="inline-flex min-h-[36px] sm:min-h-0 items-center gap-1 rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Status & Priority Filter Strip */}
                    {projectTasks.length > 0 && (
                      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 rounded-md border border-slate-200 bg-slate-50/70 p-2.5 sm:px-3 sm:py-2">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <span className="hidden md:inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                            <Filter className="h-3.5 w-3.5 text-slate-400" />
                            <span>Filter:</span>
                          </span>
                          <div className="grid grid-cols-4 sm:flex items-center gap-1 rounded-md bg-slate-200/70 p-0.5">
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
                                className={`min-h-[34px] sm:min-h-0 rounded px-2 sm:px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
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
                            className="w-full md:w-auto min-h-[40px] md:min-h-0 rounded-md border border-slate-200 bg-white px-3 md:px-2.5 py-1.5 md:py-1 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                          >
                            <option value="all">All Priorities</option>
                            <option value="urgent">Urgent</option>
                            <option value="high">High</option>
                            <option value="medium">Medium</option>
                            <option value="low">Low</option>
                          </select>
                        </div>

                        <div className="flex items-center justify-between md:justify-end gap-2.5">
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                            {filteredProjectTasks.length} of {projectTasks.length} tasks
                          </span>
                          {hasActiveTaskFilters && (
                            <button
                              type="button"
                              onClick={resetTaskFilters}
                              className="inline-flex min-h-[32px] sm:min-h-0 items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
                            >
                              <X className="h-3 w-3" />
                              <span>Reset</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Grouped by Task Category view */}
                    {showGrouped ? (
                      <div className="space-y-4">
                        {activeProjectTaskCategories.map((cat) => {
                          const catTasks = filteredProjectTasks.filter(
                            (t) => t.taskCategoryId === cat.id
                          );
                          return (
                            <div
                              key={cat.id}
                              className="rounded-lg border border-slate-200 bg-white overflow-hidden"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="h-2.5 w-2.5 rounded-xs shrink-0"
                                    style={{ backgroundColor: cat.color }}
                                    aria-hidden="true"
                                  />
                                  <h2 className="font-display text-sm font-semibold text-slate-900 truncate">
                                    {cat.name}
                                  </h2>
                                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                                    ({catTasks.length})
                                  </span>
                                </div>

                                {!isReadOnly && (
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenNewTask(activeProject.id, cat.id)
                                      }
                                      className="inline-flex min-h-[34px] sm:min-h-0 items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                                    >
                                      <Plus className="h-3 w-3" />
                                      <span>Add Task</span>
                                    </button>
                                    {onUpdateProjectTaskCategory && (
                                      <button
                                        type="button"
                                        onClick={() => openEditTaskCategoryModal(cat)}
                                        className="inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                                        aria-label={`Edit category ${cat.name}`}
                                        title="Edit category"
                                      >
                                        <Edit2 className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                      </button>
                                    )}
                                    {onDeleteProjectTaskCategory && (
                                      <button
                                        type="button"
                                        onClick={() => onDeleteProjectTaskCategory(cat)}
                                        className="inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                                        aria-label={`Delete category ${cat.name}`}
                                        title="Delete category"
                                      >
                                        <Trash2 className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>

                              {catTasks.length === 0 ? (
                                <div className="px-4 py-4 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
                                  <span>
                                    {hasActiveTaskFilters
                                      ? `No tasks match active filters in ${cat.name}.`
                                      : `No tasks in ${cat.name} yet.`}
                                  </span>
                                </div>
                              ) : (
                                <div className="divide-y divide-slate-200 px-4">
                                  {catTasks.map((task) => renderTaskRow(task, false))}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {(uncategorizedCount > 0 || projectTasks.length === 0) && (
                          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5">
                              <div className="flex items-center gap-2">
                                <span
                                  className="h-2.5 w-2.5 rounded-xs bg-slate-300 shrink-0"
                                  aria-hidden="true"
                                />
                                <h2 className="font-display text-sm font-semibold text-slate-700">
                                  Uncategorized
                                </h2>
                                <span className="font-mono text-xs text-slate-500 tabular-nums">
                                  ({uncategorizedCount})
                                </span>
                              </div>
                              {!isReadOnly && (
                                <button
                                  type="button"
                                  onClick={() => onOpenNewTask(activeProject.id)}
                                  className="inline-flex min-h-[34px] sm:min-h-0 items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                                >
                                  <Plus className="h-3 w-3" />
                                  <span>Add Task</span>
                                </button>
                              )}
                            </div>

                            {uncategorizedCount === 0 ? (
                              <div className="px-4 py-4 text-xs text-slate-500">
                                No uncategorized tasks.
                              </div>
                            ) : (
                              <div className="divide-y divide-slate-200 px-4">
                                {filteredProjectTasks
                                  .filter(
                                    (t) =>
                                      !t.taskCategoryId ||
                                      !activeProjectTaskCategoryMap.has(t.taskCategoryId)
                                  )
                                  .map((task) => renderTaskRow(task, false))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : projectTasks.length === 0 ? (
                      <div className="py-10 text-center">
                        <p className="text-sm font-medium text-slate-900">
                          No tasks assigned to this project
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Create task categories or apply a template above, then add tasks with planned dates and deadlines.
                        </p>
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => onOpenNewTask(activeProject.id)}
                            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Add First Task</span>
                          </button>
                        )}
                      </div>
                    ) : filteredProjectTasks.length === 0 ? (
                      <div className="py-10 text-center">
                        <p className="text-sm font-medium text-slate-900">
                          No tasks match the active filters
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Adjust the category, status, or priority filter to view tasks in {activeProject.name}.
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
                        {filteredProjectTasks.map((task) => renderTaskRow(task, true))}
                      </div>
                    )}
                  </div>
                </section>
              );
            })()}

            {/* 3. PROJECT BUDGET */}
            {detailTab === 'budget' && (() => {
              const filteredBudgetExpenses = projectExpenses.filter((exp) => {
                if (budgetAllocationFilter === 'all') return true;
                if (budgetAllocationFilter === '__unallocated__') {
                  return (
                    !exp.budgetAllocationId ||
                    !activeProjectBudgetAllocations.some(
                      (a) => a.id === exp.budgetAllocationId
                    )
                  );
                }
                return exp.budgetAllocationId === budgetAllocationFilter;
              });

              const totalExplicitAllocated = activeBudgetBreakdown
                ? activeBudgetBreakdown.customAllocated
                : 0;
              const overCapAllocated = Math.max(
                0,
                totalExplicitAllocated - activeProject.budgetLimit
              );

              const selectedMobileBudgetMeta = (() => {
                if (!activeBudgetBreakdown || budgetAllocationFilter === 'all') return null;
                if (budgetAllocationFilter === '__unallocated__') {
                  return {
                    id: '__unallocated__',
                    label: 'Unallocation',
                    spent: activeBudgetBreakdown.unallocatedSpent,
                    allocated: 0,
                    color: '#94a3b8',
                  };
                }
                const custom = activeBudgetBreakdown.customItems.find(
                  (c) => c.allocation.id === budgetAllocationFilter
                );
                if (!custom) return null;
                return {
                  id: custom.allocation.id,
                  label: custom.allocation.name,
                  spent: custom.spent,
                  allocated: Math.max(0, Number(custom.allocation.allocatedAmount) || 0),
                  color: custom.allocation.color || '#2563eb',
                };
              })();

              return (
              <div className="space-y-4 sm:space-y-6">
                {/* Mobile Budget & Expenses View (no extra nested padding, selector-driven lookup) */}
                <div className="md:hidden space-y-4">
                  <div className="flex flex-col gap-3">
                    <div>
                      <h1 className="font-display text-lg font-bold text-slate-900">
                        Project Budget &amp; Expenses ({projectExpenses.length})
                      </h1>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Manage allocations and expenses for {activeProject.name}.
                      </p>
                    </div>
                    {!isReadOnly && (
                      <div className="grid grid-cols-2 gap-2">
                        {onAddProjectBudgetAllocation && (
                          <button
                            type="button"
                            onClick={openNewBudgetAllocationModal}
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <FolderPlus className="h-3.5 w-3.5 text-slate-500" />
                            <span>Add Allocation</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenNewExpense(activeProject.id)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Log Expense</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-700">Total Budget</span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            activeRemainingBudget < 0 ? 'text-red-600' : 'text-emerald-700'
                          }`}
                        >
                          {formatCurrency(activeRemainingBudget)} left
                        </span>
                        {!isReadOnly && onUpdateProjectBudget && (
                          <button
                            type="button"
                            onClick={openProjectBudgetModal}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <Edit2 className="h-3 w-3 text-slate-500" />
                            <span>
                              {activeProject.budgetLimit <= 0 ? 'Set Budget' : 'Edit'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          activeBudgetPct >= 100
                            ? 'bg-red-600'
                            : activeBudgetPct >= budgetWarningPercent
                              ? 'bg-amber-600'
                              : 'bg-blue-600'
                        }`}
                        style={{ width: `${Math.min(100, activeBudgetPct)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums">
                      <span>
                        <strong className="text-slate-900">{formatCurrency(activeSpent)}</strong> spent
                        of {formatCurrency(activeProject.budgetLimit)}
                      </span>
                      <span>{activeBudgetPct}%</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1 rounded-md bg-slate-200/70 p-0.5">
                    <button
                      type="button"
                      onClick={() => setMobileBudgetLookup('expenses')}
                      className={`min-h-[36px] rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                        mobileBudgetLookup === 'expenses'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Expenses ({filteredBudgetExpenses.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileBudgetLookup('allocations')}
                      className={`min-h-[36px] rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                        mobileBudgetLookup === 'allocations'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Allocations ({activeProjectBudgetAllocations.length})
                    </button>
                  </div>

                  {mobileBudgetLookup === 'expenses' ? (
                    <div className="space-y-3">
                      {projectExpenses.length > 0 && (
                        <select
                          value={budgetAllocationFilter}
                          onChange={(e) => setBudgetAllocationFilter(e.target.value)}
                          aria-label="Filter expenses by budget allocation"
                          className="w-full min-h-[40px] rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                        >
                          <option value="all">
                            All Allocations ({projectExpenses.length})
                          </option>
                          {activeProjectBudgetAllocations.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                          <option value="__unallocated__">Unallocation</option>
                        </select>
                      )}

                      {selectedMobileBudgetMeta && (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
                          <div className="min-w-0">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                              <span
                                className="h-2 w-2 rounded-xs shrink-0"
                                style={{ backgroundColor: selectedMobileBudgetMeta.color }}
                                aria-hidden="true"
                              />
                              <span className="truncate">{selectedMobileBudgetMeta.label}</span>
                            </span>
                            <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                              {formatCurrency(selectedMobileBudgetMeta.spent)}
                              {selectedMobileBudgetMeta.allocated > 0
                                ? ` / ${formatCurrency(selectedMobileBudgetMeta.allocated)}`
                                : ' spent'}
                            </div>
                          </div>
                          {!isReadOnly && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenNewExpense(
                                  activeProject.id,
                                  selectedMobileBudgetMeta.id === '__unallocated__'
                                    ? undefined
                                    : selectedMobileBudgetMeta.id
                                )
                              }
                              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-blue-600"
                            >
                              <Plus className="h-3 w-3" />
                              <span>Add</span>
                            </button>
                          )}
                        </div>
                      )}

                      <div className="rounded-lg border border-slate-200 bg-white">
                        {projectExpenses.length === 0 ? (
                          <div className="px-4 py-8 text-center">
                            <p className="text-sm font-medium text-slate-900">
                              No expenses logged for this project
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Log transport, labour, software, or operational expenses above.
                            </p>
                          </div>
                        ) : filteredBudgetExpenses.length === 0 ? (
                          <div className="px-4 py-8 text-center">
                            <p className="text-sm font-medium text-slate-900">
                              No expenses in this budget allocation
                            </p>
                            <button
                              type="button"
                              onClick={() => setBudgetAllocationFilter('all')}
                              className="mt-3 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Show All Expenses
                            </button>
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-200 px-3.5">
                            {filteredBudgetExpenses.map((exp) => {
                              const allocInfo = getExpenseAllocationInfo(
                                exp,
                                activeProjectBudgetAllocations
                              );
                              const mobileSelectValue =
                                exp.budgetAllocationId &&
                                activeProjectBudgetAllocations.some(
                                  (a) => a.id === exp.budgetAllocationId
                                )
                                  ? exp.budgetAllocationId
                                  : '';
                              return (
                                <div key={exp.id} className="py-3 space-y-2">
                                  <div className="flex items-start justify-between gap-3">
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
                                        <span aria-hidden="true">·</span>
                                        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                                          <span
                                            className="h-1.5 w-1.5 rounded-xs shrink-0"
                                            style={{ backgroundColor: allocInfo.color }}
                                            aria-hidden="true"
                                          />
                                          <span>{allocInfo.label}</span>
                                        </span>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                        {formatCurrency(exp.amount)}
                                      </div>
                                      {!isReadOnly && onDeleteExpense && (
                                        <button
                                          type="button"
                                          onClick={() => onDeleteExpense(exp.id)}
                                          className="inline-flex h-9 w-9 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                                          aria-label={`Delete expense ${exp.title}`}
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  {!isReadOnly && onUpdateExpenseAllocation && (
                                    <select
                                      value={mobileSelectValue}
                                      onChange={(e) =>
                                        onUpdateExpenseAllocation(
                                          exp,
                                          e.target.value ? e.target.value : undefined
                                        )
                                      }
                                      aria-label={`Budget allocation for ${exp.title}`}
                                      className="w-full min-h-[40px] rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
                                    >
                                      <option value="">Unallocation</option>
                                      {activeProjectBudgetAllocations.map((alloc) => (
                                        <option key={alloc.id} value={alloc.id}>
                                          {alloc.name}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    activeBudgetBreakdown && (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums">
                          <span>Allocated: {formatCurrency(totalExplicitAllocated)}</span>
                          <span>
                            {overCapAllocated > 0
                              ? `Over cap by ${formatCurrency(overCapAllocated)}`
                              : `Unallocated cap: ${formatCurrency(activeBudgetBreakdown.unallocatedBudget)}`}
                          </span>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-200 px-3.5">
                          {activeBudgetBreakdown.customItems.length === 0 &&
                            activeBudgetBreakdown.unallocatedSpent === 0 && (
                              <div className="py-8 text-center space-y-2.5">
                                <p className="text-sm font-medium text-slate-900">
                                  No budget allocations yet
                                </p>
                                <p className="text-xs text-slate-500">
                                  Create custom budget categories (e.g. Transport, Labour, Software) to track spending.
                                </p>
                                {!isReadOnly && onAddProjectBudgetAllocation && (
                                  <button
                                    type="button"
                                    onClick={openNewBudgetAllocationModal}
                                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-slate-50"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    <span>Add Allocation</span>
                                  </button>
                                )}
                              </div>
                            )}

                          {activeBudgetBreakdown.customItems.map((ci) => {
                            const allocAmt = Math.max(
                              0,
                              Number(ci.allocation.allocatedAmount) || 0
                            );
                            const spentAmt = ci.spent;
                            const color = ci.allocation.color || '#2563eb';
                            const pct =
                              allocAmt > 0
                                ? Math.round((spentAmt / allocAmt) * 100)
                                : spentAmt > 0
                                  ? 100
                                  : 0;
                            return (
                              <div key={ci.allocation.id} className="py-3 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 truncate">
                                    <span
                                      className="h-2 w-2 rounded-xs shrink-0"
                                      style={{ backgroundColor: color }}
                                      aria-hidden="true"
                                    />
                                    <span className="truncate">{ci.allocation.name}</span>
                                  </span>
                                  <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums shrink-0">
                                    {formatCurrency(spentAmt)}
                                    <span className="font-normal text-slate-400">
                                      {' '}
                                      / {formatCurrency(allocAmt)}
                                    </span>
                                  </span>
                                </div>
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${
                                        allocAmt > 0
                                          ? Math.min(100, pct)
                                          : spentAmt > 0
                                            ? 100
                                            : 0
                                      }%`,
                                      backgroundColor:
                                        allocAmt > 0 && pct >= 100 ? '#dc2626' : color,
                                    }}
                                  />
                                </div>
                                {ci.mandaysCost > 0 && (
                                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                                    incl. {formatMandays(activeBudgetBreakdown.mandaysLogged)} md work log ({formatCurrency(ci.mandaysCost)})
                                  </div>
                                )}
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBudgetAllocationFilter(ci.allocation.id);
                                      setMobileBudgetLookup('expenses');
                                    }}
                                    className="font-medium text-slate-600 hover:text-slate-900"
                                  >
                                    Filter expenses →
                                  </button>
                                  {!isReadOnly && (
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenNewExpense(activeProject.id, ci.allocation.id)
                                        }
                                        className="inline-flex items-center gap-1 font-semibold text-blue-600"
                                      >
                                        <Plus className="h-3 w-3" />
                                        <span>Expense</span>
                                      </button>
                                      {onUpdateProjectBudgetAllocation && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openEditBudgetAllocationModal(ci.allocation)
                                          }
                                          className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                          aria-label={`Edit allocation ${ci.allocation.name}`}
                                        >
                                          <Edit2 className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                      {onDeleteProjectBudgetAllocation && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onDeleteProjectBudgetAllocation(ci.allocation)
                                          }
                                          className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                                          aria-label={`Delete allocation ${ci.allocation.name}`}
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}

                          {activeBudgetBreakdown.unallocatedSpent > 0 && (
                            <div className="py-3 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                                  <span
                                    className="h-2 w-2 rounded-xs bg-slate-400 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>Unallocation</span>
                                </span>
                                <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                  {formatCurrency(activeBudgetBreakdown.unallocatedSpent)} spent
                                </span>
                              </div>
                              {activeBudgetBreakdown.unallocatedMandaysCost > 0 && (
                                <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                                  incl. {formatMandays(activeBudgetBreakdown.mandaysLogged)} md work log ({formatCurrency(activeBudgetBreakdown.unallocatedMandaysCost)})
                                </div>
                              )}
                              <div className="flex items-center justify-between text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBudgetAllocationFilter('__unallocated__');
                                    setMobileBudgetLookup('expenses');
                                  }}
                                  className="font-medium text-slate-600 hover:text-slate-900"
                                >
                                  View unallocated expenses →
                                </button>
                                {!isReadOnly && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenNewExpense(activeProject.id)}
                                    className="inline-flex items-center gap-1 font-semibold text-blue-600"
                                  >
                                    <Plus className="h-3 w-3" />
                                    <span>Expense</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  )}
                </div>

                {/* Desktop Budget & Expenses Layout */}
                <div className="hidden md:block space-y-6">
                <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h1 className="font-display text-lg font-bold text-slate-900">
                        Project Budget &amp; Expenses ({projectExpenses.length})
                      </h1>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Manage budget allocation categories and track expenses for{' '}
                        {activeProject.name}.
                      </p>
                    </div>
                    {!isReadOnly && (
                      <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:flex-wrap sm:items-center shrink-0">
                        {onUpdateProjectBudget && (
                          <button
                            type="button"
                            onClick={openProjectBudgetModal}
                            className="inline-flex min-h-[42px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Edit2 className="h-3.5 w-3.5 text-slate-500" />
                            <span>
                              {activeProject.budgetLimit <= 0
                                ? 'Set Budget'
                                : 'Edit Budget'}
                            </span>
                          </button>
                        )}
                        {onAddProjectBudgetAllocation && (
                          <button
                            type="button"
                            onClick={openNewBudgetAllocationModal}
                            className="inline-flex min-h-[42px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <FolderPlus className="h-3.5 w-3.5 text-slate-500" />
                            <span>Add Allocation</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenNewExpense(activeProject.id)}
                          className="inline-flex min-h-[42px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Log Expense</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-700">Total Utilization</span>
                      <span className="font-mono tabular-nums">
                        <strong className="text-slate-900">{formatCurrency(activeSpent)}</strong>{' '}
                        spent of {formatCurrency(activeProject.budgetLimit)} ({activeBudgetPct}%) ·{' '}
                        <span
                          className={
                            activeRemainingBudget < 0
                              ? 'font-semibold text-red-600'
                              : 'text-emerald-700 font-medium'
                          }
                        >
                          {formatCurrency(activeRemainingBudget)} left
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full ${
                          activeBudgetPct >= 100
                            ? 'bg-red-600'
                            : activeBudgetPct >= budgetWarningPercent
                              ? 'bg-amber-600'
                              : 'bg-blue-600'
                        }`}
                        style={{ width: `${Math.min(100, activeBudgetPct)}%` }}
                      />
                    </div>

                    {activeBudgetBreakdown && (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
                          <span>
                            Allocated across categories: {formatCurrency(totalExplicitAllocated)}
                          </span>
                          {overCapAllocated > 0 ? (
                            <span className="font-semibold text-amber-700">
                              Exceeds project cap by {formatCurrency(overCapAllocated)}
                            </span>
                          ) : (
                            <span>
                              Unallocated cap: {formatCurrency(activeBudgetBreakdown.unallocatedBudget)}
                            </span>
                          )}
                        </div>

                        {activeBudgetBreakdown.customItems.length === 0 &&
                        activeBudgetBreakdown.unallocatedSpent === 0 ? (
                          <div className="mt-1 flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed border-slate-300 bg-white px-4 py-5 text-xs text-slate-500">
                            <div>
                              <p className="font-medium text-slate-800">
                                No budget allocations created yet
                              </p>
                              <p className="mt-0.5 text-slate-500">
                                Add budget allocation categories manually (e.g. Transport, Labour, Software, Operations).
                              </p>
                            </div>
                            {!isReadOnly && onAddProjectBudgetAllocation && (
                              <button
                                type="button"
                                onClick={openNewBudgetAllocationModal}
                                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-slate-50 whitespace-nowrap"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Add Allocation</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="pt-1 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                            {/* Manual Project Budget Allocation Categories */}
                            {activeBudgetBreakdown.customItems.map((ci) => {
                              const alloc = Math.max(0, Number(ci.allocation.allocatedAmount) || 0);
                              const spent = ci.spent;
                              const pct =
                                alloc > 0
                                  ? Math.round((spent / alloc) * 100)
                                  : spent > 0
                                    ? 100
                                    : 0;
                              const color = ci.allocation.color || '#2563eb';
                              return (
                                <div
                                  key={ci.allocation.id}
                                  className="rounded-md border border-slate-200 bg-white px-3 py-2.5 space-y-2"
                                >
                                  <div className="flex items-center justify-between gap-1.5 text-[11px]">
                                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 truncate">
                                      <span
                                        className="h-2 w-2 rounded-xs shrink-0"
                                        style={{ backgroundColor: color }}
                                        aria-hidden="true"
                                      />
                                      <span className="truncate">{ci.allocation.name}</span>
                                    </span>
                                    <span className="font-mono text-slate-500 tabular-nums shrink-0">
                                      {alloc > 0 ? `${pct}%` : '—'}
                                    </span>
                                  </div>
                                  <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums truncate">
                                    {formatCurrency(spent)}{' '}
                                    <span className="font-normal text-slate-400">
                                      / {formatCurrency(alloc)}
                                    </span>
                                  </div>
                                  <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
                                    <div
                                      className={`h-full rounded-full ${
                                        alloc > 0 && pct >= 100 ? 'bg-red-600' : ''
                                      }`}
                                      style={{
                                        width: `${
                                          alloc > 0
                                            ? Math.min(100, pct)
                                            : spent > 0
                                              ? 100
                                              : 0
                                        }%`,
                                        ...(alloc > 0 && pct >= 100
                                          ? {}
                                          : { backgroundColor: color }),
                                      }}
                                    />
                                  </div>
                                  {ci.mandaysCost > 0 && (
                                    <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                                      incl. {formatMandays(activeBudgetBreakdown.mandaysLogged)} md work log ({formatCurrency(ci.mandaysCost)})
                                    </div>
                                  )}
                                  {!isReadOnly && (
                                    <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenNewExpense(activeProject.id, ci.allocation.id)
                                        }
                                        className="inline-flex min-h-[34px] sm:min-h-0 items-center gap-1 rounded px-2 -ml-2 sm:m-0 sm:px-0 font-medium text-blue-600 hover:text-blue-800"
                                      >
                                        <Plus className="h-3 w-3" />
                                        <span>Expense</span>
                                      </button>
                                      <div className="flex items-center gap-1">
                                        {onUpdateProjectBudgetAllocation && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              openEditBudgetAllocationModal(ci.allocation)
                                            }
                                            className="inline-flex h-9 w-9 sm:h-auto sm:w-auto items-center justify-center rounded sm:p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                            aria-label={`Edit allocation ${ci.allocation.name}`}
                                            title="Edit allocation"
                                          >
                                            <Edit2 className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                          </button>
                                        )}
                                        {onDeleteProjectBudgetAllocation && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onDeleteProjectBudgetAllocation(ci.allocation)
                                            }
                                            className="inline-flex h-9 w-9 sm:h-auto sm:w-auto items-center justify-center rounded sm:p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                            aria-label={`Delete allocation ${ci.allocation.name}`}
                                            title="Delete allocation"
                                          >
                                            <Trash2 className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}

                            {/* Unallocation */}
                            {activeBudgetBreakdown.unallocatedSpent > 0 && (
                              <div className="rounded-md border border-dashed border-slate-300 bg-white px-3 py-2.5 space-y-2">
                                <div className="flex items-center justify-between gap-1.5 text-[11px]">
                                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 truncate">
                                    <span
                                      className="h-2 w-2 rounded-xs bg-slate-400 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span className="truncate">Unallocation</span>
                                  </span>
                                  <span className="font-mono text-slate-500 shrink-0">
                                    Unassigned
                                  </span>
                                </div>
                                <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums truncate">
                                  {formatCurrency(activeBudgetBreakdown.unallocatedSpent)}{' '}
                                  <span className="font-normal text-slate-400">spent</span>
                                </div>
                                <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
                                  <div
                                    className="h-full rounded-full bg-slate-400"
                                    style={{ width: '100%' }}
                                  />
                                </div>
                                {activeBudgetBreakdown.unallocatedMandaysCost > 0 && (
                                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                                    incl. {formatMandays(activeBudgetBreakdown.mandaysLogged)} md work log ({formatCurrency(activeBudgetBreakdown.unallocatedMandaysCost)})
                                  </div>
                                )}
                                <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() => setBudgetAllocationFilter('__unallocated__')}
                                    className="font-medium text-slate-600 hover:text-slate-900"
                                  >
                                    View expenses
                                  </button>
                                  {!isReadOnly && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenNewExpense(activeProject.id)}
                                      className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-800"
                                    >
                                      <Plus className="h-3 w-3" />
                                      <span>Expense</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </section>

                <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <h2 className="font-display text-sm font-semibold text-slate-900">
                      Expense Ledger ({filteredBudgetExpenses.length})
                    </h2>

                    {projectExpenses.length > 0 && (
                      <div className="flex flex-nowrap overflow-x-auto sm:flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1 max-w-full">
                        {[
                          { id: 'all', label: 'All', color: '' },
                          ...activeProjectBudgetAllocations.map((a) => ({
                            id: a.id,
                            label: a.name,
                            color: a.color || '#2563eb',
                          })),
                          { id: '__unallocated__', label: 'Unallocation', color: '#94a3b8' },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setBudgetAllocationFilter(tab.id)}
                            className={`inline-flex min-h-[34px] sm:min-h-0 shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                              budgetAllocationFilter === tab.id
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {tab.color && (
                              <span
                                className="h-1.5 w-1.5 rounded-xs shrink-0"
                                style={{ backgroundColor: tab.color }}
                                aria-hidden="true"
                              />
                            )}
                            <span>{tab.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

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
                  ) : filteredBudgetExpenses.length === 0 ? (
                    <div className="py-8 text-center">
                      <p className="text-sm font-medium text-slate-900">
                        No expenses in this budget allocation
                      </p>
                      <button
                        type="button"
                        onClick={() => setBudgetAllocationFilter('all')}
                        className="mt-3 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Show All Expenses
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="md:hidden divide-y divide-slate-200">
                        {filteredBudgetExpenses.map((exp) => {
                          const allocInfo = getExpenseAllocationInfo(
                            exp,
                            activeProjectBudgetAllocations
                          );
                          const mobileSelectValue =
                            exp.budgetAllocationId &&
                            activeProjectBudgetAllocations.some(
                              (a) => a.id === exp.budgetAllocationId
                            )
                              ? exp.budgetAllocationId
                              : '';
                          return (
                            <div
                              key={exp.id}
                              className="py-3 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-3">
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
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                                      <span
                                        className="h-1.5 w-1.5 rounded-xs shrink-0"
                                        style={{ backgroundColor: allocInfo.color }}
                                        aria-hidden="true"
                                      />
                                      <span>{allocInfo.label}</span>
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                    {formatCurrency(exp.amount)}
                                  </div>
                                  {!isReadOnly && onDeleteExpense && (
                                    <button
                                      type="button"
                                      onClick={() => onDeleteExpense(exp.id)}
                                      className="inline-flex h-9 w-9 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                                      aria-label={`Delete expense ${exp.title}`}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  )}
                                </div>
                              </div>
                              {!isReadOnly && onUpdateExpenseAllocation && (
                                <select
                                  value={mobileSelectValue}
                                  onChange={(e) =>
                                    onUpdateExpenseAllocation(
                                      exp,
                                      e.target.value ? e.target.value : undefined
                                    )
                                  }
                                  aria-label={`Budget allocation for ${exp.title}`}
                                  className="w-full min-h-[40px] rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
                                >
                                  <option value="">Unallocation</option>
                                  {activeProjectBudgetAllocations.map((alloc) => (
                                    <option key={alloc.id} value={alloc.id}>
                                      {alloc.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500">
                              <th className="pb-2.5 font-medium">Date</th>
                              <th className="pb-2.5 font-medium">Item</th>
                              <th className="pb-2.5 font-medium">Category</th>
                              <th className="pb-2.5 font-medium">Budget Allocation</th>
                              <th className="pb-2.5 text-right font-medium">Amount</th>
                              {!isReadOnly && onDeleteExpense && (
                                <th className="pb-2.5 w-10 text-right font-medium">
                                  <span className="sr-only">Delete</span>
                                </th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredBudgetExpenses.map((exp) => {
                              const allocInfo = getExpenseAllocationInfo(
                                exp,
                                activeProjectBudgetAllocations
                              );
                              const selectValue =
                                exp.budgetAllocationId &&
                                activeProjectBudgetAllocations.some(
                                  (a) => a.id === exp.budgetAllocationId
                                )
                                  ? exp.budgetAllocationId
                                  : '';
                              return (
                                <tr key={exp.id} className="h-11">
                                  <td className="font-mono text-slate-500 tabular-nums whitespace-nowrap pr-3">
                                    {formatShortDate(exp.date)}
                                  </td>
                                  <td className="font-medium text-slate-900 pr-3">
                                    {exp.title}
                                  </td>
                                  <td className="text-slate-600 whitespace-nowrap pr-3">
                                    {expenseCategoryLabel(exp.category)}
                                  </td>
                                  <td className="pr-3">
                                    {!isReadOnly && onUpdateExpenseAllocation ? (
                                      <select
                                        value={selectValue}
                                        onChange={(e) =>
                                          onUpdateExpenseAllocation(
                                            exp,
                                            e.target.value ? e.target.value : undefined
                                          )
                                        }
                                        aria-label={`Budget allocation for ${exp.title}`}
                                        className="max-w-[190px] rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                                      >
                                        <option value="">Unallocation</option>
                                        {activeProjectBudgetAllocations.map((alloc) => (
                                          <option key={alloc.id} value={alloc.id}>
                                            {alloc.name}
                                          </option>
                                        ))}
                                      </select>
                                    ) : (
                                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 whitespace-nowrap">
                                        <span
                                          className="h-2 w-2 rounded-xs shrink-0"
                                          style={{ backgroundColor: allocInfo.color }}
                                          aria-hidden="true"
                                        />
                                        <span>{allocInfo.label}</span>
                                      </span>
                                    )}
                                  </td>
                                  <td className="text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                                    {formatCurrency(exp.amount)}
                                  </td>
                                  {!isReadOnly && onDeleteExpense && (
                                    <td className="text-right">
                                      <button
                                        type="button"
                                        onClick={() => onDeleteExpense(exp.id)}
                                        className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                                        aria-label={`Delete expense ${exp.title}`}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </section>
                </div>
              </div>
              );
            })()}

            {/* 4. PROJECT VISITS */}
            {detailTab === 'visit' && (
              <div className="space-y-4 sm:space-y-6">
                <section className="md:rounded-lg md:border md:border-slate-200 md:bg-white md:p-6 space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h1 className="font-display text-lg font-bold text-slate-900">
                        Customer Visits ({projectVisits.length})
                      </h1>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Scheduled site visits and synced travel expenses for {activeProject.name}.
                      </p>
                    </div>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => onOpenNewVisit(activeProject.id)}
                        className="inline-flex w-full sm:w-auto min-h-[42px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Schedule Visit</span>
                      </button>
                    )}
                  </div>

                  {/* Mobile 3-cell stat bar (drops duplicate Total Visits already in heading) */}
                  <div className="md:hidden grid grid-cols-3 divide-x divide-slate-200 rounded-lg border border-slate-200 bg-white overflow-hidden">
                    <div className="px-3 py-2.5">
                      <div className="text-[11px] font-medium text-slate-500">Upcoming</div>
                      <div className="mt-0.5 font-mono text-base font-bold text-blue-700 tabular-nums">
                        {visitStats.scheduledCount}
                      </div>
                    </div>
                    <div className="px-3 py-2.5">
                      <div className="text-[11px] font-medium text-slate-500">Completed</div>
                      <div className="mt-0.5 font-mono text-base font-bold text-emerald-700 tabular-nums">
                        {visitStats.completedCount}
                      </div>
                    </div>
                    <div className="px-3 py-2.5">
                      <div className="text-[11px] font-medium text-slate-500">Travel Cost</div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums truncate">
                        {formatCurrency(visitStats.totalCost)}
                      </div>
                    </div>
                  </div>

                  {/* Desktop 4-stat grid */}
                  <div className="hidden md:grid grid-cols-4 gap-3">
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] font-medium text-slate-500">Total Visits</div>
                      <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {projectVisits.length}
                      </div>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] font-medium text-slate-500">Upcoming</div>
                      <div className="mt-1 font-mono text-lg font-bold text-blue-700 tabular-nums">
                        {visitStats.scheduledCount}
                      </div>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] font-medium text-slate-500">Completed</div>
                      <div className="mt-1 font-mono text-lg font-bold text-emerald-700 tabular-nums">
                        {visitStats.completedCount}
                      </div>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] font-medium text-slate-500">Travel Cost</div>
                      <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {formatCurrency(visitStats.totalCost)}
                      </div>
                    </div>
                  </div>
                </section>

                {/* Mobile Status Filter */}
                {projectVisits.length > 0 && (
                  <div className="md:hidden">
                    <select
                      value={visitStatusFilter}
                      onChange={(e) =>
                        setVisitStatusFilter(e.target.value as 'all' | VisitStatus)
                      }
                      aria-label="Filter visits by status"
                      className="w-full min-h-[40px] rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="all">All Visits ({projectVisits.length})</option>
                      <option value="scheduled">
                        Upcoming / Scheduled ({visitStats.scheduledCount})
                      </option>
                      <option value="completed">
                        Completed ({visitStats.completedCount})
                      </option>
                      <option value="cancelled">
                        Cancelled ({visitStats.cancelledCount})
                      </option>
                    </select>
                  </div>
                )}

                <section className="rounded-lg border border-slate-200 bg-white px-3.5 md:p-6 md:space-y-4">
                  {projectVisits.length > 0 && (
                    <div className="hidden md:flex items-center justify-between gap-3">
                      <h2 className="font-display text-sm font-semibold text-slate-900">
                        Visits List ({filteredProjectVisits.length})
                      </h2>
                      <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-1">
                        {(['all', 'scheduled', 'completed', 'cancelled'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setVisitStatusFilter(st)}
                            className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                              visitStatusFilter === st
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {st === 'all'
                              ? 'All'
                              : st === 'scheduled'
                                ? 'Upcoming'
                                : st === 'completed'
                                  ? 'Completed'
                                  : 'Cancelled'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {projectVisits.length === 0 ? (
                    <div className="py-8 text-center">
                      <p className="text-sm font-medium text-slate-900">
                        No customer visits scheduled
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Schedule a site visit with car or motorcycle trip costs to automatically sync travel expenses.
                      </p>
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() => onOpenNewVisit(activeProject.id)}
                          className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Schedule First Visit</span>
                        </button>
                      )}
                    </div>
                  ) : filteredProjectVisits.length === 0 ? (
                    <div className="py-8 text-center">
                      <p className="text-sm font-medium text-slate-900">
                        No {visitStatusFilter} visits found
                      </p>
                      <button
                        type="button"
                        onClick={() => setVisitStatusFilter('all')}
                        className="mt-3 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Show All Visits
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {filteredProjectVisits.map((v) => (
                        <div
                          key={v.id}
                          className="py-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex items-start gap-2 sm:gap-2.5 min-w-0">
                            {onUpdateVisitStatus && (
                              <button
                                type="button"
                                disabled={isReadOnly}
                                onClick={() =>
                                  onUpdateVisitStatus(
                                    v,
                                    v.status === 'completed' ? 'scheduled' : 'completed'
                                  )
                                }
                                className="flex h-10 w-10 -ml-2 -mt-2 sm:m-0 sm:mt-0.5 sm:h-5 sm:w-5 shrink-0 items-center justify-center rounded-md sm:rounded transition-colors disabled:opacity-50"
                                aria-label={`Toggle visit status for ${v.customerName}`}
                              >
                                <span
                                  className={`flex h-5 w-5 items-center justify-center rounded border transition-colors ${
                                    v.status === 'completed'
                                      ? 'border-emerald-600 bg-emerald-600 text-white'
                                      : 'border-slate-300 bg-white text-transparent hover:border-blue-600'
                                  }`}
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </span>
                              </button>
                            )}
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-slate-900 break-words">
                                {v.customerName}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                                <span className="font-mono tabular-nums">
                                  {formatFullDate(v.visitDate)} {v.visitTime}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1">
                                  {v.vehicleType === 'car' ? (
                                    <Car className="h-3 w-3 text-slate-400" />
                                  ) : (
                                    <Bike className="h-3 w-3 text-slate-400" />
                                  )}
                                  <span>{v.vehicleType === 'car' ? 'Car' : 'Motorcycle'}</span>
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="capitalize">{v.status}</span>
                              </div>
                              {(v.location || v.purpose) && (
                                <div className="mt-0.5 text-xs text-slate-500 truncate">
                                  {[v.location, v.purpose].filter(Boolean).join(' · ')}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3 pl-8 sm:pl-0 shrink-0">
                            <div className="sm:text-right font-mono text-xs tabular-nums">
                              <div className="font-semibold text-slate-900">
                                {formatCurrency(v.gasCost + v.tollCost)}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Gas {formatCurrency(v.gasCost)} · Toll {formatCurrency(v.tollCost)}
                              </div>
                            </div>
                            {!isReadOnly && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onEditVisit(v)}
                                  className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                  aria-label={`Edit visit to ${v.customerName}`}
                                >
                                  <Edit2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                                </button>
                                {onDeleteVisit && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteVisit(v)}
                                    className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                                    aria-label={`Delete visit to ${v.customerName}`}
                                  >
                                    <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* 5. PROJECT WORK LOG */}
            {detailTab === 'work_log' && (() => {
              const selectedWorkLogCat =
                workLogCategoryFilter !== 'all' &&
                workLogCategoryFilter !== 'uncategorized'
                  ? activeProjectTaskCategoryMap.get(workLogCategoryFilter) ?? null
                  : null;
              const uncatLogCount = workLogCategoryBreakdown.uncategorized.count;
              const uncatTaskLogs = filteredProjectLogs.filter(
                (item) => !item.resolvedCategoryId
              );
              const useGroupedLogs =
                workLogViewMode === 'grouped' &&
                workLogCategoryFilter === 'all' &&
                activeProjectTaskCategories.length > 0;

              const renderWorkLogRow = (item: (typeof enrichedProjectLogs)[number]) => {
                const { log, linkedTask, resolvedCategoryId, taskCategory } = item;
                const timeRange = formatTimeRange(
                  log.startTime,
                  log.durationMinutes,
                  log.endTime
                );
                const logMandays = (log.durationMinutes || 0) / 60 / safeHoursPerManday;

                return (
                  <div
                    key={log.id}
                    className="py-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-2 sm:gap-2.5 min-w-0">
                      {onToggleWorkLogStatus && (
                        <button
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => onToggleWorkLogStatus(log.id)}
                          className="flex h-10 w-10 -ml-2 -mt-2 sm:m-0 sm:mt-0.5 sm:h-5 sm:w-5 shrink-0 items-center justify-center rounded-md sm:rounded transition-colors disabled:opacity-50"
                          aria-label={`Toggle status for ${log.title}`}
                        >
                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded border transition-colors ${
                              log.status === 'done'
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-300 bg-white text-transparent hover:border-blue-600'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm font-medium text-slate-900 break-words">
                            {log.title}
                          </span>
                          {taskCategory && (
                            <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                              <span
                                className="h-2 w-2 rounded-xs shrink-0"
                                style={{ backgroundColor: taskCategory.color }}
                                aria-hidden="true"
                              />
                              <span>{taskCategory.name}</span>
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
                          <span>{formatFullDate(log.date)}</span>
                          {timeRange && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{timeRange}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{log.status === 'done' ? 'Completed' : 'In Progress'}</span>
                          {linkedTask && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-blue-700 font-medium truncate max-w-[220px]">
                                Task: {linkedTask.title}
                              </span>
                            </>
                          )}
                        </div>
                        {log.notes && (
                          <div className="mt-0.5 text-xs text-slate-500 break-words">
                            {log.notes}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 pl-8 sm:pl-0 shrink-0">
                      {!isReadOnly &&
                        onUpdateWorkLogCategory &&
                        activeProjectTaskCategories.length > 0 && (
                          <select
                            value={resolvedCategoryId ?? ''}
                            onChange={(e) =>
                              onUpdateWorkLogCategory(
                                log,
                                e.target.value ? e.target.value : undefined
                              )
                            }
                            aria-label={`Task category for ${log.title}`}
                            className="flex-1 min-w-[130px] min-h-[40px] sm:min-h-0 sm:flex-initial sm:max-w-[160px] rounded-md border border-slate-200 bg-white px-2.5 sm:px-2 py-1.5 sm:py-1 text-[11px] font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                          >
                            <option value="">Uncategorized</option>
                            {activeProjectTaskCategories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        )}
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-xs font-semibold text-slate-800">
                            {formatDuration(log.durationMinutes)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatMandays(logMandays)} md
                          </div>
                        </div>
                        {!isReadOnly && (
                          <div className="flex items-center gap-1">
                            {onDuplicateWorkLog && (
                              <button
                                type="button"
                                onClick={() => onDuplicateWorkLog(log)}
                                className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                                aria-label={`Duplicate work log ${log.title}`}
                                title="Duplicate entry"
                              >
                                <Copy className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                              </button>
                            )}
                            {onEditWorkLog && (
                              <button
                                type="button"
                                onClick={() => onEditWorkLog(log)}
                                className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                aria-label={`Edit work log ${log.title}`}
                                title="Edit entry"
                              >
                                <Edit2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                              </button>
                            )}
                            {onDeleteWorkLog && (
                              <button
                                type="button"
                                onClick={() => onDeleteWorkLog(log.id)}
                                className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                                aria-label={`Delete work log ${log.title}`}
                                title="Delete entry"
                              >
                                <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              };

              const selectedMobileLogCategoryStats =
                workLogCategoryFilter === 'all'
                  ? null
                  : workLogCategoryFilter === 'uncategorized'
                    ? workLogCategoryBreakdown.uncategorized
                    : workLogCategoryBreakdown.categoriesList.find(
                        (c) => c.id === workLogCategoryFilter
                      ) ?? null;

              const mandaysEnabled = Boolean(activeProject.mandaysAsBudgetEnabled);
              const savedMandayUnitCost =
                activeMandaysBudgetUsage?.unitCost ??
                Math.max(0, Math.round(defaultMandayCost || 850000));
              const effectiveMandayUnitCost =
                mandaysUnitCostDraft === ''
                  ? savedMandayUnitCost
                  : Math.max(0, Math.round(Number(mandaysUnitCostDraft) || 0));
              const selectedMandayAllocId =
                activeProject.mandaysBudgetAllocationId &&
                activeProjectBudgetAllocations.some(
                  (a) => a.id === activeProject.mandaysBudgetAllocationId
                )
                  ? activeProject.mandaysBudgetAllocationId
                  : '';
              const selectedMandayAllocObj = selectedMandayAllocId
                ? activeProjectBudgetAllocations.find((a) => a.id === selectedMandayAllocId) ??
                  null
                : null;
              const projectedMandaysBudgetCost = Math.round(
                activeLoggedMandays * effectiveMandayUnitCost
              );
              const mandayCostDirty =
                mandaysEnabled && effectiveMandayUnitCost !== savedMandayUnitCost;

              const handleToggleMandaysBudget = () => {
                if (isReadOnly || !onUpdateProjectMandayBudget) return;
                const nextEnabled = !mandaysEnabled;
                const nextCost =
                  effectiveMandayUnitCost > 0
                    ? effectiveMandayUnitCost
                    : Math.max(0, Math.round(defaultMandayCost || 850000));
                if (mandaysUnitCostDraft === '' || mandaysUnitCostDraft === 0) {
                  setMandaysUnitCostDraft(nextCost);
                }
                onUpdateProjectMandayBudget(activeProject.id, {
                  mandaysAsBudgetEnabled: nextEnabled,
                  mandaysBudgetAllocationId: selectedMandayAllocId || undefined,
                  mandaysUnitCost: nextCost,
                });
              };

              const handleSelectMandaysAllocation = (nextAllocId: string) => {
                if (isReadOnly || !onUpdateProjectMandayBudget) return;
                onUpdateProjectMandayBudget(activeProject.id, {
                  mandaysAsBudgetEnabled: mandaysEnabled,
                  mandaysBudgetAllocationId: nextAllocId || undefined,
                  mandaysUnitCost: effectiveMandayUnitCost,
                });
              };

              const handleCommitMandaysUnitCost = () => {
                if (isReadOnly || !onUpdateProjectMandayBudget) return;
                const nextCost =
                  mandaysUnitCostDraft === ''
                    ? Math.max(0, Math.round(defaultMandayCost || 850000))
                    : Math.max(0, Math.round(Number(mandaysUnitCostDraft) || 0));
                setMandaysUnitCostDraft(nextCost);
                if (nextCost !== savedMandayUnitCost) {
                  onUpdateProjectMandayBudget(activeProject.id, {
                    mandaysAsBudgetEnabled: mandaysEnabled,
                    mandaysBudgetAllocationId: selectedMandayAllocId || undefined,
                    mandaysUnitCost: nextCost,
                  });
                }
              };

              const renderMandaysBudgetControl = (isMobile: boolean) => (
                <div
                  className={
                    isMobile
                      ? 'rounded-lg border border-slate-200 bg-white px-3.5 py-3 space-y-3'
                      : 'rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3'
                  }
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900">
                        Count Mandays as Budget Usage
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {mandaysEnabled ? (
                          <span className="font-mono tabular-nums text-slate-700">
                            {formatMandays(activeLoggedMandays)} md ×{' '}
                            {formatCurrency(effectiveMandayUnitCost)} ={' '}
                            <strong className="text-slate-900">
                              {formatCurrency(projectedMandaysBudgetCost)}
                            </strong>{' '}
                            → {selectedMandayAllocObj ? selectedMandayAllocObj.name : 'Unallocation'}
                          </span>
                        ) : (
                          `Charge logged mandays to a budget allocation (default ${formatCurrency(
                            defaultMandayCost
                          )}/md)`
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={mandaysEnabled}
                      aria-label="Enable mandays as budget usage"
                      disabled={isReadOnly || !onUpdateProjectMandayBudget}
                      onClick={handleToggleMandaysBudget}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-not-allowed disabled:opacity-50 ${
                        mandaysEnabled ? 'bg-blue-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                          mandaysEnabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {mandaysEnabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-slate-200">
                      <label className="block text-xs text-slate-700">
                        <span className="flex items-center justify-between gap-2 font-medium">
                          <span>Budget Allocation</span>
                          {!isReadOnly &&
                            onAddProjectBudgetAllocation &&
                            activeProjectBudgetAllocations.length === 0 && (
                              <button
                                type="button"
                                onClick={openNewBudgetAllocationModal}
                                className="text-[11px] font-semibold text-blue-600 hover:text-blue-800"
                              >
                                + Add Allocation
                              </button>
                            )}
                        </span>
                        <select
                          value={selectedMandayAllocId}
                          disabled={isReadOnly || !onUpdateProjectMandayBudget}
                          onChange={(e) => handleSelectMandaysAllocation(e.target.value)}
                          aria-label="Budget allocation for mandays usage"
                          className="mt-1.5 w-full min-h-[40px] sm:min-h-[38px] rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm sm:text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none disabled:opacity-60"
                        >
                          <option value="">Unallocation</option>
                          {activeProjectBudgetAllocations.map((alloc) => (
                            <option key={alloc.id} value={alloc.id}>
                              {alloc.name} ({formatCurrency(alloc.allocatedAmount)})
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="block text-xs text-slate-700">
                        <div className="flex items-center justify-between gap-2 font-medium">
                          <label htmlFor={`manday-cost-${isMobile ? 'm' : 'd'}`}>
                            Cost per 1 Manday
                          </label>
                          {!isReadOnly && mandayCostDirty && (
                            <button
                              type="button"
                              onClick={handleCommitMandaysUnitCost}
                              className="text-[11px] font-semibold text-blue-600 hover:text-blue-800"
                            >
                              Save Rate
                            </button>
                          )}
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="flex-1">
                            <FormattedNumberInput
                              id={`manday-cost-${isMobile ? 'm' : 'd'}`}
                              min={0}
                              value={mandaysUnitCostDraft}
                              disabled={isReadOnly || !onUpdateProjectMandayBudget}
                              onChange={setMandaysUnitCostDraft}
                              onBlur={handleCommitMandaysUnitCost}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleCommitMandaysUnitCost();
                                }
                              }}
                              placeholder="850.000"
                              aria-label="Cost per 1 manday"
                            />
                          </div>
                          {!isReadOnly && mandayCostDirty && (
                            <button
                              type="button"
                              onClick={handleCommitMandaysUnitCost}
                              className="shrink-0 min-h-[40px] sm:min-h-[38px] rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                            >
                              Apply
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );

              return (
                <div className="space-y-4 sm:space-y-6">
                  {/* Mobile Work Log View (compact, no duplicate mandays totals, selector-driven) */}
                  <div className="md:hidden space-y-4">
                    <div className="flex flex-col gap-3">
                      <div>
                        <h1 className="font-display text-lg font-bold text-slate-900">
                          Project Work Logs ({projectLogs.length})
                        </h1>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Work entries and mandays breakdown for {activeProject.name}.
                        </p>
                      </div>
                      {!isReadOnly && onOpenNewWorkLog && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenNewWorkLog(
                              activeProject.id,
                              selectedWorkLogCat ? selectedWorkLogCat.id : undefined
                            )
                          }
                          className="inline-flex w-full min-h-[42px] items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Log Work</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 divide-x divide-slate-200 rounded-lg border border-slate-200 bg-white overflow-hidden">
                      <div className="px-3.5 py-2.5">
                        <div className="text-[11px] font-medium text-slate-500">Total Logged</div>
                        <div className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
                          {formatDuration(activeLoggedMinutes)}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {activeLoggedHours}h total
                        </div>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <div className="text-[11px] font-medium text-slate-500">
                          Mandays ({safeHoursPerManday}h/md)
                        </div>
                        <div className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
                          {formatMandays(activeLoggedMandays)}
                          {activeAllocatedMandays > 0
                            ? ` / ${formatMandays(activeAllocatedMandays)} md`
                            : ' md'}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {activeAllocatedMandays > 0
                            ? `${activeMandayRawPct}% used`
                            : `${projectLogs.filter((l) => l.status === 'done').length} done · ${projectLogs.filter((l) => l.status === 'doing').length} doing`}
                        </div>
                      </div>
                    </div>

                    {renderMandaysBudgetControl(true)}

                    <div className="grid grid-cols-3 gap-1 rounded-md bg-slate-200/70 p-0.5">
                      <button
                        type="button"
                        onClick={() => setMobileWorkLogLookup('entries')}
                        className={`min-h-[36px] rounded px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                          mobileWorkLogLookup === 'entries'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Entries ({filteredProjectLogs.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobileWorkLogLookup('by_category')}
                        className={`min-h-[36px] rounded px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                          mobileWorkLogLookup === 'by_category'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        By Category
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobileWorkLogLookup('by_task')}
                        className={`min-h-[36px] rounded px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                          mobileWorkLogLookup === 'by_task'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        By Task
                      </button>
                    </div>

                    {mobileWorkLogLookup === 'entries' && (
                      <div className="space-y-3">
                        {(activeProjectTaskCategories.length > 0 || projectLogs.length > 0) && (
                          <select
                            value={workLogCategoryFilter}
                            onChange={(e) => setWorkLogCategoryFilter(e.target.value)}
                            aria-label="Filter work logs by task category"
                            className="w-full min-h-[40px] rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                          >
                            <option value="all">All Categories ({projectLogs.length})</option>
                            {workLogCategoryBreakdown.categoriesList.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name} ({cat.count})
                              </option>
                            ))}
                            {uncatLogCount > 0 && (
                              <option value="uncategorized">
                                Uncategorized ({uncatLogCount})
                              </option>
                            )}
                          </select>
                        )}

                        {selectedMobileLogCategoryStats && (
                          <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs">
                            <span className="font-semibold text-slate-800 truncate">
                              {selectedMobileLogCategoryStats.name} (
                              {selectedMobileLogCategoryStats.count})
                            </span>
                            <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                              {formatDuration(selectedMobileLogCategoryStats.minutes)} ·{' '}
                              {formatMandays(selectedMobileLogCategoryStats.mandays)} md
                            </span>
                          </div>
                        )}

                        <div className="rounded-lg border border-slate-200 bg-white">
                          {projectLogs.length === 0 ? (
                            <div className="px-4 py-8 text-center">
                              <p className="text-sm font-medium text-slate-900">
                                No daily work logs linked to this project yet
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                Log daily work entries to track hours and mandays usage.
                              </p>
                            </div>
                          ) : filteredProjectLogs.length === 0 ? (
                            <div className="px-4 py-8 text-center">
                              <p className="text-sm font-medium text-slate-900">
                                No work logs in this category yet
                              </p>
                              <button
                                type="button"
                                onClick={() => setWorkLogCategoryFilter('all')}
                                className="mt-3 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                Show All Categories
                              </button>
                            </div>
                          ) : (
                            <div className="divide-y divide-slate-200 px-3.5">
                              {filteredProjectLogs.map(renderWorkLogRow)}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {mobileWorkLogLookup === 'by_category' && (
                      <div className="rounded-lg border border-slate-200 bg-white">
                        {workLogCategoryBreakdown.categoriesList.length === 0 &&
                        workLogCategoryBreakdown.uncategorized.count === 0 ? (
                          <div className="px-4 py-8 text-center text-xs text-slate-500">
                            No task categories or work logs recorded yet.
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-200 px-3.5">
                            {workLogCategoryBreakdown.categoriesList.map((row) => (
                              <button
                                key={row.id}
                                type="button"
                                onClick={() => {
                                  setWorkLogCategoryFilter(row.id);
                                  setMobileWorkLogLookup('entries');
                                }}
                                className="w-full py-3 text-left"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-2 min-w-0">
                                    <span
                                      className="h-2.5 w-2.5 rounded-xs shrink-0"
                                      style={{ backgroundColor: row.color }}
                                      aria-hidden="true"
                                    />
                                    <span className="text-xs font-semibold text-slate-900 truncate">
                                      {row.name}
                                    </span>
                                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                      ({row.count})
                                    </span>
                                  </span>
                                  <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums shrink-0">
                                    {formatMandays(row.mandays)} md
                                    <span className="ml-1 text-[11px] font-normal text-slate-500">
                                      ({formatDuration(row.minutes)})
                                    </span>
                                  </span>
                                </div>
                                <div className="mt-1.5 flex items-center gap-2">
                                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                                    <div
                                      className="h-full rounded-full"
                                      style={{
                                        width: `${row.minutes > 0 ? Math.max(4, row.sharePct) : 0}%`,
                                        backgroundColor: row.color,
                                      }}
                                    />
                                  </div>
                                  <span className="w-9 text-right font-mono text-[11px] text-slate-500 tabular-nums">
                                    {row.sharePct}%
                                  </span>
                                </div>
                              </button>
                            ))}

                            {workLogCategoryBreakdown.uncategorized.count > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setWorkLogCategoryFilter('uncategorized');
                                  setMobileWorkLogLookup('entries');
                                }}
                                className="w-full py-3 text-left"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-2 min-w-0">
                                    <span
                                      className="h-2.5 w-2.5 rounded-xs bg-slate-400 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span className="text-xs font-semibold text-slate-700 truncate">
                                      Uncategorized
                                    </span>
                                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                      ({workLogCategoryBreakdown.uncategorized.count})
                                    </span>
                                  </span>
                                  <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums shrink-0">
                                    {formatMandays(workLogCategoryBreakdown.uncategorized.mandays)} md
                                    <span className="ml-1 text-[11px] font-normal text-slate-500">
                                      ({formatDuration(workLogCategoryBreakdown.uncategorized.minutes)})
                                    </span>
                                  </span>
                                </div>
                                <div className="mt-1.5 flex items-center gap-2">
                                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                                    <div
                                      className="h-full rounded-full bg-slate-400"
                                      style={{
                                        width: `${
                                          workLogCategoryBreakdown.uncategorized.minutes > 0
                                            ? Math.max(
                                                4,
                                                workLogCategoryBreakdown.uncategorized.sharePct
                                              )
                                            : 0
                                        }%`,
                                      }}
                                    />
                                  </div>
                                  <span className="w-9 text-right font-mono text-[11px] text-slate-500 tabular-nums">
                                    {workLogCategoryBreakdown.uncategorized.sharePct}%
                                  </span>
                                </div>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {mobileWorkLogLookup === 'by_task' && (
                      <div className="space-y-2.5">
                        {workLogTaskBreakdown.unloggedTasks.length > 0 && (
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-500">
                              Effort per task ({safeHoursPerManday}h = 1 md)
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setShowUnloggedTasksInMandays((prev) => !prev)
                              }
                              className="font-medium text-blue-600"
                            >
                              {showUnloggedTasksInMandays
                                ? 'Hide 0h tasks'
                                : `+${workLogTaskBreakdown.unloggedTasks.length} unlogged`}
                            </button>
                          </div>
                        )}

                        <div className="rounded-lg border border-slate-200 bg-white">
                          {workLogTaskBreakdown.loggedTasks.length === 0 &&
                          workLogTaskBreakdown.unlinked.count === 0 &&
                          (!showUnloggedTasksInMandays ||
                            workLogTaskBreakdown.unloggedTasks.length === 0) ? (
                            <div className="px-4 py-8 text-center text-xs text-slate-500">
                              Log work against project tasks to see task-level mandays usage.
                            </div>
                          ) : (
                            <div className="divide-y divide-slate-200 px-3.5">
                              {workLogTaskBreakdown.loggedTasks.map((row) => (
                                <div
                                  key={row.task.id}
                                  className="py-2.5 flex items-center justify-between gap-3"
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-medium text-slate-900 truncate">
                                      {row.task.title}
                                    </div>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                                      {row.category ? (
                                        <span className="inline-flex items-center gap-1">
                                          <span
                                            className="h-2 w-2 rounded-xs shrink-0"
                                            style={{ backgroundColor: row.category.color }}
                                            aria-hidden="true"
                                          />
                                          <span>{row.category.name}</span>
                                        </span>
                                      ) : (
                                        <span>Uncategorized</span>
                                      )}
                                      <span aria-hidden="true">·</span>
                                      <span>
                                        {row.count} log{row.count === 1 ? '' : 's'}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="text-right font-mono tabular-nums shrink-0">
                                    <div className="text-xs font-semibold text-slate-900">
                                      {formatMandays(row.mandays)} md
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {formatDuration(row.minutes)} ({row.sharePct}%)
                                    </div>
                                  </div>
                                </div>
                              ))}

                              {workLogTaskBreakdown.unlinked.count > 0 && (
                                <div className="py-2.5 flex items-center justify-between gap-3">
                                  <div className="min-w-0">
                                    <div className="text-xs font-medium text-slate-700 truncate">
                                      Custom / Unlinked Entries
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-slate-500">
                                      {workLogTaskBreakdown.unlinked.count} log
                                      {workLogTaskBreakdown.unlinked.count === 1 ? '' : 's'} without
                                      linked task
                                    </div>
                                  </div>
                                  <div className="text-right font-mono tabular-nums shrink-0">
                                    <div className="text-xs font-semibold text-slate-900">
                                      {formatMandays(workLogTaskBreakdown.unlinked.mandays)} md
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {formatDuration(workLogTaskBreakdown.unlinked.minutes)} (
                                      {workLogTaskBreakdown.unlinked.sharePct}%)
                                    </div>
                                  </div>
                                </div>
                              )}

                              {showUnloggedTasksInMandays &&
                                workLogTaskBreakdown.unloggedTasks.map((t) => {
                                  const cat = t.taskCategoryId
                                    ? activeProjectTaskCategoryMap.get(t.taskCategoryId)
                                    : undefined;
                                  return (
                                    <div
                                      key={t.id}
                                      className="py-2.5 flex items-center justify-between gap-3 opacity-65"
                                    >
                                      <div className="min-w-0">
                                        <div className="text-xs font-medium text-slate-700 truncate">
                                          {t.title}
                                        </div>
                                        <div className="mt-0.5 text-[11px] text-slate-400">
                                          {cat ? cat.name : 'Uncategorized'} · No logs yet
                                        </div>
                                      </div>
                                      <div className="text-right font-mono text-xs text-slate-400 tabular-nums shrink-0">
                                        0 md
                                      </div>
                                    </div>
                                  );
                                })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Desktop Work Log Layout */}
                  <div className="hidden md:block space-y-6">
                  {/* Top Summary & Actions */}
                  <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h1 className="font-display text-lg font-bold text-slate-900">
                          Project Work Logs ({projectLogs.length})
                        </h1>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Recorded daily entries and mandays usage by task, category, and total for{' '}
                          {activeProject.name}.
                        </p>
                      </div>
                      {!isReadOnly && onOpenNewWorkLog && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenNewWorkLog(
                              activeProject.id,
                              selectedWorkLogCat ? selectedWorkLogCat.id : undefined
                            )
                          }
                          className="inline-flex w-full sm:w-auto min-h-[42px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Log Work</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                        <div className="text-[11px] font-medium text-slate-500">Total Logged</div>
                        <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                          {formatDuration(activeLoggedMinutes)}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                          {activeLoggedHours}h total
                        </div>
                      </div>
                      <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                        <div className="text-[11px] font-medium text-slate-500">
                          Total Mandays ({safeHoursPerManday}h/md)
                        </div>
                        <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                          {formatMandays(activeLoggedMandays)}
                          {activeAllocatedMandays > 0
                            ? ` / ${formatMandays(activeAllocatedMandays)} md`
                            : ' md'}
                        </div>
                        {activeAllocatedMandays > 0 && (
                          <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                            {activeMandayRawPct}% of allocated mandays
                          </div>
                        )}
                      </div>
                      <div className="col-span-2 sm:col-span-1 rounded-md border border-slate-200 bg-slate-50 p-3">
                        <div className="text-[11px] font-medium text-slate-500">Entries Status</div>
                        <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                          {projectLogs.filter((l) => l.status === 'done').length} done ·{' '}
                          {projectLogs.filter((l) => l.status === 'doing').length} doing
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {activeProjectTaskCategories.length} task categor
                          {activeProjectTaskCategories.length === 1 ? 'y' : 'ies'}
                        </div>
                      </div>
                    </div>

                    {renderMandaysBudgetControl(false)}
                  </section>

                  {/* Mandays Breakdown: By Category & By Task */}
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    {/* Mandays Usage by Task Category */}
                    <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 flex flex-col">
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                        <div>
                          <h2 className="font-display text-sm font-semibold text-slate-900">
                            Mandays by Task Category
                          </h2>
                          <p className="text-[11px] text-slate-500">
                            Click a category to filter entries below
                          </p>
                        </div>
                        <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                          {formatMandays(activeLoggedMandays)} md
                        </span>
                      </div>

                      <div className="mt-3 flex-1 space-y-2">
                        {workLogCategoryBreakdown.categoriesList.length === 0 &&
                        workLogCategoryBreakdown.uncategorized.count === 0 ? (
                          <p className="py-4 text-xs text-slate-500 text-center">
                            No task categories or work logs recorded yet.
                          </p>
                        ) : (
                          <>
                            {workLogCategoryBreakdown.categoriesList.map((row) => {
                              const isSelected = workLogCategoryFilter === row.id;
                              return (
                                <button
                                  key={row.id}
                                  type="button"
                                  onClick={() =>
                                    setWorkLogCategoryFilter((prev) =>
                                      prev === row.id ? 'all' : row.id
                                    )
                                  }
                                  className={`w-full rounded-md border p-2.5 text-left transition-colors ${
                                    isSelected
                                      ? 'border-blue-500 bg-blue-50/60'
                                      : 'border-slate-200 bg-white hover:bg-slate-50'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-2 min-w-0">
                                      <span
                                        className="h-2.5 w-2.5 rounded-xs shrink-0"
                                        style={{ backgroundColor: row.color }}
                                        aria-hidden="true"
                                      />
                                      <span className="text-xs font-semibold text-slate-900 truncate">
                                        {row.name}
                                      </span>
                                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                        ({row.count})
                                      </span>
                                    </span>
                                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums shrink-0">
                                      {formatMandays(row.mandays)} md
                                      <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                                        ({formatDuration(row.minutes)})
                                      </span>
                                    </span>
                                  </div>
                                  <div className="mt-1.5 flex items-center gap-2">
                                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                                      <div
                                        className="h-full rounded-full transition-all"
                                        style={{
                                          width: `${row.minutes > 0 ? Math.max(4, row.sharePct) : 0}%`,
                                          backgroundColor: row.color,
                                        }}
                                      />
                                    </div>
                                    <span className="w-9 text-right font-mono text-[11px] text-slate-500 tabular-nums">
                                      {row.sharePct}%
                                    </span>
                                  </div>
                                </button>
                              );
                            })}

                            {workLogCategoryBreakdown.uncategorized.count > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setWorkLogCategoryFilter((prev) =>
                                    prev === 'uncategorized' ? 'all' : 'uncategorized'
                                  )
                                }
                                className={`w-full rounded-md border p-2.5 text-left transition-colors ${
                                  workLogCategoryFilter === 'uncategorized'
                                    ? 'border-blue-500 bg-blue-50/60'
                                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-2 min-w-0">
                                    <span
                                      className="h-2.5 w-2.5 rounded-xs bg-slate-400 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span className="text-xs font-semibold text-slate-700 truncate">
                                      Uncategorized
                                    </span>
                                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                      ({workLogCategoryBreakdown.uncategorized.count})
                                    </span>
                                  </span>
                                  <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums shrink-0">
                                    {formatMandays(
                                      workLogCategoryBreakdown.uncategorized.mandays
                                    )}{' '}
                                    md
                                    <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                                      (
                                      {formatDuration(
                                        workLogCategoryBreakdown.uncategorized.minutes
                                      )}
                                      )
                                    </span>
                                  </span>
                                </div>
                                <div className="mt-1.5 flex items-center gap-2">
                                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200/70">
                                    <div
                                      className="h-full rounded-full bg-slate-400 transition-all"
                                      style={{
                                        width: `${
                                          workLogCategoryBreakdown.uncategorized.minutes > 0
                                            ? Math.max(
                                                4,
                                                workLogCategoryBreakdown.uncategorized.sharePct
                                              )
                                            : 0
                                        }%`,
                                      }}
                                    />
                                  </div>
                                  <span className="w-9 text-right font-mono text-[11px] text-slate-500 tabular-nums">
                                    {workLogCategoryBreakdown.uncategorized.sharePct}%
                                  </span>
                                </div>
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-900">
                        <span>Total ({projectLogs.length} entries)</span>
                        <span className="font-mono tabular-nums">
                          {formatMandays(activeLoggedMandays)} md ·{' '}
                          {formatDuration(activeLoggedMinutes)}
                        </span>
                      </div>
                    </section>

                    {/* Mandays Usage by Task */}
                    <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 flex flex-col">
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                        <div>
                          <h2 className="font-display text-sm font-semibold text-slate-900">
                            Mandays by Task
                          </h2>
                          <p className="text-[11px] text-slate-500">
                            Effort consumed per project task ({safeHoursPerManday}h = 1 md)
                          </p>
                        </div>
                        {workLogTaskBreakdown.unloggedTasks.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setShowUnloggedTasksInMandays((prev) => !prev)
                            }
                            className="text-[11px] font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
                          >
                            {showUnloggedTasksInMandays
                              ? 'Hide 0h tasks'
                              : `+${workLogTaskBreakdown.unloggedTasks.length} unlogged`}
                          </button>
                        )}
                      </div>

                      <div className="mt-3 flex-1">
                        {workLogTaskBreakdown.loggedTasks.length === 0 &&
                        workLogTaskBreakdown.unlinked.count === 0 &&
                        (!showUnloggedTasksInMandays ||
                          workLogTaskBreakdown.unloggedTasks.length === 0) ? (
                          <p className="py-4 text-xs text-slate-500 text-center">
                            Log work against project tasks to see task-level mandays usage.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto pr-0.5">
                            {workLogTaskBreakdown.loggedTasks.map((row) => (
                              <div
                                key={row.task.id}
                                className="py-2 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-slate-900 truncate">
                                    {row.task.title}
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                                    {row.category ? (
                                      <span className="inline-flex items-center gap-1">
                                        <span
                                          className="h-2 w-2 rounded-xs shrink-0"
                                          style={{ backgroundColor: row.category.color }}
                                          aria-hidden="true"
                                        />
                                        <span>{row.category.name}</span>
                                      </span>
                                    ) : (
                                      <span>Uncategorized</span>
                                    )}
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {row.count} log{row.count === 1 ? '' : 's'}
                                    </span>
                                  </div>
                                </div>
                                <div className="text-right font-mono tabular-nums shrink-0">
                                  <div className="text-xs font-semibold text-slate-900">
                                    {formatMandays(row.mandays)} md
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {formatDuration(row.minutes)} ({row.sharePct}%)
                                  </div>
                                </div>
                              </div>
                            ))}

                            {workLogTaskBreakdown.unlinked.count > 0 && (
                              <div className="py-2 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-slate-700 truncate">
                                    Custom / Unlinked Entries
                                  </div>
                                  <div className="mt-0.5 text-[11px] text-slate-500">
                                    {workLogTaskBreakdown.unlinked.count} log
                                    {workLogTaskBreakdown.unlinked.count === 1 ? '' : 's'} without
                                    linked task
                                  </div>
                                </div>
                                <div className="text-right font-mono tabular-nums shrink-0">
                                  <div className="text-xs font-semibold text-slate-900">
                                    {formatMandays(workLogTaskBreakdown.unlinked.mandays)} md
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {formatDuration(workLogTaskBreakdown.unlinked.minutes)} (
                                    {workLogTaskBreakdown.unlinked.sharePct}%)
                                  </div>
                                </div>
                              </div>
                            )}

                            {showUnloggedTasksInMandays &&
                              workLogTaskBreakdown.unloggedTasks.map((t) => {
                                const cat = t.taskCategoryId
                                  ? activeProjectTaskCategoryMap.get(t.taskCategoryId)
                                  : undefined;
                                return (
                                  <div
                                    key={t.id}
                                    className="py-2 flex items-center justify-between gap-3 opacity-65"
                                  >
                                    <div className="min-w-0">
                                      <div className="text-xs font-medium text-slate-700 truncate">
                                        {t.title}
                                      </div>
                                      <div className="mt-0.5 text-[11px] text-slate-400">
                                        {cat ? cat.name : 'Uncategorized'} · No logs yet
                                      </div>
                                    </div>
                                    <div className="text-right font-mono text-xs text-slate-400 tabular-nums shrink-0">
                                      0 md
                                    </div>
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-900">
                        <span>Total Mandays Used</span>
                        <span className="font-mono tabular-nums">
                          {formatMandays(activeLoggedMandays)} md ·{' '}
                          {formatDuration(activeLoggedMinutes)}
                        </span>
                      </div>
                    </section>
                  </div>

                  {/* Work Log Entries Grouped/Filtered by Category */}
                  <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
                    {(activeProjectTaskCategories.length > 0 || projectLogs.length > 0) && (
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-nowrap overflow-x-auto sm:flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1 max-w-full">
                          <button
                            type="button"
                            onClick={() => setWorkLogCategoryFilter('all')}
                            className={`inline-flex min-h-[34px] sm:min-h-0 shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                              workLogCategoryFilter === 'all'
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <span>All Categories</span>
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                              ({projectLogs.length})
                            </span>
                          </button>
                          {workLogCategoryBreakdown.categoriesList.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setWorkLogCategoryFilter(cat.id)}
                              className={`inline-flex min-h-[34px] sm:min-h-0 shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                workLogCategoryFilter === cat.id
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              <span
                                className="h-2 w-2 rounded-xs shrink-0"
                                style={{ backgroundColor: cat.color }}
                                aria-hidden="true"
                              />
                              <span>{cat.name}</span>
                              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                ({cat.count})
                              </span>
                            </button>
                          ))}
                          {uncatLogCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setWorkLogCategoryFilter('uncategorized')}
                              className={`inline-flex min-h-[34px] sm:min-h-0 shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                workLogCategoryFilter === 'uncategorized'
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              <span>Uncategorized</span>
                              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                ({uncatLogCount})
                              </span>
                            </button>
                          )}
                        </div>

                        {workLogCategoryFilter === 'all' &&
                          activeProjectTaskCategories.length > 0 && (
                            <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 rounded-md bg-slate-100 p-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setWorkLogViewMode('grouped')}
                                className={`min-h-[34px] sm:min-h-0 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                  workLogViewMode === 'grouped'
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Grouped
                              </button>
                              <button
                                type="button"
                                onClick={() => setWorkLogViewMode('list')}
                                className={`min-h-[34px] sm:min-h-0 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                  workLogViewMode === 'list'
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Chronological
                              </button>
                            </div>
                          )}
                      </div>
                    )}

                    {projectLogs.length === 0 ? (
                      <div className="py-8 text-center">
                        <p className="text-sm font-medium text-slate-900">
                          No daily work logs linked to this project yet
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Log daily work entries for this project to track hours and mandays usage.
                        </p>
                        {!isReadOnly && onOpenNewWorkLog && (
                          <button
                            type="button"
                            onClick={() => onOpenNewWorkLog(activeProject.id)}
                            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Log First Work Entry</span>
                          </button>
                        )}
                      </div>
                    ) : filteredProjectLogs.length === 0 ? (
                      <div className="py-8 text-center">
                        <p className="text-sm font-medium text-slate-900">
                          No work logs in this category yet
                        </p>
                        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => setWorkLogCategoryFilter('all')}
                            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Show All Categories
                          </button>
                          {!isReadOnly && onOpenNewWorkLog && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenNewWorkLog(
                                  activeProject.id,
                                  selectedWorkLogCat ? selectedWorkLogCat.id : undefined
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Log Work Here</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ) : useGroupedLogs ? (
                      <div className="space-y-4">
                        {workLogCategoryBreakdown.categoriesList
                          .filter((cat) => cat.count > 0)
                          .map((cat) => {
                            const catItems = filteredProjectLogs.filter(
                              (item) => item.resolvedCategoryId === cat.id
                            );
                            return (
                              <div
                                key={cat.id}
                                className="rounded-lg border border-slate-200 overflow-hidden"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3.5 py-2.5 border-b border-slate-200">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className="h-2.5 w-2.5 rounded-xs shrink-0"
                                      style={{ backgroundColor: cat.color }}
                                      aria-hidden="true"
                                    />
                                    <span className="text-xs font-bold text-slate-900 truncate">
                                      {cat.name}
                                    </span>
                                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                      ({cat.count} {cat.count === 1 ? 'entry' : 'entries'})
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-3 shrink-0">
                                    <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums">
                                      {formatDuration(cat.minutes)} · {formatMandays(cat.mandays)}{' '}
                                      md
                                    </span>
                                    {!isReadOnly && onOpenNewWorkLog && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenNewWorkLog(activeProject.id, cat.id)
                                        }
                                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                      >
                                        <Plus className="h-3 w-3" />
                                        <span>Log</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <div className="divide-y divide-slate-200 px-3.5 sm:px-4">
                                  {catItems.map(renderWorkLogRow)}
                                </div>
                              </div>
                            );
                          })}

                        {uncatTaskLogs.length > 0 && (
                          <div className="rounded-lg border border-slate-200 overflow-hidden">
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3.5 py-2.5 border-b border-slate-200">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="h-2.5 w-2.5 rounded-xs bg-slate-400 shrink-0"
                                  aria-hidden="true"
                                />
                                <span className="text-xs font-bold text-slate-700 truncate">
                                  Uncategorized
                                </span>
                                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                  ({uncatTaskLogs.length}{' '}
                                  {uncatTaskLogs.length === 1 ? 'entry' : 'entries'})
                                </span>
                              </div>
                              <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums">
                                {formatDuration(workLogCategoryBreakdown.uncategorized.minutes)} ·{' '}
                                {formatMandays(workLogCategoryBreakdown.uncategorized.mandays)} md
                              </span>
                            </div>
                            <div className="divide-y divide-slate-200 px-3.5 sm:px-4">
                              {uncatTaskLogs.map(renderWorkLogRow)}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200">
                        {filteredProjectLogs.map(renderWorkLogRow)}
                      </div>
                    )}
                  </section>
                  </div>
                </div>
              );
            })()}
          </div>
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

      {/* Fullscreen-on-Mobile Project Task Category Modal */}
      {taskCatModalOpen && activeProject && (
        <div
          className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label={editingTaskCat ? 'Edit Task Category' : 'New Task Category'}
        >
          <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-md sm:rounded-xl sm:border sm:border-slate-200 sm:shadow-xl">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {editingTaskCat ? 'Edit Task Category' : 'New Task Category'}
                </h2>
                <p className="text-xs text-slate-500">
                  {activeProject.code} · {activeProject.name}
                </p>
              </div>
              <button
                type="button"
                onClick={closeTaskCategoryModal}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>
            </div>

            <form
              onSubmit={handleTaskCategorySubmit}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4"
            >
              {taskCatError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {taskCatError}
                </div>
              )}

              <label className="block text-xs font-medium text-slate-700">
                Category Name
                <input
                  type="text"
                  maxLength={60}
                  value={taskCatName}
                  onChange={(e) => setTaskCatName(e.target.value)}
                  placeholder="e.g. Documentation, Implementation, Testing"
                  required
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <div>
                <span className="block text-xs font-medium text-slate-700">
                  Category Color
                </span>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {TASK_CATEGORY_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setTaskCatColor(swatch)}
                      className={`h-8 w-8 rounded-md border-2 transition-transform ${
                        taskCatColor.toLowerCase() === swatch
                          ? 'border-slate-900 scale-105'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: swatch }}
                      aria-label={`Select color ${swatch}`}
                    />
                  ))}
                  <input
                    type="color"
                    value={taskCatColor}
                    onChange={(e) => setTaskCatColor(e.target.value)}
                    aria-label="Custom task category color"
                    className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={closeTaskCategoryModal}
                  className="min-h-[42px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] sm:min-h-0 rounded-md bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  {editingTaskCat ? 'Save Category' : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fullscreen-on-Mobile Project Budget Allocation Category Modal */}
      {budgetAllocModalOpen && activeProject && (() => {
        const otherAllocatedSum = activeProjectBudgetAllocations
          .filter((b) => b.id !== editingBudgetAlloc?.id)
          .reduce((sum, b) => sum + Math.max(0, Number(b.allocatedAmount) || 0), 0);
        const remainingRoom = Math.max(0, activeProject.budgetLimit - otherAllocatedSum);
        const enteredAmt =
          budgetAllocAmount === '' ? 0 : Math.max(0, Number(budgetAllocAmount) || 0);
        const projectedTotal = otherAllocatedSum + enteredAmt;

        return (
          <div
            className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4 overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label={
              editingBudgetAlloc
                ? 'Edit Budget Allocation Category'
                : 'New Budget Allocation Category'
            }
          >
            <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-md sm:rounded-xl sm:border sm:border-slate-200 sm:shadow-xl">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {editingBudgetAlloc
                      ? 'Edit Budget Allocation'
                      : 'New Budget Allocation'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {activeProject.code} · {activeProject.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeBudgetAllocationModal}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close modal"
                >
                  <X className="h-5 w-5 sm:h-4 sm:w-4" />
                </button>
              </div>

              <form
                onSubmit={handleBudgetAllocationSubmit}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4"
              >
                {budgetAllocError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {budgetAllocError}
                  </div>
                )}

                <label className="block text-xs font-medium text-slate-700">
                  Allocation Category Name
                  <input
                    type="text"
                    maxLength={60}
                    value={budgetAllocName}
                    onChange={(e) => setBudgetAllocName(e.target.value)}
                    placeholder="e.g. Cloud & Hosting, Hardware, Marketing"
                    required
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  <span className="flex items-center justify-between gap-2">
                    <span>Allocated Amount</span>
                    <span className="font-mono text-[11px] font-normal text-slate-500 tabular-nums">
                      Unallocated: {formatCurrency(remainingRoom)}
                    </span>
                  </span>
                  <div className="mt-1.5">
                    <FormattedNumberInput
                      min={0}
                      value={budgetAllocAmount}
                      onChange={setBudgetAllocAmount}
                      placeholder="1.000.000"
                      aria-label="Allocated budget amount"
                    />
                  </div>
                </label>

                {projectedTotal > activeProject.budgetLimit && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 space-y-2 text-xs text-amber-800">
                    <div>
                      {activeProject.budgetLimit <= 0 ? (
                        <>
                          Project budget cap is currently{' '}
                          <span className="font-mono font-semibold">
                            {formatCurrency(0)}
                          </span>
                          . Total allocated across categories will be{' '}
                          <span className="font-mono font-semibold">
                            {formatCurrency(projectedTotal)}
                          </span>
                          .
                        </>
                      ) : (
                        <>
                          Total allocated categories ({formatCurrency(projectedTotal)}) will exceed
                          the project budget cap ({formatCurrency(activeProject.budgetLimit)}) by{' '}
                          {formatCurrency(projectedTotal - activeProject.budgetLimit)}.
                        </>
                      )}
                    </div>
                    {onUpdateProjectBudget && (
                      <label className="flex items-center gap-2 font-medium text-amber-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={syncProjectBudgetCap}
                          onChange={(e) => setSyncProjectBudgetCap(e.target.checked)}
                          className="h-4 w-4 rounded border-amber-300 text-blue-600 focus:ring-blue-600"
                        />
                        <span>
                          Update project budget cap to {formatCurrency(projectedTotal)}
                        </span>
                      </label>
                    )}
                  </div>
                )}

                <div>
                  <span className="block text-xs font-medium text-slate-700">
                    Category Color
                  </span>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {TASK_CATEGORY_SWATCHES.map((swatch) => (
                      <button
                        key={swatch}
                        type="button"
                        onClick={() => setBudgetAllocColor(swatch)}
                        className={`h-8 w-8 rounded-md border-2 transition-transform ${
                          budgetAllocColor.toLowerCase() === swatch
                            ? 'border-slate-900 scale-105'
                            : 'border-transparent'
                        }`}
                        style={{ backgroundColor: swatch }}
                        aria-label={`Select color ${swatch}`}
                      />
                    ))}
                    <input
                      type="color"
                      value={budgetAllocColor}
                      onChange={(e) => setBudgetAllocColor(e.target.value)}
                      aria-label="Custom budget allocation color"
                      className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
                    />
                  </div>
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-slate-200 pt-4">
                  <button
                    type="button"
                    onClick={closeBudgetAllocationModal}
                    className="min-h-[42px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] sm:min-h-0 rounded-md bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    {editingBudgetAlloc ? 'Save Allocation' : 'Create Allocation'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Fullscreen-on-Mobile Project Budget Setup Modal (Detail Project -> Budget) */}
      {projectBudgetModalOpen && activeProject && (() => {
        const parsedLimit =
          projBudgetLimit === '' ? 0 : Math.max(0, Number(projBudgetLimit) || 0);
        const customAllocSum = activeProjectBudgetAllocations.reduce(
          (sum, b) => sum + Math.max(0, Number(b.allocatedAmount) || 0),
          0
        );
        const unallocatedCapRemainder = Math.max(0, parsedLimit - customAllocSum);
        const overCap = Math.max(0, customAllocSum - parsedLimit);

        return (
          <div
            className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4 overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Project Budget Setup"
          >
            <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-md sm:rounded-xl sm:border sm:border-slate-200 sm:shadow-xl">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Project Budget Setup
                  </h2>
                  <p className="text-xs text-slate-500">
                    {activeProject.code} · {activeProject.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeProjectBudgetModal}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close modal"
                >
                  <X className="h-5 w-5 sm:h-4 sm:w-4" />
                </button>
              </div>

              <form
                onSubmit={handleProjectBudgetSubmit}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4"
              >
                {projectBudgetError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {projectBudgetError}
                  </div>
                )}

                <label className="block text-xs font-medium text-slate-700">
                  <span className="flex items-center justify-between gap-2">
                    <span>Total Project Budget Cap</span>
                    {customAllocSum > 0 && parsedLimit !== customAllocSum && (
                      <button
                        type="button"
                        onClick={() => setProjBudgetLimit(Math.round(customAllocSum))}
                        className="text-[11px] font-semibold text-blue-600 hover:text-blue-800"
                      >
                        Match allocations ({formatCurrency(customAllocSum)})
                      </button>
                    )}
                  </span>
                  <div className="mt-1.5">
                    <FormattedNumberInput
                      min={0}
                      value={projBudgetLimit}
                      onChange={setProjBudgetLimit}
                      placeholder="10.000.000"
                      aria-label="Total project budget cap"
                    />
                  </div>
                </label>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Manual Allocations ({activeProjectBudgetAllocations.length})</span>
                    <span className="font-mono font-medium text-slate-900 tabular-nums">
                      {formatCurrency(customAllocSum)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-200 pt-2 font-semibold text-slate-800">
                    <span>Unallocated Cap Remainder</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {formatCurrency(unallocatedCapRemainder)}
                    </span>
                  </div>
                </div>

                {overCap > 0 && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 flex items-center justify-between gap-2 text-xs text-amber-800">
                    <span>
                      Manual allocations exceed cap by{' '}
                      <strong className="font-mono">{formatCurrency(overCap)}</strong>.
                    </span>
                    <button
                      type="button"
                      onClick={() => setProjBudgetLimit(Math.round(customAllocSum))}
                      className="shrink-0 font-semibold text-amber-900 underline hover:no-underline"
                    >
                      Set Cap
                    </button>
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-slate-200 pt-4">
                  <button
                    type="button"
                    onClick={closeProjectBudgetModal}
                    className="min-h-[42px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] sm:min-h-0 rounded-md bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Save Budget
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Fullscreen-on-Mobile Apply Task Category Template Modal */}
      {applyTemplateModalOpen && activeProject && (() => {
        const selectedTemplate =
          taskCategoryTemplates.find((t) => t.id === selectedTemplateId) ?? null;
        const existingNames = new Set(
          activeProjectTaskCategories.map((c) => c.name.trim().toLowerCase())
        );
        const newItemsCount = selectedTemplate
          ? selectedTemplate.categories.filter(
              (c) => !existingNames.has(c.name.trim().toLowerCase())
            ).length
          : 0;

        return (
          <div
            className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4 overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Apply Task Category Template"
          >
            <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-lg sm:rounded-xl sm:border sm:border-slate-200 sm:shadow-xl">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Apply Task Category Template
                  </h2>
                  <p className="text-xs text-slate-500">
                    Add preset categories to {activeProject.code} · {activeProject.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setApplyTemplateModalOpen(false)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close modal"
                >
                  <X className="h-5 w-5 sm:h-4 sm:w-4" />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                {taskCategoryTemplates.length === 0 ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-5 text-center space-y-3">
                    <p className="text-sm font-semibold text-slate-900">
                      No task category templates found
                    </p>
                    <p className="text-xs text-slate-500">
                      Create reusable templates (e.g. Documentation, Implementation, QA) in Settings first.
                    </p>
                    {onOpenTemplateSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          setApplyTemplateModalOpen(false);
                          onOpenTemplateSettings();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>Configure Templates in Settings</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      <span className="block text-xs font-medium text-slate-700">
                        Select Template
                      </span>
                      <div className="space-y-2">
                        {taskCategoryTemplates.map((tpl) => {
                          const active = tpl.id === selectedTemplateId;
                          return (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() => setSelectedTemplateId(tpl.id)}
                              className={`w-full rounded-lg border p-3 text-left transition-colors ${
                                active
                                  ? 'border-blue-600 bg-blue-50/50'
                                  : 'border-slate-200 bg-white hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-slate-900">
                                  {tpl.name}
                                </span>
                                <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                                  {tpl.categories.length} categories
                                </span>
                              </div>
                              {tpl.description && (
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {tpl.description}
                                </p>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {selectedTemplate && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-800">
                            Categories Preview
                          </span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {newItemsCount} new to add
                          </span>
                        </div>
                        <div className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
                          {selectedTemplate.categories.map((cat, idx) => {
                            const exists = existingNames.has(
                              cat.name.trim().toLowerCase()
                            );
                            return (
                              <div
                                key={`${cat.name}-${idx}`}
                                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="h-2.5 w-2.5 rounded-xs shrink-0"
                                    style={{ backgroundColor: cat.color }}
                                    aria-hidden="true"
                                  />
                                  <span className="font-medium text-slate-900 truncate">
                                    {cat.name}
                                  </span>
                                </div>
                                <span
                                  className={`text-[11px] shrink-0 ${
                                    exists
                                      ? 'text-slate-400'
                                      : 'font-medium text-emerald-700'
                                  }`}
                                >
                                  {exists ? 'Already in project' : 'Will add'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="flex shrink-0 flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 border-t border-slate-200 bg-white px-4 py-3.5 sm:px-6 sm:py-4">
                {onOpenTemplateSettings ? (
                  <button
                    type="button"
                    onClick={() => {
                      setApplyTemplateModalOpen(false);
                      onOpenTemplateSettings();
                    }}
                    className="text-xs font-medium text-blue-600 hover:text-blue-800 text-left"
                  >
                    Manage templates in Settings
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setApplyTemplateModalOpen(false)}
                    className="min-h-[42px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  {taskCategoryTemplates.length > 0 && (
                    <button
                      type="button"
                      disabled={!selectedTemplate || newItemsCount === 0}
                      onClick={handleConfirmApplyTemplate}
                      className="min-h-[42px] sm:min-h-0 rounded-md bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-45"
                    >
                      {newItemsCount > 0
                        ? `Apply (${newItemsCount})`
                        : 'All Categories Added'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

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
