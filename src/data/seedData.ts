import {
  CustomerVisit,
  DailyTask,
  Expense,
  MaintenanceProject,
  Meeting,
  NotificationSettings,
  Project,
  ProjectBudgetAllocation,
  ProjectCategory,
  ProjectTaskCategory,
  ReminderAlert,
  Task,
  TaskCategoryTemplate,
  WorkLog,
} from '../types';
import { addDaysISO, getTodayISO } from '../utils/format';

export interface WorkspaceState {
  projectCategories: ProjectCategory[];
  projectTaskCategories: ProjectTaskCategory[];
  projectBudgetAllocations: ProjectBudgetAllocation[];
  taskCategoryTemplates: TaskCategoryTemplate[];
  projects: Project[];
  maintenanceProjects: MaintenanceProject[];
  tasks: Task[];
  dailyTasks: DailyTask[];
  expenses: Expense[];
  visits: CustomerVisit[];
  meetings: Meeting[];
  workLogs: WorkLog[];
  reminders: ReminderAlert[];
  settings: NotificationSettings;
  dismissedAlertIds: string[];
}

export const STORAGE_KEY = 'freelancy_workspace_v1';

export function createDefaultProjectCategories(): ProjectCategory[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'fulltime',
      name: 'Full-time',
      codePrefix: 'FT',
      color: '#2563eb',
      createdAt: now,
    },
    {
      id: 'freelance',
      name: 'Freelance',
      codePrefix: 'FL',
      color: '#059669',
      createdAt: now,
    },
    {
      id: 'maintenance',
      name: 'Maintenance',
      codePrefix: 'MNT',
      color: '#d97706',
      createdAt: now,
    },
  ];
}

export function createDefaultTaskCategoryTemplates(): TaskCategoryTemplate[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'tpl_standard_delivery',
      name: 'Standard Software Delivery',
      description: 'Core engineering phases from documentation to release.',
      categories: [
        { name: 'Documentation', color: '#2563eb' },
        { name: 'Implementation', color: '#059669' },
        { name: 'Testing & QA', color: '#d97706' },
        { name: 'Deployment', color: '#7c3aed' },
      ],
      createdAt: now,
    },
    {
      id: 'tpl_client_project',
      name: 'Client Delivery & Handover',
      description: 'Discovery, build, UAT review, and client handover.',
      categories: [
        { name: 'Discovery & Specs', color: '#0891b2' },
        { name: 'Implementation', color: '#059669' },
        { name: 'Documentation', color: '#2563eb' },
        { name: 'Client UAT & Sign-off', color: '#e11d48' },
      ],
      createdAt: now,
    },
  ];
}

