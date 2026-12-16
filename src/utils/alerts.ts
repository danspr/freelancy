import {
  AppAlert,
  CustomerVisit,
  Expense,
  MaintenanceProject,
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
  isValidISODate,
} from './format';

export function computeWorkspaceAlerts(
  projects: Project[],
  tasks: Task[],
  expenses: Expense[],
  settings: NotificationSettings,
  visits: CustomerVisit[] = [],
  maintenanceProjects: MaintenanceProject[] = [],
  workLogs: WorkLog[] = []
): AppAlert[] {
  const alerts: AppAlert[] = [];
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const maintenanceMap = new Map(maintenanceProjects.map((m) => [m.id, m]));

  // 1. Deadline notifications (overdue & upcoming within lead days)
  for (const task of tasks) {
    if (task.status === 'done' || !isValidISODate(task.deadlineDate)) continue;
    const project = projectMap.get(task.projectId);
    const mnt = task.maintenanceProjectId
      ? maintenanceMap.get(task.maintenanceProjectId)
      : undefined;
    if (project?.status === 'archived') continue;
    const diff = diffDaysFromToday(task.deadlineDate);
    const label = project?.name ?? (mnt ? `${mnt.code} · ${mnt.name} (Maintenance)` : 'Maintenance');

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

  // 2. Upcoming customer visit notifications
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

  // 3. Budget limit warnings per active/non-archived project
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

  // Sort critical alerts first, then warnings
  return alerts.sort((a, b) => {
    const score = (s: AppAlert['severity']) => (s === 'critical' ? 0 : s === 'warning' ? 1 : 2);
    return score(a.severity) - score(b.severity);
  });
}
