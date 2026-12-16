import {
  Expense,
  ExpenseCategory,
  PriorityLevel,
  Project,
  ProjectBudgetAllocation,
  ProjectCategory,
  ProjectStatus,
  TaskStatus,
  WorkLog,
  WorkTrack,
} from '../types';

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function isValidISODate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

export function normalizePlanDates(dates?: unknown): string[] {
  if (!Array.isArray(dates)) return [];
  const valid = dates
    .filter((d): d is string => isValidISODate(d))
    .map((d) => d.trim());
  return Array.from(new Set(valid)).sort((a, b) => a.localeCompare(b));
}

export function getTaskPlanDates(task: {
  planDate?: string;
  planDates?: string[];
}): string[] {
  const fromArray = normalizePlanDates(task.planDates);
  if (fromArray.length > 0) return fromArray;
  return isValidISODate(task.planDate) ? [task.planDate.trim()] : [];
}

export function formatTaskPlanDates(dates: string[], emptyLabel = '—'): string {
  if (dates.length === 0) return emptyLabel;
  if (dates.length === 1) return formatShortDate(dates[0]);
  if (dates.length === 2) {
    return `${formatShortDate(dates[0])}, ${formatShortDate(dates[1])}`;
  }
  return `${formatShortDate(dates[0])} (+${dates.length - 1})`;
}

export function compareOptionalDateAsc(a?: string, b?: string): number {
  const aOk = isValidISODate(a);
  const bOk = isValidISODate(b);
  if (!aOk && !bOk) return 0;
  if (!aOk) return 1;
  if (!bOk) return -1;
  return a.trim().localeCompare(b.trim());
}

