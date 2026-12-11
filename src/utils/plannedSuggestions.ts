import {
  CustomerVisit,
  MaintenanceProject,
  Meeting,
  Project,
  Task,
  WorkLog,
} from '../types';
import { formatTimeRange, getTaskPlanDates, isValidISODate } from './format';

export type PlannedSuggestionKind = 'task_plan' | 'task_due' | 'meeting' | 'visit';

export interface PlannedActivitySuggestion {
  id: string;
  kind: PlannedSuggestionKind;
  kindLabel: string;
  title: string;
  fillTitle: string;
  projectId?: string;
  maintenanceProjectId?: string;
  taskId?: string;
  taskCategoryId?: string;
  projectLabel: string;
  timeRange?: string;
  startTime?: string;
  durationMinutes?: number;
  notes: string;
  isTaskDone?: boolean;
  alreadyLogged?: boolean;
}

export function getPlannedActivitiesForDate(params: {
  date: string;
  tasks: Task[];
  meetings: Meeting[];
  visits: CustomerVisit[];
  projects: Project[];
  maintenanceProjects: MaintenanceProject[];
  workLogs?: WorkLog[];
}): PlannedActivitySuggestion[] {
  const {
    date,
    tasks,
    meetings,
    visits,
    projects,
    maintenanceProjects,
    workLogs = [],
  } = params;
  if (!date) return [];

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const maintenanceMap = new Map(maintenanceProjects.map((m) => [m.id, m]));
  const loggedTitles = new Set(
    workLogs
      .filter((l) => l.date === date)
      .map((l) => l.title.trim().toLowerCase())
  );

  const resolveProjectLabel = (projectId?: string, maintenanceProjectId?: string) => {
    if (projectId) {
      const p = projectMap.get(projectId);
      if (p) return `${p.code} · ${p.name}`;
    }
    if (maintenanceProjectId) {
      const m = maintenanceMap.get(maintenanceProjectId);
      if (m) return `${m.code} · ${m.name} (Maintenance)`;
    }
    return 'Standalone';
  };

  const suggestions: PlannedActivitySuggestion[] = [];

  // 1. Meetings scheduled on selected date (sorted by startTime)
  const dayMeetings = meetings
    .filter((m) => m.meetingDate === date && m.status !== 'cancelled')
    .slice()
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  for (const m of dayMeetings) {
    const fillTitle = m.title.toLowerCase().includes('meeting')
      ? m.title
      : `Meeting: ${m.title}`;
    const noteParts = [
      m.location ? `Location: ${m.location}` : '',
      m.attendees ? `Attendees: ${m.attendees}` : '',
      m.notes || '',
    ].filter(Boolean);
    suggestions.push({
      id: `mtg_${m.id}`,
      kind: 'meeting',
      kindLabel: 'Meeting',
      title: m.title,
      fillTitle,
      projectId: m.projectId,
      maintenanceProjectId: m.maintenanceProjectId,
      projectLabel: resolveProjectLabel(m.projectId, m.maintenanceProjectId),
      timeRange: formatTimeRange(m.startTime, m.durationMinutes, m.endTime),
      startTime: m.startTime,
      durationMinutes: m.durationMinutes,
      notes: noteParts.join(' · '),
      alreadyLogged:
        loggedTitles.has(fillTitle.toLowerCase()) ||
        loggedTitles.has(m.title.toLowerCase()),
    });
  }

  // 2. Customer visits scheduled on selected date (sorted by visitTime)
  const dayVisits = visits
    .filter((v) => v.visitDate === date && v.status !== 'cancelled')
    .slice()
    .sort((a, b) => (a.visitTime || '').localeCompare(b.visitTime || ''));

  for (const v of dayVisits) {
    const fillTitle = `Customer Visit: ${v.customerName}`;
    const noteParts = [v.purpose, v.location].filter(Boolean);
    suggestions.push({
      id: `visit_${v.id}`,
      kind: 'visit',
      kindLabel: 'Visit',
      title: v.customerName,
      fillTitle,
      projectId: v.projectId,
      projectLabel: resolveProjectLabel(v.projectId),
      timeRange: v.visitTime || undefined,
      startTime: v.visitTime || undefined,
      notes: noteParts.join(' · '),
      alreadyLogged: loggedTitles.has(fillTitle.toLowerCase()),
    });
  }

  // 3. Tasks planned on selected date (active tasks first, completed planned tasks after)
  const plannedTasks = tasks
    .filter((t) => getTaskPlanDates(t).includes(date))
    .slice()
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done'));

  for (const t of plannedTasks) {
    suggestions.push({
      id: `task_plan_${t.id}`,
      kind: 'task_plan',
      kindLabel: t.status === 'done' ? 'Planned (Done)' : 'Planned Task',
      title: t.title,
      fillTitle: t.title,
      projectId: t.projectId || undefined,
      maintenanceProjectId: t.maintenanceProjectId,
      taskId: t.id,
      taskCategoryId: t.taskCategoryId,
      projectLabel: resolveProjectLabel(t.projectId, t.maintenanceProjectId),
      notes: t.notes,
      isTaskDone: t.status === 'done',
      alreadyLogged: loggedTitles.has(t.title.trim().toLowerCase()),
    });
  }

  // 4. Open tasks whose deadline falls on selected date (not already listed under planDates)
  const dueOnlyTasks = tasks.filter(
    (t) =>
      isValidISODate(t.deadlineDate) &&
      t.deadlineDate === date &&
      !getTaskPlanDates(t).includes(date) &&
      t.status !== 'done'
  );

  for (const t of dueOnlyTasks) {
    suggestions.push({
      id: `task_due_${t.id}`,
      kind: 'task_due',
      kindLabel: 'Deadline Due',
      title: t.title,
      fillTitle: t.title,
      projectId: t.projectId || undefined,
      maintenanceProjectId: t.maintenanceProjectId,
      taskId: t.id,
      taskCategoryId: t.taskCategoryId,
      projectLabel: resolveProjectLabel(t.projectId, t.maintenanceProjectId),
      notes: t.notes,
      alreadyLogged: loggedTitles.has(t.title.trim().toLowerCase()),
    });
  }

  return suggestions;
}
