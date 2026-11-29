import { CustomerVisit, Project, Task, WorkLog, WorkTrack } from '../types';
import {
  addDaysISO,
  formatCurrency,
  formatDuration,
  priorityLabel,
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

function filterWorkLogsForReport(
  projects: Project[],
  workLogs: WorkLog[],
  filter: ReportFilterOptions
): WorkLog[] {
  const matchingProjects = filterProjectsByReport(projects, filter);
  const allowedProjectIds = new Set(matchingProjects.map((p) => p.id));

  return workLogs
    .filter((l) => {
      if (l.projectId) {
        if (!allowedProjectIds.has(l.projectId)) return false;
      } else if (filter.trackFilter !== 'all' || filter.projectId !== 'all') {
        return false;
      }
      return l.date >= filter.startDate && l.date <= filter.endDate;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function exportPeriodReportCSV(
  projects: Project[],
  workLogs: WorkLog[],
  filter: ReportFilterOptions
) {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const filteredLogs = filterWorkLogsForReport(projects, workLogs, filter);

  const rows: string[] = [];
  rows.push(
    [
      'Entry Date',
      'Title',
      'Project Code',
      'Project',
      'Work Track',
      'Status',
      'Duration (Minutes)',
      'Duration',
      'Notes',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  for (const l of filteredLogs) {
    const p = l.projectId ? projectMap.get(l.projectId) : undefined;
    rows.push(
      [
        l.date,
        l.title,
        p?.code ?? 'CUSTOM',
        p?.name ?? 'Standalone Custom Task',
        p ? trackLabel(p.track) : 'Custom',
        l.status === 'done' ? 'Done' : 'Doing',
        l.durationMinutes,
        formatDuration(l.durationMinutes),
        l.notes,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const filename = `freelancy-worklog-report-${filter.startDate}-to-${filter.endDate}.csv`;
  triggerFileDownload(rows.join('\n'), filename, 'text/csv;charset=utf-8;');
}

export function exportPeriodReportJSON(
  projects: Project[],
  workLogs: WorkLog[],
  filter: ReportFilterOptions
) {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const filteredLogs = filterWorkLogsForReport(projects, workLogs, filter);
  const totalMinutes = filteredLogs.reduce((sum, l) => sum + l.durationMinutes, 0);
  const completedEntries = filteredLogs.filter((l) => l.status === 'done').length;

  const payload = {
    generatedAt: new Date().toISOString(),
    period: { startDate: filter.startDate, endDate: filter.endDate },
    trackFilter: filter.trackFilter,
    projectFilter: filter.projectId,
    summary: {
      totalEntries: filteredLogs.length,
      completedEntries,
      inProgressEntries: filteredLogs.length - completedEntries,
      totalMinutes,
      totalDuration: formatDuration(totalMinutes),
    },
    workLogs: filteredLogs.map((l) => {
      const p = l.projectId ? projectMap.get(l.projectId) : undefined;
      return {
        id: l.id,
        date: l.date,
        title: l.title,
        status: l.status,
        durationMinutes: l.durationMinutes,
        duration: formatDuration(l.durationMinutes),
        projectCode: p?.code ?? null,
        projectName: p?.name ?? null,
        workTrack: p ? trackLabel(p.track) : 'Custom',
        notes: l.notes,
      };
    }),
  };

  const filename = `freelancy-worklog-report-${filter.startDate}-to-${filter.endDate}.json`;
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
