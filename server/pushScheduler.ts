import net from 'net';
import {
  generateVAPIDKeys,
  sendNotification,
  setVapidDetails,
} from 'web-push';
import {
  deletePushSubscriptionById,
  getOrCreateVapidKeys,
  hasPushDeliveryBeenSent,
  listAllActivePushSubscriptions,
  markReminderAlertSent,
  pruneOldPushDeliveryLogs,
  readWorkspaceFromDb,
  recordPushDeliverySent,
  touchPushSubscriptionLastUsed,
  type DbReminderAlert,
  type StoredPushSubscription,
  type VapidKeyPair,
} from './db.ts';

export interface PushNotificationPayload {
  title: string;
  body: string;
  tag: string;
  url: string;
  section?: string;
  reminderId?: string;
  taskId?: string;
  projectId?: string;
  requireInteraction?: boolean;
}

let vapidKeysCache: VapidKeyPair | null = null;
let vapidInitialized = false;

export function ensureVapidConfigured(): VapidKeyPair {
  if (vapidInitialized && vapidKeysCache) {
    return vapidKeysCache;
  }

  const envPub = process.env.VAPID_PUBLIC_KEY?.trim() || '';
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim() || '';
  const keys: VapidKeyPair =
    envPub && envPriv
      ? { publicKey: envPub, privateKey: envPriv }
      : getOrCreateVapidKeys(() => generateVAPIDKeys());

  const rawSubject = process.env.VAPID_SUBJECT?.trim() || '';
  const subject =
    rawSubject.startsWith('mailto:') || rawSubject.startsWith('https://')
      ? rawSubject
      : 'mailto:notifications@freelancy.local';

  setVapidDetails(subject, keys.publicKey, keys.privateKey);
  vapidKeysCache = keys;
  vapidInitialized = true;
  return keys;
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    return true;
  }
  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    const parts = host.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  } else if (ipVersion === 6) {
    if (host === '::1' || host === '::' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
      return true;
    }
  }
  return false;
}

export function validatePushEndpointUrl(rawEndpoint: unknown): string | null {
  if (typeof rawEndpoint !== 'string') return null;
  const trimmed = rawEndpoint.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function validatePushKeyString(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 16 || trimmed.length > 512) return null;
  if (!/^[A-Za-z0-9_-]+=*$/.test(trimmed)) return null;
  return trimmed;
}

export async function sendWebPushToSubscription(
  sub: StoredPushSubscription,
  payload: PushNotificationPayload
): Promise<{ ok: boolean; removed?: boolean; error?: string }> {
  ensureVapidConfigured();
  try {
    await sendNotification(
      {
        endpoint: sub.endpoint,
        keys: {
          p256dh: sub.p256dh,
          auth: sub.auth,
        },
      },
      JSON.stringify(payload),
      { TTL: 3600 }
    );
    touchPushSubscriptionLastUsed(sub.id, new Date().toISOString());
    return { ok: true };
  } catch (err: unknown) {
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err
        ? Number((err as { statusCode?: unknown }).statusCode)
        : 0;
    if (statusCode === 404 || statusCode === 410) {
      deletePushSubscriptionById(sub.id);
      return { ok: false, removed: true, error: `Push subscription expired (${statusCode})` };
    }
    const message = err instanceof Error ? err.message : 'Push delivery failed';
    return { ok: false, error: message };
  }
}

export async function sendPushNotificationToSubscriptions(
  subs: StoredPushSubscription[],
  payload: PushNotificationPayload
): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;
  for (const sub of subs) {
    const result = await sendWebPushToSubscription(sub, payload);
    if (result.ok) {
      sent += 1;
    } else {
      failed += 1;
    }
  }
  return { sent, failed };
}

interface LocalWallClock {
  dateISO: string;
  hhmm: string;
  minutesOfDay: number;
  dayOfWeek: number; // 0 = Sun .. 6 = Sat
  utcEquivalentMs: number;
}

