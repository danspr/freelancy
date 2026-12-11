import {
  CustomerVisit,
  MaintenanceProject,
  Meeting,
  Project,
  ProjectCategory,
  Task,
  WorkLog,
  WorkTrack,
} from '../types';
import {
  addDaysISO,
  calculateEndTimeHHMM,
  formatCurrency,
  formatDuration,
  getTaskPlanDates,
  isValidISODate,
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

export type ReportTrackFilter =
  | 'all'
  | 'fulltime_maintenance'
  | WorkTrack
  | 'maintenance';

export interface ReportFilterOptions {
  startDate: string;
  endDate: string;
  trackFilter: ReportTrackFilter;
  projectId: string; // 'all' or specific project/maintenance id
}

function filterProjectsByReport(projects: Project[], filter: ReportFilterOptions): Project[] {
  if (filter.trackFilter === 'maintenance') return [];
  return projects.filter((p) => {
    if (filter.trackFilter === 'fulltime_maintenance') {
      if (p.track !== 'fulltime') return false;
    } else if (filter.trackFilter !== 'all' && p.track !== filter.trackFilter) {
      return false;
    }
    if (filter.projectId !== 'all' && p.id !== filter.projectId) return false;
    return true;
  });
}

function filterWorkLogsForReport(
  projects: Project[],
  workLogs: WorkLog[],
  filter: ReportFilterOptions,
  maintenanceProjects: MaintenanceProject[] = []
): WorkLog[] {
  const matchingProjects = filterProjectsByReport(projects, filter);
  const allowedProjectIds = new Set(matchingProjects.map((p) => p.id));
  const allowedMaintenanceIds = new Set(
    maintenanceProjects
      .filter((m) => filter.projectId === 'all' || m.id === filter.projectId)
      .map((m) => m.id)
  );

  return workLogs
    .filter((l) => {
      if (l.projectId) {
        if (filter.trackFilter === 'maintenance' || !allowedProjectIds.has(l.projectId)) {
          return false;
        }
      } else if (l.maintenanceProjectId) {
        if (
          filter.trackFilter !== 'all' &&
          filter.trackFilter !== 'maintenance' &&
          filter.trackFilter !== 'fulltime_maintenance'
        ) {
          return false;
        }
        if (!allowedMaintenanceIds.has(l.maintenanceProjectId)) {
          return false;
        }
      } else if (filter.trackFilter !== 'all' || filter.projectId !== 'all') {
        return false;
      }
      return l.date >= filter.startDate && l.date <= filter.endDate;
    })
    .sort((a, b) => {
      const byDate = b.date.localeCompare(a.date);
      if (byDate !== 0) return byDate;
      return (b.startTime ?? '').localeCompare(a.startTime ?? '');
    });
}

function resolveEndTime(log: WorkLog): string {
  if (log.endTime) return log.endTime;
  if (log.startTime) {
    return calculateEndTimeHHMM(log.startTime, log.durationMinutes).endTime;
  }
  return '';
}

export function exportPeriodReportCSV(
  projects: Project[],
  workLogs: WorkLog[],
  filter: ReportFilterOptions,
  maintenanceProjects: MaintenanceProject[] = [],
  projectCategories: ProjectCategory[] = []
) {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const maintenanceMap = new Map(maintenanceProjects.map((m) => [m.id, m]));
  const filteredLogs = filterWorkLogsForReport(projects, workLogs, filter, maintenanceProjects);

  const rows: string[] = [];
  rows.push(
    [
      'Entry Date',
      'Start Time',
      'End Time',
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
    const m = l.maintenanceProjectId ? maintenanceMap.get(l.maintenanceProjectId) : undefined;
    const endTime = resolveEndTime(l);
    rows.push(
      [
        l.date,
        l.startTime ?? '',
        endTime,
        l.title,
        p?.code ?? m?.code ?? 'CUSTOM',
        p?.name ?? m?.name ?? 'Standalone Custom Task',
        p ? trackLabel(p.track, projectCategories) : m ? 'Maintenance' : 'Custom',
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
  filter: ReportFilterOptions,
  maintenanceProjects: MaintenanceProject[] = [],
  projectCategories: ProjectCategory[] = []
) {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const maintenanceMap = new Map(maintenanceProjects.map((m) => [m.id, m]));
  const filteredLogs = filterWorkLogsForReport(projects, workLogs, filter, maintenanceProjects);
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
      const m = l.maintenanceProjectId ? maintenanceMap.get(l.maintenanceProjectId) : undefined;
      const endTime = resolveEndTime(l);
      return {
        id: l.id,
        date: l.date,
        startTime: l.startTime ?? null,
        endTime: endTime || null,
        title: l.title,
        status: l.status,
        durationMinutes: l.durationMinutes,
        duration: formatDuration(l.durationMinutes),
        projectCode: p?.code ?? m?.code ?? null,
        projectName: p?.name ?? m?.name ?? null,
        workTrack: p ? trackLabel(p.track, projectCategories) : m ? 'Maintenance' : 'Custom',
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
  visits: CustomerVisit[] = [],
  maintenanceProjects: MaintenanceProject[] = [],
  meetings: Meeting[] = []
) {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const maintenanceMap = new Map(maintenanceProjects.map((m) => [m.id, m]));
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Freelancy//Productivity Workspace//EN',
    'CALSCALE:GREGORIAN',
  ];

  for (const task of tasks) {
    if (task.status === 'done' || !isValidISODate(task.deadlineDate)) continue;
    const proj = projectMap.get(task.projectId);
    const mnt = task.maintenanceProjectId
      ? maintenanceMap.get(task.maintenanceProjectId)
      : undefined;
    const dtStart = task.deadlineDate.replace(/-/g, '');
    const dtEnd = addDaysISO(task.deadlineDate, 1).replace(/-/g, '');
    const projectLabel = proj
      ? `${proj.code} ${proj.name}`
      : mnt
        ? `${mnt.code} ${mnt.name} (Maintenance)`
        : '';
    const summary = `[Deadline] ${task.title}${projectLabel ? ` (${projectLabel})` : ''}`;
    const planDates = getTaskPlanDates(task);
    const desc = `Priority: ${priorityLabel(task.priority)} | Planned: ${
      planDates.length > 0 ? planDates.join(', ') : 'Unset'
    }${task.notes ? ` | ${task.notes}` : ''}`;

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

  for (const meeting of meetings) {
    if (meeting.status === 'cancelled') continue;
    const proj = meeting.projectId ? projectMap.get(meeting.projectId) : undefined;
    const mnt = meeting.maintenanceProjectId
      ? maintenanceMap.get(meeting.maintenanceProjectId)
      : undefined;
    const datePart = meeting.meetingDate.replace(/-/g, '');
    const [hh = '09', mm = '00'] = (meeting.startTime || '09:00').split(':');
    const calc = calculateEndTimeHHMM(
      `${hh.padStart(2, '0')}:${mm.padStart(2, '0')}`,
      meeting.durationMinutes || 60
    );
    const endDatePart = calc.nextDay
      ? addDaysISO(meeting.meetingDate, 1).replace(/-/g, '')
      : datePart;
    const [endH = '10', endM = '00'] = (calc.endTime || '10:00').split(':');
    const dtStart = `${datePart}T${hh.padStart(2, '0')}${mm.padStart(2, '0')}00`;
    const dtEnd = `${endDatePart}T${endH.padStart(2, '0')}${endM.padStart(2, '0')}00`;
    const projectLabel = proj
      ? `${proj.code} ${proj.name}`
      : mnt
        ? `${mnt.code} ${mnt.name} (Maintenance)`
        : '';
    const summary = `[Meeting] ${meeting.title}${projectLabel ? ` (${projectLabel})` : ''}`;
    const descParts = [
      meeting.attendees ? `Attendees: ${meeting.attendees}` : '',
      meeting.notes || '',
    ].filter(Boolean);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${meeting.id}@freelancy.app`);
    lines.push(`DTSTART:${dtStart}`);
    lines.push(`DTEND:${dtEnd}`);
    lines.push(`SUMMARY:${summary.replace(/[\r\n]+/g, ' ')}`);
    if (meeting.location) {
      lines.push(`LOCATION:${meeting.location.replace(/[\r\n]+/g, ' ')}`);
    }
    if (descParts.length > 0) {
      lines.push(`DESCRIPTION:${descParts.join(' | ').replace(/[\r\n]+/g, ' ')}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  triggerFileDownload(lines.join('\r\n'), 'freelancy-schedule.ics', 'text/calendar;charset=utf-8;');
}
