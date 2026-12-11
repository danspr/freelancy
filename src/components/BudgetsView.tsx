import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Edit2,
  FolderPlus,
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
import { FormattedNumberInput } from './FormattedNumberInput';

interface BudgetsViewProps {
  projects: Project[];
  projectCategories?: ProjectCategory[];
  projectBudgetAllocations?: ProjectBudgetAllocation[];
  expenses: Expense[];
  budgetWarningPercent: number;
  isReadOnly?: boolean;
  onOpenNewExpense: (projectId?: string, budgetAllocationId?: string) => void;
  onUpdateExpenseAllocation?: (
    expense: Expense,
    budgetAllocationId: string | undefined
  ) => void;
  onAddProjectBudgetAllocation?: (
    projectId: string,
    data: { name: string; allocatedAmount: number; color: string }
  ) => void;
  onUpdateProjectBudgetAllocation?: (
    id: string,
    data: { name: string; allocatedAmount: number; color: string }
  ) => void;
  onDeleteProjectBudgetAllocation?: (allocation: ProjectBudgetAllocation) => void;
  onDeleteExpense: (expenseId: string) => void;
}

type MobileBudgetDetail =
  | { type: 'project'; id: string }
  | { type: 'expense'; id: string }
  | null;

type AllocationFilter =
  | 'all'
  | '__unallocated__'
  | '__transport__'
  | '__labour__'
  | '__other__';

const ALLOCATION_SWATCHES = [
  '#2563eb',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#e11d48',
  '#0891b2',
  '#475569',
];

