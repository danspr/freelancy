import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  CustomerVisit,
  GoogleCalendarEvent,
  MaintenanceProject,
  Meeting,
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

export const SCOPES = ['https://www.googleapis.com/auth/calendar.events'];

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}

let isSigningIn = false;
// Access token is strictly cached in memory (never in localStorage or sessionStorage)
let cachedAccessToken: string | null = null;

export const initGoogleAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthCleared?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthCleared?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthCleared?.(null);
    }
  });
};

export const signInWithGoogleCalendar = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Calendar access token was not returned. Please try signing in again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const signOutGoogleCalendar = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
};

export const getAccessToken = (): string | null => cachedAccessToken;

export const clearCachedAccessToken = (): void => {
  cachedAccessToken = null;
};

async function calendarFetch<T>(
  url: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('GOOGLE_AUTH_EXPIRED');
  }

  if (res.status === 204) {
    return {} as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data?.error?.message || `Google Calendar request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export async function listCalendarEvents(
  accessToken: string,
  timeMinISO: string,
  timeMaxISO: string
): Promise<GoogleCalendarEvent[]> {
  const params = new URLSearchParams({
    timeMin: new Date(`${timeMinISO}T00:00:00`).toISOString(),
    timeMax: new Date(`${timeMaxISO}T23:59:59`).toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250',
  });

  const data = await calendarFetch<{ items?: GoogleCalendarEvent[] }>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    accessToken
  );

  return data.items ?? [];
}

function buildCalendarEventBody(
  task: Task,
  project?: Project,
  maintenanceProject?: MaintenanceProject
) {
  const projectLabel = project
    ? `${project.name} (${trackLabel(project.track)})`
    : maintenanceProject
      ? `${maintenanceProject.code} · ${maintenanceProject.name} (Maintenance)`
      : 'Project Task';
  const summarySuffix = project
    ? ` — ${project.name}`
    : maintenanceProject
      ? ` — ${maintenanceProject.name}`
      : '';
  const summary = `[Deadline] ${task.title}${summarySuffix}`;
  const planDates = getTaskPlanDates(task);
  const descriptionLines = [
    `Project: ${projectLabel}`,
    `Priority: ${priorityLabel(task.priority)}`,
    planDates.length > 0 ? `Planned Do Date(s): ${planDates.join(', ')}` : '',
    `Deadline Date: ${task.deadlineDate}`,
    task.notes ? `Notes: ${task.notes}` : '',
    'Synced from Freelancy Productivity Workspace',
  ].filter(Boolean);

  return {
    summary,
    description: descriptionLines.join('\n'),
    start: {
      date: task.deadlineDate,
    },
    end: {
      date: addDaysISO(task.deadlineDate, 1),
    },
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: 1440 }, // 24 hours before
      ],
    },
  };
}

export async function createDeadlineCalendarEvent(
  accessToken: string,
  task: Task,
  project?: Project,
  maintenanceProject?: MaintenanceProject
): Promise<GoogleCalendarEvent> {
  const body = buildCalendarEventBody(task, project, maintenanceProject);
  return calendarFetch<GoogleCalendarEvent>(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

export async function updateDeadlineCalendarEvent(
  accessToken: string,
  eventId: string,
  task: Task,
  project?: Project,
  maintenanceProject?: MaintenanceProject
): Promise<GoogleCalendarEvent> {
  const body = buildCalendarEventBody(task, project, maintenanceProject);
  return calendarFetch<GoogleCalendarEvent>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  );
}

export async function deleteDeadlineCalendarEvent(
  accessToken: string,
  eventId: string
): Promise<void> {
  await calendarFetch<void>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    accessToken,
    {
      method: 'DELETE',
    }
  );
}

function buildVisitCalendarEventBody(visit: CustomerVisit, project?: Project) {
  const projectLabel = project
    ? `${project.code} · ${project.name} (${trackLabel(project.track)})`
    : 'Customer Visit';
  const summary = `[Visit] ${visit.customerName}${project ? ` — ${project.name}` : ''}`;
  const totalTripCost = visit.gasCost + visit.tollCost;
  const descriptionLines = [
    `Project: ${projectLabel}`,
    `Vehicle: ${visit.vehicleType === 'car' ? 'Car' : 'Motorcycle'}`,
    `Trip Cost: ${formatCurrency(totalTripCost)} (Gas/Oil: ${formatCurrency(visit.gasCost)}, Toll: ${formatCurrency(visit.tollCost)})`,
    visit.purpose ? `Purpose: ${visit.purpose}` : '',
    'Synced from Freelancy Productivity Workspace',
  ].filter(Boolean);

  const timeStr = visit.visitTime && /^\d{2}:\d{2}$/.test(visit.visitTime) ? visit.visitTime : '09:00';
  const startDateObj = new Date(`${visit.visitDate}T${timeStr}:00`);
  const endDateObj = new Date(startDateObj.getTime() + 60 * 60 * 1000);

  return {
    summary,
    location: visit.location || undefined,
    description: descriptionLines.join('\n'),
    start: {
      dateTime: startDateObj.toISOString(),
    },
    end: {
      dateTime: endDateObj.toISOString(),
    },
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: 1440 },
        { method: 'popup', minutes: 60 },
      ],
    },
  };
}

export async function createVisitCalendarEvent(
  accessToken: string,
  visit: CustomerVisit,
  project?: Project
): Promise<GoogleCalendarEvent> {
  const body = buildVisitCalendarEventBody(visit, project);
  return calendarFetch<GoogleCalendarEvent>(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

export async function updateVisitCalendarEvent(
  accessToken: string,
  eventId: string,
  visit: CustomerVisit,
  project?: Project
): Promise<GoogleCalendarEvent> {
  const body = buildVisitCalendarEventBody(visit, project);
  return calendarFetch<GoogleCalendarEvent>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  );
}

export async function deleteVisitCalendarEvent(
  accessToken: string,
  eventId: string
): Promise<void> {
  return deleteDeadlineCalendarEvent(accessToken, eventId);
}

function buildMeetingCalendarEventBody(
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
  const summary = `[Meeting] ${meeting.title}${suffix}`;
  const descriptionLines = [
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
    summary,
    location: meeting.location || undefined,
    description: descriptionLines.join('\n'),
    start: {
      dateTime: startDateObj.toISOString(),
    },
    end: {
      dateTime: endDateObj.toISOString(),
    },
    reminders: {
      useDefault: false,
      overrides: [{ method: 'popup', minutes: 15 }],
    },
  };
}

export async function createMeetingCalendarEvent(
  accessToken: string,
  meeting: Meeting,
  project?: Project,
  maintenanceProject?: MaintenanceProject
): Promise<GoogleCalendarEvent> {
  const body = buildMeetingCalendarEventBody(meeting, project, maintenanceProject);
  return calendarFetch<GoogleCalendarEvent>(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

export async function updateMeetingCalendarEvent(
  accessToken: string,
  eventId: string,
  meeting: Meeting,
  project?: Project,
  maintenanceProject?: MaintenanceProject
): Promise<GoogleCalendarEvent> {
  const body = buildMeetingCalendarEventBody(meeting, project, maintenanceProject);
  return calendarFetch<GoogleCalendarEvent>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  );
}

export async function deleteMeetingCalendarEvent(
  accessToken: string,
  eventId: string
): Promise<void> {
  return deleteDeadlineCalendarEvent(accessToken, eventId);
}