function getLocalWallClock(nowUtcMs: number, tzOffsetMinutes: number): LocalWallClock {
  const safeOffset = Math.max(-840, Math.min(840, Math.round(tzOffsetMinutes)));
  const localMs = nowUtcMs - safeOffset * 60_000;
  const d = new Date(localMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hours = d.getUTCHours();
  const mins = d.getUTCMinutes();
  return {
    dateISO: `${year}-${month}-${day}`,
    hhmm: `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`,
    minutesOfDay: hours * 60 + mins,
    dayOfWeek: d.getUTCDay(),
    utcEquivalentMs: localMs,
  };
}

function parseWallDateTimeMs(dateISO: string, hhmm: string): number {
  const [y, m, d] = dateISO.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
}

function parseDateDayOfWeek(dateISO: string): number {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay();
}

function parseHHMMMinutes(hhmm: string): number | null {
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function getDueReminderOccurrenceKey(
  rem: DbReminderAlert,
  nowUtcMs: number
): string | null {
  if (!rem.enabled) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rem.remindDate)) return null;
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(rem.remindTime)) return null;

  const clock = getLocalWallClock(nowUtcMs, rem.timezoneOffsetMinutes);

  if (rem.repeat === 'none') {
    const scheduledMs = parseWallDateTimeMs(rem.remindDate, rem.remindTime);
    const diffMs = clock.utcEquivalentMs - scheduledMs;
    // Trigger once at or after scheduled time within a 24h catch-up window
    if (diffMs >= 0 && diffMs <= 24 * 60 * 60 * 1000) {
      return `${rem.remindDate}T${rem.remindTime}`;
    }
    return null;
  }

  if (clock.dateISO < rem.remindDate) return null;
  if (clock.hhmm < rem.remindTime) return null;

  // Catch-up window for repeating reminders: same day within 6 hours of remindTime
  const remindMins = parseHHMMMinutes(rem.remindTime);
  if (remindMins === null || clock.minutesOfDay - remindMins > 360) {
    return null;
  }

  if (rem.repeat === 'daily') {
    return `${clock.dateISO}T${rem.remindTime}`;
  }

  if (rem.repeat === 'weekdays') {
    if (clock.dayOfWeek >= 1 && clock.dayOfWeek <= 5) {
      return `${clock.dateISO}T${rem.remindTime}`;
    }
    return null;
  }

  if (rem.repeat === 'weekly') {
    if (clock.dayOfWeek === parseDateDayOfWeek(rem.remindDate)) {
      return `${clock.dateISO}T${rem.remindTime}`;
    }
    return null;
  }

  return null;
}

