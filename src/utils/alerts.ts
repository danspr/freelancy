import {
  AppAlert,
  CustomerVisit,
  DailyTask,
  Expense,
  MaintenanceProject,
  Meeting,
  NotificationSettings,
  Project,
  Task,
  WorkLog,
} from '../types';
import {
  diffDaysFromToday,
  formatCurrency,
  formatShortDate,
  getProjectMandaysBudgetUsage,
  getTaskPlanDates,
  getTodayISO,
  isValidISODate,
} from './format';

export function computeWorkspaceAlerts(
  projects: Project[],
  tasks: Task[],
  expenses: Expense[],
  settings: NotificationSettings,
  visits: CustomerVisit[] = [],
  maintenanceProjects: MaintenanceProject[] = [],
  workLogs: WorkLog[] = [],
  meetings: Meeting[] = [],
  dailyTasks: DailyTask[] = []
): AppAlert[] {
  const alerts: AppAlert[] = [];
  const todayISO = getTodayISO();
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const maintenanceMap = new Map(maintenanceProjects.map((m) => [m.id, m]));

  // 1. Task Deadline notifications (overdue & upcoming within lead days)
  if (settings.remindDeadlinesEnabled !== false) {
    for (const task of tasks) {
      if (task.status === 'done' || !isValidISODate(task.deadlineDate)) continue;
      const project = projectMap.get(task.projectId);
      const mnt = task.maintenanceProjectId
        ? maintenanceMap.get(task.maintenanceProjectId)
        : undefined;
      if (project?.status === 'archived') continue;
      const diff = diffDaysFromToday(task.deadlineDate);
      const label =
        project?.name ?? (mnt ? `${mnt.code} · ${mnt.name} (Maintenance)` : 'Maintenance');

      if (diff < 0) {
        const daysAgo = Math.abs(diff);
        alerts.push({
          id: `alert_overdue_${task.id}`,
          kind: 'deadline_overdue',
          severity: 'critical',
          title: `Overdue deadline: ${task.title}`,
          detail: `${label} · Due ${formatShortDate(task.deadlineDate)} (${daysAgo}d overdue)`,
          projectId: task.projectId || undefined,
          taskId: task.id,
          date: task.deadlineDate,
        });
      } else if (diff <= settings.deadlineLeadDays) {
        const timing =
          diff === 0 ? 'Due today' : diff === 1 ? 'Due tomorrow' : `Due in ${diff} days`;
        alerts.push({
          id: `alert_upcoming_${task.id}`,
          kind: 'deadline_upcoming',
          severity: diff <= 1 ? 'critical' : 'warning',
          title: `${timing}: ${task.title}`,
          detail: `${label} · Deadline ${formatShortDate(task.deadlineDate)}`,
          projectId: task.projectId || undefined,
          taskId: task.id,
          date: task.deadlineDate,
        });
      }
    }
  }

  // 2. Tasks planned for today (based on planDates / planDate & today's daily checklist)
  if (settings.remindPlannedTasksEnabled !== false) {
    for (const task of tasks) {
      if (task.status === 'done') continue;
      const project = projectMap.get(task.projectId);
      const mnt = task.maintenanceProjectId
        ? maintenanceMap.get(task.maintenanceProjectId)
        : undefined;
      if (project?.status === 'archived') continue;
      const planDates = getTaskPlanDates(task);
      if (!planDates.includes(todayISO)) continue;
      const label =
        project?.name ?? (mnt ? `${mnt.code} · ${mnt.name} (Maintenance)` : 'Maintenance');

      alerts.push({
        id: `alert_planned_${task.id}_${todayISO}`,
        kind: 'task_planned',
        severity: task.priority === 'high' ? 'warning' : 'info',
        title: `Planned today: ${task.title}`,
        detail: `${label} · Scheduled for ${formatShortDate(todayISO)}`,
        projectId: task.projectId || undefined,
        taskId: task.id,
        date: todayISO,
      });
    }

    for (const dt of dailyTasks) {
      if (dt.done || dt.date !== todayISO) continue;
      const project = dt.projectId ? projectMap.get(dt.projectId) : undefined;
      alerts.push({
        id: `alert_daily_${dt.id}_${todayISO}`,
        kind: 'task_planned',
        severity: 'info',
        title: `Today's task: ${dt.title}`,
        detail: `${project ? `${project.code} · ${project.name}` : 'Daily checklist'} · ${formatShortDate(todayISO)}`,
        projectId: dt.projectId || undefined,
        date: todayISO,
      });
    }
  }

  // 3. Upcoming Meetings notifications
  if (settings.remindMeetingsEnabled !== false) {
    for (const meeting of meetings) {
      if (meeting.status !== 'scheduled' || !isValidISODate(meeting.meetingDate)) continue;
      const project = meeting.projectId ? projectMap.get(meeting.projectId) : undefined;
      if (project?.status === 'archived') continue;
      const diff = diffDaysFromToday(meeting.meetingDate);

      if (diff >= 0 && diff <= settings.deadlineLeadDays) {
        const timing =
          diff === 0
            ? 'Meeting today'
            : diff === 1
              ? 'Meeting tomorrow'
              : `Meeting in ${diff} days`;
        alerts.push({
          id: `alert_meeting_${meeting.id}`,
          kind: 'meeting_upcoming',
          severity: diff === 0 ? 'warning' : 'info',
          title: `${timing}: ${meeting.title}`,
          detail: `${project ? `${project.code} · ${project.name} · ` : ''}${formatShortDate(meeting.meetingDate)} ${meeting.startTime}${meeting.location ? ` · ${meeting.location}` : ''}`,
          projectId: meeting.projectId || undefined,
          meetingId: meeting.id,
          date: meeting.meetingDate,
        });
      }
    }
  }

  // 4. Upcoming customer visit notifications
  if (settings.remindVisitsEnabled !== false) {
    for (const visit of visits) {
      if (visit.status !== 'scheduled') continue;
      const project = projectMap.get(visit.projectId);
      if (project?.status === 'archived') continue;
      const diff = diffDaysFromToday(visit.visitDate);

      if (diff >= 0 && diff <= settings.deadlineLeadDays) {
        const timing =
          diff === 0
            ? 'Visit today'
            : diff === 1
              ? 'Visit tomorrow'
              : `Visit in ${diff} days`;
        const tripTotal = visit.gasCost + visit.tollCost;
        alerts.push({
          id: `alert_visit_${visit.id}`,
          kind: 'visit_upcoming',
          severity: diff <= 1 ? 'critical' : 'warning',
          title: `${timing}: ${visit.customerName}`,
          detail: `${project ? `${project.code} · ${project.name}` : 'Project'} · ${formatShortDate(visit.visitDate)} ${visit.visitTime} · Est. ${formatCurrency(tripTotal)}`,
          projectId: visit.projectId,
          visitId: visit.id,
          date: visit.visitDate,
        });
      }
    }
  }

  // 5. Budget limit warnings per active/non-archived project
  const spendByProject = new Map<string, number>();
  for (const exp of expenses) {
    spendByProject.set(exp.projectId, (spendByProject.get(exp.projectId) ?? 0) + exp.amount);
  }

  for (const project of projects) {
    if (project.status === 'archived' || project.budgetLimit <= 0) continue;
    const mandaysUsage = getProjectMandaysBudgetUsage(
      project,
      workLogs,
      settings.hoursPerManday ?? 8,
      settings.defaultMandayCost ?? 850000
    );
    const spent = (spendByProject.get(project.id) ?? 0) + mandaysUsage.totalCost;
    const ratio = (spent / project.budgetLimit) * 100;

    if (ratio >= 100) {
      alerts.push({
        id: `alert_budget_over_${project.id}`,
        kind: 'budget_exceeded',
        severity: 'critical',
        title: `Budget exceeded: ${project.name}`,
        detail: `Spent ${formatCurrency(spent)} of ${formatCurrency(project.budgetLimit)} (${Math.round(ratio)}%)`,
        projectId: project.id,
      });
    } else if (ratio >= settings.budgetWarningPercent) {
      alerts.push({
        id: `alert_budget_warn_${project.id}`,
        kind: 'budget_warning',
        severity: 'warning',
        title: `Budget nearing limit: ${project.name}`,
        detail: `Spent ${formatCurrency(spent)} of ${formatCurrency(project.budgetLimit)} (${Math.round(ratio)}%)`,
        projectId: project.id,
      });
    }
  }

  // Sort critical alerts first, then warnings, then info
  return alerts.sort((a, b) => {
    const score = (s: AppAlert['severity']) => (s === 'critical' ? 0 : s === 'warning' ? 1 : 2);
    return score(a.severity) - score(b.severity);
  });
}
