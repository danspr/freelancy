import React, { useEffect, useMemo, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  MaintenanceProject,
  Meeting,
  MeetingStatus,
  Project,
} from '../types';
import {
  calculateEndTimeHHMM,
  getTodayISO,
  sortMaintenanceProjects,
  splitAndSortProjects,
} from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

const MAINTENANCE_OPTION_VALUE = '__maintenance__';

interface MeetingModalProps {
  open: boolean;
  projects: Project[];
  maintenanceProjects: MaintenanceProject[];
  editingMeeting: Meeting | null;
  defaultDate?: string;
  defaultProjectId?: string;
  externalCalendarSyncEnabled: boolean;
  googleConnected: boolean;
  autoSyncDefault: boolean;
  outlookConnected: boolean;
  autoSyncOutlookDefault: boolean;
  onClose: () => void;
  onSave: (
    data: Omit<Meeting, 'id' | 'createdAt'>,
    options: {
      existingMeeting?: Meeting;
      syncToGoogle: boolean;
      syncToOutlook: boolean;
    }
  ) => void;
  onDelete?: (meeting: Meeting) => void;
  onOpenMaintenanceSettings?: () => void;
}

export const MeetingModal: React.FC<MeetingModalProps> = ({
  open,
  projects,
  maintenanceProjects,
  editingMeeting,
  defaultDate,
  defaultProjectId,
  externalCalendarSyncEnabled,
  googleConnected,
  autoSyncDefault,
  outlookConnected,
  autoSyncOutlookDefault,
  onClose,
  onSave,
  onDelete,
  onOpenMaintenanceSettings,
}) => {
  const [title, setTitle] = useState('');
  const [projectSelection, setProjectSelection] = useState('');
  const [maintenanceProjectId, setMaintenanceProjectId] = useState('');
  const [meetingDate, setMeetingDate] = useState(getTodayISO());
  const [startTime, setStartTime] = useState('10:00');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [location, setLocation] = useState('');
  const [attendees, setAttendees] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<MeetingStatus>('scheduled');
  const [syncToGoogle, setSyncToGoogle] = useState(true);
  const [syncToOutlook, setSyncToOutlook] = useState(true);
  const [error, setError] = useState('');

  const sortedMaintenanceProjects = useMemo(
    () => sortMaintenanceProjects(maintenanceProjects),
    [maintenanceProjects]
  );

  const groupedProjects = useMemo(
    () => splitAndSortProjects(projects),
    [projects]
  );

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    if (editingMeeting) {
      if (editingMeeting.maintenanceProjectId) {
        setProjectSelection(MAINTENANCE_OPTION_VALUE);
        setMaintenanceProjectId(editingMeeting.maintenanceProjectId);
      } else {
        setProjectSelection(editingMeeting.projectId ?? '');
        setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
      }
      setTitle(editingMeeting.title);
      setMeetingDate(editingMeeting.meetingDate);
      setStartTime(editingMeeting.startTime || '10:00');
      setDurationMinutes(String(editingMeeting.durationMinutes || 60));
      setLocation(editingMeeting.location);
      setAttendees(editingMeeting.attendees);
      setNotes(editingMeeting.notes);
      setStatus(editingMeeting.status);
      setSyncToGoogle(
        Boolean(editingMeeting.googleEventId) || (googleConnected && autoSyncDefault)
      );
      setSyncToOutlook(
        Boolean(editingMeeting.outlookEventId) ||
          (outlookConnected && autoSyncOutlookDefault)
      );
    } else {
      const defaultIsMaintenance =
        defaultProjectId &&
        sortedMaintenanceProjects.some((m) => m.id === defaultProjectId);
      if (defaultIsMaintenance) {
        setProjectSelection(MAINTENANCE_OPTION_VALUE);
        setMaintenanceProjectId(defaultProjectId);
      } else {
        setProjectSelection(defaultProjectId ?? '');
        setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
      }
      setTitle('');
      setMeetingDate(defaultDate || getTodayISO());
      setStartTime('10:00');
      setDurationMinutes('60');
      setLocation('');
      setAttendees('');
      setNotes('');
      setStatus('scheduled');
      setSyncToGoogle(googleConnected && autoSyncDefault);
      setSyncToOutlook(outlookConnected && autoSyncOutlookDefault);
    }
    setError('');
  }, [
    open,
    editingMeeting,
    defaultDate,
    defaultProjectId,
    sortedMaintenanceProjects,
    googleConnected,
    autoSyncDefault,
    outlookConnected,
    autoSyncOutlookDefault,
  ]);

  if (!open) return null;

  const parsedMinutes = Math.max(5, Number(durationMinutes) || 60);
  const { endTime, nextDay } = calculateEndTimeHHMM(startTime, parsedMinutes);
  const isMaintenanceSelected = projectSelection === MAINTENANCE_OPTION_VALUE;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Meeting title is required.');
      return;
    }
    if (!meetingDate) {
      setError('Meeting date is required.');
      return;
    }
    if (isMaintenanceSelected && !maintenanceProjectId) {
      setError('Please select a maintenance project or configure one in Settings.');
      return;
    }

    const mins = Math.max(5, Number(durationMinutes) || 60);
    const calculated = calculateEndTimeHHMM(startTime, mins);

    onSave(
      {
        title: title.trim(),
        projectId:
          !isMaintenanceSelected && projectSelection ? projectSelection : undefined,
        maintenanceProjectId: isMaintenanceSelected ? maintenanceProjectId : undefined,
        meetingDate,
        startTime: startTime || '10:00',
        endTime: calculated.endTime || undefined,
        durationMinutes: mins,
        location: location.trim(),
        attendees: attendees.trim(),
        notes: notes.trim(),
        status,
        googleEventId: editingMeeting?.googleEventId,
        googleSyncedAt: editingMeeting?.googleSyncedAt,
        outlookEventId: editingMeeting?.outlookEventId,
        outlookSyncedAt: editingMeeting?.outlookSyncedAt,
      },
      {
        existingMeeting: editingMeeting || undefined,
        syncToGoogle: externalCalendarSyncEnabled && googleConnected && syncToGoogle,
        syncToOutlook: externalCalendarSyncEnabled && outlookConnected && syncToOutlook,
      }
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meeting-modal-title"
    >
      <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[92dvh] sm:max-w-lg sm:rounded-xl sm:border sm:border-slate-200">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <h2
            id="meeting-modal-title"
            className="font-display text-base font-semibold text-slate-900"
          >
            {editingMeeting ? 'Edit Meeting Entry' : 'Add Meeting Entry'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            aria-label="Close modal"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:p-6 space-y-4">
            {error && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <label className="block text-xs font-medium text-slate-700">
              Meeting Title
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sprint Review with Kestrel Team"
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-xs font-medium text-slate-700">
                Project (Optional)
                <select
                  value={projectSelection}
                  onChange={(e) => {
                    const val = e.target.value;
                    setProjectSelection(val);
                    if (val === MAINTENANCE_OPTION_VALUE && !maintenanceProjectId) {
                      setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
                    }
                  }}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Standalone Meeting</option>
                  <option value={MAINTENANCE_OPTION_VALUE}>Maintenance Project</option>
                  {groupedProjects.fulltime.length > 0 && (
                    <optgroup label="Full-time Projects">
                      {groupedProjects.fulltime.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} · {p.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {groupedProjects.freelance.length > 0 && (
                    <optgroup label="Freelance Projects">
                      {groupedProjects.freelance.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} · {p.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Status
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as MeetingStatus)}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </label>
            </div>

            {isMaintenanceSelected && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-amber-900">
                    Select Maintenance Project
                  </span>
                  {onOpenMaintenanceSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenMaintenanceSettings();
                      }}
                      className="text-[11px] font-medium text-blue-600 hover:text-blue-800"
                    >
                      Manage in Settings
                    </button>
                  )}
                </div>
                {sortedMaintenanceProjects.length === 0 ? (
                  <p className="text-xs text-amber-800">
                    No maintenance projects found. Add one in Settings first.
                  </p>
                ) : (
                  <select
                    value={maintenanceProjectId}
                    onChange={(e) => setMaintenanceProjectId(e.target.value)}
                    className="w-full rounded-md border border-amber-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    required
                  >
                    {sortedMaintenanceProjects.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.code} · {m.name}
                        {m.clientOrSite ? ` (${m.clientOrSite})` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="col-span-2 sm:col-span-1 block text-xs font-medium text-slate-700">
                Date
                <input
                  type="date"
                  value={meetingDate}
                  onChange={(e) => setMeetingDate(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  required
                />
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Start Time
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  required
                />
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Duration (Min)
                <input
                  type="number"
                  min={5}
                  max={720}
                  step={5}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <div className="block text-xs font-medium text-slate-700">
                <span>End Time</span>
                <div
                  className="mt-1.5 flex min-h-[34px] items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs font-semibold text-slate-800 tabular-nums"
                  aria-label="Calculated meeting end time"
                >
                  <span>{endTime || '—'}</span>
                  {nextDay && (
                    <span className="text-[10px] font-medium text-amber-700">+1d</span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-xs font-medium text-slate-700">
                Location / Link
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Google Meet, Zoom, Room 3B"
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Attendees
                <input
                  type="text"
                  value={attendees}
                  onChange={(e) => setAttendees(e.target.value)}
                  placeholder="e.g. Client PM, Tech Lead"
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>
            </div>

            <label className="block text-xs font-medium text-slate-700">
              Agenda / Notes
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Topics to cover, preparation notes, or decisions..."
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            {externalCalendarSyncEnabled && (
              <div className="space-y-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={googleConnected && syncToGoogle}
                      onChange={(e) => setSyncToGoogle(e.target.checked)}
                      disabled={!googleConnected}
                      className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600 disabled:opacity-50"
                    />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        {editingMeeting?.googleEventId
                          ? 'Update linked Google Calendar meeting event'
                          : 'Sync meeting to Google Calendar'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {googleConnected
                          ? 'Adds this meeting with start/end time to your primary Google Calendar.'
                          : 'Connect Google Calendar in Settings to also sync to Google.'}
                      </div>
                    </div>
                  </label>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={outlookConnected && syncToOutlook}
                      onChange={(e) => setSyncToOutlook(e.target.checked)}
                      disabled={!outlookConnected}
                      className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600 disabled:opacity-50"
                    />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        {editingMeeting?.outlookEventId
                          ? 'Update linked Outlook Calendar meeting event'
                          : 'Sync meeting to Outlook Calendar'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {outlookConnected
                          ? 'Adds this meeting with start/end time to your connected Outlook Calendar.'
                          : 'Sign in with Outlook in Settings to also sync to Outlook Calendar.'}
                      </div>
                    </div>
                  </label>
                </div>
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-slate-200 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-6 sm:py-4">
            <div>
              {editingMeeting && onDelete && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDelete(editingMeeting);
                  }}
                  className="inline-flex min-h-[44px] sm:min-h-0 w-full sm:w-auto items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Meeting</span>
                </button>
              )}
            </div>
            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:gap-3">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[44px] sm:min-h-0 w-full sm:w-auto items-center justify-center rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex min-h-[44px] sm:min-h-0 w-full sm:w-auto items-center justify-center rounded-md bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                {editingMeeting ? 'Save Meeting' : 'Add Meeting'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
