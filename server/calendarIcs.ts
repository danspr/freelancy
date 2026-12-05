import type {
  DbMaintenanceProject,
  DbMeeting,
  DbProject,
  DbTask,
  DbVisit,
  DbWorkspaceState,
  StoredCalendarFeed,
} from './db.ts';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldIcsLine(line: string): string {
  const bytes = Buffer.from(line, 'utf8');
  if (bytes.length <= 75) return line;

  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of line) {
    const chBytes = Buffer.byteLength(ch, 'utf8');
    const limit = parts.length === 0 ? 75 : 74; // Continuation lines start with 1 space
    if (currentBytes + chBytes > limit && current.length > 0) {
      parts.push(parts.length === 0 ? current : ` ${current}`);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    parts.push(parts.length === 0 ? current : ` ${current}`);
  }
  return parts.join('\r\n');
}

function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function calculateEndTimeHHMM(
  startTime: string,
  durationMinutes: number
): { endTime: string; nextDay: boolean } {
  const [hh, mm] = TIME_RE.test(startTime)
    ? startTime.split(':').map(Number)
    : [9, 0];
  const total = hh * 60 + mm + Math.max(5, Math.round(durationMinutes || 60));
  const nextDay = total >= 24 * 60;
  const wrapped = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  const endH = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const endM = String(wrapped % 60).padStart(2, '0');
  return { endTime: `${endH}:${endM}`, nextDay };
}

