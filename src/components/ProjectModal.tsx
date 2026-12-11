import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { Project, ProjectCategory, ProjectStatus, WorkTrack } from '../types';
import { createDefaultProjectCategories } from '../data/seedData';
import {
  addDaysISO,
  formatCurrency,
  getCategoryCodePrefix,
  getTodayISO,
} from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { FormattedNumberInput } from './FormattedNumberInput';

interface ProjectModalProps {
  open: boolean;
  editingProject: Project | null;
  projectCategories?: ProjectCategory[];
  defaultBudgetLimit?: number;
  hoursPerManday?: number;
  onClose: () => void;
  onSave: (data: Omit<Project, 'id' | 'createdAt'>, existingId?: string) => void;
}

const ACCENT_CHOICES = [
  { label: 'Cobalt', value: '#2563eb' },
  { label: 'Teal', value: '#0d9488' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Amber', value: '#d97706' },
  { label: 'Slate', value: '#334155' },
  { label: 'Indigo', value: '#4f46e5' },
];

export const ProjectModal: React.FC<ProjectModalProps> = ({
  open,
  editingProject,
  projectCategories,
  defaultBudgetLimit = 10000000,
  hoursPerManday = 8,
  onClose,
  onSave,
}) => {
  const categories = useMemo(
    () =>
      projectCategories && projectCategories.length > 0
        ? projectCategories
        : createDefaultProjectCategories(),
    [projectCategories]
  );

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [clientOrDept, setClientOrDept] = useState('');
  const [track, setTrack] = useState<WorkTrack>(categories[0]?.id ?? 'fulltime');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [budgetTransport, setBudgetTransport] = useState<number | ''>(0);
  const [budgetLabour, setBudgetLabour] = useState<number | ''>(0);
  const [budgetOther, setBudgetOther] = useState<number | ''>(defaultBudgetLimit);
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
      setTrack(editingProject.track || categories[0]?.id || 'fulltime');
      setStatus(editingProject.status);
      const tBudget = Math.max(0, Number(editingProject.budgetTransport) || 0);
      const lBudget = Math.max(0, Number(editingProject.budgetLabour) || 0);
      const total = Math.max(0, Number(editingProject.budgetLimit) || 0);
      setBudgetTransport(tBudget);
      setBudgetLabour(lBudget);
      setBudgetOther(Math.max(0, total - tBudget - lBudget));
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
      const firstCat = categories[0];
      const defaultTrack = firstCat?.id ?? 'fulltime';
      const defaultPrefix = getCategoryCodePrefix(defaultTrack, categories);
      setCode(`${defaultPrefix}-101`);
      setName('');
      setClientOrDept('');
      setTrack(defaultTrack);
      setStatus('active');
      setBudgetTransport(0);
      setBudgetLabour(0);
      setBudgetOther(defaultBudgetLimit);
      setAllocatedMandays('');
      setStartDate(today);
      setTargetEndDate(addDaysISO(today, 21));
      setDescription('');
      setAccentColor(firstCat?.color || '#2563eb');
    }
    setError('');
  }, [open, editingProject, defaultBudgetLimit, categories]);

  if (!open) return null;

  const safeHoursPerManday = hoursPerManday > 0 ? hoursPerManday : 8;
  const previewMandays = Number(allocatedMandays.replace(',', '.'));
  const previewHours =
    Number.isFinite(previewMandays) && previewMandays > 0
      ? Math.round(previewMandays * safeHoursPerManday * 10) / 10
      : 0;

  const parsedTransport = Math.max(0, Number(budgetTransport === '' ? 0 : budgetTransport) || 0);
  const parsedLabour = Math.max(0, Number(budgetLabour === '' ? 0 : budgetLabour) || 0);
  const parsedOther = Math.max(0, Number(budgetOther === '' ? 0 : budgetOther) || 0);
  const totalBudgetLimit = parsedTransport + parsedLabour + parsedOther;

  const handleSelectTrack = (nextTrack: WorkTrack) => {
    const prevPrefix = getCategoryCodePrefix(track, categories);
    const nextPrefix = getCategoryCodePrefix(nextTrack, categories);
    const prevCatColor = categories.find((c) => c.id === track)?.color;
    const nextCatColor = categories.find((c) => c.id === nextTrack)?.color;

    setTrack(nextTrack);
    if (!editingProject) {
      if (!code.trim() || code.trim().toUpperCase() === `${prevPrefix}-101`) {
        setCode(`${nextPrefix}-101`);
      }
      if (nextCatColor && (!prevCatColor || accentColor === prevCatColor)) {
        setAccentColor(nextCatColor);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = code.trim().toUpperCase();
    if (!trimmedCode) {
      setError('Project code is required.');
      return;
    }
    if (trimmedCode.length > 50) {
      setError('Project code cannot exceed 50 characters.');
      return;
    }
    if (!name.trim()) {
      setError('Project name is required.');
      return;
    }
    if (
      Number.isNaN(parsedTransport) ||
      parsedTransport < 0 ||
      Number.isNaN(parsedLabour) ||
      parsedLabour < 0 ||
      Number.isNaN(parsedOther) ||
      parsedOther < 0
    ) {
      setError('Budget allocations must be 0 or greater.');
      return;
    }
    const parsedMandays = Number(allocatedMandays.replace(',', '.'));
    if (!allocatedMandays.trim() || !Number.isFinite(parsedMandays) || parsedMandays <= 0) {
      setError('Mandays allocation is required and must be greater than 0.');
      return;
    }
    onSave(
      {
        code: trimmedCode,
        name: name.trim(),
        clientOrDept: clientOrDept.trim() || 'Customer',
        track,
        status,
        budgetLimit: totalBudgetLimit,
        budgetTransport: parsedTransport,
        budgetLabour: parsedLabour,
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

  const trackMissingFromSettings =
    track && !categories.some((c) => c.id === track);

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
                <span className="flex items-center justify-between gap-2">
                  <span>Project Code</span>
                  <span className="font-mono text-[10px] font-normal text-slate-400">
                    {code.length}/50
                  </span>
                </span>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="e.g. FT-101"
                  maxLength={50}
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
              <label className="block text-xs font-medium text-slate-700">
                Project Category
                <select
                  value={track}
                  onChange={(e) => handleSelectTrack(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  required
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name} ({cat.codePrefix})
                    </option>
                  ))}
                  {trackMissingFromSettings && (
                    <option value={track}>{track}</option>
                  )}
                </select>
              </label>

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

            {/* Detailed Budget Allocation */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Budget Allocation Breakdown
                </span>
                <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                  Total: {formatCurrency(totalBudgetLimit)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block text-xs font-medium text-slate-700">
                  Transport Budget
                  <div className="mt-1.5">
                    <FormattedNumberInput
                      min={0}
                      value={budgetTransport}
                      onChange={setBudgetTransport}
                      placeholder="0"
                      aria-label="Transport budget allocation"
                    />
                  </div>
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  Labour Cost Budget
                  <div className="mt-1.5">
                    <FormattedNumberInput
                      min={0}
                      value={budgetLabour}
                      onChange={setBudgetLabour}
                      placeholder="0"
                      aria-label="Labour cost budget allocation"
                    />
                  </div>
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  Other / Operational
                  <div className="mt-1.5">
                    <FormattedNumberInput
                      min={0}
                      value={budgetOther}
                      onChange={setBudgetOther}
                      placeholder="10.000.000"
                      aria-label="Other operational budget allocation"
                    />
                  </div>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

