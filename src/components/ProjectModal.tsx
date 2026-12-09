import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Project, ProjectStatus, WorkTrack } from '../types';
import { addDaysISO, getTodayISO } from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { FormattedNumberInput } from './FormattedNumberInput';

interface ProjectModalProps {
  open: boolean;
  editingProject: Project | null;
  defaultBudgetLimit?: number;
  hoursPerManday?: number;
  onClose: () => void;
  onSave: (data: Omit<Project, 'id' | 'createdAt'>, existingId?: string) => void;
}

const ACCENT_CHOICES = [
  { label: 'Cobalt', value: '#2563eb' },
  { label: 'Teal', value: '#0d9488' },
  { label: 'Amber', value: '#d97706' },
  { label: 'Slate', value: '#334155' },
  { label: 'Indigo', value: '#4f46e5' },
];

export const ProjectModal: React.FC<ProjectModalProps> = ({
  open,
  editingProject,
  defaultBudgetLimit = 10000000,
  hoursPerManday = 8,
  onClose,
  onSave,
}) => {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [clientOrDept, setClientOrDept] = useState('');
  const [track, setTrack] = useState<WorkTrack>('fulltime');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [budgetLimit, setBudgetLimit] = useState<number | ''>(defaultBudgetLimit);
  const [allocatedMandays, setAllocatedMandays] = useState('');
  const [startDate, setStartDate] = useState(getTodayISO());
  const [targetEndDate, setTargetEndDate] = useState(addDaysISO(getTodayISO(), 21));
  const [description, setDescription] = useState('');
  const [accentColor, setAccentColor] = useState('#2563eb');
  const [error, setError] = useState('');

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    if (editingProject) {
      setCode(editingProject.code || '');
      setName(editingProject.name);
      setClientOrDept(editingProject.clientOrDept);
      setTrack(editingProject.track);
      setStatus(editingProject.status);
      setBudgetLimit(editingProject.budgetLimit);
      setAllocatedMandays(
        editingProject.allocatedMandays > 0
          ? String(editingProject.allocatedMandays)
          : ''
      );
      setStartDate(editingProject.startDate);
      setTargetEndDate(editingProject.targetEndDate);
      setDescription(editingProject.description);
      setAccentColor(editingProject.accentColor);
    } else {
      const today = getTodayISO();
      setCode('FT-101');
      setName('');
      setClientOrDept('');
      setTrack('fulltime');
      setStatus('active');
      setBudgetLimit(defaultBudgetLimit);
      setAllocatedMandays('');
      setStartDate(today);
      setTargetEndDate(addDaysISO(today, 21));
      setDescription('');
      setAccentColor('#2563eb');
    }
    setError('');
  }, [open, editingProject, defaultBudgetLimit]);

  if (!open) return null;

  const safeHoursPerManday = hoursPerManday > 0 ? hoursPerManday : 8;
  const previewMandays = Number(allocatedMandays.replace(',', '.'));
  const previewHours =
    Number.isFinite(previewMandays) && previewMandays > 0
      ? Math.round(previewMandays * safeHoursPerManday * 10) / 10
      : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) {
      setError('Project code is required.');
      return;
    }
    if (!name.trim()) {
      setError('Project name is required.');
      return;
    }
    const parsedBudget = budgetLimit === '' ? 0 : Number(budgetLimit);
    if (Number.isNaN(parsedBudget) || parsedBudget < 0) {
      setError('Budget allocation must be 0 or greater.');
      return;
    }
    const parsedMandays = Number(allocatedMandays.replace(',', '.'));
    if (!allocatedMandays.trim() || !Number.isFinite(parsedMandays) || parsedMandays <= 0) {
      setError('Mandays allocation is required and must be greater than 0.');
      return;
    }
    onSave(
      {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        clientOrDept: clientOrDept.trim() || 'Customer',
        track,
        status,
        budgetLimit: parsedBudget,
        allocatedMandays: Math.round(parsedMandays * 100) / 100,
        startDate,
        targetEndDate,
        description: description.trim(),
        accentColor,
      },
      editingProject?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[92dvh] sm:max-w-lg sm:rounded-xl sm:border sm:border-slate-200">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <h2 id="project-modal-title" className="font-display text-base font-semibold text-slate-900">
            {editingProject ? 'Edit Project' : 'Create Project'}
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-xs font-medium text-slate-700">
              Project Code
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. FT-101"
                maxLength={16}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm uppercase text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />
            </label>

            <label className="block text-xs font-medium text-slate-700 sm:col-span-2">
              Project Name
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Q4 Checkout Migration or Acme Brand Redesign"
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-medium text-slate-700">Work Track</span>
              <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setTrack('fulltime')}
                  className={`min-h-[38px] sm:min-h-0 rounded-md py-1.5 text-xs font-medium transition-colors ${
                    track === 'fulltime'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Full-time
                </button>
                <button
                  type="button"
                  onClick={() => setTrack('freelance')}
                  className={`min-h-[38px] sm:min-h-0 rounded-md py-1.5 text-xs font-medium transition-colors ${
                    track === 'freelance'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Freelance
                </button>
              </div>
            </div>

            <label className="block text-xs font-medium text-slate-700">
              Customer
              <input
                type="text"
                value={clientOrDept}
                onChange={(e) => setClientOrDept(e.target.value)}
                placeholder="e.g. Acme Corp"
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-700">
              Budget Allocation
              <div className="mt-1.5">
                <FormattedNumberInput
                  min={0}
                  value={budgetLimit}
                  onChange={setBudgetLimit}
                  placeholder="10.000.000"
                  aria-label="Budget Allocation"
                />
              </div>
            </label>

            <label className="block text-xs font-medium text-slate-700">
              <span className="flex items-center justify-between gap-2">
                <span>Mandays Budget *</span>
                <span className="font-mono text-[11px] font-normal text-slate-500 tabular-nums">
                  {previewHours > 0
                    ? `= ${previewHours}h (${safeHoursPerManday}h/md)`
                    : `1 md = ${safeHoursPerManday}h`}
                </span>
              </span>
              <input
                type="number"
                min={0.5}
                step="0.5"
                value={allocatedMandays}
                onChange={(e) => setAllocatedMandays(e.target.value)}
                placeholder="e.g. 10"
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-700">
              Start Date
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Target End Date
              <input
                type="date"
                value={targetEndDate}
                onChange={(e) => setTargetEndDate(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-700">
              Status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="active">Active</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
                <option value="archived">Archived</option>
              </select>
            </label>

            <div>
              <span className="block text-xs font-medium text-slate-700">Calendar Marker Color</span>
              <div className="mt-2 flex items-center gap-2">
                {ACCENT_CHOICES.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setAccentColor(c.value)}
                    className={`h-9 w-9 sm:h-7 sm:w-7 rounded-md border transition-transform ${
                      accentColor === c.value
                        ? 'border-slate-900 scale-110 ring-2 ring-slate-900/20'
                        : 'border-slate-200'
                    }`}
                    style={{ backgroundColor: c.value }}
                    aria-label={c.label}
                    title={c.label}
                  />
                ))}
              </div>
            </div>
          </div>

          <label className="block text-xs font-medium text-slate-700">
            Scope & Notes
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Key deliverables, billing notes, or sprint goals..."
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </label>

          </div>

          <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-slate-200 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:gap-3 sm:px-6 sm:py-4">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] sm:min-h-0 w-full sm:w-auto items-center justify-center rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[44px] sm:min-h-0 w-full sm:w-auto items-center justify-center rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {editingProject ? 'Save Changes' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
