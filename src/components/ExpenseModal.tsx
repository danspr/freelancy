import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  Expense,
  ExpenseCategory,
  Project,
  ProjectBudgetAllocation,
  ProjectCategory,
} from '../types';
import {
  formatCurrency,
  getProjectBudgetBreakdown,
  getTodayISO,
  groupProjectsByCategory,
} from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { FormattedNumberInput } from './FormattedNumberInput';

interface ExpenseModalProps {
  open: boolean;
  projects: Project[];
  projectCategories?: ProjectCategory[];
  projectBudgetAllocations?: ProjectBudgetAllocation[];
  expenses?: Expense[];
  defaultProjectId?: string;
  defaultBudgetAllocationId?: string;
  defaultAmount?: number;
  onClose: () => void;
  onSave: (data: Omit<Expense, 'id' | 'createdAt'>) => void;
}

const CATEGORIES: Array<{ value: ExpenseCategory; label: string }> = [
  { value: 'labour', label: 'Labour Cost' },
  { value: 'travel', label: 'Transport & Travel' },
  { value: 'contractor', label: 'Contractor / Outsourcing' },
  { value: 'software', label: 'Software & Licenses' },
  { value: 'hardware', label: 'Hardware & Equipment' },
  { value: 'operations', label: 'Hosting & Operations' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'other', label: 'Other' },
];

const BUILTIN_ALLOCATION_KEYS = new Set([
  '__transport__',
  '__labour__',
  '__other__',
]);

export const ExpenseModal: React.FC<ExpenseModalProps> = ({
  open,
  projects,
  projectCategories,
  projectBudgetAllocations = [],
  expenses = [],
  defaultProjectId,
  defaultBudgetAllocationId,
  defaultAmount = 0,
  onClose,
  onSave,
}) => {
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('software');
  const [budgetAllocationId, setBudgetAllocationId] = useState('');
  const [amount, setAmount] = useState<number | ''>(
    defaultAmount > 0 ? defaultAmount : ''
  );
  const [date, setDate] = useState(getTodayISO());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const groupedProjects = useMemo(
    () => groupProjectsByCategory(projects, projectCategories),
    [projects, projectCategories]
  );

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === projectId) ?? null,
    [projects, projectId]
  );

  const selectedProjectAllocations = useMemo(
    () => projectBudgetAllocations.filter((a) => a.projectId === projectId),
    [projectBudgetAllocations, projectId]
  );

  const selectedProjectBreakdown = useMemo(() => {
    if (!selectedProject) return null;
    return getProjectBudgetBreakdown(
      selectedProject,
      expenses,
      projectBudgetAllocations
    );
  }, [selectedProject, expenses, projectBudgetAllocations]);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const initialProjectId =
      defaultProjectId || groupedProjects[0]?.projects[0]?.id || '';
    setProjectId(initialProjectId);
    setTitle('');
    setCategory('software');
    if (defaultBudgetAllocationId) {
      const isBuiltin = BUILTIN_ALLOCATION_KEYS.has(defaultBudgetAllocationId);
      const isCustomValid = projectBudgetAllocations.some(
        (a) =>
          a.id === defaultBudgetAllocationId && a.projectId === initialProjectId
      );
      setBudgetAllocationId(isBuiltin || isCustomValid ? defaultBudgetAllocationId : '');
    } else {
      setBudgetAllocationId('');
    }
    setAmount(defaultAmount > 0 ? defaultAmount : '');
    setDate(getTodayISO());
    setNotes('');
    setError('');
  }, [
    open,
    defaultProjectId,
    defaultBudgetAllocationId,
    defaultAmount,
    groupedProjects,
    projectBudgetAllocations,
  ]);

  if (!open) return null;

  const handleProjectChange = (nextProjectId: string) => {
    setProjectId(nextProjectId);
    if (
      budgetAllocationId &&
      !BUILTIN_ALLOCATION_KEYS.has(budgetAllocationId) &&
      !projectBudgetAllocations.some(
        (a) => a.id === budgetAllocationId && a.projectId === nextProjectId
      )
    ) {
      setBudgetAllocationId('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) {
      setError('Select a project to assign this expense.');
      return;
    }
    if (!title.trim()) {
      setError('Expense item title is required.');
      return;
    }
    const parsedAmount = amount === '' ? 0 : Number(amount);
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Amount must be greater than 0.');
      return;
    }

    onSave({
      projectId,
      title: title.trim(),
      category,
      budgetAllocationId: budgetAllocationId || undefined,
      amount: parsedAmount,
      date,
      notes: notes.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
    >
      <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[92dvh] sm:max-w-md sm:rounded-xl sm:border sm:border-slate-200">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <h2 id="expense-modal-title" className="font-display text-base font-semibold text-slate-900">
            Log Project Expense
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
            Project
            <select
              value={projectId}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              required
            >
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

          <label className="block text-xs font-medium text-slate-700">
            Expense Description
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Figma team seat or cloud runner"
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              required
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-700">
              Amount
              <div className="mt-1.5">
                <FormattedNumberInput
                  min={1}
                  value={amount}
                  onChange={setAmount}
                  placeholder="150.000"
                  required
                  aria-label="Expense amount"
                />
              </div>
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Date
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-700">
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Budget Allocation
              <select
                value={budgetAllocationId}
                onChange={(e) => setBudgetAllocationId(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="">Unallocation</option>
                {selectedProjectAllocations.length > 0 && (
                  <optgroup label="Custom Allocations">
                    {selectedProjectAllocations.map((alloc) => {
                      const item = selectedProjectBreakdown?.customItems.find(
                        (ci) => ci.allocation.id === alloc.id
                      );
                      const detail = item
                        ? `${formatCurrency(item.spent)} / ${formatCurrency(alloc.allocatedAmount)}`
                        : formatCurrency(alloc.allocatedAmount);
                      return (
                        <option key={alloc.id} value={alloc.id}>
                          {alloc.name} ({detail})
                        </option>
                      );
                    })}
                  </optgroup>
                )}
                <optgroup label="Project Budget Buckets">
                  <option value="__transport__">
                    Transport Budget
                    {selectedProjectBreakdown &&
                    selectedProjectBreakdown.transportAllocated > 0
                      ? ` (${formatCurrency(selectedProjectBreakdown.transportSpent)} / ${formatCurrency(selectedProjectBreakdown.transportAllocated)})`
                      : ''}
                  </option>
                  <option value="__labour__">
                    Labour Cost Budget
                    {selectedProjectBreakdown &&
                    selectedProjectBreakdown.labourAllocated > 0
                      ? ` (${formatCurrency(selectedProjectBreakdown.labourSpent)} / ${formatCurrency(selectedProjectBreakdown.labourAllocated)})`
                      : ''}
                  </option>
                  <option value="__other__">
                    General / Operational
                    {selectedProjectBreakdown &&
                    selectedProjectBreakdown.otherAllocated > 0
                      ? ` (${formatCurrency(selectedProjectBreakdown.otherSpent)} / ${formatCurrency(selectedProjectBreakdown.otherAllocated)})`
                      : ''}
                  </option>
                </optgroup>
              </select>
            </label>
          </div>

          {!budgetAllocationId && (
            <p className="text-[11px] text-slate-500">
              Not assigned to a specific budget bucket — this expense will be logged under{' '}
              <span className="font-medium text-slate-700">Unallocation</span>.
            </p>
          )}

          <label className="block text-xs font-medium text-slate-700">
            Notes
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Receipt reference, vendor, or reimbursement note..."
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
              Save Expense
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