export const BudgetsView: React.FC<BudgetsViewProps> = ({
  projects,
  projectCategories,
  projectBudgetAllocations = [],
  expenses,
  budgetWarningPercent,
  isReadOnly = false,
  onOpenNewExpense,
  onUpdateExpenseAllocation,
  onAddProjectBudgetAllocation,
  onUpdateProjectBudgetAllocation,
  onDeleteProjectBudgetAllocation,
  onDeleteExpense,
}) => {
  const { notifyFilterChange, pulseProgress } = useNotifications();
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [allocationFilter, setAllocationFilter] = useState<AllocationFilter>('all');
  const [search, setSearch] = useState('');
  const [mobileFilterModalOpen, setMobileFilterModalOpen] = useState(false);
  const [mobileDetail, setMobileDetail] = useState<MobileBudgetDetail>(null);
  const searchMountedRef = useRef(false);

  // Budget Allocation Create/Edit Modal state
  const [budgetAllocModalOpen, setBudgetAllocModalOpen] = useState(false);
  const [editingBudgetAlloc, setEditingBudgetAlloc] =
    useState<ProjectBudgetAllocation | null>(null);
  const [budgetAllocProjectId, setBudgetAllocProjectId] = useState('');
  const [budgetAllocName, setBudgetAllocName] = useState('');
  const [budgetAllocAmount, setBudgetAllocAmount] = useState<number | ''>('');
  const [budgetAllocColor, setBudgetAllocColor] = useState('#2563eb');
  const [budgetAllocError, setBudgetAllocError] = useState('');

  useBodyScrollLock(mobileFilterModalOpen || budgetAllocModalOpen);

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

  const allocationsByProject = useMemo(() => {
    const map = new Map<string, ProjectBudgetAllocation[]>();
    for (const alloc of projectBudgetAllocations) {
      const list = map.get(alloc.projectId) ?? [];
      list.push(alloc);
      map.set(alloc.projectId, list);
    }
    return map;
  }, [projectBudgetAllocations]);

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
        if (allocationFilter !== 'all') {
          if (allocationFilter === '__unallocated__') {
            const projAllocs = allocationsByProject.get(e.projectId) ?? [];
            const isAssigned =
              e.budgetAllocationId === '__transport__' ||
              e.budgetAllocationId === '__labour__' ||
              e.budgetAllocationId === '__other__' ||
              (Boolean(e.budgetAllocationId) &&
                projAllocs.some((a) => a.id === e.budgetAllocationId));
            if (isAssigned) return false;
          } else if (e.budgetAllocationId !== allocationFilter) {
            return false;
          }
        }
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
  }, [expenses, projectFilter, categoryFilter, allocationFilter, allocationsByProject, search]);

  const activeFilterCount =
    (projectFilter !== 'all' ? 1 : 0) +
    (categoryFilter !== 'all' ? 1 : 0) +
    (allocationFilter !== 'all' ? 1 : 0) +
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

  const openNewBudgetAllocationModal = (projectId?: string) => {
    if (isReadOnly || !onAddProjectBudgetAllocation) return;
    const defaultProjId =
      projectId ||
      (projectFilter !== 'all' ? projectFilter : undefined) ||
      groupedProjects[0]?.projects[0]?.id ||
      projects[0]?.id ||
      '';
    const existingCount = (allocationsByProject.get(defaultProjId) ?? []).length;
    setEditingBudgetAlloc(null);
    setBudgetAllocProjectId(defaultProjId);
    setBudgetAllocName('');
    setBudgetAllocAmount('');
    setBudgetAllocColor(
      ALLOCATION_SWATCHES[existingCount % ALLOCATION_SWATCHES.length] || '#2563eb'
    );
    setBudgetAllocError('');
    setBudgetAllocModalOpen(true);
  };

  const openEditBudgetAllocationModal = (alloc: ProjectBudgetAllocation) => {
    if (isReadOnly || !onUpdateProjectBudgetAllocation) return;
    setEditingBudgetAlloc(alloc);
    setBudgetAllocProjectId(alloc.projectId);
    setBudgetAllocName(alloc.name);
    setBudgetAllocAmount(alloc.allocatedAmount > 0 ? alloc.allocatedAmount : 0);
    setBudgetAllocColor(alloc.color || '#2563eb');
    setBudgetAllocError('');
    setBudgetAllocModalOpen(true);
  };

  const closeBudgetAllocationModal = () => {
    setBudgetAllocModalOpen(false);
    setEditingBudgetAlloc(null);
    setBudgetAllocError('');
  };

  const handleBudgetAllocationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    if (!budgetAllocProjectId) {
      setBudgetAllocError('Select a project for this budget allocation.');
      return;
    }
    const cleanName = budgetAllocName.trim().slice(0, 60);
    if (!cleanName) {
      setBudgetAllocError('Allocation category name is required.');
      return;
    }
    const projectAllocs = allocationsByProject.get(budgetAllocProjectId) ?? [];
    const duplicate = projectAllocs.some(
      (b) =>
        b.id !== editingBudgetAlloc?.id &&
        b.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      setBudgetAllocError(`"${cleanName}" already exists in this project.`);
      return;
    }
    const parsedAmount =
      budgetAllocAmount === '' ? 0 : Math.max(0, Number(budgetAllocAmount) || 0);

    if (editingBudgetAlloc) {
      onUpdateProjectBudgetAllocation?.(editingBudgetAlloc.id, {
        name: cleanName,
        allocatedAmount: Math.round(parsedAmount),
        color: budgetAllocColor,
      });
    } else {
      onAddProjectBudgetAllocation?.(budgetAllocProjectId, {
        name: cleanName,
        allocatedAmount: Math.round(parsedAmount),
        color: budgetAllocColor,
      });
    }
    closeBudgetAllocationModal();
  };

  const getExpenseSelectValue = (exp: Expense): string => {
    if (!exp.budgetAllocationId) return '';
    if (
      exp.budgetAllocationId === '__transport__' ||
      exp.budgetAllocationId === '__labour__' ||
      exp.budgetAllocationId === '__other__'
    ) {
      return exp.budgetAllocationId;
    }
    const projAllocs = allocationsByProject.get(exp.projectId) ?? [];
    return projAllocs.some((a) => a.id === exp.budgetAllocationId)
      ? exp.budgetAllocationId
      : '';
  };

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
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800">
                        Detailed Budget Allocation
                      </span>
                      {!isReadOnly && onAddProjectBudgetAllocation && (
                        <button
                          type="button"
                          onClick={() =>
                            openNewBudgetAllocationModal(selectedMobileProject.id)
                          }
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Add Allocation</span>
                        </button>
                      )}
                    </div>
                    {[
                      {
                        key: '__transport__',
                        label: 'Transport Budget',
                        spent: breakdown.transportSpent,
                        allocated: breakdown.transportAllocated,
                        color: '#f59e0b',
                        customAlloc: null as ProjectBudgetAllocation | null,
                      },
                      {
                        key: '__labour__',
                        label: 'Labour Cost Budget',
                        spent: breakdown.labourSpent,
                        allocated: breakdown.labourAllocated,
                        color: '#4f46e5',
                        customAlloc: null as ProjectBudgetAllocation | null,
                      },
                      ...breakdown.customItems.map((ci) => ({
                        key: ci.allocation.id,
                        label: ci.allocation.name,
                        spent: ci.spent,
                        allocated: Math.max(0, Number(ci.allocation.allocatedAmount) || 0),
                        color: ci.allocation.color || '#2563eb',
                        customAlloc: ci.allocation as ProjectBudgetAllocation | null,
                      })),
                      {
                        key: '__other__',
                        label: 'Other / Operational',
                        spent: breakdown.otherSpent,
                        allocated: breakdown.otherAllocated,
                        color: '#475569',
                        customAlloc: null as ProjectBudgetAllocation | null,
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
                          key={row.key}
                          className="rounded-md border border-slate-200 bg-slate-50 p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 min-w-0">
                              <span
                                className="h-2 w-2 rounded-xs shrink-0"
                                style={{ backgroundColor: row.color }}
                                aria-hidden="true"
                              />
                              <span className="truncate">{row.label}</span>
                            </span>
                            <span className="font-mono text-slate-900 tabular-nums shrink-0">
                              {formatCurrency(row.spent)} / {formatCurrency(row.allocated)}
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className={`h-full rounded-full ${
                                row.allocated > 0 && rowPct >= 100 ? 'bg-red-600' : ''
                              }`}
                              style={{
                                width: `${
                                  row.allocated > 0
                                    ? Math.min(100, rowPct)
                                    : row.spent > 0
                                      ? 100
                                      : 0
                                }%`,
                                ...(row.allocated > 0 && rowPct >= 100
                                  ? {}
                                  : { backgroundColor: row.color }),
                              }}
                            />
                          </div>
                          {!isReadOnly && (
                            <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenNewExpense(selectedMobileProject.id, row.key)
                                }
                                className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-800"
                              >
                                <Plus className="h-3 w-3" />
                                <span>Expense</span>
                              </button>
                              {row.customAlloc && (
                                <div className="flex items-center gap-1">
                                  {onUpdateProjectBudgetAllocation && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openEditBudgetAllocationModal(row.customAlloc!)
                                      }
                                      className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                                      aria-label={`Edit allocation ${row.label}`}
                                    >
                                      <Edit2 className="h-3 w-3" />
                                    </button>
                                  )}
                                  {onDeleteProjectBudgetAllocation && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onDeleteProjectBudgetAllocation(row.customAlloc!)
                                      }
                                      className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                                      aria-label={`Delete allocation ${row.label}`}
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {breakdown.unallocatedSpent > 0 && (
                      <div className="rounded-md border border-dashed border-slate-300 bg-slate-50 p-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                            <span
                              className="h-2 w-2 rounded-xs bg-slate-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span>Unallocation</span>
                          </span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(breakdown.unallocatedSpent)}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500">
                          Expenses not assigned to a specific budget bucket
                        </div>
                      </div>
                    )}
                  </div>

                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => onOpenNewExpense(selectedMobileProject.id)}
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Log Expense for Project</span>
                    </button>
                  )}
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
                      {projectExpenses.map((exp) => {
                        const allocInfo = getExpenseAllocationInfo(
                          exp,
                          projectBudgetAllocations
                        );
                        return (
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
                              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-1.5">
                                <span>{formatShortDate(exp.date)}</span>
                                <span>·</span>
                                <span>{expenseCategoryLabel(exp.category)}</span>
                                <span>·</span>
                                <span className="font-medium text-slate-700">
                                  {allocInfo.label}
                                </span>
                              </div>
                            </div>
                            <span className="font-mono text-xs font-semibold text-slate-900 shrink-0">
                              {formatCurrency(exp.amount)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {selectedMobileExpense && (() => {
            const allocInfo = getExpenseAllocationInfo(
              selectedMobileExpense,
              projectBudgetAllocations
            );
            const expenseProjectAllocs =
              allocationsByProject.get(selectedMobileExpense.projectId) ?? [];
            const selectValue = getExpenseSelectValue(selectedMobileExpense);

            return (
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

                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2.5 text-xs">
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
                  <div className="space-y-1.5">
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
                    {!isReadOnly && onUpdateExpenseAllocation && (
                      <select
                        value={selectValue}
                        onChange={(e) =>
                          onUpdateExpenseAllocation(
                            selectedMobileExpense,
                            e.target.value ? e.target.value : undefined
                          )
                        }
                        aria-label={`Budget allocation for ${selectedMobileExpense.title}`}
                        className="w-full min-h-[40px] rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                      >
                        <option value="">Unallocation</option>
                        <option value="__transport__">Transport Budget</option>
                        <option value="__labour__">Labour Cost Budget</option>
                        {expenseProjectAllocs.map((alloc) => (
                          <option key={alloc.id} value={alloc.id}>
                            {alloc.name}
                          </option>
                        ))}
                        <option value="__other__">Other / Operational</option>
                      </select>
                    )}
                  </div>
                </div>

                {selectedMobileExpense.notes && (
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 leading-relaxed">
                    {selectedMobileExpense.notes}
                  </div>
                )}

                {!isReadOnly && (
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
                )}
              </div>
            );
          })()}
        </div>
      )}

      <div className={isMobileDetailActive ? 'hidden md:block space-y-6' : 'space-y-6'}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Project Budgets & Expenses
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage project budget allocations, track expenses, and catch budget limit warnings early.
          </p>
        </div>

        {!isReadOnly && (
          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto w-full sm:w-auto">
            {onAddProjectBudgetAllocation && (
              <button
                type="button"
                onClick={() => openNewBudgetAllocationModal()}
                className="inline-flex min-h-[42px] sm:min-h-0 flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <FolderPlus className="h-3.5 w-3.5 text-slate-500" />
                <span>Add Allocation</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenNewExpense()}
              className="inline-flex min-h-[42px] sm:min-h-0 flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Log Expense</span>
            </button>
          </div>
        )}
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
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Allocation by Project
          </h2>
          {!isReadOnly && onAddProjectBudgetAllocation && (
            <button
              type="button"
              onClick={() => openNewBudgetAllocationModal()}
              className="hidden sm:inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5 text-slate-500" />
              <span>New Allocation</span>
            </button>
          )}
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

                  <div className="flex-1 max-w-lg space-y-2">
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
                      <span>
                        Other: {formatCurrency(breakdown.otherSpent)} /{' '}
                        {formatCurrency(breakdown.otherAllocated)}
                      </span>
                      {breakdown.unallocatedSpent > 0 && (
                        <span className="text-slate-600">
                          Unallocation: {formatCurrency(breakdown.unallocatedSpent)}
                        </span>
                      )}
                    </div>

                    {breakdown.customItems.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {breakdown.customItems.map((ci) => (
                          <div
                            key={ci.allocation.id}
                            className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px]"
                          >
                            <span
                              className="h-1.5 w-1.5 rounded-xs shrink-0"
                              style={{ backgroundColor: ci.allocation.color || '#2563eb' }}
                              aria-hidden="true"
                            />
                            <span className="font-medium text-slate-700">
                              {ci.allocation.name}:
                            </span>
                            <span className="font-mono text-slate-900 tabular-nums">
                              {formatCurrency(ci.spent)} /{' '}
                              {formatCurrency(ci.allocation.allocatedAmount)}
                            </span>
                            {!isReadOnly && (
                              <span className="inline-flex items-center gap-0.5 pl-0.5 border-l border-slate-200">
                                {onUpdateProjectBudgetAllocation && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openEditBudgetAllocationModal(ci.allocation)
                                    }
                                    className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                                    aria-label={`Edit allocation ${ci.allocation.name}`}
                                    title="Edit allocation"
                                  >
                                    <Edit2 className="h-3 w-3" />
                                  </button>
                                )}
                                {onDeleteProjectBudgetAllocation && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onDeleteProjectBudgetAllocation(ci.allocation)
                                    }
                                    className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                    aria-label={`Delete allocation ${ci.allocation.name}`}
                                    title="Delete allocation"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-3 shrink-0">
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
                    {!isReadOnly && (
                      <div className="flex items-center gap-1.5">
                        {onAddProjectBudgetAllocation && (
                          <button
                            type="button"
                            onClick={() => openNewBudgetAllocationModal(project.id)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            + Allocation
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenNewExpense(project.id)}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          + Expense
                        </button>
                      </div>
                    )}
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
              value={allocationFilter}
              onChange={(e) => {
                const val = e.target.value as AllocationFilter;
                setAllocationFilter(val);
                notifyFilterChange(
                  'Expense allocation filter updated',
                  val === 'all'
                    ? 'All allocations'
                    : val === '__unallocated__'
                      ? 'Unallocation'
                      : val === '__transport__'
                        ? 'Transport Budget'
                        : val === '__labour__'
                          ? 'Labour Cost Budget'
                          : 'Other / Operational'
                );
              }}
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              aria-label="Filter expenses by budget allocation"
            >
              <option value="all">All Allocations</option>
              <option value="__unallocated__">Unallocation</option>
              <option value="__transport__">Transport Budget</option>
              <option value="__labour__">Labour Cost Budget</option>
              <option value="__other__">General / Operational</option>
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
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                          <span
                            className="h-1.5 w-1.5 rounded-xs shrink-0"
                            style={{ backgroundColor: allocInfo.color }}
                            aria-hidden="true"
                          />
                          <span>{allocInfo.label}</span>
                        </span>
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
                    <th className="px-5 py-3 font-medium">Budget Allocation</th>
                    <th className="px-5 py-3 text-right font-medium">Amount</th>
                    {!isReadOnly && (
                      <th className="px-5 py-3 text-right font-medium">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredExpenses.map((exp) => {
                    const proj = projectMap.get(exp.projectId);
                    const allocInfo = getExpenseAllocationInfo(exp, projectBudgetAllocations);
                    const projAllocs = allocationsByProject.get(exp.projectId) ?? [];
                    const selectValue = getExpenseSelectValue(exp);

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
                          {expenseCategoryLabel(exp.category)}
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap">
                          {!isReadOnly && onUpdateExpenseAllocation ? (
                            <select
                              value={selectValue}
                              onChange={(e) =>
                                onUpdateExpenseAllocation(
                                  exp,
                                  e.target.value ? e.target.value : undefined
                                )
                              }
                              aria-label={`Budget allocation for ${exp.title}`}
                              className="max-w-[190px] rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                            >
                              <option value="">Unallocation</option>
                              <option value="__transport__">Transport Budget</option>
                              <option value="__labour__">Labour Cost Budget</option>
                              {projAllocs.map((alloc) => (
                                <option key={alloc.id} value={alloc.id}>
                                  {alloc.name}
                                </option>
                              ))}
                              <option value="__other__">Other / Operational</option>
                            </select>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                              <span
                                className="h-2 w-2 rounded-xs shrink-0"
                                style={{ backgroundColor: allocInfo.color }}
                                aria-hidden="true"
                              />
                              <span>{allocInfo.label}</span>
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatCurrency(exp.amount)}
                        </td>
                        {!isReadOnly && (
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
                        )}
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

      {/* Add / Edit Budget Allocation Modal */}
      {budgetAllocModalOpen && (() => {
        const selectedProj = projectMap.get(budgetAllocProjectId) ?? null;
        const projAllocs = allocationsByProject.get(budgetAllocProjectId) ?? [];
        const otherAllocatedSum = selectedProj
          ? (selectedProj.budgetTransport || 0) +
            (selectedProj.budgetLabour || 0) +
            projAllocs
              .filter((b) => b.id !== editingBudgetAlloc?.id)
              .reduce((sum, b) => sum + Math.max(0, Number(b.allocatedAmount) || 0), 0)
          : 0;
        const remainingRoom = selectedProj
          ? Math.max(0, selectedProj.budgetLimit - otherAllocatedSum)
          : 0;
        const enteredAmt =
          budgetAllocAmount === '' ? 0 : Math.max(0, Number(budgetAllocAmount) || 0);
        const projectedTotal = otherAllocatedSum + enteredAmt;

        return (
          <div
            className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4 overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label={
              editingBudgetAlloc
                ? 'Edit Budget Allocation'
                : 'New Budget Allocation'
            }
          >
            <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-md sm:rounded-xl sm:border sm:border-slate-200 sm:shadow-xl">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {editingBudgetAlloc
                      ? 'Edit Budget Allocation'
                      : 'New Budget Allocation'}
                  </h2>
                  {selectedProj && (
                    <p className="text-xs text-slate-500">
                      {selectedProj.code} · {selectedProj.name}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={closeBudgetAllocationModal}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close modal"
                >
                  <X className="h-5 w-5 sm:h-4 sm:w-4" />
                </button>
              </div>

              <form
                onSubmit={handleBudgetAllocationSubmit}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4"
              >
                {budgetAllocError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {budgetAllocError}
                  </div>
                )}

                {!editingBudgetAlloc && (
                  <label className="block text-xs font-medium text-slate-700">
                    Project
                    <select
                      value={budgetAllocProjectId}
                      onChange={(e) => setBudgetAllocProjectId(e.target.value)}
                      required
                      className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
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
                )}

                <label className="block text-xs font-medium text-slate-700">
                  Allocation Category Name
                  <input
                    type="text"
                    maxLength={60}
                    value={budgetAllocName}
                    onChange={(e) => setBudgetAllocName(e.target.value)}
                    placeholder="e.g. Cloud & Hosting, Hardware, Marketing"
                    required
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  <span className="flex items-center justify-between gap-2">
                    <span>Allocated Amount</span>
                    {selectedProj && (
                      <span className="font-mono text-[11px] font-normal text-slate-500 tabular-nums">
                        Unallocated: {formatCurrency(remainingRoom)}
                      </span>
                    )}
                  </span>
                  <div className="mt-1.5">
                    <FormattedNumberInput
                      min={0}
                      value={budgetAllocAmount}
                      onChange={setBudgetAllocAmount}
                      placeholder="1.000.000"
                      aria-label="Allocated budget amount"
                    />
                  </div>
                </label>

                {selectedProj && projectedTotal > selectedProj.budgetLimit && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Total allocated categories ({formatCurrency(projectedTotal)}) will exceed the
                    project budget cap ({formatCurrency(selectedProj.budgetLimit)}) by{' '}
                    {formatCurrency(projectedTotal - selectedProj.budgetLimit)}.
                  </div>
                )}

                <div>
                  <span className="block text-xs font-medium text-slate-700">
                    Category Color
                  </span>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {ALLOCATION_SWATCHES.map((swatch) => (
                      <button
                        key={swatch}
                        type="button"
                        onClick={() => setBudgetAllocColor(swatch)}
                        className={`h-8 w-8 rounded-md border-2 transition-transform ${
                          budgetAllocColor.toLowerCase() === swatch
                            ? 'border-slate-900 scale-105'
                            : 'border-transparent'
                        }`}
                        style={{ backgroundColor: swatch }}
                        aria-label={`Select color ${swatch}`}
                      />
                    ))}
                    <input
                      type="color"
                      value={budgetAllocColor}
                      onChange={(e) => setBudgetAllocColor(e.target.value)}
                      aria-label="Custom budget allocation color"
                      className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
                    />
                  </div>
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-slate-200 pt-4">
                  <button
                    type="button"
                    onClick={closeBudgetAllocationModal}
                    className="min-h-[42px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] sm:min-h-0 rounded-md bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    {editingBudgetAlloc ? 'Save Allocation' : 'Create Allocation'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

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
                Budget Allocation
                <select
                  value={allocationFilter}
                  onChange={(e) => setAllocationFilter(e.target.value as AllocationFilter)}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="all">All Allocations</option>
                  <option value="__unallocated__">Unallocation</option>
                  <option value="__transport__">Transport Budget</option>
                  <option value="__labour__">Labour Cost Budget</option>
                  <option value="__other__">General / Operational</option>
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
                    setAllocationFilter('all');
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