function formatUtcTimestamp(isoOrDate?: string): string {
  const dt = isoOrDate ? new Date(isoOrDate) : new Date();
  const safe = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const y = safe.getUTCFullYear();
  const m = String(safe.getUTCMonth() + 1).padStart(2, '0');
  const d = String(safe.getUTCDate()).padStart(2, '0');
  const hh = String(safe.getUTCHours()).padStart(2, '0');
  const mm = String(safe.getUTCMinutes()).padStart(2, '0');
  const ss = String(safe.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function formatCurrencySimple(amount: number): string {
  return `Rp ${Math.round(amount || 0).toLocaleString('en-US')}`;
}

function getTaskPlanDatesList(task: DbTask): string[] {
  const raw = Array.isArray(task.planDates) && task.planDates.length > 0
    ? task.planDates
    : task.planDate
      ? [task.planDate]
      : [];
  return Array.from(
    new Set(raw.map((d) => d.trim()).filter((d) => ISO_DATE_RE.test(d)))
  ).sort((a, b) => a.localeCompare(b));
}

function matchesFeedScope(
  projectId: string | undefined,
  maintenanceProjectId: string | undefined,
  feed: StoredCalendarFeed,
  projectMap: Map<string, DbProject>,
  maintenanceMap: Map<string, DbMaintenanceProject>
): boolean {
  if (feed.projectId && feed.projectId !== 'all') {
    if (projectId === feed.projectId || maintenanceProjectId === feed.projectId) {
      return true;
    }
    return false;
  }

  if (feed.trackFilter === 'all') return true;

  if (projectId) {
    const project = projectMap.get(projectId);
    if (!project) return false;
    if (feed.trackFilter === 'fulltime_maintenance' || feed.trackFilter === 'fulltime') {
      return project.track === 'fulltime';
    }
    if (feed.trackFilter === 'freelance') {
      return project.track === 'freelance';
    }
    return false;
  }

  if (maintenanceProjectId) {
    if (!maintenanceMap.has(maintenanceProjectId)) return false;
    return (
      feed.trackFilter === 'fulltime_maintenance' ||
      feed.trackFilter === 'maintenance'
    );
  }

  return false;
}

function resolveProjectLabel(
  projectId: string | undefined,
  maintenanceProjectId: string | undefined,
  projectMap: Map<string, DbProject>,
  maintenanceMap: Map<string, DbMaintenanceProject>
): string {
  if (projectId) {
    const proj = projectMap.get(projectId);
    if (proj) return `${proj.code} ${proj.name}`;
  }
  if (maintenanceProjectId) {
    const mnt = maintenanceMap.get(maintenanceProjectId);
    if (mnt) return `${mnt.code} ${mnt.name} (Maintenance)`;
  }
  return '';
}

export function buildCalendarFeedIcs(
  feed: StoredCalendarFeed,
  workspace: DbWorkspaceState
): string {
  const projectMap = new Map(workspace.projects.map((p) => [p.id, p]));
  const maintenanceMap = new Map(
    workspace.maintenanceProjects.map((m) => [m.id, m])
  );
  const nowStamp = formatUtcTimestamp();

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Freelancy//Published Calendar Subscription//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(feed.name)}`,
    'X-WR-CALDESC:Subscribed schedule feed from Freelancy Workspace',
    'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
    'X-PUBLISHED-TTL:PT15M',
  ];

  const pushEvent = (eventLines: string[]) => {
    lines.push('BEGIN:VEVENT');
    for (const rawLine of eventLines) {
      lines.push(foldIcsLine(rawLine));
    }
    lines.push('END:VEVENT');
  };

  // Tasks: Planned dates & Deadlines
  for (const task of workspace.tasks) {
    if (!feed.includeCompleted && task.status === 'done') continue;
    if (
      !matchesFeedScope(
        task.projectId || undefined,
        task.maintenanceProjectId,
        feed,
        projectMap,
        maintenanceMap
      )
    ) {
      continue;
    }

    const projectLabel = resolveProjectLabel(
      task.projectId || undefined,
      task.maintenanceProjectId,
      projectMap,
      maintenanceMap
    );
    const planDates = getTaskPlanDatesList(task);
    const statusTag = task.status === 'done' ? '[Done] ' : '';
    const icsStatus = task.status === 'done' ? 'COMPLETED' : 'CONFIRMED';

    if (feed.includePlanned) {
      for (const planDate of planDates) {
        const dtStart = planDate.replace(/-/g, '');
        const dtEnd = addDaysISO(planDate, 1).replace(/-/g, '');
        const summary = `${statusTag}[Plan] ${task.title}${
          projectLabel ? ` (${projectLabel})` : ''
        }`;
        const descParts = [
          `Status: ${task.status}`,
          `Priority: ${task.priority}`,
          ISO_DATE_RE.test(task.deadlineDate) ? `Deadline: ${task.deadlineDate}` : '',
          task.notes ? `Notes: ${task.notes}` : '',
        ].filter(Boolean);

        pushEvent([
          `UID:plan-${task.id}-${planDate}@freelancy.app`,
          `DTSTAMP:${nowStamp}`,
          `CREATED:${formatUtcTimestamp(task.createdAt)}`,
          `DTSTART;VALUE=DATE:${dtStart}`,
          `DTEND;VALUE=DATE:${dtEnd}`,
          `SUMMARY:${escapeIcsText(summary)}`,
          `DESCRIPTION:${escapeIcsText(descParts.join(' | '))}`,
          `STATUS:${icsStatus}`,
          'CATEGORIES:Task Plan',
        ]);
      }
    }

    if (feed.includeDeadlines && ISO_DATE_RE.test(task.deadlineDate)) {
      const dtStart = task.deadlineDate.replace(/-/g, '');
      const dtEnd = addDaysISO(task.deadlineDate, 1).replace(/-/g, '');
      const summary = `${statusTag}[Deadline] ${task.title}${
        projectLabel ? ` (${projectLabel})` : ''
      }`;
      const descParts = [
        `Status: ${task.status}`,
        `Priority: ${task.priority}`,
        planDates.length > 0 ? `Planned: ${planDates.join(', ')}` : '',
        task.notes ? `Notes: ${task.notes}` : '',
      ].filter(Boolean);

      pushEvent([
        `UID:deadline-${task.id}@freelancy.app`,
        `DTSTAMP:${nowStamp}`,
        `CREATED:${formatUtcTimestamp(task.createdAt)}`,
        `DTSTART;VALUE=DATE:${dtStart}`,
        `DTEND;VALUE=DATE:${dtEnd}`,
        `SUMMARY:${escapeIcsText(summary)}`,
        `DESCRIPTION:${escapeIcsText(descParts.join(' | '))}`,
        `STATUS:${icsStatus}`,
        'CATEGORIES:Deadline',
      ]);
    }
  }

  // Customer Visits
  if (feed.includeVisits) {
    for (const visit of workspace.visits) {
      if (visit.status === 'cancelled') continue;
      if (!feed.includeCompleted && visit.status === 'completed') continue;
      if (!ISO_DATE_RE.test(visit.visitDate)) continue;
      if (!matchesFeedScope(visit.projectId, undefined, feed, projectMap, maintenanceMap)) {
        continue;
      }

      const projectLabel = resolveProjectLabel(
        visit.projectId,
        undefined,
        projectMap,
        maintenanceMap
      );
      const datePart = visit.visitDate.replace(/-/g, '');
      const startTime = TIME_RE.test(visit.visitTime) ? visit.visitTime : '09:00';
      const [hh, mm] = startTime.split(':');
      const calc = calculateEndTimeHHMM(startTime, 60);
      const endDatePart = calc.nextDay
        ? addDaysISO(visit.visitDate, 1).replace(/-/g, '')
        : datePart;
      const [endH, endM] = calc.endTime.split(':');

      const dtStart = `${datePart}T${hh}${mm}00`;
      const dtEnd = `${endDatePart}T${endH}${endM}00`;
      const statusTag = visit.status === 'completed' ? '[Done] ' : '';
      const summary = `${statusTag}[Visit] ${visit.customerName}${
        projectLabel ? ` (${projectLabel})` : ''
      }`;
      const totalTrip = (visit.gasCost || 0) + (visit.tollCost || 0);
      const descParts = [
        `Status: ${visit.status}`,
        `Vehicle: ${visit.vehicleType === 'car' ? 'Car' : 'Motorcycle'}`,
        totalTrip > 0 ? `Est. Trip Cost: ${formatCurrencySimple(totalTrip)}` : '',
        visit.purpose ? `Purpose: ${visit.purpose}` : '',
      ].filter(Boolean);

      const eventLines = [
        `UID:visit-${visit.id}@freelancy.app`,
        `DTSTAMP:${nowStamp}`,
        `CREATED:${formatUtcTimestamp(visit.createdAt)}`,
        `DTSTART:${dtStart}`,
        `DTEND:${dtEnd}`,
        `SUMMARY:${escapeIcsText(summary)}`,
        `DESCRIPTION:${escapeIcsText(descParts.join(' | '))}`,
        `STATUS:${visit.status === 'completed' ? 'COMPLETED' : 'CONFIRMED'}`,
        'CATEGORIES:Customer Visit',
      ];
      if (visit.location) {
        eventLines.push(`LOCATION:${escapeIcsText(visit.location)}`);
      }
      pushEvent(eventLines);
    }
  }

  // Meetings
  if (feed.includeMeetings) {
    for (const meeting of workspace.meetings) {
      if (meeting.status === 'cancelled') continue;
      if (!feed.includeCompleted && meeting.status === 'completed') continue;
      if (!ISO_DATE_RE.test(meeting.meetingDate)) continue;
      if (
        !matchesFeedScope(
          meeting.projectId,
          meeting.maintenanceProjectId,
          feed,
          projectMap,
          maintenanceMap
        )
      ) {
        continue;
      }

      const projectLabel = resolveProjectLabel(
        meeting.projectId,
        meeting.maintenanceProjectId,
        projectMap,
        maintenanceMap
      );
      const datePart = meeting.meetingDate.replace(/-/g, '');
      const startTime = TIME_RE.test(meeting.startTime) ? meeting.startTime : '09:00';
      const [hh, mm] = startTime.split(':');
      const calc = calculateEndTimeHHMM(startTime, meeting.durationMinutes || 60);
      const endDatePart = calc.nextDay
        ? addDaysISO(meeting.meetingDate, 1).replace(/-/g, '')
        : datePart;
      const [endH, endM] = calc.endTime.split(':');

      const dtStart = `${datePart}T${hh}${mm}00`;
      const dtEnd = `${endDatePart}T${endH}${endM}00`;
      const statusTag = meeting.status === 'completed' ? '[Done] ' : '';
      const summary = `${statusTag}[Meeting] ${meeting.title}${
        projectLabel ? ` (${projectLabel})` : ''
      }`;
      const descParts = [
        `Status: ${meeting.status}`,
        meeting.attendees ? `Attendees: ${meeting.attendees}` : '',
        meeting.notes || '',
      ].filter(Boolean);

      const eventLines = [
        `UID:meeting-${meeting.id}@freelancy.app`,
        `DTSTAMP:${nowStamp}`,
        `CREATED:${formatUtcTimestamp(meeting.createdAt)}`,
        `DTSTART:${dtStart}`,
        `DTEND:${dtEnd}`,
        `SUMMARY:${escapeIcsText(summary)}`,
        `STATUS:${meeting.status === 'completed' ? 'COMPLETED' : 'CONFIRMED'}`,
        'CATEGORIES:Meeting',
      ];
      if (meeting.location) {
        eventLines.push(`LOCATION:${escapeIcsText(meeting.location)}`);
      }
      if (descParts.length > 0) {
        eventLines.push(`DESCRIPTION:${escapeIcsText(descParts.join(' | '))}`);
      }
      pushEvent(eventLines);
    }
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
