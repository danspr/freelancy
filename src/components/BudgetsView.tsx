import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { Expense, ExpenseCategory, Project } from '../types';
import {
  formatCurrency,
  formatShortDate,
  splitAndSortProjects,
  trackLabel,
} from '../utils/format';
import { useNotifications } from '../utils/notifications';

interface BudgetsViewProps {
  projects: Project[];
  expenses: Expense[];
  budgetWarningPercent: number;
  onOpenNewExpense: (projectId?: string) => void;
  onDeleteExpense: (expenseId: string) => void;
}

export const BudgetsView: React.FC<BudgetsViewProps> = ({
  projects,
  expenses,
  budgetWarningPercent,
  onOpenNewExpense,
  onDeleteExpense,
}) => {
  const { notifyFilterChange, pulseProgress } = useNotifications();
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [search, setSearch] = useState('');
  const searchMountedRef = useRef(false);

  useEffect(() => {
    if (!searchMountedRef.current) {
      searchMountedRef.current = true;
      return;
    }
    pulseProgress(180);
    const trimmed = search.trim();
    const timer = window.setTimeout(() => {
      notifyFilterChange(
        trimmed ? 'Expense search applied' : 'Expense search cleared',
        trimmed ? `Matching "${trimmed}"` : 'Showing all expenses in current filters'
      );
    }, 450);
    return () => window.clearTimeout(timer);
  }, [search, notifyFilterChange, pulseProgress]);

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  const groupedProjects = useMemo(
    () => splitAndSortProjects(projects),
    [projects]
  );

  const spendByProject = useMemo(() => {
    const map = new Map<string, number>();
    for (const exp of expenses) {
      map.set(exp.projectId, (map.get(exp.projectId) ?? 0) + exp.amount);
    }
    return map;
  }, [expenses]);

  const totalAllocated = projects.reduce((sum, p) => sum + p.budgetLimit, 0);
  const totalSpent = expenses.reduce((sum, e) => sum + e.amount, 0);
  const remaining = totalAllocated - totalSpent;

  const warningProjectsCount = projects.filter((p) => {
    if (p.budgetLimit <= 0) return false;
    const spent = spendByProject.get(p.id) ?? 0;
    return (spent / p.budgetLimit) * 100 >= budgetWarningPercent;
  }).length;

  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((e) => {
        if (projectFilter !== 'all' && e.projectId !== projectFilter) return false;
        if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            e.title.toLowerCase().includes(q) ||
            e.notes.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, projectFilter, categoryFilter, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Project Budgets & Expenses
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track spending notes against each project&apos;s allocated budget and catch limit warnings early.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenNewExpense()}
          className="inline-flex min-h-[42px] sm:min-h-0 w-full sm:w-auto items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Log Expense</span>
        </button>
      </div>

      {/* 4-column summary strip (desktop/tablet) */}
      <div className="hidden sm:grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Total Allocated</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {formatCurrency(totalAllocated)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Total Spent</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {formatCurrency(totalSpent)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Remaining Allocation</div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              remaining < 0 ? 'text-red-600' : 'text-emerald-700'
            }`}
          >
            {formatCurrency(remaining)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">
            Projects ≥ {budgetWarningPercent}% Budget
          </div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              warningProjectsCount > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {warningProjectsCount}
          </div>
        </div>
      </div>

      {/* Per-project allocation table */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-4 sm:px-5">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Allocation by Project
          </h2>
        </div>

        <div className="divide-y divide-slate-200">
          {projects.map((project) => {
            const spent = spendByProject.get(project.id) ?? 0;
            const pct =
              project.budgetLimit > 0
                ? Math.round((spent / project.budgetLimit) * 100)
                : 0;
            const rem = project.budgetLimit - spent;

            const statusText =
              pct >= 100
                ? 'Over Budget'
                : pct >= budgetWarningPercent
                  ? 'Near Limit'
                  : 'On Track';

            return (
              <div
                key={project.id}
                className="px-4 py-4 sm:px-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
              >
                <div className="min-w-0 md:w-1/3">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: project.accentColor }}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-xs font-medium text-slate-500 shrink-0">
                      {project.code}
                    </span>
                    <span className="font-medium text-sm text-slate-900 truncate">
                      {project.name}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {trackLabel(project.track)} · {project.clientOrDept}
                  </div>
                </div>

                <div className="flex-1 max-w-md">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-mono text-slate-900 font-medium">
                      {formatCurrency(spent)} spent
                    </span>
                    <span
                      className={`font-semibold ${
                        pct >= 100
                          ? 'text-red-600'
                          : pct >= budgetWarningPercent
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {statusText} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        pct >= 100
                          ? 'bg-red-600'
                          : pct >= budgetWarningPercent
                            ? 'bg-amber-600'
                            : 'bg-blue-600'
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-4 md:w-56 shrink-0">
                  <div className="text-left md:text-right font-mono text-xs tabular-nums">
                    <div className="text-slate-900 font-medium">
                      Cap: {formatCurrency(project.budgetLimit)}
                    </div>
                    <div className={rem < 0 ? 'text-red-600' : 'text-slate-500'}>
                      {rem < 0
                        ? `Over by ${formatCurrency(Math.abs(rem))}`
                        : `${formatCurrency(rem)} left`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenNewExpense(project.id)}
                    className="min-h-[38px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-3 sm:px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    + Expense
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Expense Ledger */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:px-5 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Expense Ledger ({filteredExpenses.length})
          </h2>

          <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
            <select
              value={projectFilter}
              onChange={(e) => {
                const val = e.target.value;
                setProjectFilter(val);
                const proj = projectMap.get(val);
                notifyFilterChange(
                  'Expense project filter updated',
                  val === 'all'
                    ? 'All projects'
                    : proj
                      ? `${proj.code} · ${proj.name}`
                      : undefined
                );
              }}
              className="min-h-[38px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              aria-label="Filter expenses by project"
            >
              <option value="all">All Projects</option>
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

            <select
              value={categoryFilter}
              onChange={(e) => {
                const val = e.target.value as 'all' | ExpenseCategory;
                setCategoryFilter(val);
                notifyFilterChange(
                  'Expense category filter updated',
                  val === 'all' ? 'All categories' : val.charAt(0).toUpperCase() + val.slice(1)
                );
              }}
              className="min-h-[38px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              aria-label="Filter expenses by category"
            >
              <option value="all">All Categories</option>
              <option value="software">Software</option>
              <option value="contractor">Contractor</option>
              <option value="hardware">Hardware</option>
              <option value="operations">Operations</option>
              <option value="travel">Travel</option>
              <option value="marketing">Marketing</option>
              <option value="other">Other</option>
            </select>

            <div className="relative col-span-2 sm:w-44">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search items..."
                className="w-full min-h-[38px] sm:min-h-0 rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-900">No expenses recorded</p>
            <p className="mt-1 text-xs text-slate-500">
              Log your first project expense to start tracking spending against budget limits.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile stacked expense cards */}
            <div className="md:hidden divide-y divide-slate-200">
              {filteredExpenses.map((exp) => {
                const proj = projectMap.get(exp.projectId);
                return (
                  <div
                    key={exp.id}
                    className="px-4 py-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-900 break-words">
                        {exp.title}
                      </div>
                      {exp.notes && (
                        <div className="mt-0.5 text-xs text-slate-500 break-words">
                          {exp.notes}
                        </div>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-mono tabular-nums">
                          {formatShortDate(exp.date)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[160px]">
                          {proj?.name ?? 'Unknown'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{exp.category}</span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(exp.amount)}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteExpense(exp.id)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Delete ${exp.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="px-5 py-3 font-medium">Date</th>
                    <th className="px-5 py-3 font-medium">Item & Notes</th>
                    <th className="px-5 py-3 font-medium">Project</th>
                    <th className="px-5 py-3 font-medium">Category</th>
                    <th className="px-5 py-3 text-right font-medium">Amount</th>
                    <th className="px-5 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredExpenses.map((exp) => {
                    const proj = projectMap.get(exp.projectId);
                    return (
                      <tr key={exp.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                          {formatShortDate(exp.date)}
                        </td>
                        <td className="px-5 py-3">
                          <div className="font-medium text-slate-900">{exp.title}</div>
                          {exp.notes && (
                            <div className="text-[11px] text-slate-500">{exp.notes}</div>
                          )}
                        </td>
                        <td className="px-5 py-3 text-slate-700 whitespace-nowrap">
                          {proj?.name ?? 'Unknown'}
                        </td>
                        <td className="px-5 py-3 capitalize text-slate-600 whitespace-nowrap">
                          {exp.category}
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatCurrency(exp.amount)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteExpense(exp.id)}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            aria-label={`Delete ${exp.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
