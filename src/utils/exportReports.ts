import { CustomerVisit, Expense, Project, Task, WorkLog, WorkTrack } from '../types';
import {
  addDaysISO,
  formatCurrency,
  formatDuration,
  priorityLabel,
  taskStatusLabel,
  trackLabel,
} from './format';

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface ReportFilterOptions {
  startDate: string;
  endDate: string;
  trackFilter: 'all' | WorkTrack;
  projectId: string; // 'all' or specific id
}

function filterProjectsByReport(projects: Project[], filter: ReportFilterOptions): Project[] {
  return projects.filter((p) => {
    if (filter.trackFilter !== 'all' && p.track !== filter.trackFilter) return false;
    if (filter.projectId !== 'all' && p.id !== filter.projectId) return false;
    return true;
  });
}

export function exportPeriodReportCSV(
  projects: Project[],
  tasks: Task[],
  workLogs: WorkLog[],
  expenses: Expense[],
  filter: ReportFilterOptions
) {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const matchingProjects = filterProjectsByReport(projects, filter);
  const allowedProjectIds = new Set(matchingProjects.map((p) => p.id));

  const filteredTasks = tasks.filter((t) => {
    if (!allowedProjectIds.has(t.projectId)) return false;
    const inPlan = t.planDate >= filter.startDate && t.planDate <= filter.endDate;
    const inDeadline = t.deadlineDate >= filter.startDate && t.deadlineDate <= filter.endDate;
    return inPlan || inDeadline;
  });

  const filteredLogs = workLogs.filter((l) => {
    if (l.projectId) {
      if (!allowedProjectIds.has(l.projectId)) return false;
    } else if (filter.trackFilter !== 'all' || filter.projectId !== 'all') {
      return false;
    }
    return l.date >= filter.startDate && l.date <= filter.endDate;
  });

  const filteredExpenses = expenses.filter((e) => {
    if (!allowedProjectIds.has(e.projectId)) return false;
    return e.date >= filter.startDate && e.date <= filter.endDate;
  });

  const rows: string[] = [];
  rows.push(
    [
      'Record Type',
      'Project Code',
      'Project',
      'Work Track',
      'Title',
      'Status / Priority',
      'Plan Date / Entry Date',
      'Deadline Date',
      'Duration / Amount',
      'Notes',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  for (const t of filteredTasks) {
    const p = projectMap.get(t.projectId);
    rows.push(
      [
        'Project Task',
        p?.code ?? '—',
        p?.name ?? 'Unknown Project',
        p ? trackLabel(p.track) : '—',
        t.title,
        `${taskStatusLabel(t.status)} (${priorityLabel(t.priority)})`,
        t.planDate,
        t.deadlineDate,
        '',
        t.notes,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const l of filteredLogs) {
    const p = l.projectId ? projectMap.get(l.projectId) : undefined;
    rows.push(
      [
        'Daily Work Log',
        p?.code ?? 'CUSTOM',
        p?.name ?? 'Standalone Custom Task',
        p ? trackLabel(p.track) : 'Custom',
        l.title,
        l.status === 'done' ? 'Completed' : 'In Progress',
        l.date,
        '',
        formatDuration(l.durationMinutes),
        l.notes,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const e of filteredExpenses) {
    const p = projectMap.get(e.projectId);
    rows.push(
      [
        'Project Expense',
        p?.code ?? '—',
        p?.name ?? 'Unknown Project',
        p ? trackLabel(p.track) : '—',
        e.title,
        e.category,
        e.date,
        '',
        formatCurrency(e.amount),
        e.notes,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const filename = `freelancy-report-${filter.startDate}-to-${filter.endDate}.csv`;
  triggerFileDownload(rows.join('\n'), filename, 'text/csv;charset=utf-8;');
}

export function exportPeriodReportJSON(
  projects: Project[],
  tasks: Task[],
  workLogs: WorkLog[],
  expenses: Expense[],
  filter: ReportFilterOptions
) {
  const matchingProjects = filterProjectsByReport(projects, filter);
  const allowedProjectIds = new Set(matchingProjects.map((p) => p.id));

  const filteredTasks = tasks.filter((t) => {
    if (!allowedProjectIds.has(t.projectId)) return false;
    return (
      (t.planDate >= filter.startDate && t.planDate <= filter.endDate) ||
      (t.deadlineDate >= filter.startDate && t.deadlineDate <= filter.endDate)
    );
  });

  const filteredLogs = workLogs.filter((l) => {
    if (l.projectId) {
      if (!allowedProjectIds.has(l.projectId)) return false;
    } else if (filter.trackFilter !== 'all' || filter.projectId !== 'all') {
      return false;
    }
    return l.date >= filter.startDate && l.date <= filter.endDate;
  });

  const filteredExpenses = expenses.filter((e) => {
    if (!allowedProjectIds.has(e.projectId)) return false;
    return e.date >= filter.startDate && e.date <= filter.endDate;
  });

  const payload = {
    generatedAt: new Date().toISOString(),
    period: { startDate: filter.startDate, endDate: filter.endDate },
    trackFilter: filter.trackFilter,
    projectFilter: filter.projectId,
    projects: matchingProjects,
    tasks: filteredTasks,
    workLogs: filteredLogs,
    expenses: filteredExpenses,
  };

  const filename = `freelancy-report-${filter.startDate}-to-${filter.endDate}.json`;
  triggerFileDownload(JSON.stringify(payload, null, 2), filename, 'application/json');
}

export function exportDeadlinesICS(
  projects: Project[],
  tasks: Task[],
  visits: CustomerVisit[] = []
) {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Freelancy//Productivity Workspace//EN',
    'CALSCALE:GREGORIAN',
  ];

  for (const task of tasks) {
    if (task.status === 'done') continue;
    const proj = projectMap.get(task.projectId);
    const dtStart = task.deadlineDate.replace(/-/g, '');
    const dtEnd = addDaysISO(task.deadlineDate, 1).replace(/-/g, '');
    const summary = `[Deadline] ${task.title}${proj ? ` (${proj.code} ${proj.name})` : ''}`;
    const desc = `Priority: ${priorityLabel(task.priority)} | Planned: ${task.planDate}${
      task.notes ? ` | ${task.notes}` : ''
    }`;

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${task.id}@freelancy.app`);
    lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
    lines.push(`DTEND;VALUE=DATE:${dtEnd}`);
    lines.push(`SUMMARY:${summary.replace(/[\r\n]+/g, ' ')}`);
    lines.push(`DESCRIPTION:${desc.replace(/[\r\n]+/g, ' ')}`);
    lines.push('END:VEVENT');
  }

  for (const visit of visits) {
    if (visit.status === 'cancelled') continue;
    const proj = projectMap.get(visit.projectId);
    const datePart = visit.visitDate.replace(/-/g, '');
    const [hh = '09', mm = '00'] = (visit.visitTime || '09:00').split(':');
    const endHour = String((Number(hh) + 1) % 24).padStart(2, '0');
    const dtStart = `${datePart}T${hh.padStart(2, '0')}${mm.padStart(2, '0')}00`;
    const dtEnd = `${datePart}T${endHour}${mm.padStart(2, '0')}00`;
    const summary = `[Visit] ${visit.customerName}${proj ? ` (${proj.code} ${proj.name})` : ''}`;
    const totalTrip = visit.gasCost + visit.tollCost;
    const desc = `Vehicle: ${visit.vehicleType === 'car' ? 'Car' : 'Motorcycle'} | Est. Trip Cost: ${formatCurrency(totalTrip)}${
      visit.purpose ? ` | ${visit.purpose}` : ''
    }`;

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${visit.id}@freelancy.app`);
    lines.push(`DTSTART:${dtStart}`);
    lines.push(`DTEND:${dtEnd}`);
    lines.push(`SUMMARY:${summary.replace(/[\r\n]+/g, ' ')}`);
    if (visit.location) {
      lines.push(`LOCATION:${visit.location.replace(/[\r\n]+/g, ' ')}`);
    }
    lines.push(`DESCRIPTION:${desc.replace(/[\r\n]+/g, ' ')}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  triggerFileDownload(lines.join('\r\n'), 'freelancy-schedule.ics', 'text/calendar;charset=utf-8;');
}