export function createInitialWorkspaceState(): WorkspaceState {
  const today = getTodayISO();
  const projectCategories = createDefaultProjectCategories();
  const taskCategoryTemplates = createDefaultTaskCategoryTemplates();
  const nowISO = new Date().toISOString();

  const projectTaskCategories: ProjectTaskCategory[] = [
    {
      id: 'tcat_ft_impl',
      projectId: 'proj_ft_platform',
      name: 'Implementation',
      color: '#059669',
      createdAt: nowISO,
    },
    {
      id: 'tcat_ft_docs',
      projectId: 'proj_ft_platform',
      name: 'Documentation',
      color: '#2563eb',
      createdAt: nowISO,
    },
    {
      id: 'tcat_fl_impl',
      projectId: 'proj_fl_fintech',
      name: 'Implementation',
      color: '#059669',
      createdAt: nowISO,
    },
    {
      id: 'tcat_fl_uat',
      projectId: 'proj_fl_fintech',
      name: 'Client UAT & Sign-off',
      color: '#e11d48',
      createdAt: nowISO,
    },
  ];

  const projectBudgetAllocations: ProjectBudgetAllocation[] = [
    {
      id: 'balloc_ft_cloud',
      projectId: 'proj_ft_platform',
      name: 'Cloud & Testing Infra',
      allocatedAmount: 5500000,
      color: '#2563eb',
      createdAt: nowISO,
    },
    {
      id: 'balloc_ft_transport',
      projectId: 'proj_ft_platform',
      name: 'Transport & Travel',
      allocatedAmount: 1500000,
      color: '#d97706',
      createdAt: nowISO,
    },
    {
      id: 'balloc_ft_labour',
      projectId: 'proj_ft_platform',
      name: 'Engineering Labour',
      allocatedAmount: 12000000,
      color: '#4f46e5',
      createdAt: nowISO,
    },
    {
      id: 'balloc_fl_lic',
      projectId: 'proj_fl_fintech',
      name: 'Software & Design Licenses',
      allocatedAmount: 3000000,
      color: '#059669',
      createdAt: nowISO,
    },
    {
      id: 'balloc_fl_transport',
      projectId: 'proj_fl_fintech',
      name: 'Client Travel & Transport',
      allocatedAmount: 1200000,
      color: '#d97706',
      createdAt: nowISO,
    },
    {
      id: 'balloc_fl_labour',
      projectId: 'proj_fl_fintech',
      name: 'QA & Contractor Labour',
      allocatedAmount: 7500000,
      color: '#4f46e5',
      createdAt: nowISO,
    },
    {
      id: 'balloc_br_ops',
      projectId: 'proj_fl_brand',
      name: 'Domain & Hosting Ops',
      allocatedAmount: 2000000,
      color: '#0d9488',
      createdAt: nowISO,
    },
    {
      id: 'balloc_br_transport',
      projectId: 'proj_fl_brand',
      name: 'Studio Visit Transport',
      allocatedAmount: 600000,
      color: '#d97706',
      createdAt: nowISO,
    },
  ];

  const projects: Project[] = [
    {
      id: 'proj_ft_platform',
      code: 'FT-101',
      name: 'Q4 Core Billing Migration',
      clientOrDept: 'Internal Platform Team',
      track: 'fulltime',
      status: 'active',
      budgetLimit: 24000000,
      budgetTransport: 0,
      budgetLabour: 0,
      allocatedMandays: 20,
      description: 'Migrate recurring subscription invoicing and audit logging for full-time engineering sprint.',
      startDate: addDaysISO(today, -14),
      targetEndDate: addDaysISO(today, 18),
      accentColor: '#2563eb',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'proj_fl_fintech',
      code: 'FL-201',
      name: 'Kestrel Wealth Portal Redesign',
      clientOrDept: 'Kestrel Advisory (Freelance)',
      track: 'freelance',
      status: 'active',
      budgetLimit: 12000000,
      budgetTransport: 0,
      budgetLabour: 0,
      allocatedMandays: 12,
      description: 'Client-facing portfolio dashboard, responsive design system, and interactive chart components.',
      startDate: addDaysISO(today, -10),
      targetEndDate: addDaysISO(today, 12),
      accentColor: '#0d9488',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'proj_fl_brand',
      code: 'FL-202',
      name: 'Northwind Studio Booking Flow',
      clientOrDept: 'Northwind Creative',
      track: 'freelance',
      status: 'active',
      budgetLimit: 6500000,
      budgetTransport: 0,
      budgetLabour: 0,
      allocatedMandays: 8,
      description: 'Custom scheduling flow and automated invoice triggers for photography studio client.',
      startDate: addDaysISO(today, -5),
      targetEndDate: addDaysISO(today, 22),
      accentColor: '#d97706',
      createdAt: new Date().toISOString(),
    },
  ];

  const maintenanceProjects: MaintenanceProject[] = [
    {
      id: 'mnt_infra_patch',
      code: 'MNT-01',
      name: 'Server Security & OS Patching',
      clientOrSite: 'Internal Infrastructure',
      notes: 'Periodic security updates, TLS renewals, and backup verification.',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'mnt_client_care',
      code: 'MNT-02',
      name: 'Client Website & Retainer Support',
      clientOrSite: 'Legacy Client Sites',
      notes: 'Occasional hotfixes, dependency updates, and uptime checks.',
      createdAt: new Date().toISOString(),
    },
  ];

  const tasks: Task[] = [
    {
      id: 'task_1',
      projectId: 'proj_ft_platform',
      taskCategoryId: 'tcat_ft_impl',
      title: 'Finalize webhook idempotency tests',
      notes: 'Verify retry backoff and duplicate invoice prevention across staging environments.',
      priority: 'urgent',
      status: 'in_progress',
      planDate: today,
      deadlineDate: addDaysISO(today, 1),
      createdAt: new Date().toISOString(),
    },
    {
      id: 'task_2',
      projectId: 'proj_ft_platform',
      taskCategoryId: 'tcat_ft_docs',
      title: 'Production rollout checklist & runbook',
      notes: 'Prepare rollback triggers and coordinate release window with ops.',
      priority: 'high',
      status: 'todo',
      planDate: addDaysISO(today, 2),
      deadlineDate: addDaysISO(today, 5),
      createdAt: new Date().toISOString(),
    },
    {
      id: 'task_3',
      projectId: 'proj_fl_fintech',
      taskCategoryId: 'tcat_fl_impl',
      title: 'Deliver interactive asset allocation view',
      notes: 'Complete mobile breakpoints and export CSV button for client review.',
      priority: 'high',
      status: 'in_progress',
      planDate: today,
      deadlineDate: addDaysISO(today, 2),
      createdAt: new Date().toISOString(),
    },
    {
      id: 'task_4',
      projectId: 'proj_fl_fintech',
      taskCategoryId: 'tcat_fl_uat',
      title: 'Client UAT feedback pass & sign-off',
      notes: 'Walk through staging deployment with Kestrel stakeholders.',
      priority: 'medium',
      status: 'todo',
      planDate: addDaysISO(today, 4),
      deadlineDate: addDaysISO(today, 7),
      createdAt: new Date().toISOString(),
    },
    {
      id: 'task_5',
      projectId: 'proj_fl_brand',
      title: 'Setup deposit checkout & calendar slots',
      notes: 'Connect booking form validation and studio availability rules.',
      priority: 'medium',
      status: 'todo',
      planDate: addDaysISO(today, 1),
      deadlineDate: addDaysISO(today, 4),
      createdAt: new Date().toISOString(),
    },
    {
      id: 'task_6',
      projectId: 'proj_ft_platform',
      taskCategoryId: 'tcat_ft_impl',
      title: 'Archive legacy tax calculation scripts',
      notes: 'Completed during sprint kickoff.',
      priority: 'low',
      status: 'done',
      planDate: addDaysISO(today, -6),
      deadlineDate: addDaysISO(today, -3),
      createdAt: new Date().toISOString(),
      completedAt: addDaysISO(today, -3),
    },
  ];

  const expenses: Expense[] = [
    {
      id: 'exp_1',
      projectId: 'proj_ft_platform',
      budgetAllocationId: 'balloc_ft_cloud',
      title: 'Staging Load-Testing Cluster',
      category: 'software',
      amount: 4200000,
      date: addDaysISO(today, -8),
      notes: 'Cloud test runner hours for billing stress test.',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'exp_2',
      projectId: 'proj_ft_platform',
      title: 'API Monitoring & Alerting Add-on',
      category: 'operations',
      amount: 2900000,
      date: addDaysISO(today, -3),
      notes: 'Monthly observability allocation for migration window.',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'exp_3',
      projectId: 'proj_fl_fintech',
      budgetAllocationId: 'balloc_fl_lic',
      title: 'UI Icon & Financial Charting License',
      category: 'software',
      amount: 3400000,
      date: addDaysISO(today, -7),
      notes: 'Commercial seat license for Kestrel portal.',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'exp_4',
      projectId: 'proj_fl_fintech',
      budgetAllocationId: 'balloc_fl_labour',
      title: 'Freelance QA & Accessibility Audit',
      category: 'contractor',
      amount: 6800000,
      date: addDaysISO(today, -2),
      notes: 'WCAG AA audit & cross-browser pass (brings project near budget limit).',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'exp_5',
      projectId: 'proj_fl_brand',
      budgetAllocationId: 'balloc_br_ops',
      title: 'Studio Domain & SSL Provisioning',
      category: 'operations',
      amount: 1450000,
      date: addDaysISO(today, -4),
      notes: 'Annual registration and DNS setup.',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'exp_visit_1',
      projectId: 'proj_fl_fintech',
      budgetAllocationId: 'balloc_fl_transport',
      title: 'Customer Visit: Kestrel Advisory HQ (Car)',
      category: 'travel',
      amount: 225000,
      date: addDaysISO(today, -3),
      notes: 'Gas/Oil: Rp 150.000 · Toll: Rp 75.000 · Financial District Office',
      linkedVisitId: 'visit_1',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'exp_visit_2',
      projectId: 'proj_fl_brand',
      budgetAllocationId: 'balloc_br_transport',
      title: 'Customer Visit: Northwind Studio (Motorcycle)',
      category: 'travel',
      amount: 45000,
      date: addDaysISO(today, 2),
      notes: 'Gas/Oil: Rp 45.000 · Toll: Rp 0 · Westside Studio Loft',
      linkedVisitId: 'visit_2',
      createdAt: new Date().toISOString(),
    },
  ];

  const visits: CustomerVisit[] = [
    {
      id: 'visit_1',
      projectId: 'proj_fl_fintech',
      customerName: 'Kestrel Advisory HQ',
      location: 'Financial District Office',
      visitDate: addDaysISO(today, -3),
      visitTime: '10:30',
      purpose: 'Portfolio design review & stakeholder feedback session',
      status: 'completed',
      vehicleType: 'car',
      gasCost: 150000,
      tollCost: 75000,
      linkedExpenseId: 'exp_visit_1',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'visit_2',
      projectId: 'proj_fl_brand',
      customerName: 'Northwind Studio',
      location: 'Westside Studio Loft',
      visitDate: addDaysISO(today, 2),
      visitTime: '14:00',
      purpose: 'On-site booking terminal & deposit flow walkthrough',
      status: 'scheduled',
      vehicleType: 'motorcycle',
      gasCost: 45000,
      tollCost: 0,
      linkedExpenseId: 'exp_visit_2',
      createdAt: new Date().toISOString(),
    },
  ];

  const meetings: Meeting[] = [
    {
      id: 'mtg_1',
      projectId: 'proj_ft_platform',
      title: 'Billing Migration Architecture Sync',
      meetingDate: today,
      startTime: '11:00',
      endTime: '12:00',
      durationMinutes: 60,
      location: 'Google Meet',
      attendees: 'Platform Engineering, Ops Lead',
      notes: 'Review webhook idempotency test results and rollout checklist.',
      status: 'scheduled',
      createdAt: new Date().toISOString(),
    },
  ];

  const workLogs: WorkLog[] = [
    {
      id: 'log_1',
      projectId: 'proj_ft_platform',
      linkedTaskId: 'task_1',
      taskCategoryId: 'tcat_ft_impl',
      title: 'Debugged invoice retry race condition in staging',
      status: 'done',
      date: today,
      startTime: '09:00',
      endTime: '11:15',
      durationMinutes: 135,
      notes: 'Isolated lock contention on concurrent webhook deliveries.',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'log_2',
      projectId: 'proj_fl_fintech',
      linkedTaskId: 'task_3',
      taskCategoryId: 'tcat_fl_impl',
      title: 'Refining portfolio breakdown table & CSV export',
      status: 'doing',
      date: today,
      startTime: '13:30',
      endTime: '15:00',
      durationMinutes: 90,
      notes: 'Aligning tabular numerals across mobile and desktop viewports.',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'log_3',
      title: 'Weekly inbox triage & freelance tax receipt organization',
      status: 'done',
      date: addDaysISO(today, -1),
      startTime: '16:00',
      endTime: '16:45',
      durationMinutes: 45,
      notes: 'Standalone admin routine.',
      createdAt: new Date().toISOString(),
    },
  ];

  const dailyTasks: DailyTask[] = [
    {
      id: 'dtask_1',
      date: today,
      title: 'Run staging webhook idempotency verification',
      notes: 'Confirm duplicate delivery locks hold under concurrent requests.',
      priority: 'high',
      done: true,
      projectId: 'proj_ft_platform',
      linkedTaskId: 'task_1',
      createdAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    },
    {
      id: 'dtask_2',
      date: today,
      title: 'Send Kestrel portfolio export preview to client',
      notes: 'Share updated CSV and mobile table screenshots before 16:00.',
      priority: 'medium',
      done: false,
      projectId: 'proj_fl_fintech',
      createdAt: new Date().toISOString(),
    },
  ];

  return {
    projectCategories,
    projectTaskCategories,
    projectBudgetAllocations,
    taskCategoryTemplates,
    projects,
    maintenanceProjects,
    tasks,
    dailyTasks,
    expenses,
    visits,
    meetings,
    workLogs,
    reminders: [],
    settings: {
      deadlineLeadDays: 3,
      budgetWarningPercent: 80,
      hoursPerManday: 8,
      notificationDurationMs: 1500,
      externalCalendarSyncEnabled: true,
      autoSyncGoogleCalendar: true,
      autoSyncOutlookCalendar: true,
      browserNotificationsEnabled: false,
      backgroundTaskRemindersEnabled: true,
      dailyDigestTime: '08:30',
      timezoneOffsetMinutes:
        typeof Date !== 'undefined' ? new Date().getTimezoneOffset() : 0,
      remindPlannedTasksEnabled: true,
      remindDeadlinesEnabled: true,
      remindMeetingsEnabled: true,
      meetingLeadMinutes: 15,
      remindVisitsEnabled: true,
      visitLeadMinutes: 30,
      defaultProjectBudget: 10000000,
      defaultMandayCost: 850000,
      defaultExpenseAmount: 0,
      defaultVisitCarGasCost: 50000,
      defaultVisitMotorcycleGasCost: 20000,
      defaultVisitTollCost: 0,
    },
    dismissedAlertIds: [],
  };
}