export function diffDaysFromToday(targetISO: string, todayISO = getTodayISO()): number {
  if (!isValidISODate(targetISO) || !isValidISODate(todayISO)) return Number.NaN;
  const [ty, tm, td] = todayISO.split('-').map(Number);
  const [y, m, d] = targetISO.split('-').map(Number);
  const t1 = new Date(ty, tm - 1, td).getTime();
  const t2 = new Date(y, m - 1, d).getTime();
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatShortDate(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatFullDate(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getCurrentTimeHHMM(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function calculateEndTimeHHMM(
  startTime: string,
  durationMinutes: number
): { endTime: string; nextDay: boolean } {
  const match = /^(\d{1,2}):(\d{2})$/.exec(startTime.trim());
  if (!match) {
    return { endTime: '', nextDay: false };
  }
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(mins) || hours < 0 || hours > 23 || mins < 0 || mins > 59) {
    return { endTime: '', nextDay: false };
  }
  const safeDuration = Math.max(0, Math.round(durationMinutes || 0));
  const totalMinutes = hours * 60 + mins + safeDuration;
  const nextDay = totalMinutes >= 24 * 60;
  const wrapped = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const endH = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const endM = String(wrapped % 60).padStart(2, '0');
  return { endTime: `${endH}:${endM}`, nextDay };
}

export function formatTimeRange(
  startTime?: string,
  durationMinutes?: number,
  endTime?: string
): string {
  if (!startTime) return '';
  const resolvedEnd =
    endTime ||
    (typeof durationMinutes === 'number'
      ? calculateEndTimeHHMM(startTime, durationMinutes).endTime
      : '');
  return resolvedEnd ? `${startTime} – ${resolvedEnd}` : startTime;
}

export function formatDuration(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatMandays(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  return Number(value.toFixed(2)).toString();
}

export function formatRelativeDeadline(deadlineISO: string): {
  label: string;
  tone: 'overdue' | 'soon' | 'normal';
} {
  if (!isValidISODate(deadlineISO)) {
    return { label: 'No deadline', tone: 'normal' };
  }
  const diff = diffDaysFromToday(deadlineISO);
  if (diff < 0) {
    const abs = Math.abs(diff);
    return {
      label: abs === 1 ? '1d overdue' : `${abs}d overdue`,
      tone: 'overdue',
    };
  }
  if (diff === 0) {
    return { label: 'Due today', tone: 'soon' };
  }
  if (diff === 1) {
    return { label: 'Due tomorrow', tone: 'soon' };
  }
  if (diff <= 3) {
    return { label: `Due in ${diff}d`, tone: 'soon' };
  }
  return { label: `Due ${formatShortDate(deadlineISO)}`, tone: 'normal' };
}

export function trackLabel(
  track: WorkTrack,
  categories?: ProjectCategory[]
): string {
  const matched = categories?.find((c) => c.id === track);
  if (matched) return matched.name;
  if (track === 'fulltime') return 'Full-time';
  if (track === 'freelance') return 'Freelance';
  if (track === 'maintenance') return 'Maintenance';
  if (!track) return 'Uncategorized';
  return track
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function getCategoryColor(
  track: WorkTrack,
  categories?: ProjectCategory[]
): string {
  const matched = categories?.find((c) => c.id === track);
  if (matched?.color) return matched.color;
  if (track === 'fulltime') return '#2563eb';
  if (track === 'freelance') return '#059669';
  if (track === 'maintenance') return '#d97706';
  return '#475569';
}

export function getCategoryCodePrefix(
  track: WorkTrack,
  categories?: ProjectCategory[]
): string {
  const matched = categories?.find((c) => c.id === track);
  if (matched?.codePrefix?.trim()) return matched.codePrefix.trim().toUpperCase();
  if (track === 'fulltime') return 'FT';
  if (track === 'freelance') return 'FL';
  if (track === 'maintenance') return 'MNT';
  return (
    track
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'PRJ'
  );
}

export function expenseCategoryLabel(category: ExpenseCategory): string {
  switch (category) {
    case 'software':
      return 'Software / SaaS';
    case 'hardware':
      return 'Hardware & Gear';
    case 'contractor':
      return 'Contractor';
    case 'labour':
      return 'Labour Cost';
    case 'travel':
      return 'Transport & Travel';
    case 'marketing':
      return 'Marketing';
    case 'operations':
      return 'Operations';
    case 'other':
    default:
      return 'Other';
  }
}

export interface ProjectBudgetAllocationBreakdownItem {
  allocation: ProjectBudgetAllocation;
  spent: number;
  expensesSpent: number;
  mandaysCost: number;
  remaining: number;
}

export interface ProjectMandaysBudgetUsage {
  enabled: boolean;
  loggedMinutes: number;
  loggedMandays: number;
  unitCost: number;
  totalCost: number;
  allocationId?: string;
}

export interface ProjectBudgetBreakdown {
  totalBudget: number;
  customAllocated: number;
  unallocatedBudget: number;
  customSpent: number;
  unallocatedSpent: number;
  unallocatedExpensesSpent: number;
  unallocatedMandaysCost: number;
  mandaysCost: number;
  mandaysLogged: number;
  mandaysAllocationId?: string;
  totalSpent: number;
  customItems: ProjectBudgetAllocationBreakdownItem[];
}

export function getExpenseAllocationInfo(
  expense: Pick<Expense, 'budgetAllocationId'>,
  allocations: ProjectBudgetAllocation[] = []
): { id: string; label: string; color: string } {
  const id = expense.budgetAllocationId;
  if (!id || id === '__unallocated__') {
    return { id: '__unallocated__', label: 'Unallocation', color: '#94a3b8' };
  }
  const matched = allocations.find((a) => a.id === id);
  if (!matched) {
    return { id: '__unallocated__', label: 'Unallocation', color: '#94a3b8' };
  }
  return { id: matched.id, label: matched.name, color: matched.color || '#2563eb' };
}

export function getProjectMandaysBudgetUsage(
  project: Pick<
    Project,
    'id' | 'mandaysAsBudgetEnabled' | 'mandaysBudgetAllocationId' | 'mandaysUnitCost'
  >,
  workLogs: Array<Pick<WorkLog, 'projectId' | 'durationMinutes'>> = [],
  hoursPerManday = 8,
  defaultMandayCost = 850000
): ProjectMandaysBudgetUsage {
  const safeHoursPerManday = hoursPerManday > 0 ? hoursPerManday : 8;
  const unitCost =
    typeof project.mandaysUnitCost === 'number' && Number.isFinite(project.mandaysUnitCost)
      ? Math.max(0, Math.round(project.mandaysUnitCost))
      : Math.max(0, Math.round(defaultMandayCost || 850000));
  let loggedMinutes = 0;
  for (const log of workLogs) {
    if (log.projectId === project.id) {
      loggedMinutes += Math.max(0, Number(log.durationMinutes) || 0);
    }
  }
  const loggedMandays = loggedMinutes / 60 / safeHoursPerManday;
  const enabled = Boolean(project.mandaysAsBudgetEnabled);
  const totalCost = enabled ? Math.round(loggedMandays * unitCost) : 0;

  return {
    enabled,
    loggedMinutes,
    loggedMandays,
    unitCost,
    totalCost,
    allocationId: project.mandaysBudgetAllocationId,
  };
}

export function getProjectBudgetBreakdown(
  project: Pick<
    Project,
    | 'id'
    | 'budgetLimit'
    | 'mandaysAsBudgetEnabled'
    | 'mandaysBudgetAllocationId'
    | 'mandaysUnitCost'
  >,
  expenses: Expense[],
  projectBudgetAllocations: ProjectBudgetAllocation[] = [],
  options?: {
    workLogs?: WorkLog[];
    hoursPerManday?: number;
    defaultMandayCost?: number;
  }
): ProjectBudgetBreakdown {
  const totalBudget = Math.max(0, Number(project.budgetLimit) || 0);

  const projectAllocs = projectBudgetAllocations.filter(
    (a) => a.projectId === project.id
  );
  const allocMap = new Map(projectAllocs.map((a) => [a.id, a]));
  const expensesByAllocId = new Map<string, number>();

  const customAllocated = projectAllocs.reduce(
    (sum, a) => sum + Math.max(0, Number(a.allocatedAmount) || 0),
    0
  );
  const unallocatedBudget = Math.max(0, totalBudget - customAllocated);

  let unallocatedExpensesSpent = 0;

  for (const exp of expenses) {
    if (exp.projectId !== project.id) continue;
    const amt = Math.max(0, Number(exp.amount) || 0);
    if (exp.budgetAllocationId && allocMap.has(exp.budgetAllocationId)) {
      expensesByAllocId.set(
        exp.budgetAllocationId,
        (expensesByAllocId.get(exp.budgetAllocationId) ?? 0) + amt
      );
    } else {
      unallocatedExpensesSpent += amt;
    }
  }

  const mandaysUsage = getProjectMandaysBudgetUsage(
    project,
    options?.workLogs ?? [],
    options?.hoursPerManday ?? 8,
    options?.defaultMandayCost ?? 850000
  );

  let mandaysAllocationId: string | undefined;
  let unallocatedMandaysCost = 0;
  if (mandaysUsage.enabled && mandaysUsage.totalCost > 0) {
    if (
      mandaysUsage.allocationId &&
      allocMap.has(mandaysUsage.allocationId)
    ) {
      mandaysAllocationId = mandaysUsage.allocationId;
    } else {
      mandaysAllocationId = '__unallocated__';
      unallocatedMandaysCost = mandaysUsage.totalCost;
    }
  }

  const customItems: ProjectBudgetAllocationBreakdownItem[] = projectAllocs.map(
    (allocation) => {
      const expensesSpent = expensesByAllocId.get(allocation.id) ?? 0;
      const allocMandaysCost =
        mandaysAllocationId === allocation.id ? mandaysUsage.totalCost : 0;
      const spent = expensesSpent + allocMandaysCost;
      const allocated = Math.max(0, Number(allocation.allocatedAmount) || 0);
      return {
        allocation,
        spent,
        expensesSpent,
        mandaysCost: allocMandaysCost,
        remaining: allocated - spent,
      };
    }
  );
  const customSpent = customItems.reduce((sum, item) => sum + item.spent, 0);
  const unallocatedSpent = unallocatedExpensesSpent + unallocatedMandaysCost;

  return {
    totalBudget,
    customAllocated,
    unallocatedBudget,
    customSpent,
    unallocatedSpent,
    unallocatedExpensesSpent,
    unallocatedMandaysCost,
    mandaysCost: mandaysUsage.totalCost,
    mandaysLogged: mandaysUsage.loggedMandays,
    mandaysAllocationId,
    totalSpent: customSpent + unallocatedSpent,
    customItems,
  };
}

export function projectStatusLabel(status: ProjectStatus): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'on_hold':
      return 'On Hold';
    case 'completed':
      return 'Completed';
    case 'archived':
      return 'Archived';
  }
}

export function priorityLabel(priority: PriorityLevel): string {
  switch (priority) {
    case 'urgent':
      return 'Urgent';
    case 'high':
      return 'High';
    case 'medium':
      return 'Medium';
    case 'low':
      return 'Low';
  }
}

export function taskStatusLabel(status: TaskStatus): string {
  switch (status) {
    case 'todo':
      return 'To Do';
    case 'in_progress':
      return 'In Progress';
    case 'done':
      return 'Completed';
  }
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function compareProjectCode(aCode: string, bCode: string): number {
  return aCode.localeCompare(bCode, undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

export function sortMaintenanceProjects<T extends { code: string; name: string }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const byCode = compareProjectCode(a.code, b.code);
    return byCode !== 0 ? byCode : a.name.localeCompare(b.name);
  });
}

export function splitAndSortProjects<
  T extends { track: WorkTrack; code: string; name: string },
>(
  projects: T[]
): {
  fulltime: T[];
  freelance: T[];
  ordered: T[];
} {
  const byCodeThenName = (a: T, b: T) => {
    const byCode = compareProjectCode(a.code, b.code);
    return byCode !== 0 ? byCode : a.name.localeCompare(b.name);
  };
  const fulltime = projects.filter((p) => p.track === 'fulltime').sort(byCodeThenName);
  const freelance = projects.filter((p) => p.track !== 'fulltime').sort(byCodeThenName);
  return {
    fulltime,
    freelance,
    ordered: [...fulltime, ...freelance],
  };
}

export function groupProjectsByCategory<
  T extends { track: WorkTrack; code: string; name: string },
>(
  projects: T[],
  categories?: ProjectCategory[]
): Array<{
  categoryId: string;
  label: string;
  color: string;
  projects: T[];
}> {
  const byCodeThenName = (a: T, b: T) => {
    const byCode = compareProjectCode(a.code, b.code);
    return byCode !== 0 ? byCode : a.name.localeCompare(b.name);
  };

  const groups: Array<{
    categoryId: string;
    label: string;
    color: string;
    projects: T[];
  }> = [];
  const handledTracks = new Set<string>();

  if (Array.isArray(categories) && categories.length > 0) {
    for (const cat of categories) {
      handledTracks.add(cat.id);
      const matching = projects
        .filter((p) => p.track === cat.id)
        .sort(byCodeThenName);
      if (matching.length > 0) {
        groups.push({
          categoryId: cat.id,
          label: cat.name,
          color: cat.color || '#2563eb',
          projects: matching,
        });
      }
    }
  }

  const remainingByTrack = new Map<string, T[]>();
  for (const proj of projects) {
    if (handledTracks.has(proj.track)) continue;
    const list = remainingByTrack.get(proj.track) ?? [];
    list.push(proj);
    remainingByTrack.set(proj.track, list);
  }

  for (const [track, list] of remainingByTrack.entries()) {
    groups.push({
      categoryId: track,
      label: trackLabel(track, categories),
      color: getCategoryColor(track, categories),
      projects: [...list].sort(byCodeThenName),
    });
  }

  return groups;
}

