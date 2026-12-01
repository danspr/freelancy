import {
  CustomerVisit,
  MaintenanceProject,
  Meeting,
  OutlookCalendarEvent,
  OutlookUser,
  Project,
  Task,
} from '../types';
import {
  addDaysISO,
  formatCurrency,
  getTaskPlanDates,
  priorityLabel,
  trackLabel,
} from '../utils/format';
import { getLocalSessionToken } from './localAuth';

// Session token is held strictly in JS memory (never localStorage or sessionStorage)
let cachedOutlookSessionToken: string | null = null;
let cachedOutlookUser: OutlookUser | null = null;

export function setOutlookSession(token: string | null, user: OutlookUser | null): void {
  cachedOutlookSessionToken = token;
  cachedOutlookUser = user;
}

export function getOutlookSessionToken(): string | null {
  return cachedOutlookSessionToken;
}

export function getOutlookUser(): OutlookUser | null {
  return cachedOutlookUser;
}

export interface OutlookConfigStatus {
  configured: boolean;
  redirectUri: string;
}

export async function fetchOutlookConfig(): Promise<OutlookConfigStatus> {
  const res = await fetch('/api/outlook/config');
  if (!res.ok) {
    return {
      configured: false,
      redirectUri: `${window.location.origin}/auth/outlook/callback`,
    };
  }
  return (await res.json()) as OutlookConfigStatus;
}

export async function fetchOutlookAuthUrl(): Promise<{
  url?: string;
  configured?: boolean;
  redirectUri?: string;
  error?: string;
}> {
  const appToken = getLocalSessionToken();
  const res = await fetch('/api/outlook/auth/url', {
    credentials: 'include',
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
      ...(appToken ? { 'X-App-Session': appToken } : {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      configured: false,
      redirectUri: data.redirectUri,
      error: data.error || 'Outlook OAuth is not configured.',
    };
  }
  return data;
}

export async function signOutOutlook(): Promise<void> {
  const token = cachedOutlookSessionToken;
  cachedOutlookSessionToken = null;
  cachedOutlookUser = null;
  if (token) {
    await fetch('/api/outlook/logout', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        Authorization: `Bearer ${token}`,
      },
    }).catch(() => undefined);
  }
}