function addDaysToDateISO(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 1970, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

let schedulerTickRunning = false;
let lastPruneMs = 0;

export async function evaluateAndDispatchBackgroundReminders(): Promise<void> {
  if (schedulerTickRunning) return;
  schedulerTickRunning = true;

  try {
    const subscriptions = listAllActivePushSubscriptions();
    if (subscriptions.length === 0) return;

    const nowUtcMs = Date.now();
    const nowISO = new Date(nowUtcMs).toISOString();

    if (nowUtcMs - lastPruneMs > 6 * 60 * 60 * 1000) {
      lastPruneMs = nowUtcMs;
      const cutoffISO = new Date(nowUtcMs - 14 * 24 * 60 * 60 * 1000).toISOString();
      pruneOldPushDeliveryLogs(cutoffISO);
    }

    const workspace = readWorkspaceFromDb();
    const taskMap = new Map(workspace.tasks.map((t) => [t.id, t]));
    const projectMap = new Map(workspace.projects.map((p) => [p.id, p]));

    // 1. Optional Custom Reminder Alerts (if any exist)
    for (const rem of workspace.reminders) {
      const occKey = getDueReminderOccurrenceKey(rem, nowUtcMs);
      if (!occKey) continue;

      const deliveryKey = `rem:${rem.id}:${occKey}`;
      if (rem.lastSentKey === occKey || hasPushDeliveryBeenSent(deliveryKey)) {
        continue;
      }

      const linkedTask = rem.taskId ? taskMap.get(rem.taskId) : undefined;
      if (rem.repeat === 'none' && linkedTask && linkedTask.status === 'done') {
        continue;
      }

      recordPushDeliverySent(deliveryKey, nowISO);
      markReminderAlertSent(rem.id, nowISO, occKey);

      const linkedProject =
        (rem.projectId ? projectMap.get(rem.projectId) : undefined) ||
        (linkedTask?.projectId ? projectMap.get(linkedTask.projectId) : undefined);

      const contextParts: string[] = [];
      if (linkedProject) {
        contextParts.push(`${linkedProject.code} · ${linkedProject.name}`);
      }
      if (linkedTask) {
        contextParts.push(`Task: ${linkedTask.title}`);
      }
      if (rem.message.trim()) {
        contextParts.push(rem.message.trim());
      }

      const body =
        contextParts.length > 0
          ? contextParts.join(' — ')
          : `Scheduled reminder for ${rem.remindTime}`;

      await sendPushNotificationToSubscriptions(subscriptions, {
        title: rem.title,
        body,
        tag: `freelancy-rem-${rem.id}`,
        url: linkedProject
          ? `/?section=projects&projectId=${encodeURIComponent(linkedProject.id)}`
          : linkedTask
            ? '/?section=tasks'
            : '/?section=daily_tasks',
        section: linkedProject ? 'projects' : linkedTask ? 'tasks' : 'daily_tasks',
        reminderId: rem.id,
        taskId: rem.taskId,
        projectId: linkedProject?.id ?? rem.projectId,
        requireInteraction: true,
      });
    }

    // 2. Automatic Background Reminders (driven directly by Plan Dates, Deadlines, Meetings & Customer Visits)
    if (!workspace.settings.backgroundTaskRemindersEnabled) {
      return;
    }

    const subsByTz = new Map<number, StoredPushSubscription[]>();
    for (const sub of subscriptions) {
      const tz = Number.isFinite(sub.timezoneOffsetMinutes)
        ? Math.round(sub.timezoneOffsetMinutes)
        : workspace.settings.timezoneOffsetMinutes;
      const list = subsByTz.get(tz) ?? [];
      list.push(sub);
      subsByTz.set(tz, list);
    }

    const activeOpenTasks = workspace.tasks.filter((t) => {
      if (t.status === 'done') return false;
      const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
      return proj?.status !== 'archived';
    });

    const leadDays = Math.max(0, Math.min(30, Math.round(workspace.settings.deadlineLeadDays ?? 3)));
    const meetingLeadMins = Math.max(5, Math.min(240, Math.round(workspace.settings.meetingLeadMinutes ?? 15)));
    const visitLeadMins = Math.max(5, Math.min(240, Math.round(workspace.settings.visitLeadMinutes ?? 30)));

    for (const [tzOffset, tzSubs] of subsByTz.entries()) {
      const clock = getLocalWallClock(nowUtcMs, tzOffset);
      const digestTime = /^([01]\d|2[0-3]):([0-5]\d)$/.test(
        workspace.settings.dailyDigestTime
      )
        ? workspace.settings.dailyDigestTime
        : '08:30';
      const digestMins = parseHHMMMinutes(digestTime) ?? 8 * 60 + 30;
      const inMorningWindow =
        clock.minutesOfDay >= digestMins &&
        clock.minutesOfDay - digestMins <= 240;

      // 2a. Tasks to do today based on Plan Date + Daily Checklist
      if (inMorningWindow && workspace.settings.remindPlannedTasksEnabled !== false) {
        const plannedKey = `auto:planned_tasks:${clock.dateISO}:${tzOffset}`;
        if (!hasPushDeliveryBeenSent(plannedKey)) {
          const plannedTitles: string[] = [];
          for (const t of activeOpenTasks) {
            const dates =
              Array.isArray(t.planDates) && t.planDates.length > 0
                ? t.planDates
                : t.planDate
                  ? [t.planDate]
                  : [];
            if (dates.includes(clock.dateISO)) {
              plannedTitles.push(t.title);
            }
          }
          for (const d of workspace.dailyTasks) {
            if (!d.done && d.date === clock.dateISO) {
              plannedTitles.push(d.title);
            }
          }

          recordPushDeliverySent(plannedKey, nowISO);
          if (plannedTitles.length > 0) {
            const preview = plannedTitles.slice(0, 3).join(', ');
            const extra =
              plannedTitles.length > 3 ? ` +${plannedTitles.length - 3} more` : '';
            await sendPushNotificationToSubscriptions(tzSubs, {
              title: `${plannedTitles.length} task${plannedTitles.length === 1 ? '' : 's'} planned today`,
              body: `${preview}${extra}`,
              tag: `freelancy-planned-${clock.dateISO}`,
              url: '/?section=daily_tasks',
              section: 'daily_tasks',
            });
          }
        }
      }

      // 2b. Task Deadlines (overdue, due today, and upcoming within deadlineLeadDays)
      if (inMorningWindow && workspace.settings.remindDeadlinesEnabled !== false) {
        const deadlineKey = `auto:deadlines:${clock.dateISO}:${tzOffset}`;
        if (!hasPushDeliveryBeenSent(deadlineKey)) {
          const leadCutoffISO = addDaysToDateISO(clock.dateISO, leadDays);
          const overdueTasks = activeOpenTasks.filter(
            (t) => /^\d{4}-\d{2}-\d{2}$/.test(t.deadlineDate) && t.deadlineDate < clock.dateISO
          );
          const dueTodayTasks = activeOpenTasks.filter(
            (t) => t.deadlineDate === clock.dateISO
          );
          const dueSoonTasks = activeOpenTasks.filter(
            (t) =>
              /^\d{4}-\d{2}-\d{2}$/.test(t.deadlineDate) &&
              t.deadlineDate > clock.dateISO &&
              t.deadlineDate <= leadCutoffISO
          );

          const totalDeadlines =
            overdueTasks.length + dueTodayTasks.length + dueSoonTasks.length;

          recordPushDeliverySent(deadlineKey, nowISO);
          if (totalDeadlines > 0) {
            const summaryParts: string[] = [];
            if (overdueTasks.length > 0) summaryParts.push(`${overdueTasks.length} overdue`);
            if (dueTodayTasks.length > 0) summaryParts.push(`${dueTodayTasks.length} due today`);
            if (dueSoonTasks.length > 0) summaryParts.push(`${dueSoonTasks.length} due soon`);

            const ordered = [...overdueTasks, ...dueTodayTasks, ...dueSoonTasks];
            const preview = ordered
              .slice(0, 3)
              .map((t) => {
                const tag =
                  t.deadlineDate < clock.dateISO
                    ? 'Overdue'
                    : t.deadlineDate === clock.dateISO
                      ? 'Today'
                      : t.deadlineDate;
                return `${t.title} (${tag})`;
              })
              .join(', ');
            const extra = ordered.length > 3 ? ` +${ordered.length - 3} more` : '';

            await sendPushNotificationToSubscriptions(tzSubs, {
              title: `Task deadlines: ${summaryParts.join(', ')}`,
              body: `${preview}${extra}`,
              tag: `freelancy-deadlines-${clock.dateISO}`,
              url: '/?section=tasks',
              section: 'tasks',
              requireInteraction: overdueTasks.length > 0 || dueTodayTasks.length > 0,
            });
          }
        }
      }

      // 2c. Scheduled Meetings (morning summary + configurable pre-meeting reminder)
      if (workspace.settings.remindMeetingsEnabled !== false) {
        if (inMorningWindow) {
          const meetingsTodayKey = `auto:meetings_today:${clock.dateISO}:${tzOffset}`;
          if (!hasPushDeliveryBeenSent(meetingsTodayKey)) {
            const todaysMeetings = workspace.meetings
              .filter((m) => {
                if (m.status !== 'scheduled' || m.meetingDate !== clock.dateISO) return false;
                const mins = parseHHMMMinutes(m.startTime);
                return mins !== null && mins >= clock.minutesOfDay;
              })
              .sort((a, b) => a.startTime.localeCompare(b.startTime));

            recordPushDeliverySent(meetingsTodayKey, nowISO);
            if (todaysMeetings.length > 0) {
              const preview = todaysMeetings
                .slice(0, 3)
                .map((m) => `${m.startTime} ${m.title}`)
                .join(', ');
              const extra =
                todaysMeetings.length > 3 ? ` +${todaysMeetings.length - 3} more` : '';
              await sendPushNotificationToSubscriptions(tzSubs, {
                title: `${todaysMeetings.length} meeting${todaysMeetings.length === 1 ? '' : 's'} scheduled today`,
                body: `${preview}${extra}`,
                tag: `freelancy-meetings-today-${clock.dateISO}`,
                url: '/?section=daily_tasks',
                section: 'daily_tasks',
              });
            }
          }
        }

        for (const m of workspace.meetings) {
          if (m.status !== 'scheduled' || m.meetingDate !== clock.dateISO) continue;
          const startMins = parseHHMMMinutes(m.startTime);
          if (startMins === null) continue;
          const minsUntil = startMins - clock.minutesOfDay;
          if (minsUntil >= 0 && minsUntil <= meetingLeadMins) {
            const meetingKey = `auto:meeting:${m.id}:${m.meetingDate}:${tzOffset}`;
            if (!hasPushDeliveryBeenSent(meetingKey)) {
              recordPushDeliverySent(meetingKey, nowISO);
              const proj = m.projectId ? projectMap.get(m.projectId) : undefined;
              await sendPushNotificationToSubscriptions(tzSubs, {
                title:
                  minsUntil <= 1
                    ? `Meeting starting now: ${m.title}`
                    : `Meeting in ${minsUntil} min: ${m.title}`,
                body: `${m.startTime}${proj ? ` · ${proj.name}` : ''}${m.location ? ` · ${m.location}` : ''}`,
                tag: `freelancy-meeting-${m.id}`,
                url: '/?section=daily_tasks',
                section: 'daily_tasks',
                projectId: m.projectId,
                requireInteraction: true,
              });
            }
          }
        }
      }

      // 2d. Scheduled Customer Visits (morning summary + configurable pre-visit reminder)
      if (workspace.settings.remindVisitsEnabled !== false) {
        if (inMorningWindow) {
          const visitsTodayKey = `auto:visits_today:${clock.dateISO}:${tzOffset}`;
          if (!hasPushDeliveryBeenSent(visitsTodayKey)) {
            const todaysVisits = workspace.visits
              .filter((v) => {
                if (v.status !== 'scheduled' || v.visitDate !== clock.dateISO) return false;
                const mins = parseHHMMMinutes(v.visitTime);
                return mins !== null && mins >= clock.minutesOfDay;
              })
              .sort((a, b) => a.visitTime.localeCompare(b.visitTime));

            recordPushDeliverySent(visitsTodayKey, nowISO);
            if (todaysVisits.length > 0) {
              const preview = todaysVisits
                .slice(0, 3)
                .map((v) => `${v.visitTime} ${v.customerName}`)
                .join(', ');
              const extra =
                todaysVisits.length > 3 ? ` +${todaysVisits.length - 3} more` : '';
              await sendPushNotificationToSubscriptions(tzSubs, {
                title: `${todaysVisits.length} customer visit${todaysVisits.length === 1 ? '' : 's'} today`,
                body: `${preview}${extra}`,
                tag: `freelancy-visits-today-${clock.dateISO}`,
                url: '/?section=visits',
                section: 'visits',
              });
            }
          }
        }

        for (const v of workspace.visits) {
          if (v.status !== 'scheduled' || v.visitDate !== clock.dateISO) continue;
          const startMins = parseHHMMMinutes(v.visitTime);
          if (startMins === null) continue;
          const minsUntil = startMins - clock.minutesOfDay;
          if (minsUntil >= 0 && minsUntil <= visitLeadMins) {
            const visitKey = `auto:visit:${v.id}:${v.visitDate}:${tzOffset}`;
            if (!hasPushDeliveryBeenSent(visitKey)) {
              recordPushDeliverySent(visitKey, nowISO);
              const proj = projectMap.get(v.projectId);
              await sendPushNotificationToSubscriptions(tzSubs, {
                title:
                  minsUntil <= 1
                    ? `Visit starting now: ${v.customerName}`
                    : `Visit in ${minsUntil} min: ${v.customerName}`,
                body: `${v.visitTime}${proj ? ` · ${proj.name}` : ''}${v.location ? ` · ${v.location}` : ''}`,
                tag: `freelancy-visit-${v.id}`,
                url: '/?section=visits',
                section: 'visits',
                projectId: v.projectId,
                requireInteraction: true,
              });
            }
          }
        }
      }
    }
  } catch (err) {
    console.error('[PushScheduler] Failed evaluating background reminders:', err);
  } finally {
    schedulerTickRunning = false;
  }
}

export function startBackgroundReminderScheduler(): () => void {
  ensureVapidConfigured();
  const initialTimer = setTimeout(() => {
    void evaluateAndDispatchBackgroundReminders();
  }, 4000);
  initialTimer.unref();

  const interval = setInterval(() => {
    void evaluateAndDispatchBackgroundReminders();
  }, 20_000);
  interval.unref();

  return () => {
    clearTimeout(initialTimer);
    clearInterval(interval);
  };
}
