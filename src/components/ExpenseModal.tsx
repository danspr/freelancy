import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Expense, ExpenseCategory, Project } from '../types';
import { getTodayISO } from '../utils/format';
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

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    setProjectId(defaultProjectId || projects[0]?.id || '');
    setTitle('');
    setCategory('software');
    setAmount(defaultAmount > 0 ? defaultAmount : '');
    setDate(getTodayISO());
    setNotes('');
    setError('');
  }, [open, defaultProjectId, defaultAmount, projects]);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
    >
      <div className="w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="expense-modal-title" className="font-display text-base font-semibold text-slate-900">
            Log Project Expense
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto overscroll-contain">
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
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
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

          <div className="grid grid-cols-2 gap-4">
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

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Save Expense
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