async function outlookApiFetch<T>(
  path: string,
  sessionToken: string,
  options: RequestInit = {}
): Promise<T> {
  const appToken = getLocalSessionToken();
  const res = await fetch(path, {
    ...options,
    credentials: 'include',
    headers: {
      Authorization: `Bearer ${sessionToken}`,
      'X-Requested-With': 'XMLHttpRequest',
      ...(appToken ? { 'X-App-Session': appToken } : {}),
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    cachedOutlookSessionToken = null;
    cachedOutlookUser = null;
    throw new Error('OUTLOOK_AUTH_EXPIRED');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Outlook Calendar request failed (${res.status})`);
  }
  return data as T;
}

export async function listOutlookEvents(
  sessionToken: string,
  startISO: string,
  endISO: string
): Promise<OutlookCalendarEvent[]> {
  const params = new URLSearchParams({ start: startISO, end: endISO });
  const data = await outlookApiFetch<{ events?: OutlookCalendarEvent[] }>(
    `/api/outlook/events?${params.toString()}`,
    sessionToken
  );
  return data.events ?? [];
}

function buildOutlookDeadlinePayload(
  task: Task,
  project?: Project,
  maintenanceProject?: MaintenanceProject
) {
  const projectLabel = project
    ? `${project.code} · ${project.name} (${trackLabel(project.track)})`
    : maintenanceProject
      ? `${maintenanceProject.code} · ${maintenanceProject.name} (Maintenance)`
      : 'Project Task';
  const subjectSuffix = project
    ? ` — ${project.name}`
    : maintenanceProject
      ? ` — ${maintenanceProject.name}`
      : '';
  const subject = `[Deadline] ${task.title}${subjectSuffix}`;
  const planDates = getTaskPlanDates(task);
  const lines = [
    `Project: ${projectLabel}`,
    `Priority: ${priorityLabel(task.priority)}`,
    planDates.length > 0 ? `Planned Do Date(s): ${planDates.join(', ')}` : '',
    `Deadline Date: ${task.deadlineDate}`,
    task.notes ? `Notes: ${task.notes}` : '',
    'Synced from Freelancy Productivity Workspace',
  ].filter(Boolean);

  return {
    subject,
    body: {
      contentType: 'text',
      content: lines.join('\n'),
    },
    isAllDay: true,
    start: {
      dateTime: `${task.deadlineDate}T00:00:00`,
      timeZone: 'UTC',
    },
    end: {
      dateTime: `${addDaysISO(task.deadlineDate, 1)}T00:00:00`,
      timeZone: 'UTC',
    },
    isReminderOn: true,
    reminderMinutesBeforeStart: 1440,
  };
}

function buildOutlookVisitPayload(visit: CustomerVisit, project?: Project) {
  const projectLabel = project
    ? `${project.code} · ${project.name} (${trackLabel(project.track)})`
    : 'Customer Visit';
  const subject = `[Visit] ${visit.customerName}${project ? ` — ${project.name}` : ''}`;
  const totalTripCost = visit.gasCost + visit.tollCost;
  const lines = [
    `Project: ${projectLabel}`,
    `Vehicle: ${visit.vehicleType === 'car' ? 'Car' : 'Motorcycle'}`,
    `Trip Cost: ${formatCurrency(totalTripCost)} (Gas/Oil: ${formatCurrency(
      visit.gasCost
    )}, Toll: ${formatCurrency(visit.tollCost)})`,
    visit.purpose ? `Purpose: ${visit.purpose}` : '',
    'Synced from Freelancy Productivity Workspace',
  ].filter(Boolean);

  const timeStr =
    visit.visitTime && /^\d{2}:\d{2}$/.test(visit.visitTime) ? visit.visitTime : '09:00';
  const startDateObj = new Date(`${visit.visitDate}T${timeStr}:00`);
  const endDateObj = new Date(startDateObj.getTime() + 60 * 60 * 1000);

  return {
    subject,
    location: visit.location ? { displayName: visit.location } : undefined,
    body: {
      contentType: 'text',
      content: lines.join('\n'),
    },
    isAllDay: false,
    start: {
      dateTime: startDateObj.toISOString(),
      timeZone: 'UTC',
    },
    end: {
      dateTime: endDateObj.toISOString(),
      timeZone: 'UTC',
    },
    isReminderOn: true,
    reminderMinutesBeforeStart: 60,
  };
}

export async function createDeadlineOutlookEvent(
  sessionToken: string,
  task: Task,
  project?: Project,
  maintenanceProject?: MaintenanceProject
): Promise<OutlookCalendarEvent> {
  const data = await outlookApiFetch<{ event: OutlookCalendarEvent }>(
    '/api/outlook/events',
    sessionToken,
    {
      method: 'POST',
      body: JSON.stringify(buildOutlookDeadlinePayload(task, project, maintenanceProject)),
    }
  );
  return data.event;
}

export async function updateDeadlineOutlookEvent(
  sessionToken: string,
  eventId: string,
  task: Task,
  project?: Project,
  maintenanceProject?: MaintenanceProject
): Promise<OutlookCalendarEvent> {
  const data = await outlookApiFetch<{ event: OutlookCalendarEvent }>(
    `/api/outlook/events/${encodeURIComponent(eventId)}`,
    sessionToken,
    {
      method: 'PATCH',
      body: JSON.stringify(buildOutlookDeadlinePayload(task, project, maintenanceProject)),
    }
  );
  return data.event;
}

export async function createVisitOutlookEvent(
  sessionToken: string,
  visit: CustomerVisit,
  project?: Project
): Promise<OutlookCalendarEvent> {
  const data = await outlookApiFetch<{ event: OutlookCalendarEvent }>(
    '/api/outlook/events',
    sessionToken,
    {
      method: 'POST',
      body: JSON.stringify(buildOutlookVisitPayload(visit, project)),
    }
  );
  return data.event;
}

export async function updateVisitOutlookEvent(
  sessionToken: string,
  eventId: string,
  visit: CustomerVisit,
  project?: Project
): Promise<OutlookCalendarEvent> {
  const data = await outlookApiFetch<{ event: OutlookCalendarEvent }>(
    `/api/outlook/events/${encodeURIComponent(eventId)}`,
    sessionToken,
    {
      method: 'PATCH',
      body: JSON.stringify(buildOutlookVisitPayload(visit, project)),
    }
  );
  return data.event;
}

function buildOutlookMeetingPayload(
  meeting: Meeting,
  project?: Project,
  maintenanceProject?: MaintenanceProject
) {
  const projectLabel = project
    ? `${project.code} · ${project.name} (${trackLabel(project.track)})`
    : maintenanceProject
      ? `${maintenanceProject.code} · ${maintenanceProject.name} (Maintenance)`
      : 'Standalone Meeting';
  const suffix = project
    ? ` — ${project.name}`
    : maintenanceProject
      ? ` — ${maintenanceProject.name}`
      : '';
  const subject = `[Meeting] ${meeting.title}${suffix}`;
  const lines = [
    `Project: ${projectLabel}`,
    meeting.attendees ? `Attendees: ${meeting.attendees}` : '',
    meeting.notes ? `Agenda / Notes: ${meeting.notes}` : '',
    'Synced from Freelancy Productivity Workspace',
  ].filter(Boolean);

  const timeStr =
    meeting.startTime && /^\d{2}:\d{2}$/.test(meeting.startTime)
      ? meeting.startTime
      : '09:00';
  const startDateObj = new Date(`${meeting.meetingDate}T${timeStr}:00`);
  const durationMs = Math.max(5, meeting.durationMinutes || 60) * 60 * 1000;
  const endDateObj = new Date(startDateObj.getTime() + durationMs);

  return {
    subject,
    location: meeting.location ? { displayName: meeting.location } : undefined,
    body: {
      contentType: 'text',
      content: lines.join('\n'),
    },
    isAllDay: false,
    start: {
      dateTime: startDateObj.toISOString(),
      timeZone: 'UTC',
    },
    end: {
      dateTime: endDateObj.toISOString(),
      timeZone: 'UTC',
    },
    isReminderOn: true,
    reminderMinutesBeforeStart: 15,
  };
}

export async function createMeetingOutlookEvent(
  sessionToken: string,
  meeting: Meeting,
  project?: Project,
  maintenanceProject?: MaintenanceProject
): Promise<OutlookCalendarEvent> {
  const data = await outlookApiFetch<{ event: OutlookCalendarEvent }>(
    '/api/outlook/events',
    sessionToken,
    {
      method: 'POST',
      body: JSON.stringify(buildOutlookMeetingPayload(meeting, project, maintenanceProject)),
    }
  );
  return data.event;
}

export async function updateMeetingOutlookEvent(
  sessionToken: string,
  eventId: string,
  meeting: Meeting,
  project?: Project,
  maintenanceProject?: MaintenanceProject
): Promise<OutlookCalendarEvent> {
  const data = await outlookApiFetch<{ event: OutlookCalendarEvent }>(
    `/api/outlook/events/${encodeURIComponent(eventId)}`,
    sessionToken,
    {
      method: 'PATCH',
      body: JSON.stringify(buildOutlookMeetingPayload(meeting, project, maintenanceProject)),
    }
  );
  return data.event;
}

export async function deleteOutlookEvent(
  sessionToken: string,
  eventId: string
): Promise<void> {
  await outlookApiFetch<{ ok: boolean }>(
    `/api/outlook/events/${encodeURIComponent(eventId)}`,
    sessionToken,
    {
      method: 'DELETE',
    }
  );
}
