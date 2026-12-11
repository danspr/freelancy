import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { createDefaultProjectCategories } from '../data/seedData';
import {
  Expense,
  ExpenseCategory,
  Project,
  ProjectBudgetAllocation,
  ProjectCategory,
} from '../types';
import {
  expenseCategoryLabel,
  formatCurrency,
  formatFullDate,
  formatShortDate,
  getExpenseAllocationInfo,
  getProjectBudgetBreakdown,
  groupProjectsByCategory,
  trackLabel,
} from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { useNotifications } from '../utils/notifications';

interface BudgetsViewProps {
  projects: Project[];
  projectCategories?: ProjectCategory[];
  projectBudgetAllocations?: ProjectBudgetAllocation[];
  expenses: Expense[];
  budgetWarningPercent: number;
  onOpenNewExpense: (projectId?: string) => void;
  onDeleteExpense: (expenseId: string) => void;
}

type MobileBudgetDetail =
  | { type: 'project'; id: string }
  | { type: 'expense'; id: string }
  | null;

export const BudgetsView: React.FC<BudgetsViewProps> = ({
  projects,
  projectCategories,
  projectBudgetAllocations = [],
  expenses,
  budgetWarningPercent,
  onOpenNewExpense,
  onDeleteExpense,
}) => {
  const { notifyFilterChange, pulseProgress } = useNotifications();
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [search, setSearch] = useState('');
  const [mobileFilterModalOpen, setMobileFilterModalOpen] = useState(false);
  const [mobileDetail, setMobileDetail] = useState<MobileBudgetDetail>(null);
  const searchMountedRef = useRef(false);

  useBodyScrollLock(mobileFilterModalOpen);

  const categories = useMemo(
    () =>
      projectCategories && projectCategories.length > 0
        ? projectCategories
        : createDefaultProjectCategories(),
    [projectCategories]
  );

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
    () => groupProjectsByCategory(projects, categories),
    [projects, categories]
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

  const activeFilterCount =
    (projectFilter !== 'all' ? 1 : 0) +
    (categoryFilter !== 'all' ? 1 : 0) +
    (search.trim() ? 1 : 0);

  const selectedMobileProject =
    mobileDetail?.type === 'project'
      ? projectMap.get(mobileDetail.id) ?? null
      : null;

  const selectedMobileExpense =
    mobileDetail?.type === 'expense'
      ? expenses.find((e) => e.id === mobileDetail.id) ?? null
      : null;

  const isMobileDetailActive = Boolean(selectedMobileProject || selectedMobileExpense);

  return (
    <div className="space-y-6">
      {isMobileDetailActive && (
        <div className="md:hidden space-y-4">
          <button
            type="button"
            onClick={() => setMobileDetail(null)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Budgets</span>
          </button>

          {selectedMobileProject && (() => {
            const breakdown = getProjectBudgetBreakdown(
              selectedMobileProject,
              expenses,
              projectBudgetAllocations
            );
            const pct =
              selectedMobileProject.budgetLimit > 0
                ? Math.round((breakdown.totalSpent / selectedMobileProject.budgetLimit) * 100)
                : 0;
            const rem = selectedMobileProject.budgetLimit - breakdown.totalSpent;
            const projectExpenses = expenses
              .filter((e) => e.projectId === selectedMobileProject.id)
              .sort((a, b) => b.date.localeCompare(a.date));

            return (
              <div className="space-y-4">
                <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: selectedMobileProject.accentColor }}
                      />
                      <span className="font-mono font-semibold text-slate-700">
                        {selectedMobileProject.code}
                      </span>
                      <span>·</span>
                      <span>{trackLabel(selectedMobileProject.track, categories)}</span>
                    </div>
                    <h2 className="mt-1 font-display text-lg font-bold text-slate-900">
                      {selectedMobileProject.name}
                    </h2>
                    <div className="text-xs text-slate-500">
                      {selectedMobileProject.clientOrDept}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-mono font-semibold text-slate-900">
                        {formatCurrency(breakdown.totalSpent)} spent
                      </span>
                      <span className="font-mono text-slate-600">
                        {pct}% of {formatCurrency(selectedMobileProject.budgetLimit)}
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
                    <div className="mt-1 text-xs font-mono text-slate-500">
                      {rem < 0
                        ? `Over budget by ${formatCurrency(Math.abs(rem))}`
                        : `${formatCurrency(rem)} remaining`}
                    </div>
                  </div>

                  <div className="space-y-2.5 border-t border-slate-200 pt-3">
                    <div className="text-xs font-semibold text-slate-800">
                      Detailed Budget Allocation
                    </div>
                    {[
                      {
                        label: 'Transport Budget',
                        spent: breakdown.transportSpent,
                        allocated: breakdown.transportAllocated,
                      },
                      {
                        label: 'Labour Cost Budget',
                        spent: breakdown.labourSpent,
                        allocated: breakdown.labourAllocated,
                      },
                      ...breakdown.customItems.map((ci) => ({
                        label: ci.allocation.name,
                        spent: ci.spent,
                        allocated: Math.max(0, Number(ci.allocation.allocatedAmount) || 0),
                      })),
                      {
                        label: 'Other / Operational',
                        spent: breakdown.otherSpent,
                        allocated: breakdown.otherAllocated,
                      },
                    ].map((row) => {
                      const rowPct =
                        row.allocated > 0
                          ? Math.round((row.spent / row.allocated) * 100)
                          : row.spent > 0
                            ? 100
                            : 0;
                      return (
                        <div
                          key={row.label}
                          className="rounded-md border border-slate-200 bg-slate-50 p-2.5"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700">{row.label}</span>
                            <span className="font-mono text-slate-900 tabular-nums">
                              {formatCurrency(row.spent)} / {formatCurrency(row.allocated)}
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className={`h-full rounded-full ${
                                row.allocated > 0 && rowPct >= 100 ? 'bg-red-600' : 'bg-blue-600'
                              }`}
                              style={{
                                width: `${
                                  row.allocated > 0
                                    ? Math.min(100, rowPct)
                                    : row.spent > 0
                                      ? 100
                                      : 0
                                }%`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenNewExpense(selectedMobileProject.id)}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Log Expense for Project</span>
                  </button>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white">
                  <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold text-slate-900">
                    Project Expenses ({projectExpenses.length})
                  </div>
                  {projectExpenses.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500">
                      No expenses recorded for this project yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {projectExpenses.map((exp) => (
                        <button
                          key={exp.id}
                          type="button"
                          onClick={() => setMobileDetail({ type: 'expense', id: exp.id })}
                          className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 truncate">
                              {exp.title}
                            </div>
                            <div className="text-xs text-slate-500">
                              {formatShortDate(exp.date)} · {expenseCategoryLabel(exp.category)}
                            </div>
                          </div>
                          <span className="font-mono text-xs font-semibold text-slate-900 shrink-0">
                            {formatCurrency(exp.amount)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {selectedMobileExpense && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
              <div>
                <div className="text-xs font-medium text-slate-500">
                  {expenseCategoryLabel(selectedMobileExpense.category)}
                </div>
                <h2 className="mt-1 font-display text-lg font-bold text-slate-900 break-words">
                  {selectedMobileExpense.title}
                </h2>
                <div className="mt-2 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {formatCurrency(selectedMobileExpense.amount)}
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Date</span>
                  <span className="font-mono text-slate-900">
                    {formatFullDate(selectedMobileExpense.date)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Project</span>
                  <span className="font-medium text-slate-900 truncate">
                    {projectMap.get(selectedMobileExpense.projectId)?.name ?? 'Unknown'}
                  </span>
                </div>
                {(() => {
                  const allocInfo = getExpenseAllocationInfo(
                    selectedMobileExpense,
                    projectBudgetAllocations
                  );
                  if (!allocInfo) return null;
                  return (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Budget Allocation</span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                        <span
                          className="h-2 w-2 rounded-xs shrink-0"
                          style={{ backgroundColor: allocInfo.color }}
                          aria-hidden="true"
                        />
                        <span>{allocInfo.label}</span>
                      </span>
                    </div>
                  );
                })()}
              </div>

              {selectedMobileExpense.notes && (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 leading-relaxed">
                  {selectedMobileExpense.notes}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onDeleteExpense(selectedMobileExpense.id);
                  setMobileDetail(null);
                }}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Expense</span>
              </button>
            </div>
          )}
        </div>
      )}

      <div className={isMobileDetailActive ? 'hidden md:block space-y-6' : 'space-y-6'}>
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
            const breakdown = getProjectBudgetBreakdown(
              project,
              expenses,
              projectBudgetAllocations
            );
            const spent = breakdown.totalSpent;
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
              <div key={project.id}>
                {/* Mobile clickable listing row */}
                <button
                  type="button"
                  onClick={() => setMobileDetail({ type: 'project', id: project.id })}
                  className="md:hidden w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2 min-w-0">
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
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-mono text-slate-700">
                        {formatCurrency(spent)} / {formatCurrency(project.budgetLimit)}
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
                        {pct}%
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                </button>

                {/* Desktop row */}
                <div className="hidden md:flex px-5 py-4 flex-row items-center justify-between gap-4">
                  <div className="min-w-0 w-1/3">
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
                      {trackLabel(project.track, categories)} · {project.clientOrDept}
                    </div>
                  </div>

                  <div className="flex-1 max-w-md space-y-2">
                    <div>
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

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-slate-500 tabular-nums">
                      <span>
                        Transport: {formatCurrency(breakdown.transportSpent)} /{' '}
                        {formatCurrency(breakdown.transportAllocated)}
                      </span>
                      <span>
                        Labour: {formatCurrency(breakdown.labourSpent)} /{' '}
                        {formatCurrency(breakdown.labourAllocated)}
                      </span>
                      {breakdown.customItems.map((ci) => (
                        <span key={ci.allocation.id} className="inline-flex items-center gap-1">
                          <span
                            className="h-1.5 w-1.5 rounded-xs shrink-0"
                            style={{ backgroundColor: ci.allocation.color }}
                            aria-hidden="true"
                          />
                          <span>
                            {ci.allocation.name}: {formatCurrency(ci.spent)} /{' '}
                            {formatCurrency(ci.allocation.allocatedAmount)}
                          </span>
                        </span>
                      ))}
                      <span>
                        Other: {formatCurrency(breakdown.otherSpent)} /{' '}
                        {formatCurrency(breakdown.otherAllocated)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-4 w-56 shrink-0">
                    <div className="text-right font-mono text-xs tabular-nums">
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
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      + Expense
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Expense Ledger */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Expense Ledger ({filteredExpenses.length})
          </h2>

          <button
            type="button"
            onClick={() => setMobileFilterModalOpen(true)}
            className="md:hidden inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
            <span>Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>

          <div className="hidden md:flex flex-wrap items-center gap-2.5">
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
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              aria-label="Filter expenses by project"
            >
              <option value="all">All Projects</option>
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

            <select
              value={categoryFilter}
              onChange={(e) => {
                const val = e.target.value as 'all' | ExpenseCategory;
                setCategoryFilter(val);
                notifyFilterChange(
                  'Expense category filter updated',
                  val === 'all' ? 'All categories' : expenseCategoryLabel(val)
                );
              }}
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              aria-label="Filter expenses by category"
            >
              <option value="all">All Categories</option>
              <option value="travel">Transport & Travel</option>
              <option value="labour">Labour Cost</option>
              <option value="contractor">Contractor</option>
              <option value="software">Software / SaaS</option>
              <option value="hardware">Hardware & Gear</option>
              <option value="operations">Operations</option>
              <option value="marketing">Marketing</option>
              <option value="other">Other</option>
            </select>

            <div className="relative w-44">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search items..."
                className="w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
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
                const allocInfo = getExpenseAllocationInfo(exp, projectBudgetAllocations);
                return (
                  <button
                    key={exp.id}
                    type="button"
                    onClick={() => setMobileDetail({ type: 'expense', id: exp.id })}
                    className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {exp.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-mono tabular-nums">
                          {formatShortDate(exp.date)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[140px]">
                          {proj?.name ?? 'Unknown'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{expenseCategoryLabel(exp.category)}</span>
                        {allocInfo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                              <span
                                className="h-1.5 w-1.5 rounded-xs shrink-0"
                                style={{ backgroundColor: allocInfo.color }}
                                aria-hidden="true"
                              />
                              <span>{allocInfo.label}</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(exp.amount)}
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    </div>
                  </button>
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
                    const allocInfo = getExpenseAllocationInfo(exp, projectBudgetAllocations);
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
                        <td className="px-5 py-3 text-slate-600 whitespace-nowrap">
                          <div>{expenseCategoryLabel(exp.category)}</div>
                          {allocInfo && (
                            <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-slate-700">
                              <span
                                className="h-1.5 w-1.5 rounded-xs shrink-0"
                                style={{ backgroundColor: allocInfo.color }}
                                aria-hidden="true"
                              />
                              <span>{allocInfo.label}</span>
                            </div>
                          )}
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

      {/* Mobile Fullscreen Expense Filter Modal */}
      {mobileFilterModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/45 p-0 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Filter Expenses"
        >
          <div className="flex h-full w-full flex-col bg-white overflow-hidden">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Filter Expenses
              </h2>
              <button
                type="button"
                onClick={() => setMobileFilterModalOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">
              <label className="block text-xs font-medium text-slate-700">
                Search Expenses
                <div className="relative mt-1.5">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Title or notes..."
                    className="w-full rounded-md border border-slate-200 bg-white pl-8 pr-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Project
                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="all">All Projects</option>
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
                Expense Category
                <select
                  value={categoryFilter}
                  onChange={(e) =>
                    setCategoryFilter(e.target.value as 'all' | ExpenseCategory)
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  <option value="travel">Transport & Travel</option>
                  <option value="labour">Labour Cost</option>
                  <option value="contractor">Contractor</option>
                  <option value="software">Software / SaaS</option>
                  <option value="hardware">Hardware & Gear</option>
                  <option value="operations">Operations</option>
                  <option value="marketing">Marketing</option>
                  <option value="other">Other</option>
                </select>
              </label>

              <div className="flex flex-col gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setProjectFilter('all');
                    setCategoryFilter('all');
                    setSearch('');
                    notifyFilterChange('Expense filters reset');
                  }}
                  className="min-h-[42px] rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Reset Filters
                </button>
                <button
                  type="button"
                  onClick={() => setMobileFilterModalOpen(false)}
                  className="min-h-[42px] rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  Apply ({filteredExpenses.length} expenses)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
