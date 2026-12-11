import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Calendar as CalendarIcon,
  Check,
  Copy,
  Edit2,
  Globe,
  Link2,
  Plus,
  RefreshCw,
  Rss,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  CalendarFeedSummary,
  CalendarFeedTrackFilter,
  MaintenanceProject,
  Project,
  ProjectCategory,
} from '../types';
import { createDefaultProjectCategories } from '../data/seedData';
import {
  createCalendarFeed,
  deleteCalendarFeed,
  listCalendarFeeds,
  regenerateCalendarFeed,
  revokeCalendarFeed,
  updateCalendarFeed,
} from '../services/localAuth';
import {
  formatShortDate,
  groupProjectsByCategory,
  sortMaintenanceProjects,
  trackLabel as formatTrackName,
} from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { useNotifications } from '../utils/notifications';

interface CalendarPublishModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  projectCategories?: ProjectCategory[];
  maintenanceProjects: MaintenanceProject[];
  onSessionExpired: () => void;
}

export const CalendarPublishModal: React.FC<CalendarPublishModalProps> = ({
  isOpen,
  onClose,
  projects,
  projectCategories,
  maintenanceProjects,
  onSessionExpired,
}) => {
  useBodyScrollLock(isOpen);
  const { notifyError, notifySuccess, setBackgroundBusy } = useNotifications();

  const categories = useMemo(
    () =>
      projectCategories && projectCategories.length > 0
        ? projectCategories
        : createDefaultProjectCategories(),
    [projectCategories]
  );

  const trackOptions = useMemo<Array<{ value: CalendarFeedTrackFilter; label: string }>>(() => {
    const opts: Array<{ value: CalendarFeedTrackFilter; label: string }> = [
      { value: 'all', label: 'All Categories' },
      { value: 'fulltime_maintenance', label: 'Full-time & Maintenance' },
    ];
    for (const cat of categories) {
      opts.push({ value: cat.id, label: `${cat.name} Only` });
    }
    return opts;
  }, [categories]);

  const getFeedTrackLabel = useCallback(
    (track: CalendarFeedTrackFilter): string => {
      const found = trackOptions.find((t) => t.value === track);
      if (found) return found.label;
      return formatTrackName(track, categories);
    },
    [trackOptions, categories]
  );

  const [feeds, setFeeds] = useState<CalendarFeedSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Create / Edit form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingFeed, setEditingFeed] = useState<CalendarFeedSummary | null>(null);
  const [formName, setFormName] = useState('Freelancy Schedule');
  const [formTrack, setFormTrack] = useState<CalendarFeedTrackFilter>('all');
  const [formProjectId, setFormProjectId] = useState('all');
  const [includePlanned, setIncludePlanned] = useState(true);
  const [includeDeadlines, setIncludeDeadlines] = useState(true);
  const [includeMeetings, setIncludeMeetings] = useState(true);
  const [includeVisits, setIncludeVisits] = useState(true);
  const [includeCompleted, setIncludeCompleted] = useState(true);
  const [allowHttpLocalhost, setAllowHttpLocalhost] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // One-time revealed URL state (shown after create or regenerate)
  const [revealedFeed, setRevealedFeed] = useState<{
    name: string;
    subscribePath: string;
  } | null>(null);
  const [copiedKind, setCopiedKind] = useState<'http' | 'webcal' | null>(null);

  // Confirmation states for destructive actions
  const [pendingRegenerateId, setPendingRegenerateId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const sortedMaintenance = useMemo(
    () => sortMaintenanceProjects(maintenanceProjects),
    [maintenanceProjects]
  );
  const groupedProjects = useMemo(
    () => groupProjectsByCategory(projects, categories),
    [projects, categories]
  );

  const projectNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of maintenanceProjects) {
      map.set(m.id, `${m.code} · ${m.name} (Maintenance)`);
    }
    for (const p of projects) {
      map.set(p.id, `${p.code} · ${p.name}`);
    }
    return map;
  }, [projects, maintenanceProjects]);

  const resetFormToCreate = useCallback(() => {
    const isPlainHttp =
      typeof window !== 'undefined' && window.location.protocol === 'http:';
    setEditingFeed(null);
    setFormName('Freelancy Schedule');
    setFormTrack('all');
    setFormProjectId('all');
    setIncludePlanned(true);
    setIncludeDeadlines(true);
    setIncludeMeetings(true);
    setIncludeVisits(true);
    setIncludeCompleted(true);
    setAllowHttpLocalhost(isPlainHttp);
    setFormError(null);
  }, []);

  useEffect(() => {
    setBackgroundBusy(
      'calendar-publish',
      isOpen && (loading || saving || Boolean(actionBusyId))
    );
    return () => setBackgroundBusy('calendar-publish', false);
  }, [isOpen, loading, saving, actionBusyId, setBackgroundBusy]);

  const loadFeeds = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await listCalendarFeeds();
      setFeeds(items);
      if (items.length === 0) {
        resetFormToCreate();
        setFormOpen(true);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load calendar feeds.';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setError(msg);
      notifyError('Failed to load calendar feeds', msg);
    } finally {
      setLoading(false);
    }
  }, [onSessionExpired, resetFormToCreate, notifyError]);

  useEffect(() => {
    if (!isOpen) return;
    setStatusMessage(null);
    setError(null);
    setFormError(null);
    setPendingDeleteId(null);
    setPendingRegenerateId(null);
    setCopiedKind(null);
    void loadFeeds();
  }, [isOpen, loadFeeds]);

  if (!isOpen) return null;

  const openCreateForm = () => {
    resetFormToCreate();
    setFormOpen(true);
    setPendingDeleteId(null);
    setPendingRegenerateId(null);
  };

  const openEditForm = (feed: CalendarFeedSummary) => {
    setEditingFeed(feed);
    setFormName(feed.name);
    setFormTrack(feed.trackFilter);
    setFormProjectId(feed.projectId || 'all');
    setIncludePlanned(feed.includePlanned);
    setIncludeDeadlines(feed.includeDeadlines);
    setIncludeMeetings(feed.includeMeetings);
    setIncludeVisits(feed.includeVisits);
    setIncludeCompleted(feed.includeCompleted);
    setAllowHttpLocalhost(feed.allowHttpLocalhost);
    setFormError(null);
    setFormOpen(true);
    setPendingDeleteId(null);
    setPendingRegenerateId(null);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setError(null);
    setStatusMessage(null);

    const trimmedName = formName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setFormError('Calendar feed name must be between 2 and 80 characters.');
      return;
    }

    if (!includePlanned && !includeDeadlines && !includeMeetings && !includeVisits) {
      setFormError('Select at least one calendar item type to publish.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        trackFilter: formTrack,
        projectId: formProjectId || 'all',
        includePlanned,
        includeDeadlines,
        includeVisits,
        includeMeetings,
        includeCompleted,
        allowHttpLocalhost,
      };

      if (editingFeed) {
        const updated = await updateCalendarFeed(editingFeed.id, payload);
        setFeeds((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
        setFormOpen(false);
        setEditingFeed(null);
        setStatusMessage(`Updated subscription settings for "${updated.name}".`);
        notifySuccess('Calendar feed updated', updated.name);
      } else {
        const created = await createCalendarFeed(payload);
        setFeeds((prev) => [created.feed, ...prev]);
        setRevealedFeed({
          name: created.feed.name,
          subscribePath: created.subscribePath,
        });
        setCopiedKind(null);
        setFormOpen(false);
        setStatusMessage(
          `Published calendar feed "${created.feed.name}". Copy the subscription URL below before closing.`
        );
        notifySuccess('Calendar feed published', created.feed.name);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save calendar feed.';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setFormError(msg);
      notifyError('Failed to save calendar feed', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async (feed: CalendarFeedSummary) => {
    setError(null);
    setStatusMessage(null);
    setActionBusyId(feed.id);
    try {
      const res = await regenerateCalendarFeed(feed.id);
      setFeeds((prev) => prev.map((f) => (f.id === res.feed.id ? res.feed : f)));
      setRevealedFeed({
        name: res.feed.name,
        subscribePath: res.subscribePath,
      });
      setCopiedKind(null);
      setPendingRegenerateId(null);
      setStatusMessage(
        `Generated a new subscription URL for "${res.feed.name}". Previous URLs are now inactive.`
      );
      notifySuccess('Subscription URL regenerated', res.feed.name);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to regenerate subscription URL.';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setError(msg);
      setPendingRegenerateId(null);
      notifyError('Failed to regenerate URL', msg);
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRevoke = async (feed: CalendarFeedSummary) => {
    setError(null);
    setStatusMessage(null);
    setActionBusyId(feed.id);
    try {
      const updated = await revokeCalendarFeed(feed.id);
      setFeeds((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      setStatusMessage(`Revoked subscription feed "${updated.name}".`);
      notifySuccess('Calendar feed revoked', updated.name);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to revoke feed.';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setError(msg);
      notifyError('Failed to revoke feed', msg);
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDelete = async (feed: CalendarFeedSummary) => {
    setError(null);
    setStatusMessage(null);
    setActionBusyId(feed.id);
    try {
      await deleteCalendarFeed(feed.id);
      setFeeds((prev) => prev.filter((f) => f.id !== feed.id));
      setPendingDeleteId(null);
      setStatusMessage(`Deleted published calendar feed "${feed.name}".`);
      notifySuccess('Calendar feed deleted', feed.name);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete feed.';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setError(msg);
      setPendingDeleteId(null);
      notifyError('Failed to delete feed', msg);
    } finally {
      setActionBusyId(null);
    }
  };

  const handleCopyUrl = async (url: string, kind: 'http' | 'webcal') => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKind(kind);
      notifySuccess(
        'Subscription URL copied',
        kind === 'webcal' ? 'webcal:// link copied to clipboard' : 'HTTPS/HTTP link copied to clipboard'
      );
      window.setTimeout(() => setCopiedKind(null), 2500);
    } catch {
      const msg = 'Unable to access clipboard. Please copy the URL manually.';
      setError(msg);
      notifyError('Copy failed', msg);
    }
  };

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-app-domain';
  const host =
    typeof window !== 'undefined' ? window.location.host : 'your-app-domain';
  const hostname =
    typeof window !== 'undefined' ? window.location.hostname : '';
  const isPrivatePreviewHost = hostname.startsWith('ais-dev-');
  const isLocalhostHost =
    hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';

  const revealedHttpUrl = revealedFeed ? `${origin}${revealedFeed.subscribePath}` : '';
  const revealedWebcalUrl = revealedFeed ? `webcal://${host}${revealedFeed.subscribePath}` : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="publish-calendar-title"
    >
      <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl sm:rounded-xl sm:border sm:border-slate-200 shadow-xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Rss className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="publish-calendar-title"
                className="font-display text-base font-semibold text-slate-900 truncate"
              >
                Publish Calendar (.ics Subscription)
              </h2>
              <p className="text-xs text-slate-500">
                Share a live read-only iCalendar feed URL for Google Calendar, Apple Calendar, Outlook, or other apps.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close publish calendar dialog"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:p-6 space-y-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {statusMessage && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
              {statusMessage}
            </div>
          )}

          {/* One-time URL reveal box */}
          {revealedFeed && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Subscription URL Ready — {revealedFeed.name}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      For security, this full capability URL is shown only once. Save it in your calendar app now, or click <strong>Regenerate URL</strong> later to issue a fresh link.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRevealedFeed(null)}
                  className="rounded p-1 text-slate-400 hover:bg-blue-100 hover:text-slate-700"
                  aria-label="Dismiss subscription URL banner"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* HTTPS/HTTP URL */}
              <div className="space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  ICS Subscription URL (Google Calendar / Outlook / Thunderbird)
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    readOnly
                    value={revealedHttpUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full rounded-md border border-blue-200 bg-white px-3 py-2 font-mono text-[11px] text-slate-800 focus:outline-none"
                    aria-label="ICS subscription URL"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl(revealedHttpUrl, 'http')}
                    className="inline-flex min-h-[38px] sm:min-h-0 shrink-0 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                  >
                    {copiedKind === 'http' ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy URL</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* webcal:// URL */}
              <div className="space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  Webcal Link (Apple Calendar / Desktop Calendar Apps)
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    readOnly
                    value={revealedWebcalUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full rounded-md border border-blue-200 bg-white px-3 py-2 font-mono text-[11px] text-slate-800 focus:outline-none"
                    aria-label="Webcal subscription URL"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl(revealedWebcalUrl, 'webcal')}
                    className="inline-flex min-h-[38px] sm:min-h-0 shrink-0 items-center justify-center gap-1.5 rounded-md border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 whitespace-nowrap"
                  >
                    {copiedKind === 'webcal' ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy webcal://</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {(isPrivatePreviewHost || isLocalhostHost) && (
                <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>
                    {isPrivatePreviewHost
                      ? 'You are viewing the private developer preview domain (ais-dev-...). Cloud apps like Google Calendar cannot reach private dev URLs—deploy or use the public Shared App URL (ais-pre-...) when subscribing from external cloud calendars.'
                      : 'Localhost URLs work for local calendar apps on this machine. Cloud services like Google Calendar require a publicly reachable HTTPS domain.'}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-1.5 pt-1 text-[11px] text-slate-600 sm:grid-cols-3">
                <div className="rounded bg-white/80 px-2.5 py-1.5 border border-blue-100">
                  <span className="font-semibold text-slate-800">Google Calendar:</span>{' '}
                  Other calendars (+) → From URL
                </div>
                <div className="rounded bg-white/80 px-2.5 py-1.5 border border-blue-100">
                  <span className="font-semibold text-slate-800">Apple Calendar:</span>{' '}
                  File → New Calendar Subscription
                </div>
                <div className="rounded bg-white/80 px-2.5 py-1.5 border border-blue-100">
                  <span className="font-semibold text-slate-800">Outlook Web:</span>{' '}
                  Add calendar → Subscribe from web
                </div>
              </div>
            </div>
          )}

          {/* Action Bar */}
          {!formOpen && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-700">
                Published Calendar Feeds ({feeds.length})
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadFeeds()}
                  disabled={loading}
                  className="inline-flex min-h-[36px] sm:min-h-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="inline-flex min-h-[36px] sm:min-h-0 items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Subscription Feed</span>
                </button>
              </div>
            </div>
          )}

          {/* Create / Edit Feed Form */}
          {formOpen && (
            <form
              onSubmit={handleSubmitForm}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                    {editingFeed
                      ? `Edit Feed — ${editingFeed.name}`
                      : 'Create Published Calendar Feed'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Choose which tracks, projects, and calendar events are included in this subscription.
                  </p>
                </div>
                {feeds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setFormOpen(false);
                      setEditingFeed(null);
                      setFormError(null);
                    }}
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {formError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <label className="block text-xs text-slate-700 sm:col-span-2">
                  <span className="font-medium">Calendar Feed Name *</span>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g., Work & Maintenance Schedule"
                    required
                    minLength={2}
                    maxLength={80}
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>

                <label className="block text-xs text-slate-700">
                  <span className="font-medium">Project Category Scope</span>
                  <select
                    value={formTrack}
                    onChange={(e) =>
                      setFormTrack(e.target.value as CalendarFeedTrackFilter)
                    }
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {trackOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs text-slate-700">
                  <span className="font-medium">Project Filter</span>
                  <select
                    value={formProjectId}
                    onChange={(e) => setFormProjectId(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="all">All Projects</option>
                    {sortedMaintenance.length > 0 && (
                      <optgroup label="Maintenance Projects">
                        {sortedMaintenance.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.code} · {m.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {groupedProjects.map((grp) => (
                      <optgroup key={grp.categoryId} label={`${grp.label} Projects`}>
                        {grp.projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} · {p.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-700">
                  Included Calendar Items
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    {
                      label: 'Task Planned Dates',
                      checked: includePlanned,
                      toggle: () => setIncludePlanned((v) => !v),
                    },
                    {
                      label: 'Task Deadlines',
                      checked: includeDeadlines,
                      toggle: () => setIncludeDeadlines((v) => !v),
                    },
                    {
                      label: 'Meetings',
                      checked: includeMeetings,
                      toggle: () => setIncludeMeetings((v) => !v),
                    },
                    {
                      label: 'Customer Visits',
                      checked: includeVisits,
                      toggle: () => setIncludeVisits((v) => !v),
                    },
                    {
                      label: 'Include Completed Tasks & Meetings',
                      checked: includeCompleted,
                      toggle: () => setIncludeCompleted((v) => !v),
                    },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.toggle}
                      className={`flex items-center gap-2.5 rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                        item.checked
                          ? 'border-blue-200 bg-white text-slate-900'
                          : 'border-slate-200 bg-slate-100/60 text-slate-500'
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          item.checked
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {item.checked && <Check className="h-3 w-3" />}
                      </span>
                      <span className="font-medium">{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setAllowHttpLocalhost((prev) => !prev)}
                className="flex w-full items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-left"
              >
                <span
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                    allowHttpLocalhost
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {allowHttpLocalhost && <Check className="h-3 w-3" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-slate-900">
                    Allow HTTP &amp; Localhost Requests
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-500">
                    Enable this if external apps or local tools fetch this calendar over plain{' '}
                    <code className="font-mono">http://</code> or from{' '}
                    <code className="font-mono">http://localhost:*</code>. Leave unchecked to require HTTPS.
                  </span>
                </span>
              </button>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
                {feeds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setFormOpen(false);
                      setEditingFeed(null);
                      setFormError(null);
                    }}
                    className="inline-flex min-h-[40px] sm:min-h-0 items-center justify-center rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[40px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <CalendarIcon className="h-3.5 w-3.5" />
                  <span>
                    {saving
                      ? 'Saving...'
                      : editingFeed
                        ? 'Save Feed Changes'
                        : 'Publish Calendar & Generate URL'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Published Feeds List */}
          {loading ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Loading published calendar feeds...
            </div>
          ) : feeds.length === 0 ? (
            !formOpen && (
              <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                No published calendar feeds yet. Create one above to generate a live subscription link.
              </div>
            )
          ) : (
            <div className="space-y-3">
              {feeds.map((feed) => {
                const projectLabel =
                  !feed.projectId || feed.projectId === 'all'
                    ? 'All Projects'
                    : projectNameMap.get(feed.projectId) || feed.projectId;
                const includedLabels = [
                  feed.includePlanned ? 'Plan dates' : null,
                  feed.includeDeadlines ? 'Deadlines' : null,
                  feed.includeMeetings ? 'Meetings' : null,
                  feed.includeVisits ? 'Visits' : null,
                  feed.includeCompleted ? 'Completed' : null,
                ].filter((x): x is string => Boolean(x));
                const isBusy = actionBusyId === feed.id;

                return (
                  <div
                    key={feed.id}
                    className={`rounded-xl border p-4 space-y-3 ${
                      feed.status === 'active'
                        ? 'border-slate-200 bg-white'
                        : 'border-slate-200 bg-slate-50/70 opacity-85'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {feed.name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                              feed.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {feed.status === 'active' ? 'Active' : 'Revoked'}
                          </span>
                          {feed.allowHttpLocalhost && (
                            <span className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                              <Globe className="h-3 w-3" />
                              HTTP / Localhost
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          Token: {feed.tokenPrefix}… · Owner @{feed.username}
                        </div>
                      </div>

                      <div className="text-right font-mono text-[11px] text-slate-500 tabular-nums">
                        <div>Created {formatShortDate(feed.createdAt.slice(0, 10))}</div>
                        <div>
                          Last sync:{' '}
                          {feed.lastAccessedAt
                            ? formatShortDate(feed.lastAccessedAt.slice(0, 10))
                            : 'Never'}
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-slate-600 space-y-1">
                      <div>
                        <span className="font-medium text-slate-700">Scope:</span>{' '}
                        {getFeedTrackLabel(feed.trackFilter)} · {projectLabel}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-slate-700">Includes:</span>
                        {includedLabels.map((lbl) => (
                          <span
                            key={lbl}
                            className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-700"
                          >
                            {lbl}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                      {feed.status === 'active' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEditForm(feed)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                      )}

                      {pendingRegenerateId === feed.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRegenerate(feed)}
                            className="rounded-md bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                          >
                            {isBusy ? 'Rotating...' : 'Confirm Rotate URL'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setPendingRegenerateId(null)}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setPendingDeleteId(null);
                            setPendingRegenerateId(feed.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                          title="Generate a fresh subscription URL and invalidate the old one"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>
                            {feed.status === 'revoked' ? 'Reactivate & New URL' : 'Regenerate URL'}
                          </span>
                        </button>
                      )}

                      {feed.status === 'active' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleRevoke(feed)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-50 disabled:opacity-50"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          <span>Revoke</span>
                        </button>
                      )}

                      {pendingDeleteId === feed.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(feed)}
                            className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            {isBusy ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setPendingDeleteId(null)}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setPendingRegenerateId(null);
                            setPendingDeleteId(feed.id);
                          }}
                          className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                          aria-label={`Delete calendar feed ${feed.name}`}
                          title="Delete calendar feed"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end border-t border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] sm:min-h-0 items-center justify-center rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
