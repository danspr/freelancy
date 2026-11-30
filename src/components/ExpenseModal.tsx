import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { Expense, ExpenseCategory, Project } from '../types';
import { getTodayISO, splitAndSortProjects } from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { FormattedNumberInput } from './FormattedNumberInput';

interface ExpenseModalProps {
  open: boolean;
  projects: Project[];
  defaultProjectId?: string;
  defaultAmount?: number;
  onClose: () => void;
  onSave: (data: Omit<Expense, 'id' | 'createdAt'>) => void;
}

const CATEGORIES: Array<{ value: ExpenseCategory; label: string }> = [
  { value: 'software', label: 'Software & Licenses' },
  { value: 'contractor', label: 'Contractor / Outsourcing' },
  { value: 'hardware', label: 'Hardware & Equipment' },
  { value: 'operations', label: 'Hosting & Operations' },
  { value: 'travel', label: 'Travel & Meetings' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'other', label: 'Other' },
];

export const ExpenseModal: React.FC<ExpenseModalProps> = ({
  open,
  projects,
  defaultProjectId,
  defaultAmount = 0,
  onClose,
  onSave,
}) => {
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('software');
  const [amount, setAmount] = useState<number | ''>(
    defaultAmount > 0 ? defaultAmount : ''
  );
  const [date, setDate] = useState(getTodayISO());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const groupedProjects = useMemo(
    () => splitAndSortProjects(projects),
    [projects]
  );

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    setProjectId(defaultProjectId || groupedProjects.ordered[0]?.id || '');
    setTitle('');
    setCategory('software');
    setAmount(defaultAmount > 0 ? defaultAmount : '');
    setDate(getTodayISO());
    setNotes('');
    setError('');
  }, [open, defaultProjectId, defaultAmount, groupedProjects]);

  if (!open) return null;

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
              onChange={(e) => setProjectId(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              required
            >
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