export function loadLegacyLocalWorkspace(): WorkspaceState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    const fallback = createInitialWorkspaceState();
    const loadedCategories =
      Array.isArray(parsed.projectCategories) && parsed.projectCategories.length > 0
        ? parsed.projectCategories
        : fallback.projectCategories;
    const loadedProjects = Array.isArray(parsed.projects)
      ? parsed.projects.map((p, idx) => ({
          ...p,
          budgetTransport:
            typeof p.budgetTransport === 'number' && Number.isFinite(p.budgetTransport)
              ? Math.max(0, p.budgetTransport)
              : 0,
          budgetLabour:
            typeof p.budgetLabour === 'number' && Number.isFinite(p.budgetLabour)
              ? Math.max(0, p.budgetLabour)
              : 0,
          allocatedMandays:
            typeof p.allocatedMandays === 'number' && Number.isFinite(p.allocatedMandays)
              ? Math.max(0, p.allocatedMandays)
              : 0,
          mandaysAsBudgetEnabled: Boolean(p.mandaysAsBudgetEnabled),
          mandaysBudgetAllocationId:
            typeof p.mandaysBudgetAllocationId === 'string' &&
            p.mandaysBudgetAllocationId.trim()
              ? p.mandaysBudgetAllocationId.trim()
              : undefined,
          mandaysUnitCost:
            typeof p.mandaysUnitCost === 'number' && Number.isFinite(p.mandaysUnitCost)
              ? Math.max(0, Math.round(p.mandaysUnitCost))
              : 850000,
          code:
            p.code && p.code.trim()
              ? p.code.slice(0, 50)
              : `${p.track === 'fulltime' ? 'FT' : 'FL'}-${101 + idx}`,
        }))
      : fallback.projects;
    return {
      projectCategories: loadedCategories,
      projectTaskCategories: Array.isArray(parsed.projectTaskCategories)
        ? parsed.projectTaskCategories
        : fallback.projectTaskCategories,
      projectBudgetAllocations: Array.isArray(parsed.projectBudgetAllocations)
        ? parsed.projectBudgetAllocations
        : fallback.projectBudgetAllocations,
      taskCategoryTemplates: Array.isArray(parsed.taskCategoryTemplates)
        ? parsed.taskCategoryTemplates
        : fallback.taskCategoryTemplates,
      projects: loadedProjects,
      maintenanceProjects: Array.isArray(parsed.maintenanceProjects)
        ? parsed.maintenanceProjects
        : fallback.maintenanceProjects,
      tasks: Array.isArray(parsed.tasks)
        ? parsed.tasks.map((t) => {
            const planDates = Array.isArray(t.planDates)
              ? t.planDates
              : t.planDate
                ? [t.planDate]
                : [];
            return {
              ...t,
              planDate: planDates[0] ?? '',
              planDates,
              deadlineDate: t.deadlineDate ?? '',
            };
          })
        : fallback.tasks,
      dailyTasks: Array.isArray(parsed.dailyTasks) ? parsed.dailyTasks : fallback.dailyTasks,
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : fallback.expenses,
      visits: Array.isArray(parsed.visits) ? parsed.visits : fallback.visits,
      meetings: Array.isArray(parsed.meetings) ? parsed.meetings : fallback.meetings,
      workLogs: Array.isArray(parsed.workLogs) ? parsed.workLogs : fallback.workLogs,
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      settings: {
        ...fallback.settings,
        ...(parsed.settings || {}),
      },
      dismissedAlertIds: Array.isArray(parsed.dismissedAlertIds)
        ? parsed.dismissedAlertIds
        : [],
    };
  } catch {
    return null;
  }
}

export function clearLegacyLocalWorkspace(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

