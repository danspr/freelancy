import { PriorityLevel, ProjectStatus, TaskStatus, WorkTrack } from '../types';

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

export function trackLabel(track: WorkTrack): string {
  return track === 'fulltime' ? 'Full-time' : 'Freelance';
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
  const freelance = projects.filter((p) => p.track === 'freelance').sort(byCodeThenName);
  return {
    fulltime,
    freelance,
    ordered: [...fulltime, ...freelance],
  };
}

