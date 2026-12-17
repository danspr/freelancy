import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_DATA_DIR = path.resolve(ROOT_DIR, '.data');

export type LocalUserRole = 'admin' | 'member' | 'viewer';
export type LocalUserStatus = 'active' | 'disabled';
export type WorkspaceSection =
  | 'dashboard'
  | 'projects'
  | 'daily_tasks'
  | 'tasks'
  | 'calendar'
  | 'visits'
  | 'budgets'
  | 'logs'
  | 'settings'
  | 'users';

export interface StoredLocalUser {
  id: string;
  username: string;
  displayName: string;
  passwordHash: string;
  role: LocalUserRole;
  status: LocalUserStatus;
  allowedSections: WorkspaceSection[];
  createdAt: string;
  lastLoginAt?: string;
}

export interface LocalAuthSession {
  userId: string;
  username: string;
  isEnvAdmin: boolean;
  createdAt: number;
  expiresAt: number;
}

export type ApiTokenStatus = 'active' | 'revoked';

export interface StoredApiToken {
  id: string;
  name: string;
  tokenPrefix: string;
  tokenHash: string;
  userId: string;
  username: string;
  createdByUserId: string;
  createdByUsername: string;
  allowHttpLocalhost: boolean;
  allowedOrigins: string[];
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
}

export interface PublicApiToken {
  id: string;
  name: string;
  tokenPrefix: string;
  userId: string;
  username: string;
  createdByUserId: string;
  createdByUsername: string;
  allowHttpLocalhost: boolean;
  allowedOrigins: string[];
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
  status: ApiTokenStatus;
}

export interface ApiTokenAccessPolicy {
  allowHttpLocalhost: boolean;
  allowedOrigins: string[];
}

export type CalendarFeedStatus = 'active' | 'revoked';
export type CalendarFeedTrackFilter = string;

export interface StoredCalendarFeed {
  id: string;
  name: string;
  tokenPrefix: string;
  tokenHash: string;
  userId: string;
  username: string;
  createdByUserId: string;
  createdByUsername: string;
  trackFilter: CalendarFeedTrackFilter;
  projectId: string;
  includePlanned: boolean;
  includeDeadlines: boolean;
  includeVisits: boolean;
  includeMeetings: boolean;
  includeCompleted: boolean;
  allowHttpLocalhost: boolean;
  createdAt: string;
  lastAccessedAt?: string;
  revokedAt?: string;
}

export interface PublicCalendarFeed {
  id: string;
  name: string;
  tokenPrefix: string;
  userId: string;
  username: string;
  createdByUserId: string;
  createdByUsername: string;
  trackFilter: CalendarFeedTrackFilter;
  projectId: string;
  includePlanned: boolean;
  includeDeadlines: boolean;
  includeVisits: boolean;
  includeMeetings: boolean;
  includeCompleted: boolean;
  allowHttpLocalhost: boolean;
  createdAt: string;
  lastAccessedAt?: string;
  revokedAt?: string;
  status: CalendarFeedStatus;
}

export interface DbProjectCategory {
  id: string;
  name: string;
  codePrefix: string;
  color: string;
  createdAt: string;
}

export interface DbProject {
  id: string;
  code: string;
  name: string;
  clientOrDept: string;
  track: string;
  status: 'active' | 'on_hold' | 'completed' | 'archived';
  budgetLimit: number;
  budgetTransport: number;
  budgetLabour: number;
  allocatedMandays: number;
  mandaysAsBudgetEnabled?: boolean;
  mandaysBudgetAllocationId?: string;
  mandaysUnitCost?: number;
  description: string;
  startDate: string;
  targetEndDate: string;
  accentColor: string;
  createdAt: string;
}

export interface DbMaintenanceProject {
  id: string;
  code: string;
  name: string;
  clientOrSite: string;
  notes: string;
  createdAt: string;
}

export interface DbProjectTaskCategory {
  id: string;
  projectId: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface DbProjectBudgetAllocation {
  id: string;
  projectId: string;
  name: string;
  allocatedAmount: number;
  color: string;
  createdAt: string;
}

export interface DbTaskCategoryTemplateItem {
  name: string;
  color: string;
}

export interface DbTaskCategoryTemplate {
  id: string;
  name: string;
  description: string;
  categories: DbTaskCategoryTemplateItem[];
  createdAt: string;
}

export interface DbTask {
  id: string;
  projectId: string;
  maintenanceProjectId?: string;
  taskCategoryId?: string;
  title: string;
  notes: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'todo' | 'in_progress' | 'done';
  planDate: string;
  planDates?: string[];
  deadlineDate: string;
  googleEventId?: string;
  googleSyncedAt?: string;
  outlookEventId?: string;
  outlookSyncedAt?: string;
  createdAt: string;
  completedAt?: string;
}

export interface DbDailyTask {
  id: string;
  date: string;
  title: string;
  notes: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  done: boolean;
  projectId?: string;
  maintenanceProjectId?: string;
  linkedTaskId?: string;
  createdAt: string;
  completedAt?: string;
}

export interface DbExpense {
  id: string;
  projectId: string;
  budgetAllocationId?: string;
  title: string;
  category:
    | 'software'
    | 'hardware'
    | 'contractor'
    | 'labour'
    | 'travel'
    | 'marketing'
    | 'operations'
    | 'other';
  amount: number;
  date: string;
  notes: string;
  linkedVisitId?: string;
  createdAt: string;
}

export interface DbVisit {
  id: string;
  projectId: string;
  customerName: string;
  location: string;
  visitDate: string;
  visitTime: string;
  purpose: string;
  status: 'scheduled' | 'completed' | 'cancelled';
  vehicleType: 'car' | 'motorcycle';
  gasCost: number;
  tollCost: number;
  linkedExpenseId?: string;
  googleEventId?: string;
  googleSyncedAt?: string;
  outlookEventId?: string;
  outlookSyncedAt?: string;
  createdAt: string;
}

export interface DbMeeting {
  id: string;
  projectId?: string;
  maintenanceProjectId?: string;
  title: string;
  meetingDate: string;
  startTime: string;
  endTime?: string;
  durationMinutes: number;
  location: string;
  attendees: string;
  notes: string;
  status: 'scheduled' | 'completed' | 'cancelled';
  googleEventId?: string;
  googleSyncedAt?: string;
  outlookEventId?: string;
  outlookSyncedAt?: string;
  createdAt: string;
}

export interface DbWorkLog {
  id: string;
  projectId?: string;
  maintenanceProjectId?: string;
  linkedTaskId?: string;
  taskCategoryId?: string;
  title: string;
  status: 'doing' | 'done';
  date: string;
  startTime?: string;
  endTime?: string;
  durationMinutes: number;
  notes: string;
  createdAt: string;
}

export type DbReminderRepeat = 'none' | 'daily' | 'weekdays' | 'weekly';

export interface DbReminderAlert {
  id: string;
  title: string;
  message: string;
  remindDate: string;
  remindTime: string;
  timezoneOffsetMinutes: number;
  repeat: DbReminderRepeat;
  enabled: boolean;
  taskId?: string;
  projectId?: string;
  lastSentAt?: string;
  lastSentKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredPushSubscription {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string;
  timezoneOffsetMinutes: number;
  createdAt: string;
  lastUsedAt?: string;
}

export interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
}

export interface DbNotificationSettings {
  deadlineLeadDays: number;
  budgetWarningPercent: number;
  hoursPerManday: number;
  notificationDurationMs: number;
  externalCalendarSyncEnabled: boolean;
  autoSyncGoogleCalendar: boolean;
  autoSyncOutlookCalendar: boolean;
  browserNotificationsEnabled: boolean;
  backgroundTaskRemindersEnabled: boolean;
  dailyDigestTime: string;
  timezoneOffsetMinutes: number;
  remindPlannedTasksEnabled: boolean;
  remindDeadlinesEnabled: boolean;
  remindMeetingsEnabled: boolean;
  meetingLeadMinutes: number;
  remindVisitsEnabled: boolean;
  visitLeadMinutes: number;
  defaultProjectBudget: number;
  defaultMandayCost: number;
  defaultExpenseAmount: number;
  defaultVisitCarGasCost: number;
  defaultVisitMotorcycleGasCost: number;
  defaultVisitTollCost: number;
}

export interface DbWorkspaceState {
  projectCategories: DbProjectCategory[];
  projectTaskCategories: DbProjectTaskCategory[];
  projectBudgetAllocations: DbProjectBudgetAllocation[];
  taskCategoryTemplates: DbTaskCategoryTemplate[];
  projects: DbProject[];
  maintenanceProjects: DbMaintenanceProject[];
  tasks: DbTask[];
  dailyTasks: DbDailyTask[];
  expenses: DbExpense[];
  visits: DbVisit[];
  meetings: DbMeeting[];
  workLogs: DbWorkLog[];
  reminders: DbReminderAlert[];
  settings: DbNotificationSettings;
  dismissedAlertIds: string[];
}

function getDefaultDbProjectCategories(): DbProjectCategory[] {
  const now = new Date().toISOString();
  return [
    { id: 'fulltime', name: 'Full-time', codePrefix: 'FT', color: '#2563eb', createdAt: now },
    { id: 'freelance', name: 'Freelance', codePrefix: 'FL', color: '#059669', createdAt: now },
    { id: 'maintenance', name: 'Maintenance', codePrefix: 'MNT', color: '#d97706', createdAt: now },
  ];
}

function getDefaultDbTaskCategoryTemplates(): DbTaskCategoryTemplate[] {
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

const DEFAULT_SETTINGS: DbNotificationSettings = {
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
  timezoneOffsetMinutes: 0,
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
};

function resolveDbPath(): string {
  const raw = process.env.SQLITE_DB_PATH?.trim();
  if (!raw) {
    return path.resolve(DEFAULT_DATA_DIR, 'freelancy.db');
  }
  const resolved = path.isAbsolute(raw) ? path.normalize(raw) : path.resolve(ROOT_DIR, raw);
  return resolved;
}

export const SQLITE_DB_PATH = resolveDbPath();

export interface DatabaseInitResult {
  dbPath: string;
  existedBefore: boolean;
  integrityOk: boolean;
  schemaVersion: number;
  appliedMigrations: string[];
  addedColumns: string[];
  tablesVerified: string[];
}

interface ColumnSpec {
  name: string;
  definition: string;
}

interface MigrationSpec {
  version: number;
  name: string;
  up: (database: Database.Database) => void;
}

const SAFE_SQL_IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

// Declarative column definitions for automatic schema drift upgrades on existing DBs.
// Note: SQLite ALTER TABLE ADD COLUMN requires either nullable columns or a constant DEFAULT.
const EXPECTED_TABLE_COLUMNS: Record<string, ColumnSpec[]> = {
  local_users: [
    { name: 'id', definition: 'TEXT' },
    { name: 'username', definition: 'TEXT NOT NULL DEFAULT ""' },
    { name: 'display_name', definition: 'TEXT NOT NULL DEFAULT ""' },
    { name: 'password_hash', definition: 'TEXT NOT NULL DEFAULT ""' },
    { name: 'role', definition: "TEXT NOT NULL DEFAULT 'member'" },
    { name: 'status', definition: "TEXT NOT NULL DEFAULT 'active'" },
    { name: 'allowed_sections_json', definition: "TEXT NOT NULL DEFAULT '[\"dashboard\"]'" },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'last_login_at', definition: 'TEXT' },
  ],
  local_sessions: [
    { name: 'token', definition: 'TEXT' },
    { name: 'user_id', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'username', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'is_env_admin', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'created_at', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'expires_at', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  project_categories: [
    { name: 'id', definition: 'TEXT' },
    { name: 'name', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'code_prefix', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'color', definition: "TEXT NOT NULL DEFAULT '#2563eb'" },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'sort_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  project_task_categories: [
    { name: 'id', definition: 'TEXT' },
    { name: 'project_id', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'name', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'color', definition: "TEXT NOT NULL DEFAULT '#2563eb'" },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'sort_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  project_budget_allocations: [
    { name: 'id', definition: 'TEXT' },
    { name: 'project_id', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'name', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'allocated_amount', definition: 'REAL NOT NULL DEFAULT 0' },
    { name: 'color', definition: "TEXT NOT NULL DEFAULT '#2563eb'" },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'sort_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  task_category_templates: [
    { name: 'id', definition: 'TEXT' },
    { name: 'name', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'description', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'categories_json', definition: "TEXT NOT NULL DEFAULT '[]'" },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'sort_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  projects: [
    { name: 'id', definition: 'TEXT' },
    { name: 'code', definition: "VARCHAR(50) NOT NULL DEFAULT ''" },
    { name: 'name', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'client_or_dept', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'track', definition: "TEXT NOT NULL DEFAULT 'freelance'" },
    { name: 'status', definition: "TEXT NOT NULL DEFAULT 'active'" },
    { name: 'budget_limit', definition: 'REAL NOT NULL DEFAULT 0' },
    { name: 'budget_transport', definition: 'REAL NOT NULL DEFAULT 0' },
    { name: 'budget_labour', definition: 'REAL NOT NULL DEFAULT 0' },
    { name: 'allocated_mandays', definition: 'REAL NOT NULL DEFAULT 0' },
    { name: 'mandays_as_budget_enabled', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'mandays_budget_allocation_id', definition: 'TEXT' },
    { name: 'mandays_unit_cost', definition: 'REAL NOT NULL DEFAULT 850000' },
    { name: 'description', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'start_date', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'target_end_date', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'accent_color', definition: "TEXT NOT NULL DEFAULT '#2563eb'" },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'sort_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  maintenance_projects: [
    { name: 'id', definition: 'TEXT' },
    { name: 'code', definition: "VARCHAR(50) NOT NULL DEFAULT ''" },
    { name: 'name', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'client_or_site', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'notes', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'sort_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  tasks: [
    { name: 'id', definition: 'TEXT' },
    { name: 'project_id', definition: 'TEXT' },
    { name: 'maintenance_project_id', definition: 'TEXT' },
    { name: 'task_category_id', definition: 'TEXT' },
    { name: 'title', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'notes', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'priority', definition: "TEXT NOT NULL DEFAULT 'medium'" },
    { name: 'status', definition: "TEXT NOT NULL DEFAULT 'todo'" },
    { name: 'plan_date', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'plan_dates', definition: "TEXT NOT NULL DEFAULT '[]'" },
    { name: 'deadline_date', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'google_event_id', definition: 'TEXT' },
    { name: 'google_synced_at', definition: 'TEXT' },
    { name: 'outlook_event_id', definition: 'TEXT' },
    { name: 'outlook_synced_at', definition: 'TEXT' },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'completed_at', definition: 'TEXT' },
    { name: 'sort_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  daily_tasks: [
    { name: 'id', definition: 'TEXT' },
    { name: 'date', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'title', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'notes', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'priority', definition: "TEXT NOT NULL DEFAULT 'medium'" },
    { name: 'done', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'project_id', definition: 'TEXT' },
    { name: 'maintenance_project_id', definition: 'TEXT' },
    { name: 'linked_task_id', definition: 'TEXT' },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'completed_at', definition: 'TEXT' },
    { name: 'sort_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  expenses: [
    { name: 'id', definition: 'TEXT' },
    { name: 'project_id', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'budget_allocation_id', definition: 'TEXT' },
    { name: 'title', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'category', definition: "TEXT NOT NULL DEFAULT 'other'" },
    { name: 'amount', definition: 'REAL NOT NULL DEFAULT 0' },
    { name: 'date', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'notes', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'linked_visit_id', definition: 'TEXT' },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'sort_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  visits: [
    { name: 'id', definition: 'TEXT' },
    { name: 'project_id', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'customer_name', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'location', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'visit_date', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'visit_time', definition: "TEXT NOT NULL DEFAULT '09:00'" },
    { name: 'purpose', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'status', definition: "TEXT NOT NULL DEFAULT 'scheduled'" },
    { name: 'vehicle_type', definition: "TEXT NOT NULL DEFAULT 'motorcycle'" },
    { name: 'gas_cost', definition: 'REAL NOT NULL DEFAULT 0' },
    { name: 'toll_cost', definition: 'REAL NOT NULL DEFAULT 0' },
    { name: 'linked_expense_id', definition: 'TEXT' },
    { name: 'google_event_id', definition: 'TEXT' },
    { name: 'google_synced_at', definition: 'TEXT' },
    { name: 'outlook_event_id', definition: 'TEXT' },
    { name: 'outlook_synced_at', definition: 'TEXT' },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'sort_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  meetings: [
    { name: 'id', definition: 'TEXT' },
    { name: 'project_id', definition: 'TEXT' },
    { name: 'maintenance_project_id', definition: 'TEXT' },
    { name: 'title', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'meeting_date', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'start_time', definition: "TEXT NOT NULL DEFAULT '09:00'" },
    { name: 'end_time', definition: 'TEXT' },
    { name: 'duration_minutes', definition: 'INTEGER NOT NULL DEFAULT 60' },
    { name: 'location', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'attendees', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'notes', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'status', definition: "TEXT NOT NULL DEFAULT 'scheduled'" },
    { name: 'google_event_id', definition: 'TEXT' },
    { name: 'google_synced_at', definition: 'TEXT' },
    { name: 'outlook_event_id', definition: 'TEXT' },
    { name: 'outlook_synced_at', definition: 'TEXT' },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'sort_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  work_logs: [
    { name: 'id', definition: 'TEXT' },
    { name: 'project_id', definition: 'TEXT' },
    { name: 'maintenance_project_id', definition: 'TEXT' },
    { name: 'linked_task_id', definition: 'TEXT' },
    { name: 'task_category_id', definition: 'TEXT' },
    { name: 'title', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'status', definition: "TEXT NOT NULL DEFAULT 'doing'" },
    { name: 'date', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'start_time', definition: 'TEXT' },
    { name: 'end_time', definition: 'TEXT' },
    { name: 'duration_minutes', definition: 'INTEGER NOT NULL DEFAULT 30' },
    { name: 'notes', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'sort_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  app_settings: [
    { name: 'key', definition: 'TEXT' },
    { name: 'value_json', definition: "TEXT NOT NULL DEFAULT '{}'" },
    { name: 'updated_at', definition: "TEXT NOT NULL DEFAULT ''" },
  ],
  api_tokens: [
    { name: 'id', definition: 'TEXT' },
    { name: 'name', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'token_prefix', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'token_hash', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'user_id', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'username', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'created_by_user_id', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'created_by_username', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'allow_http_localhost', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'allowed_origins_json', definition: "TEXT NOT NULL DEFAULT '[]'" },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'last_used_at', definition: 'TEXT' },
    { name: 'revoked_at', definition: 'TEXT' },
  ],
  calendar_feeds: [
    { name: 'id', definition: 'TEXT' },
    { name: 'name', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'token_prefix', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'token_hash', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'user_id', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'username', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'created_by_user_id', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'created_by_username', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'track_filter', definition: "TEXT NOT NULL DEFAULT 'all'" },
    { name: 'project_id', definition: "TEXT NOT NULL DEFAULT 'all'" },
    { name: 'include_planned', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'include_deadlines', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'include_visits', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'include_meetings', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'include_completed', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'allow_http_localhost', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'last_accessed_at', definition: 'TEXT' },
    { name: 'revoked_at', definition: 'TEXT' },
  ],
  reminder_alerts: [
    { name: 'id', definition: 'TEXT' },
    { name: 'title', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'message', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'remind_date', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'remind_time', definition: "TEXT NOT NULL DEFAULT '09:00'" },
    { name: 'timezone_offset_minutes', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'repeat', definition: "TEXT NOT NULL DEFAULT 'none'" },
    { name: 'enabled', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'task_id', definition: 'TEXT' },
    { name: 'project_id', definition: 'TEXT' },
    { name: 'last_sent_at', definition: 'TEXT' },
    { name: 'last_sent_key', definition: 'TEXT' },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'updated_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'sort_order', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  push_subscriptions: [
    { name: 'id', definition: 'TEXT' },
    { name: 'user_id', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'endpoint', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'p256dh', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'auth', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'user_agent', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'timezone_offset_minutes', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'created_at', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'last_used_at', definition: 'TEXT' },
  ],
  push_delivery_log: [
    { name: 'delivery_key', definition: 'TEXT' },
    { name: 'sent_at', definition: "TEXT NOT NULL DEFAULT ''" },
  ],
};

function createBaseSchemaTables(database: Database.Database): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS local_users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      status TEXT NOT NULL,
      allowed_sections_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS local_sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      is_env_admin INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS project_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code_prefix TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#2563eb',
      created_at TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      code VARCHAR(50) NOT NULL,
      name TEXT NOT NULL,
      client_or_dept TEXT NOT NULL,
      track TEXT NOT NULL,
      status TEXT NOT NULL,
      budget_limit REAL NOT NULL DEFAULT 0,
      budget_transport REAL NOT NULL DEFAULT 0,
      budget_labour REAL NOT NULL DEFAULT 0,
      allocated_mandays REAL NOT NULL DEFAULT 0,
      mandays_as_budget_enabled INTEGER NOT NULL DEFAULT 0,
      mandays_budget_allocation_id TEXT,
      mandays_unit_cost REAL NOT NULL DEFAULT 850000,
      description TEXT NOT NULL DEFAULT '',
      start_date TEXT NOT NULL,
      target_end_date TEXT NOT NULL,
      accent_color TEXT NOT NULL,
      created_at TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS maintenance_projects (
      id TEXT PRIMARY KEY,
      code VARCHAR(50) NOT NULL DEFAULT '',
      name TEXT NOT NULL DEFAULT '',
      client_or_site TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS project_task_categories (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      name TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#2563eb',
      created_at TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS project_budget_allocations (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      name TEXT NOT NULL DEFAULT '',
      allocated_amount REAL NOT NULL DEFAULT 0,
      color TEXT NOT NULL DEFAULT '#2563eb',
      created_at TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS task_category_templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      categories_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
      maintenance_project_id TEXT REFERENCES maintenance_projects(id) ON DELETE CASCADE,
      task_category_id TEXT REFERENCES project_task_categories(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL,
      status TEXT NOT NULL,
      plan_date TEXT NOT NULL DEFAULT '',
      plan_dates TEXT NOT NULL DEFAULT '[]',
      deadline_date TEXT NOT NULL DEFAULT '',
      google_event_id TEXT,
      google_synced_at TEXT,
      outlook_event_id TEXT,
      outlook_synced_at TEXT,
      created_at TEXT NOT NULL,
      completed_at TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS daily_tasks (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'medium',
      done INTEGER NOT NULL DEFAULT 0,
      project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
      maintenance_project_id TEXT REFERENCES maintenance_projects(id) ON DELETE SET NULL,
      linked_task_id TEXT,
      created_at TEXT NOT NULL DEFAULT '',
      completed_at TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      budget_allocation_id TEXT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      linked_visit_id TEXT,
      created_at TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS visits (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      customer_name TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      visit_date TEXT NOT NULL,
      visit_time TEXT NOT NULL,
      purpose TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      vehicle_type TEXT NOT NULL,
      gas_cost REAL NOT NULL DEFAULT 0,
      toll_cost REAL NOT NULL DEFAULT 0,
      linked_expense_id TEXT,
      google_event_id TEXT,
      google_synced_at TEXT,
      outlook_event_id TEXT,
      outlook_synced_at TEXT,
      created_at TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS meetings (
      id TEXT PRIMARY KEY,
      project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
      maintenance_project_id TEXT REFERENCES maintenance_projects(id) ON DELETE SET NULL,
      title TEXT NOT NULL DEFAULT '',
      meeting_date TEXT NOT NULL DEFAULT '',
      start_time TEXT NOT NULL DEFAULT '09:00',
      end_time TEXT,
      duration_minutes INTEGER NOT NULL DEFAULT 60,
      location TEXT NOT NULL DEFAULT '',
      attendees TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'scheduled',
      google_event_id TEXT,
      google_synced_at TEXT,
      outlook_event_id TEXT,
      outlook_synced_at TEXT,
      created_at TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS work_logs (
      id TEXT PRIMARY KEY,
      project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
      maintenance_project_id TEXT REFERENCES maintenance_projects(id) ON DELETE SET NULL,
      linked_task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
      task_category_id TEXT REFERENCES project_task_categories(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL,
      date TEXT NOT NULL,
      start_time TEXT,
      end_time TEXT,
      duration_minutes INTEGER NOT NULL DEFAULT 30,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS api_tokens (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      token_prefix TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      created_by_user_id TEXT NOT NULL,
      created_by_username TEXT NOT NULL,
      allow_http_localhost INTEGER NOT NULL DEFAULT 0,
      allowed_origins_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      last_used_at TEXT,
      revoked_at TEXT
    );

    CREATE TABLE IF NOT EXISTS calendar_feeds (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      token_prefix TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      created_by_user_id TEXT NOT NULL,
      created_by_username TEXT NOT NULL,
      track_filter TEXT NOT NULL DEFAULT 'all',
      project_id TEXT NOT NULL DEFAULT 'all',
      include_planned INTEGER NOT NULL DEFAULT 1,
      include_deadlines INTEGER NOT NULL DEFAULT 1,
      include_visits INTEGER NOT NULL DEFAULT 1,
      include_meetings INTEGER NOT NULL DEFAULT 1,
      include_completed INTEGER NOT NULL DEFAULT 1,
      allow_http_localhost INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      last_accessed_at TEXT,
      revoked_at TEXT
    );

    CREATE TABLE IF NOT EXISTS reminder_alerts (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      remind_date TEXT NOT NULL DEFAULT '',
      remind_time TEXT NOT NULL DEFAULT '09:00',
      timezone_offset_minutes INTEGER NOT NULL DEFAULT 0,
      repeat TEXT NOT NULL DEFAULT 'none',
      enabled INTEGER NOT NULL DEFAULT 1,
      task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
      project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
      last_sent_at TEXT,
      last_sent_key TEXT,
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT NOT NULL DEFAULT '',
      timezone_offset_minutes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      last_used_at TEXT
    );

    CREATE TABLE IF NOT EXISTS push_delivery_log (
      delivery_key TEXT PRIMARY KEY,
      sent_at TEXT NOT NULL
    );
  `);
}

// Append new numbered migrations here whenever introducing future tables or structural updates.
const MIGRATIONS: MigrationSpec[] = [
  {
    version: 1,
    name: '001_initial_core_tables',
    up: (database) => {
      createBaseSchemaTables(database);
    },
  },
  {
    version: 2,
    name: '002_performance_indexes',
    up: (database) => {
      database.exec(`
        CREATE INDEX IF NOT EXISTS idx_local_sessions_expires ON local_sessions (expires_at);
        CREATE INDEX IF NOT EXISTS idx_projects_status ON projects (status);
        CREATE INDEX IF NOT EXISTS idx_projects_track ON projects (track);
        CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks (project_id);
        CREATE INDEX IF NOT EXISTS idx_tasks_deadline ON tasks (deadline_date);
        CREATE INDEX IF NOT EXISTS idx_expenses_project ON expenses (project_id);
        CREATE INDEX IF NOT EXISTS idx_visits_project ON visits (project_id);
        CREATE INDEX IF NOT EXISTS idx_visits_date ON visits (visit_date);
        CREATE INDEX IF NOT EXISTS idx_work_logs_date ON work_logs (date);
      `);
    },
  },
  {
    version: 3,
    name: '003_maintenance_projects_and_log_times',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS maintenance_projects (
          id TEXT PRIMARY KEY,
          code TEXT NOT NULL DEFAULT '',
          name TEXT NOT NULL DEFAULT '',
          client_or_site TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_maintenance_projects_code ON maintenance_projects (code);
      `);

      const taskCols = database
        .prepare('PRAGMA table_info("tasks")')
        .all() as Array<{ name: string; notnull: number }>;
      const taskProjectCol = taskCols.find((c) => c.name === 'project_id');
      const hasTaskMaintenanceCol = taskCols.some((c) => c.name === 'maintenance_project_id');

      if ((taskProjectCol && taskProjectCol.notnull === 1) || !hasTaskMaintenanceCol) {
        database.exec(`
          DROP TABLE IF EXISTS tasks_new;
          CREATE TABLE tasks_new (
            id TEXT PRIMARY KEY,
            project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
            maintenance_project_id TEXT REFERENCES maintenance_projects(id) ON DELETE CASCADE,
            title TEXT NOT NULL,
            notes TEXT NOT NULL DEFAULT '',
            priority TEXT NOT NULL,
            status TEXT NOT NULL,
            plan_date TEXT NOT NULL,
            deadline_date TEXT NOT NULL,
            google_event_id TEXT,
            google_synced_at TEXT,
            outlook_event_id TEXT,
            outlook_synced_at TEXT,
            created_at TEXT NOT NULL,
            completed_at TEXT,
            sort_order INTEGER NOT NULL DEFAULT 0
          );
          INSERT INTO tasks_new (
            id, project_id, maintenance_project_id, title, notes, priority, status,
            plan_date, deadline_date, google_event_id, google_synced_at,
            outlook_event_id, outlook_synced_at, created_at, completed_at, sort_order
          )
          SELECT
            id,
            CASE WHEN project_id = '' THEN NULL ELSE project_id END,
            ${hasTaskMaintenanceCol ? 'maintenance_project_id' : 'NULL'},
            title, notes, priority, status,
            plan_date, deadline_date, google_event_id, google_synced_at,
            outlook_event_id, outlook_synced_at, created_at, completed_at, sort_order
          FROM tasks;
          DROP TABLE tasks;
          ALTER TABLE tasks_new RENAME TO tasks;
          CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks (project_id);
          CREATE INDEX IF NOT EXISTS idx_tasks_deadline ON tasks (deadline_date);
        `);
      }

      database.exec(`
        CREATE INDEX IF NOT EXISTS idx_tasks_maintenance_project ON tasks (maintenance_project_id);
      `);

      const workLogCols = database
        .prepare('PRAGMA table_info("work_logs")')
        .all() as Array<{ name: string }>;
      const workLogColNames = new Set(workLogCols.map((c) => c.name));
      if (!workLogColNames.has('maintenance_project_id')) {
        database.exec('ALTER TABLE "work_logs" ADD COLUMN "maintenance_project_id" TEXT');
      }
      if (!workLogColNames.has('start_time')) {
        database.exec('ALTER TABLE "work_logs" ADD COLUMN "start_time" TEXT');
      }
      if (!workLogColNames.has('end_time')) {
        database.exec('ALTER TABLE "work_logs" ADD COLUMN "end_time" TEXT');
      }
      database.exec(`
        CREATE INDEX IF NOT EXISTS idx_work_logs_maintenance_project ON work_logs (maintenance_project_id);
      `);
    },
  },
  {
    version: 4,
    name: '004_meetings_table',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS meetings (
          id TEXT PRIMARY KEY,
          project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
          maintenance_project_id TEXT REFERENCES maintenance_projects(id) ON DELETE SET NULL,
          title TEXT NOT NULL DEFAULT '',
          meeting_date TEXT NOT NULL DEFAULT '',
          start_time TEXT NOT NULL DEFAULT '09:00',
          end_time TEXT,
          duration_minutes INTEGER NOT NULL DEFAULT 60,
          location TEXT NOT NULL DEFAULT '',
          attendees TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'scheduled',
          google_event_id TEXT,
          google_synced_at TEXT,
          outlook_event_id TEXT,
          outlook_synced_at TEXT,
          created_at TEXT NOT NULL DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_meetings_date ON meetings (meeting_date);
        CREATE INDEX IF NOT EXISTS idx_meetings_project ON meetings (project_id);
        CREATE INDEX IF NOT EXISTS idx_meetings_maintenance_project ON meetings (maintenance_project_id);
      `);
    },
  },
  {
    version: 5,
    name: '005_task_plan_dates',
    up: (database) => {
      const taskCols = database
        .prepare('PRAGMA table_info("tasks")')
        .all() as Array<{ name: string }>;
      const colNames = new Set(taskCols.map((c) => c.name));
      if (!colNames.has('plan_dates')) {
        database.exec(
          `ALTER TABLE "tasks" ADD COLUMN "plan_dates" TEXT NOT NULL DEFAULT '[]'`
        );
      }

      const existingRows = database
        .prepare('SELECT id, plan_date, plan_dates FROM tasks')
        .all() as Array<{ id: string; plan_date: string; plan_dates: string }>;
      const updateStmt = database.prepare('UPDATE tasks SET plan_dates = ? WHERE id = ?');
      for (const row of existingRows) {
        const trimmedPlan = typeof row.plan_date === 'string' ? row.plan_date.trim() : '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(trimmedPlan)) {
          let parsed: unknown = [];
          try {
            parsed = JSON.parse(row.plan_dates || '[]');
          } catch {
            parsed = [];
          }
          if (!Array.isArray(parsed) || parsed.length === 0) {
            updateStmt.run(JSON.stringify([trimmedPlan]), row.id);
          }
        }
      }
    },
  },
  {
    version: 6,
    name: '006_api_tokens',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS api_tokens (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          token_prefix TEXT NOT NULL,
          token_hash TEXT NOT NULL UNIQUE,
          user_id TEXT NOT NULL,
          username TEXT NOT NULL,
          created_by_user_id TEXT NOT NULL,
          created_by_username TEXT NOT NULL,
          created_at TEXT NOT NULL,
          last_used_at TEXT,
          revoked_at TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_api_tokens_hash ON api_tokens (token_hash);
        CREATE INDEX IF NOT EXISTS idx_api_tokens_user_id ON api_tokens (user_id);
      `);
    },
  },
  {
    version: 7,
    name: '007_api_token_http_access',
    up: (database) => {
      const cols = database
        .prepare('PRAGMA table_info("api_tokens")')
        .all() as Array<{ name: string }>;
      const colNames = new Set(cols.map((c) => c.name));
      if (!colNames.has('allow_http_localhost')) {
        database.exec(
          'ALTER TABLE "api_tokens" ADD COLUMN "allow_http_localhost" INTEGER NOT NULL DEFAULT 0'
        );
      }
      if (!colNames.has('allowed_origins_json')) {
        database.exec(
          `ALTER TABLE "api_tokens" ADD COLUMN "allowed_origins_json" TEXT NOT NULL DEFAULT '[]'`
        );
      }
    },
  },
  {
    version: 8,
    name: '008_calendar_feeds',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS calendar_feeds (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          token_prefix TEXT NOT NULL,
          token_hash TEXT NOT NULL UNIQUE,
          user_id TEXT NOT NULL,
          username TEXT NOT NULL,
          created_by_user_id TEXT NOT NULL,
          created_by_username TEXT NOT NULL,
          track_filter TEXT NOT NULL DEFAULT 'all',
          project_id TEXT NOT NULL DEFAULT 'all',
          include_planned INTEGER NOT NULL DEFAULT 1,
          include_deadlines INTEGER NOT NULL DEFAULT 1,
          include_visits INTEGER NOT NULL DEFAULT 1,
          include_meetings INTEGER NOT NULL DEFAULT 1,
          include_completed INTEGER NOT NULL DEFAULT 1,
          allow_http_localhost INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          last_accessed_at TEXT,
          revoked_at TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_calendar_feeds_hash ON calendar_feeds (token_hash);
        CREATE INDEX IF NOT EXISTS idx_calendar_feeds_user_id ON calendar_feeds (user_id);
      `);
    },
  },
  {
    version: 9,
    name: '009_project_mandays_and_daily_tasks',
    up: (database) => {
      const projCols = database
        .prepare('PRAGMA table_info("projects")')
        .all() as Array<{ name: string }>;
      const projColNames = new Set(projCols.map((c) => c.name));
      if (!projColNames.has('allocated_mandays')) {
        database.exec(
          'ALTER TABLE "projects" ADD COLUMN "allocated_mandays" REAL NOT NULL DEFAULT 0'
        );
      }

      database.exec(`
        CREATE TABLE IF NOT EXISTS daily_tasks (
          id TEXT PRIMARY KEY,
          date TEXT NOT NULL DEFAULT '',
          title TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          priority TEXT NOT NULL DEFAULT 'medium',
          done INTEGER NOT NULL DEFAULT 0,
          project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
          maintenance_project_id TEXT REFERENCES maintenance_projects(id) ON DELETE SET NULL,
          linked_task_id TEXT,
          created_at TEXT NOT NULL DEFAULT '',
          completed_at TEXT,
          sort_order INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_daily_tasks_date ON daily_tasks (date);
      `);

      const existingUsers = database
        .prepare('SELECT id, role, allowed_sections_json FROM local_users')
        .all() as Array<{ id: string; role: string; allowed_sections_json: string }>;
      const updateUserSections = database.prepare(
        'UPDATE local_users SET allowed_sections_json = ? WHERE id = ?'
      );
      for (const user of existingUsers) {
        try {
          const parsed = JSON.parse(user.allowed_sections_json);
          if (Array.isArray(parsed)) {
            if (
              (parsed.includes('tasks') || parsed.includes('logs')) &&
              !parsed.includes('daily_tasks')
            ) {
              const next = [...parsed, 'daily_tasks'];
              updateUserSections.run(JSON.stringify(next), user.id);
            }
          }
        } catch {
          // Ignore malformed user section JSON
        }
      }
    },
  },
  {
    version: 10,
    name: '010_project_categories_budget_allocations_code50',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS project_categories (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          code_prefix TEXT NOT NULL DEFAULT '',
          color TEXT NOT NULL DEFAULT '#2563eb',
          created_at TEXT NOT NULL DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 0
        );
      `);

      const catCount = database
        .prepare('SELECT COUNT(*) as cnt FROM project_categories')
        .get() as { cnt: number };
      if (catCount.cnt === 0) {
        const insertCat = database.prepare(`
          INSERT OR IGNORE INTO project_categories (id, name, code_prefix, color, created_at, sort_order)
          VALUES (?, ?, ?, ?, ?, ?)
        `);
        const defaults = getDefaultDbProjectCategories();
        defaults.forEach((cat, idx) => {
          insertCat.run(cat.id, cat.name, cat.codePrefix, cat.color, cat.createdAt, idx);
        });
      }

      const projCols = database
        .prepare('PRAGMA table_info("projects")')
        .all() as Array<{ name: string }>;
      const projColNames = new Set(projCols.map((c) => c.name));
      if (!projColNames.has('budget_transport')) {
        database.exec(
          'ALTER TABLE "projects" ADD COLUMN "budget_transport" REAL NOT NULL DEFAULT 0'
        );
      }
      if (!projColNames.has('budget_labour')) {
        database.exec(
          'ALTER TABLE "projects" ADD COLUMN "budget_labour" REAL NOT NULL DEFAULT 0'
        );
      }
    },
  },
  {
    version: 11,
    name: '011_project_task_categories_and_templates',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS project_task_categories (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          name TEXT NOT NULL DEFAULT '',
          color TEXT NOT NULL DEFAULT '#2563eb',
          created_at TEXT NOT NULL DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_project_task_categories_project ON project_task_categories (project_id);

        CREATE TABLE IF NOT EXISTS task_category_templates (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL DEFAULT '',
          description TEXT NOT NULL DEFAULT '',
          categories_json TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 0
        );
      `);

      const tplCount = database
        .prepare('SELECT COUNT(*) as cnt FROM task_category_templates')
        .get() as { cnt: number };
      if (tplCount.cnt === 0) {
        const insertTpl = database.prepare(`
          INSERT OR IGNORE INTO task_category_templates (id, name, description, categories_json, created_at, sort_order)
          VALUES (?, ?, ?, ?, ?, ?)
        `);
        const defaults = getDefaultDbTaskCategoryTemplates();
        defaults.forEach((tpl, idx) => {
          insertTpl.run(
            tpl.id,
            tpl.name,
            tpl.description,
            JSON.stringify(tpl.categories),
            tpl.createdAt,
            idx
          );
        });
      }

      const taskCols = database
        .prepare('PRAGMA table_info("tasks")')
        .all() as Array<{ name: string }>;
      const taskColNames = new Set(taskCols.map((c) => c.name));
      if (!taskColNames.has('task_category_id')) {
        database.exec(
          'ALTER TABLE "tasks" ADD COLUMN "task_category_id" TEXT REFERENCES project_task_categories(id) ON DELETE SET NULL'
        );
      }
      database.exec(`
        CREATE INDEX IF NOT EXISTS idx_tasks_task_category ON tasks (task_category_id);
      `);
    },
  },
  {
    version: 12,
    name: '012_project_budget_allocations',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS project_budget_allocations (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          name TEXT NOT NULL DEFAULT '',
          allocated_amount REAL NOT NULL DEFAULT 0,
          color TEXT NOT NULL DEFAULT '#2563eb',
          created_at TEXT NOT NULL DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_project_budget_allocations_project ON project_budget_allocations (project_id);
      `);

      const expenseCols = database
        .prepare('PRAGMA table_info("expenses")')
        .all() as Array<{ name: string }>;
      const expenseColNames = new Set(expenseCols.map((c) => c.name));
      if (!expenseColNames.has('budget_allocation_id')) {
        database.exec(
          'ALTER TABLE "expenses" ADD COLUMN "budget_allocation_id" TEXT'
        );
      }
      database.exec(`
        CREATE INDEX IF NOT EXISTS idx_expenses_budget_allocation ON expenses (budget_allocation_id);
      `);
    },
  },
  {
    version: 13,
    name: '013_work_log_task_and_category',
    up: (database) => {
      const workLogCols = database
        .prepare('PRAGMA table_info("work_logs")')
        .all() as Array<{ name: string }>;
      const workLogColNames = new Set(workLogCols.map((c) => c.name));
      if (!workLogColNames.has('linked_task_id')) {
        database.exec(
          'ALTER TABLE "work_logs" ADD COLUMN "linked_task_id" TEXT REFERENCES tasks(id) ON DELETE SET NULL'
        );
      }
      if (!workLogColNames.has('task_category_id')) {
        database.exec(
          'ALTER TABLE "work_logs" ADD COLUMN "task_category_id" TEXT REFERENCES project_task_categories(id) ON DELETE SET NULL'
        );
      }
      database.exec(`
        CREATE INDEX IF NOT EXISTS idx_work_logs_linked_task ON work_logs (linked_task_id);
        CREATE INDEX IF NOT EXISTS idx_work_logs_task_category ON work_logs (task_category_id);
      `);
    },
  },
  {
    version: 14,
    name: '014_reminder_alerts_and_web_push',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS reminder_alerts (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL DEFAULT '',
          message TEXT NOT NULL DEFAULT '',
          remind_date TEXT NOT NULL DEFAULT '',
          remind_time TEXT NOT NULL DEFAULT '09:00',
          timezone_offset_minutes INTEGER NOT NULL DEFAULT 0,
          repeat TEXT NOT NULL DEFAULT 'none',
          enabled INTEGER NOT NULL DEFAULT 1,
          task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
          project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
          last_sent_at TEXT,
          last_sent_key TEXT,
          created_at TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_reminder_alerts_enabled ON reminder_alerts (enabled, remind_date, remind_time);

        CREATE TABLE IF NOT EXISTS push_subscriptions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          endpoint TEXT NOT NULL UNIQUE,
          p256dh TEXT NOT NULL,
          auth TEXT NOT NULL,
          user_agent TEXT NOT NULL DEFAULT '',
          timezone_offset_minutes INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          last_used_at TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions (user_id);

        CREATE TABLE IF NOT EXISTS push_delivery_log (
          delivery_key TEXT PRIMARY KEY,
          sent_at TEXT NOT NULL
        );
      `);
    },
  },
];

function syncExpectedColumns(database: Database.Database): string[] {
  const added: string[] = [];
  const tx = database.transaction(() => {
    for (const [tableName, expectedCols] of Object.entries(EXPECTED_TABLE_COLUMNS)) {
      if (!SAFE_SQL_IDENTIFIER.test(tableName)) {
        throw new Error(`Invalid table identifier: ${tableName}`);
      }
      const existingRows = database
        .prepare(`PRAGMA table_info("${tableName}")`)
        .all() as Array<{ name: string }>;
      const existingNames = new Set(existingRows.map((r) => r.name));

      for (const col of expectedCols) {
        if (!SAFE_SQL_IDENTIFIER.test(col.name)) {
          throw new Error(`Invalid column identifier: ${col.name}`);
        }
        if (!existingNames.has(col.name)) {
          database.exec(
            `ALTER TABLE "${tableName}" ADD COLUMN "${col.name}" ${col.definition}`
          );
          added.push(`${tableName}.${col.name}`);
        }
      }
    }
  });
  tx();
  return added;
}

function runSchemaMigrations(database: Database.Database): {
  schemaVersion: number;
  appliedMigrations: string[];
} {
  createBaseSchemaTables(database);

  const appliedRows = database
    .prepare('SELECT version FROM schema_migrations')
    .all() as Array<{ version: number }>;
  const appliedSet = new Set(appliedRows.map((r) => r.version));

  const insertMigration = database.prepare(
    'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)'
  );
  const appliedNow: string[] = [];

  const applyTx = database.transaction(() => {
    for (const migration of MIGRATIONS) {
      if (appliedSet.has(migration.version)) continue;
      migration.up(database);
      insertMigration.run(migration.version, migration.name, new Date().toISOString());
      appliedNow.push(migration.name);
    }
  });

  const needsFkDisabled = !appliedSet.has(3);
  if (needsFkDisabled) {
    database.pragma('foreign_keys = OFF');
  }
  try {
    applyTx();
  } finally {
    if (needsFkDisabled) {
      database.pragma('foreign_keys = ON');
    }
  }

  const latestRow = database
    .prepare('SELECT COALESCE(MAX(version), 0) as ver FROM schema_migrations')
    .get() as { ver: number };

  return {
    schemaVersion: latestRow.ver,
    appliedMigrations: appliedNow,
  };
}

function openAndVerifyDatabase(): {
  db: Database.Database;
  initResult: DatabaseInitResult;
} {
  const dir = path.dirname(SQLITE_DB_PATH);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });

  const existedBefore = fs.existsSync(SQLITE_DB_PATH);
  const database = new Database(SQLITE_DB_PATH);
  database.pragma('journal_mode = WAL');
  database.pragma('foreign_keys = ON');
  database.pragma('busy_timeout = 5000');

  try {
    if (fs.existsSync(SQLITE_DB_PATH)) {
      fs.chmodSync(SQLITE_DB_PATH, 0o600);
    }
  } catch {
    // Ignore chmod failures on filesystems that don't support POSIX modes
  }

  let integrityOk = true;
  if (existedBefore) {
    const checkRow = database.pragma('quick_check', { simple: true });
    integrityOk = checkRow === 'ok';
    if (!integrityOk) {
      throw new Error(`SQLite integrity check failed for ${SQLITE_DB_PATH}: ${String(checkRow)}`);
    }
  }

  const { schemaVersion, appliedMigrations } = runSchemaMigrations(database);
  const addedColumns = syncExpectedColumns(database);

  const tableRows = database
    .prepare(
      `SELECT name FROM sqlite_master
       WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
       ORDER BY name ASC`
    )
    .all() as Array<{ name: string }>;

  return {
    db: database,
    initResult: {
      dbPath: SQLITE_DB_PATH,
      existedBefore,
      integrityOk,
      schemaVersion,
      appliedMigrations,
      addedColumns,
      tablesVerified: tableRows.map((t) => t.name),
    },
  };
}

const opened = openAndVerifyDatabase();
const db = opened.db;
const initialBootResult = opened.initResult;

function migrateLegacyJsonAuthFiles(): void {
  const usersFile = path.resolve(DEFAULT_DATA_DIR, 'users.json');
  const sessionsFile = path.resolve(DEFAULT_DATA_DIR, 'sessions.json');

  const userCountRow = db
    .prepare('SELECT COUNT(*) as cnt FROM local_users')
    .get() as { cnt: number };

  if (
    userCountRow.cnt === 0 &&
    usersFile.startsWith(DEFAULT_DATA_DIR + path.sep) &&
    fs.existsSync(usersFile)
  ) {
    try {
      const raw = fs.readFileSync(usersFile, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const insertUserStmt = db.prepare(`
          INSERT OR IGNORE INTO local_users
          (id, username, display_name, password_hash, role, status, allowed_sections_json, created_at, last_login_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const tx = db.transaction((items: unknown[]) => {
          for (const item of items) {
            if (!item || typeof item !== 'object') continue;
            const u = item as Partial<StoredLocalUser>;
            if (!u.id || !u.username || !u.passwordHash) continue;
            insertUserStmt.run(
              u.id,
              u.username,
              u.displayName || u.username,
              u.passwordHash,
              u.role || 'member',
              u.status || 'active',
              JSON.stringify(Array.isArray(u.allowedSections) ? u.allowedSections : ['dashboard']),
              u.createdAt || new Date().toISOString(),
              u.lastLoginAt ?? null
            );
          }
        });
        tx(parsed);
      }
    } catch {
      // Ignore malformed legacy users file
    }
  }

  const sessCountRow = db
    .prepare('SELECT COUNT(*) as cnt FROM local_sessions')
    .get() as { cnt: number };

  if (
    sessCountRow.cnt === 0 &&
    sessionsFile.startsWith(DEFAULT_DATA_DIR + path.sep) &&
    fs.existsSync(sessionsFile)
  ) {
    try {
      const raw = fs.readFileSync(sessionsFile, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const now = Date.now();
        const insertSessStmt = db.prepare(`
          INSERT OR IGNORE INTO local_sessions
          (token, user_id, username, is_env_admin, created_at, expires_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `);
        const tx = db.transaction((entries: [string, unknown][]) => {
          for (const [token, val] of entries) {
            if (typeof token !== 'string' || token.length < 32 || !val || typeof val !== 'object') {
              continue;
            }
            const s = val as Partial<LocalAuthSession>;
            if (
              typeof s.userId === 'string' &&
              typeof s.username === 'string' &&
              typeof s.isEnvAdmin === 'boolean' &&
              typeof s.createdAt === 'number' &&
              typeof s.expiresAt === 'number' &&
              s.expiresAt > now
            ) {
              insertSessStmt.run(
                token,
                s.userId,
                s.username,
                s.isEnvAdmin ? 1 : 0,
                s.createdAt,
                s.expiresAt
              );
            }
          }
        });
        tx(Object.entries(parsed));
      }
    } catch {
      // Ignore malformed legacy sessions file
    }
  }
}

migrateLegacyJsonAuthFiles();

// ---- Local Users Queries ----

interface UserRow {
  id: string;
  username: string;
  display_name: string;
  password_hash: string;
  role: string;
  status: string;
  allowed_sections_json: string;
  created_at: string;
  last_login_at: string | null;
}

function mapUserRow(row: UserRow): StoredLocalUser {
  let sections: WorkspaceSection[] = ['dashboard'];
  try {
    const parsed = JSON.parse(row.allowed_sections_json);
    if (Array.isArray(parsed)) {
      sections = parsed as WorkspaceSection[];
    }
  } catch {
    sections = ['dashboard'];
  }
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    passwordHash: row.password_hash,
    role: row.role as LocalUserRole,
    status: row.status as LocalUserStatus,
    allowedSections: sections,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at ?? undefined,
  };
}

export function getAllLocalUsers(): StoredLocalUser[] {
  const rows = db
    .prepare(
      `SELECT id, username, display_name, password_hash, role, status, allowed_sections_json, created_at, last_login_at
       FROM local_users
       ORDER BY created_at DESC`
    )
    .all() as UserRow[];
  return rows.map(mapUserRow);
}

export function getLocalUserCount(): number {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM local_users').get() as { cnt: number };
  return row.cnt;
}

export function getLocalUserById(id: string): StoredLocalUser | null {
  const row = db
    .prepare(
      `SELECT id, username, display_name, password_hash, role, status, allowed_sections_json, created_at, last_login_at
       FROM local_users WHERE id = ?`
    )
    .get(id) as UserRow | undefined;
  return row ? mapUserRow(row) : null;
}

export function getLocalUserByUsername(username: string): StoredLocalUser | null {
  const row = db
    .prepare(
      `SELECT id, username, display_name, password_hash, role, status, allowed_sections_json, created_at, last_login_at
       FROM local_users WHERE username = ?`
    )
    .get(username) as UserRow | undefined;
  return row ? mapUserRow(row) : null;
}

export function insertLocalUser(user: StoredLocalUser): void {
  db.prepare(
    `INSERT INTO local_users
     (id, username, display_name, password_hash, role, status, allowed_sections_json, created_at, last_login_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    user.id,
    user.username,
    user.displayName,
    user.passwordHash,
    user.role,
    user.status,
    JSON.stringify(user.allowedSections),
    user.createdAt,
    user.lastLoginAt ?? null
  );
}

export function updateLocalUserRecord(user: StoredLocalUser): void {
  db.prepare(
    `UPDATE local_users
     SET display_name = ?, password_hash = ?, role = ?, status = ?, allowed_sections_json = ?, last_login_at = ?
     WHERE id = ?`
  ).run(
    user.displayName,
    user.passwordHash,
    user.role,
    user.status,
    JSON.stringify(user.allowedSections),
    user.lastLoginAt ?? null,
    user.id
  );
}

export function deleteLocalUserRecord(userId: string): void {
  db.prepare('DELETE FROM local_users WHERE id = ?').run(userId);
}

// ---- Local Sessions Queries ----

interface SessionRow {
  token: string;
  user_id: string;
  username: string;
  is_env_admin: number;
  created_at: number;
  expires_at: number;
}

export function getLocalSession(token: string): LocalAuthSession | null {
  const row = db
    .prepare(
      `SELECT token, user_id, username, is_env_admin, created_at, expires_at
       FROM local_sessions WHERE token = ?`
    )
    .get(token) as SessionRow | undefined;
  if (!row) return null;
  return {
    userId: row.user_id,
    username: row.username,
    isEnvAdmin: row.is_env_admin === 1,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

export function upsertLocalSession(token: string, session: LocalAuthSession): void {
  db.prepare(
    `INSERT INTO local_sessions (token, user_id, username, is_env_admin, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(token) DO UPDATE SET
       user_id = excluded.user_id,
       username = excluded.username,
       is_env_admin = excluded.is_env_admin,
       created_at = excluded.created_at,
       expires_at = excluded.expires_at`
  ).run(
    token,
    session.userId,
    session.username,
    session.isEnvAdmin ? 1 : 0,
    session.createdAt,
    session.expiresAt
  );
}

export function deleteLocalSession(token: string): void {
  db.prepare('DELETE FROM local_sessions WHERE token = ?').run(token);
}

export function deleteLocalSessionsForUser(userId: string): void {
  db.prepare('DELETE FROM local_sessions WHERE user_id = ?').run(userId);
}

export function pruneExpiredLocalSessions(now = Date.now()): void {
  db.prepare('DELETE FROM local_sessions WHERE expires_at < ?').run(now);
}

// ---- API Tokens Queries ----

interface ApiTokenRow {
  id: string;
  name: string;
  token_prefix: string;
  token_hash: string;
  user_id: string;
  username: string;
  created_by_user_id: string;
  created_by_username: string;
  allow_http_localhost: number;
  allowed_origins_json: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

function parseAllowedOriginsJson(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw || '[]');
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
  } catch {
    // ignore malformed json
  }
  return [];
}

function mapApiTokenRow(row: ApiTokenRow): StoredApiToken {
  return {
    id: row.id,
    name: row.name,
    tokenPrefix: row.token_prefix,
    tokenHash: row.token_hash,
    userId: row.user_id,
    username: row.username,
    createdByUserId: row.created_by_user_id,
    createdByUsername: row.created_by_username,
    allowHttpLocalhost: row.allow_http_localhost === 1,
    allowedOrigins: parseAllowedOriginsJson(row.allowed_origins_json),
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at ?? undefined,
    revokedAt: row.revoked_at ?? undefined,
  };
}

export function toPublicApiToken(token: StoredApiToken): PublicApiToken {
  return {
    id: token.id,
    name: token.name,
    tokenPrefix: token.tokenPrefix,
    userId: token.userId,
    username: token.username,
    createdByUserId: token.createdByUserId,
    createdByUsername: token.createdByUsername,
    allowHttpLocalhost: token.allowHttpLocalhost,
    allowedOrigins: token.allowedOrigins,
    createdAt: token.createdAt,
    lastUsedAt: token.lastUsedAt,
    revokedAt: token.revokedAt,
    status: token.revokedAt ? 'revoked' : 'active',
  };
}

const API_TOKEN_SELECT_COLS = `
  id, name, token_prefix, token_hash, user_id, username,
  created_by_user_id, created_by_username,
  allow_http_localhost, allowed_origins_json,
  created_at, last_used_at, revoked_at
`;

export function listApiTokens(): PublicApiToken[] {
  const rows = db
    .prepare(
      `SELECT ${API_TOKEN_SELECT_COLS}
       FROM api_tokens
       ORDER BY created_at DESC`
    )
    .all() as ApiTokenRow[];
  return rows.map((row) => toPublicApiToken(mapApiTokenRow(row)));
}

export function listActiveApiTokenPolicies(): ApiTokenAccessPolicy[] {
  const rows = db
    .prepare(
      `SELECT allow_http_localhost, allowed_origins_json
       FROM api_tokens
       WHERE revoked_at IS NULL`
    )
    .all() as Array<{ allow_http_localhost: number; allowed_origins_json: string }>;
  return rows.map((row) => ({
    allowHttpLocalhost: row.allow_http_localhost === 1,
    allowedOrigins: parseAllowedOriginsJson(row.allowed_origins_json),
  }));
}

export function getApiTokenById(id: string): StoredApiToken | null {
  const row = db
    .prepare(
      `SELECT ${API_TOKEN_SELECT_COLS}
       FROM api_tokens
       WHERE id = ?`
    )
    .get(id) as ApiTokenRow | undefined;
  return row ? mapApiTokenRow(row) : null;
}

export function findActiveApiTokenByHash(tokenHash: string): StoredApiToken | null {
  const row = db
    .prepare(
      `SELECT ${API_TOKEN_SELECT_COLS}
       FROM api_tokens
       WHERE token_hash = ? AND revoked_at IS NULL`
    )
    .get(tokenHash) as ApiTokenRow | undefined;
  return row ? mapApiTokenRow(row) : null;
}

export function insertApiToken(token: StoredApiToken): void {
  db.prepare(
    `INSERT INTO api_tokens
     (id, name, token_prefix, token_hash, user_id, username, created_by_user_id, created_by_username,
      allow_http_localhost, allowed_origins_json, created_at, last_used_at, revoked_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    token.id,
    token.name,
    token.tokenPrefix,
    token.tokenHash,
    token.userId,
    token.username,
    token.createdByUserId,
    token.createdByUsername,
    token.allowHttpLocalhost ? 1 : 0,
    JSON.stringify(token.allowedOrigins),
    token.createdAt,
    token.lastUsedAt ?? null,
    token.revokedAt ?? null
  );
}

export function updateApiTokenPolicyRecord(
  id: string,
  allowHttpLocalhost: boolean,
  allowedOrigins: string[]
): boolean {
  const info = db
    .prepare(
      `UPDATE api_tokens
       SET allow_http_localhost = ?, allowed_origins_json = ?
       WHERE id = ?`
    )
    .run(allowHttpLocalhost ? 1 : 0, JSON.stringify(allowedOrigins), id);
  return info.changes > 0;
}

export function touchApiTokenLastUsed(id: string, lastUsedAt: string): void {
  db.prepare('UPDATE api_tokens SET last_used_at = ? WHERE id = ?').run(lastUsedAt, id);
}

export function revokeApiTokenRecord(id: string, revokedAt: string): boolean {
  const info = db
    .prepare('UPDATE api_tokens SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?')
    .run(revokedAt, id);
  return info.changes > 0;
}

export function deleteApiTokenRecord(id: string): boolean {
  const info = db.prepare('DELETE FROM api_tokens WHERE id = ?').run(id);
  return info.changes > 0;
}

export function deleteApiTokensForUser(userId: string): void {
  db.prepare('DELETE FROM api_tokens WHERE user_id = ?').run(userId);
}

// ---- Calendar Subscription Feeds Queries ----

interface CalendarFeedRow {
  id: string;
  name: string;
  token_prefix: string;
  token_hash: string;
  user_id: string;
  username: string;
  created_by_user_id: string;
  created_by_username: string;
  track_filter: string;
  project_id: string;
  include_planned: number;
  include_deadlines: number;
  include_visits: number;
  include_meetings: number;
  include_completed: number;
  allow_http_localhost: number;
  created_at: string;
  last_accessed_at: string | null;
  revoked_at: string | null;
}

function sanitizeCalendarTrackFilter(raw: string): CalendarFeedTrackFilter {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!normalized || normalized === 'all') return 'all';
  if (normalized === 'fulltime_maintenance' || normalized === 'maintenance') {
    return normalized;
  }
  if (/^[a-z0-9][a-z0-9_-]{0,63}$/.test(normalized)) {
    return normalized;
  }
  return 'all';
}

function mapCalendarFeedRow(row: CalendarFeedRow): StoredCalendarFeed {
  return {
    id: row.id,
    name: row.name,
    tokenPrefix: row.token_prefix,
    tokenHash: row.token_hash,
    userId: row.user_id,
    username: row.username,
    createdByUserId: row.created_by_user_id,
    createdByUsername: row.created_by_username,
    trackFilter: sanitizeCalendarTrackFilter(row.track_filter),
    projectId: row.project_id || 'all',
    includePlanned: row.include_planned === 1,
    includeDeadlines: row.include_deadlines === 1,
    includeVisits: row.include_visits === 1,
    includeMeetings: row.include_meetings === 1,
    includeCompleted: row.include_completed === 1,
    allowHttpLocalhost: row.allow_http_localhost === 1,
    createdAt: row.created_at,
    lastAccessedAt: row.last_accessed_at ?? undefined,
    revokedAt: row.revoked_at ?? undefined,
  };
}

export function toPublicCalendarFeed(feed: StoredCalendarFeed): PublicCalendarFeed {
  return {
    id: feed.id,
    name: feed.name,
    tokenPrefix: feed.tokenPrefix,
    userId: feed.userId,
    username: feed.username,
    createdByUserId: feed.createdByUserId,
    createdByUsername: feed.createdByUsername,
    trackFilter: feed.trackFilter,
    projectId: feed.projectId,
    includePlanned: feed.includePlanned,
    includeDeadlines: feed.includeDeadlines,
    includeVisits: feed.includeVisits,
    includeMeetings: feed.includeMeetings,
    includeCompleted: feed.includeCompleted,
    allowHttpLocalhost: feed.allowHttpLocalhost,
    createdAt: feed.createdAt,
    lastAccessedAt: feed.lastAccessedAt,
    revokedAt: feed.revokedAt,
    status: feed.revokedAt ? 'revoked' : 'active',
  };
}

const CALENDAR_FEED_SELECT_COLS = `
  id, name, token_prefix, token_hash, user_id, username,
  created_by_user_id, created_by_username,
  track_filter, project_id,
  include_planned, include_deadlines, include_visits, include_meetings, include_completed,
  allow_http_localhost, created_at, last_accessed_at, revoked_at
`;

export function listCalendarFeeds(forUserId?: string): PublicCalendarFeed[] {
  const rows = forUserId
    ? (db
        .prepare(
          `SELECT ${CALENDAR_FEED_SELECT_COLS}
           FROM calendar_feeds
           WHERE user_id = ? OR created_by_user_id = ?
           ORDER BY created_at DESC`
        )
        .all(forUserId, forUserId) as CalendarFeedRow[])
    : (db
        .prepare(
          `SELECT ${CALENDAR_FEED_SELECT_COLS}
           FROM calendar_feeds
           ORDER BY created_at DESC`
        )
        .all() as CalendarFeedRow[]);
  return rows.map((row) => toPublicCalendarFeed(mapCalendarFeedRow(row)));
}

export function listActiveCalendarFeedHttpFlags(): boolean[] {
  const rows = db
    .prepare(
      `SELECT allow_http_localhost
       FROM calendar_feeds
       WHERE revoked_at IS NULL`
    )
    .all() as Array<{ allow_http_localhost: number }>;
  return rows.map((row) => row.allow_http_localhost === 1);
}

export function getCalendarFeedById(id: string): StoredCalendarFeed | null {
  const row = db
    .prepare(
      `SELECT ${CALENDAR_FEED_SELECT_COLS}
       FROM calendar_feeds
       WHERE id = ?`
    )
    .get(id) as CalendarFeedRow | undefined;
  return row ? mapCalendarFeedRow(row) : null;
}

export function findActiveCalendarFeedByHash(tokenHash: string): StoredCalendarFeed | null {
  const row = db
    .prepare(
      `SELECT ${CALENDAR_FEED_SELECT_COLS}
       FROM calendar_feeds
       WHERE token_hash = ? AND revoked_at IS NULL`
    )
    .get(tokenHash) as CalendarFeedRow | undefined;
  return row ? mapCalendarFeedRow(row) : null;
}

export function insertCalendarFeed(feed: StoredCalendarFeed): void {
  db.prepare(
    `INSERT INTO calendar_feeds
     (id, name, token_prefix, token_hash, user_id, username, created_by_user_id, created_by_username,
      track_filter, project_id, include_planned, include_deadlines, include_visits, include_meetings,
      include_completed, allow_http_localhost, created_at, last_accessed_at, revoked_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    feed.id,
    feed.name,
    feed.tokenPrefix,
    feed.tokenHash,
    feed.userId,
    feed.username,
    feed.createdByUserId,
    feed.createdByUsername,
    feed.trackFilter,
    feed.projectId,
    feed.includePlanned ? 1 : 0,
    feed.includeDeadlines ? 1 : 0,
    feed.includeVisits ? 1 : 0,
    feed.includeMeetings ? 1 : 0,
    feed.includeCompleted ? 1 : 0,
    feed.allowHttpLocalhost ? 1 : 0,
    feed.createdAt,
    feed.lastAccessedAt ?? null,
    feed.revokedAt ?? null
  );
}

export function updateCalendarFeedRecord(
  id: string,
  updates: {
    name: string;
    trackFilter: CalendarFeedTrackFilter;
    projectId: string;
    includePlanned: boolean;
    includeDeadlines: boolean;
    includeVisits: boolean;
    includeMeetings: boolean;
    includeCompleted: boolean;
    allowHttpLocalhost: boolean;
  }
): boolean {
  const info = db
    .prepare(
      `UPDATE calendar_feeds
       SET name = ?, track_filter = ?, project_id = ?,
           include_planned = ?, include_deadlines = ?, include_visits = ?,
           include_meetings = ?, include_completed = ?, allow_http_localhost = ?
       WHERE id = ?`
    )
    .run(
      updates.name,
      updates.trackFilter,
      updates.projectId,
      updates.includePlanned ? 1 : 0,
      updates.includeDeadlines ? 1 : 0,
      updates.includeVisits ? 1 : 0,
      updates.includeMeetings ? 1 : 0,
      updates.includeCompleted ? 1 : 0,
      updates.allowHttpLocalhost ? 1 : 0,
      id
    );
  return info.changes > 0;
}

export function rotateCalendarFeedToken(
  id: string,
  tokenPrefix: string,
  tokenHash: string
): boolean {
  const info = db
    .prepare(
      `UPDATE calendar_feeds
       SET token_prefix = ?, token_hash = ?, revoked_at = NULL
       WHERE id = ?`
    )
    .run(tokenPrefix, tokenHash, id);
  return info.changes > 0;
}

export function touchCalendarFeedLastAccessed(id: string, lastAccessedAt: string): void {
  db.prepare('UPDATE calendar_feeds SET last_accessed_at = ? WHERE id = ?').run(
    lastAccessedAt,
    id
  );
}

export function revokeCalendarFeedRecord(id: string, revokedAt: string): boolean {
  const info = db
    .prepare('UPDATE calendar_feeds SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?')
    .run(revokedAt, id);
  return info.changes > 0;
}

export function deleteCalendarFeedRecord(id: string): boolean {
  const info = db.prepare('DELETE FROM calendar_feeds WHERE id = ?').run(id);
  return info.changes > 0;
}

export function deleteCalendarFeedsForUser(userId: string): void {
  db.prepare('DELETE FROM calendar_feeds WHERE user_id = ?').run(userId);
}

// ---- Workspace Data Queries ----

export function isWorkspaceInitialized(): boolean {
  const row = db
    .prepare("SELECT value_json FROM app_settings WHERE key = 'workspace_initialized'")
    .get() as { value_json: string } | undefined;
  return row?.value_json === 'true';
}

export function readWorkspaceFromDb(): DbWorkspaceState {
  const categoryRows = db
    .prepare(
      `SELECT id, name, code_prefix, color, created_at
       FROM project_categories ORDER BY sort_order ASC, created_at ASC`
    )
    .all() as Array<{
    id: string;
    name: string;
    code_prefix: string;
    color: string;
    created_at: string;
  }>;

  const projectCategories: DbProjectCategory[] =
    categoryRows.length > 0
      ? categoryRows.map((c) => ({
          id: c.id,
          name: c.name,
          codePrefix: c.code_prefix || '',
          color: c.color || '#2563eb',
          createdAt: c.created_at,
        }))
      : getDefaultDbProjectCategories();

  const projectTaskCategoryRows = db
    .prepare(
      `SELECT id, project_id, name, color, created_at
       FROM project_task_categories ORDER BY sort_order ASC, created_at ASC`
    )
    .all() as Array<{
    id: string;
    project_id: string;
    name: string;
    color: string;
    created_at: string;
  }>;

  const projectBudgetAllocationRows = db
    .prepare(
      `SELECT id, project_id, name, allocated_amount, color, created_at
       FROM project_budget_allocations ORDER BY sort_order ASC, created_at ASC`
    )
    .all() as Array<{
    id: string;
    project_id: string;
    name: string;
    allocated_amount: number;
    color: string;
    created_at: string;
  }>;

  const taskCategoryTemplateRows = db
    .prepare(
      `SELECT id, name, description, categories_json, created_at
       FROM task_category_templates ORDER BY sort_order ASC, created_at ASC`
    )
    .all() as Array<{
    id: string;
    name: string;
    description: string;
    categories_json: string;
    created_at: string;
  }>;

  const projectRows = db
    .prepare(
      `SELECT id, code, name, client_or_dept, track, status, budget_limit, budget_transport, budget_labour, allocated_mandays,
              mandays_as_budget_enabled, mandays_budget_allocation_id, mandays_unit_cost, description,
              start_date, target_end_date, accent_color, created_at
       FROM projects ORDER BY sort_order ASC, created_at ASC`
    )
    .all() as Array<{
    id: string;
    code: string;
    name: string;
    client_or_dept: string;
    track: string;
    status: string;
    budget_limit: number;
    budget_transport: number;
    budget_labour: number;
    allocated_mandays: number;
    mandays_as_budget_enabled: number;
    mandays_budget_allocation_id: string | null;
    mandays_unit_cost: number;
    description: string;
    start_date: string;
    target_end_date: string;
    accent_color: string;
    created_at: string;
  }>;

  const maintenanceProjectRows = db
    .prepare(
      `SELECT id, code, name, client_or_site, notes, created_at
       FROM maintenance_projects ORDER BY sort_order ASC, created_at ASC`
    )
    .all() as Array<{
    id: string;
    code: string;
    name: string;
    client_or_site: string;
    notes: string;
    created_at: string;
  }>;

  const taskRows = db
    .prepare(
      `SELECT id, project_id, maintenance_project_id, task_category_id, title, notes, priority, status, plan_date, plan_dates, deadline_date,
              google_event_id, google_synced_at, outlook_event_id, outlook_synced_at,
              created_at, completed_at
       FROM tasks ORDER BY sort_order ASC, created_at ASC`
    )
    .all() as Array<{
    id: string;
    project_id: string | null;
    maintenance_project_id: string | null;
    task_category_id: string | null;
    title: string;
    notes: string;
    priority: string;
    status: string;
    plan_date: string;
    plan_dates: string;
    deadline_date: string;
    google_event_id: string | null;
    google_synced_at: string | null;
    outlook_event_id: string | null;
    outlook_synced_at: string | null;
    created_at: string;
    completed_at: string | null;
  }>;

  const dailyTaskRows = db
    .prepare(
      `SELECT id, date, title, notes, priority, done, project_id, maintenance_project_id, linked_task_id, created_at, completed_at
       FROM daily_tasks ORDER BY sort_order ASC, created_at ASC`
    )
    .all() as Array<{
    id: string;
    date: string;
    title: string;
    notes: string;
    priority: string;
    done: number;
    project_id: string | null;
    maintenance_project_id: string | null;
    linked_task_id: string | null;
    created_at: string;
    completed_at: string | null;
  }>;

  const expenseRows = db
    .prepare(
      `SELECT id, project_id, budget_allocation_id, title, category, amount, date, notes, linked_visit_id, created_at
       FROM expenses ORDER BY sort_order ASC, created_at ASC`
    )
    .all() as Array<{
    id: string;
    project_id: string;
    budget_allocation_id: string | null;
    title: string;
    category: string;
    amount: number;
    date: string;
    notes: string;
    linked_visit_id: string | null;
    created_at: string;
  }>;

  const visitRows = db
    .prepare(
      `SELECT id, project_id, customer_name, location, visit_date, visit_time, purpose, status,
              vehicle_type, gas_cost, toll_cost, linked_expense_id,
              google_event_id, google_synced_at, outlook_event_id, outlook_synced_at, created_at
       FROM visits ORDER BY sort_order ASC, created_at ASC`
    )
    .all() as Array<{
    id: string;
    project_id: string;
    customer_name: string;
    location: string;
    visit_date: string;
    visit_time: string;
    purpose: string;
    status: string;
    vehicle_type: string;
    gas_cost: number;
    toll_cost: number;
    linked_expense_id: string | null;
    google_event_id: string | null;
    google_synced_at: string | null;
    outlook_event_id: string | null;
    outlook_synced_at: string | null;
    created_at: string;
  }>;

  const meetingRows = db
    .prepare(
      `SELECT id, project_id, maintenance_project_id, title, meeting_date, start_time, end_time,
              duration_minutes, location, attendees, notes, status,
              google_event_id, google_synced_at, outlook_event_id, outlook_synced_at, created_at
       FROM meetings ORDER BY sort_order ASC, created_at ASC`
    )
    .all() as Array<{
    id: string;
    project_id: string | null;
    maintenance_project_id: string | null;
    title: string;
    meeting_date: string;
    start_time: string;
    end_time: string | null;
    duration_minutes: number;
    location: string;
    attendees: string;
    notes: string;
    status: string;
    google_event_id: string | null;
    google_synced_at: string | null;
    outlook_event_id: string | null;
    outlook_synced_at: string | null;
    created_at: string;
  }>;

  const workLogRows = db
    .prepare(
      `SELECT id, project_id, maintenance_project_id, linked_task_id, task_category_id, title, status, date, start_time, end_time, duration_minutes, notes, created_at
       FROM work_logs ORDER BY sort_order ASC, created_at ASC`
    )
    .all() as Array<{
    id: string;
    project_id: string | null;
    maintenance_project_id: string | null;
    linked_task_id: string | null;
    task_category_id: string | null;
    title: string;
    status: string;
    date: string;
    start_time: string | null;
    end_time: string | null;
    duration_minutes: number;
    notes: string;
    created_at: string;
  }>;

  const reminderRows = db
    .prepare(
      `SELECT id, title, message, remind_date, remind_time, timezone_offset_minutes,
              repeat, enabled, task_id, project_id, last_sent_at, last_sent_key, created_at, updated_at
       FROM reminder_alerts ORDER BY sort_order ASC, created_at ASC`
    )
    .all() as Array<{
    id: string;
    title: string;
    message: string;
    remind_date: string;
    remind_time: string;
    timezone_offset_minutes: number;
    repeat: string;
    enabled: number;
    task_id: string | null;
    project_id: string | null;
    last_sent_at: string | null;
    last_sent_key: string | null;
    created_at: string;
    updated_at: string;
  }>;

  const settingsRow = db
    .prepare("SELECT value_json FROM app_settings WHERE key = 'notification_settings'")
    .get() as { value_json: string } | undefined;

  let settings: DbNotificationSettings = { ...DEFAULT_SETTINGS };
  if (settingsRow) {
    try {
      const parsed = JSON.parse(settingsRow.value_json) as Partial<
        DbNotificationSettings & { defaultVisitGasCost?: number }
      >;
      const legacyGas =
        typeof parsed.defaultVisitGasCost === 'number'
          ? parsed.defaultVisitGasCost
          : undefined;
      settings = {
        ...DEFAULT_SETTINGS,
        ...parsed,
        defaultVisitCarGasCost:
          typeof parsed.defaultVisitCarGasCost === 'number'
            ? parsed.defaultVisitCarGasCost
            : legacyGas ?? DEFAULT_SETTINGS.defaultVisitCarGasCost,
        defaultVisitMotorcycleGasCost:
          typeof parsed.defaultVisitMotorcycleGasCost === 'number'
            ? parsed.defaultVisitMotorcycleGasCost
            : DEFAULT_SETTINGS.defaultVisitMotorcycleGasCost,
      };
    } catch {
      settings = { ...DEFAULT_SETTINGS };
    }
  }

  const dismissedRow = db
    .prepare("SELECT value_json FROM app_settings WHERE key = 'dismissed_alert_ids'")
    .get() as { value_json: string } | undefined;

  let dismissedAlertIds: string[] = [];
  if (dismissedRow) {
    try {
      const parsed = JSON.parse(dismissedRow.value_json);
      if (Array.isArray(parsed)) {
        dismissedAlertIds = parsed.filter((x): x is string => typeof x === 'string');
      }
    } catch {
      dismissedAlertIds = [];
    }
  }

  const projectTaskCategories: DbProjectTaskCategory[] = projectTaskCategoryRows.map((c) => ({
    id: c.id,
    projectId: c.project_id,
    name: c.name,
    color: c.color || '#2563eb',
    createdAt: c.created_at,
  }));

  const projectBudgetAllocations: DbProjectBudgetAllocation[] = projectBudgetAllocationRows.map(
    (b) => ({
      id: b.id,
      projectId: b.project_id,
      name: b.name,
      allocatedAmount: Math.max(0, Number(b.allocated_amount) || 0),
      color: b.color || '#2563eb',
      createdAt: b.created_at,
    })
  );

  const taskCategoryTemplates: DbTaskCategoryTemplate[] = taskCategoryTemplateRows.map((t) => {
    let parsedCategories: DbTaskCategoryTemplateItem[] = [];
    try {
      const rawArr = JSON.parse(t.categories_json || '[]');
      if (Array.isArray(rawArr)) {
        parsedCategories = rawArr
          .filter(
            (item): item is { name?: unknown; color?: unknown } =>
              Boolean(item && typeof item === 'object')
          )
          .map((item) => ({
            name: typeof item.name === 'string' ? item.name.trim() : '',
            color:
              typeof item.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(item.color.trim())
                ? item.color.trim()
                : '#2563eb',
          }))
          .filter((item) => Boolean(item.name));
      }
    } catch {
      parsedCategories = [];
    }
    return {
      id: t.id,
      name: t.name,
      description: t.description || '',
      categories: parsedCategories,
      createdAt: t.created_at,
    };
  });

  return {
    projectCategories,
    projectTaskCategories,
    projectBudgetAllocations,
    taskCategoryTemplates,
    projects: projectRows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      clientOrDept: r.client_or_dept,
      track: typeof r.track === 'string' && r.track.trim() ? r.track.trim().toLowerCase() : 'freelance',
      status:
        r.status === 'on_hold' || r.status === 'completed' || r.status === 'archived'
          ? r.status
          : 'active',
      budgetLimit: Number(r.budget_limit) || 0,
      budgetTransport: Math.max(0, Number(r.budget_transport) || 0),
      budgetLabour: Math.max(0, Number(r.budget_labour) || 0),
      allocatedMandays: Math.max(0, Number(r.allocated_mandays) || 0),
      mandaysAsBudgetEnabled: Boolean(r.mandays_as_budget_enabled),
      ...(typeof r.mandays_budget_allocation_id === 'string' && r.mandays_budget_allocation_id.trim()
        ? { mandaysBudgetAllocationId: r.mandays_budget_allocation_id.trim() }
        : {}),
      mandaysUnitCost:
        typeof r.mandays_unit_cost === 'number' && Number.isFinite(r.mandays_unit_cost)
          ? Math.max(0, Math.round(r.mandays_unit_cost))
          : 850000,
      description: r.description || '',
      startDate: r.start_date,
      targetEndDate: r.target_end_date,
      accentColor: r.accent_color || '#2563eb',
      createdAt: r.created_at,
    })),
    maintenanceProjects: maintenanceProjectRows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      clientOrSite: r.client_or_site || '',
      notes: r.notes || '',
      createdAt: r.created_at,
    })),
    tasks: taskRows.map((r) => {
      const isoPattern = /^\d{4}-\d{2}-\d{2}$/;
      let parsedPlanDates: string[] = [];
      try {
        const rawArr = JSON.parse(r.plan_dates || '[]');
        if (Array.isArray(rawArr)) {
          parsedPlanDates = Array.from(
            new Set(
              rawArr
                .filter((d): d is string => typeof d === 'string' && isoPattern.test(d.trim()))
                .map((d) => d.trim())
            )
          ).sort((a, b) => a.localeCompare(b));
        }
      } catch {
        parsedPlanDates = [];
      }
      const singlePlan =
        typeof r.plan_date === 'string' && isoPattern.test(r.plan_date.trim())
          ? r.plan_date.trim()
          : '';
      const planDates =
        parsedPlanDates.length > 0 ? parsedPlanDates : singlePlan ? [singlePlan] : [];
      const deadlineDate =
        typeof r.deadline_date === 'string' && isoPattern.test(r.deadline_date.trim())
          ? r.deadline_date.trim()
          : '';

      return {
        id: r.id,
        projectId: r.project_id ?? '',
        ...(r.maintenance_project_id ? { maintenanceProjectId: r.maintenance_project_id } : {}),
        ...(r.task_category_id ? { taskCategoryId: r.task_category_id } : {}),
        title: r.title,
        notes: r.notes || '',
        priority:
          r.priority === 'low' ||
          r.priority === 'medium' ||
          r.priority === 'high' ||
          r.priority === 'urgent'
            ? r.priority
            : 'medium',
        status: r.status === 'in_progress' || r.status === 'done' ? r.status : 'todo',
        planDate: planDates[0] ?? '',
        planDates,
        deadlineDate,
        ...(r.google_event_id ? { googleEventId: r.google_event_id } : {}),
        ...(r.google_synced_at ? { googleSyncedAt: r.google_synced_at } : {}),
        ...(r.outlook_event_id ? { outlookEventId: r.outlook_event_id } : {}),
        ...(r.outlook_synced_at ? { outlookSyncedAt: r.outlook_synced_at } : {}),
        createdAt: r.created_at,
        ...(r.completed_at ? { completedAt: r.completed_at } : {}),
      };
    }),
    dailyTasks: dailyTaskRows.map((r) => ({
      id: r.id,
      date: r.date,
      title: r.title,
      notes: r.notes || '',
      priority:
        r.priority === 'low' ||
        r.priority === 'medium' ||
        r.priority === 'high' ||
        r.priority === 'urgent'
          ? r.priority
          : 'medium',
      done: Boolean(r.done),
      ...(r.project_id ? { projectId: r.project_id } : {}),
      ...(r.maintenance_project_id ? { maintenanceProjectId: r.maintenance_project_id } : {}),
      ...(r.linked_task_id ? { linkedTaskId: r.linked_task_id } : {}),
      createdAt: r.created_at,
      ...(r.completed_at ? { completedAt: r.completed_at } : {}),
    })),
    expenses: expenseRows.map((r) => ({
      id: r.id,
      projectId: r.project_id,
      ...(r.budget_allocation_id ? { budgetAllocationId: r.budget_allocation_id } : {}),
      title: r.title,
      category: sanitizeExpenseCategory(r.category),
      amount: Number(r.amount) || 0,
      date: r.date,
      notes: r.notes || '',
      ...(r.linked_visit_id ? { linkedVisitId: r.linked_visit_id } : {}),
      createdAt: r.created_at,
    })),
    visits: visitRows.map((r) => ({
      id: r.id,
      projectId: r.project_id,
      customerName: r.customer_name,
      location: r.location || '',
      visitDate: r.visit_date,
      visitTime: r.visit_time || '09:00',
      purpose: r.purpose || '',
      status:
        r.status === 'completed' || r.status === 'cancelled' ? r.status : 'scheduled',
      vehicleType: r.vehicle_type === 'car' ? 'car' : 'motorcycle',
      gasCost: Number(r.gas_cost) || 0,
      tollCost: Number(r.toll_cost) || 0,
      ...(r.linked_expense_id ? { linkedExpenseId: r.linked_expense_id } : {}),
      ...(r.google_event_id ? { googleEventId: r.google_event_id } : {}),
      ...(r.google_synced_at ? { googleSyncedAt: r.google_synced_at } : {}),
      ...(r.outlook_event_id ? { outlookEventId: r.outlook_event_id } : {}),
      ...(r.outlook_synced_at ? { outlookSyncedAt: r.outlook_synced_at } : {}),
      createdAt: r.created_at,
    })),
    meetings: meetingRows.map((r) => ({
      id: r.id,
      ...(r.project_id ? { projectId: r.project_id } : {}),
      ...(r.maintenance_project_id ? { maintenanceProjectId: r.maintenance_project_id } : {}),
      title: r.title,
      meetingDate: r.meeting_date,
      startTime: r.start_time || '09:00',
      ...(r.end_time ? { endTime: r.end_time } : {}),
      durationMinutes: Number(r.duration_minutes) || 60,
      location: r.location || '',
      attendees: r.attendees || '',
      notes: r.notes || '',
      status:
        r.status === 'completed' || r.status === 'cancelled' ? r.status : 'scheduled',
      ...(r.google_event_id ? { googleEventId: r.google_event_id } : {}),
      ...(r.google_synced_at ? { googleSyncedAt: r.google_synced_at } : {}),
      ...(r.outlook_event_id ? { outlookEventId: r.outlook_event_id } : {}),
      ...(r.outlook_synced_at ? { outlookSyncedAt: r.outlook_synced_at } : {}),
      createdAt: r.created_at,
    })),
    workLogs: workLogRows.map((r) => ({
      id: r.id,
      ...(r.project_id ? { projectId: r.project_id } : {}),
      ...(r.maintenance_project_id ? { maintenanceProjectId: r.maintenance_project_id } : {}),
      ...(r.linked_task_id ? { linkedTaskId: r.linked_task_id } : {}),
      ...(r.task_category_id ? { taskCategoryId: r.task_category_id } : {}),
      title: r.title,
      status: r.status === 'done' ? 'done' : 'doing',
      date: r.date,
      ...(r.start_time ? { startTime: r.start_time } : {}),
      ...(r.end_time ? { endTime: r.end_time } : {}),
      durationMinutes: Number(r.duration_minutes) || 30,
      notes: r.notes || '',
      createdAt: r.created_at,
    })),
    reminders: reminderRows.map((r) => ({
      id: r.id,
      title: r.title,
      message: r.message || '',
      remindDate: r.remind_date,
      remindTime: r.remind_time || '09:00',
      timezoneOffsetMinutes: Number.isFinite(r.timezone_offset_minutes)
        ? Math.round(r.timezone_offset_minutes)
        : 0,
      repeat:
        r.repeat === 'daily' || r.repeat === 'weekdays' || r.repeat === 'weekly'
          ? r.repeat
          : 'none',
      enabled: Boolean(r.enabled),
      ...(r.task_id ? { taskId: r.task_id } : {}),
      ...(r.project_id ? { projectId: r.project_id } : {}),
      ...(r.last_sent_at ? { lastSentAt: r.last_sent_at } : {}),
      ...(r.last_sent_key ? { lastSentKey: r.last_sent_key } : {}),
      createdAt: r.created_at,
      updatedAt: r.updated_at || r.created_at,
    })),
    settings,
    dismissedAlertIds,
  };
}

function sanitizeExpenseCategory(val: unknown): DbExpense['category'] {
  switch (val) {
    case 'software':
    case 'hardware':
    case 'contractor':
    case 'labour':
    case 'travel':
    case 'marketing':
    case 'operations':
    case 'other':
      return val;
    default:
      return 'other';
  }
}

function str(val: unknown, fallback = '', maxLen = 2000): string {
  return typeof val === 'string' ? val.slice(0, maxLen) : fallback;
}

function num(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function sanitizeCategorySlug(raw: unknown, fallback = 'category'): string {
  const base = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const cleaned = base
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

export function sanitizeWorkspacePayload(raw: unknown): DbWorkspaceState {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const nowISO = new Date().toISOString();

  const rawCategories = Array.isArray(obj.projectCategories) ? obj.projectCategories : [];
  const projectCategories: DbProjectCategory[] = [];
  const seenCategoryIds = new Set<string>();

  for (const item of rawCategories) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const rawId = sanitizeCategorySlug(c.id || c.name, '');
    if (!rawId || seenCategoryIds.has(rawId)) continue;
    const name = str(c.name, '', 60).trim();
    if (!name) continue;
    seenCategoryIds.add(rawId);
    const codePrefix = str(c.codePrefix, '', 12).trim().toUpperCase();
    const color = /^#[0-9a-fA-F]{6}$/.test(str(c.color, '', 16).trim())
      ? str(c.color, '', 16).trim()
      : '#2563eb';
    projectCategories.push({
      id: rawId,
      name,
      codePrefix,
      color,
      createdAt: str(c.createdAt, nowISO, 64),
    });
  }

  if (projectCategories.length === 0) {
    for (const def of getDefaultDbProjectCategories()) {
      projectCategories.push(def);
      seenCategoryIds.add(def.id);
    }
  }

  const fallbackTrackId = projectCategories[0]?.id || 'freelance';

  const rawProjects = Array.isArray(obj.projects) ? obj.projects : [];
  const projects: DbProject[] = [];
  const seenProjectIds = new Set<string>();

  for (const item of rawProjects) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    const id = str(p.id, '', 120).trim();
    if (!id || seenProjectIds.has(id)) continue;
    seenProjectIds.add(id);
    const track = sanitizeCategorySlug(p.track, fallbackTrackId);
    const matchedCat = projectCategories.find((cat) => cat.id === track);
    const defaultPrefix =
      matchedCat?.codePrefix || (track === 'fulltime' ? 'FT' : track === 'maintenance' ? 'MNT' : 'FL');
    const status =
      p.status === 'on_hold' || p.status === 'completed' || p.status === 'archived'
        ? p.status
        : 'active';
    const budgetTransport = Math.max(0, Math.round(num(p.budgetTransport, 0)));
    const budgetLabour = Math.max(0, Math.round(num(p.budgetLabour, 0)));
    const rawBudgetLimit = Math.max(0, Math.round(num(p.budgetLimit, 0)));
    const budgetLimit = Math.max(rawBudgetLimit, budgetTransport + budgetLabour);

    const rawMandaysAllocId = str(p.mandaysBudgetAllocationId, '', 120).trim();
    const rawMandaysUnitCost =
      typeof p.mandaysUnitCost === 'number' && Number.isFinite(p.mandaysUnitCost)
        ? Math.max(0, Math.round(p.mandaysUnitCost))
        : 850000;

    projects.push({
      id,
      code: str(p.code, `${defaultPrefix}-101`, 50),
      name: str(p.name, 'Untitled Project', 160),
      clientOrDept: str(p.clientOrDept, '', 160),
      track,
      status,
      budgetLimit,
      budgetTransport,
      budgetLabour,
      allocatedMandays: Math.max(0, Math.round(num(p.allocatedMandays, 0) * 100) / 100),
      mandaysAsBudgetEnabled: Boolean(p.mandaysAsBudgetEnabled),
      ...(rawMandaysAllocId ? { mandaysBudgetAllocationId: rawMandaysAllocId } : {}),
      mandaysUnitCost: rawMandaysUnitCost,
      description: str(p.description, '', 4000),
      startDate: str(p.startDate, nowISO.slice(0, 10), 20),
      targetEndDate: str(p.targetEndDate, nowISO.slice(0, 10), 20),
      accentColor: str(p.accentColor, '#2563eb', 32),
      createdAt: str(p.createdAt, nowISO, 64),
    });
  }

  const rawMaintenance = Array.isArray(obj.maintenanceProjects)
    ? obj.maintenanceProjects
    : [];
  const maintenanceProjects: DbMaintenanceProject[] = [];
  const seenMaintenanceIds = new Set<string>();

  for (const item of rawMaintenance) {
    if (!item || typeof item !== 'object') continue;
    const m = item as Record<string, unknown>;
    const id = str(m.id, '', 120).trim();
    if (!id || seenMaintenanceIds.has(id)) continue;
    seenMaintenanceIds.add(id);
    const fallbackCode = `MNT-${String(maintenanceProjects.length + 1).padStart(2, '0')}`;
    const rawCode = str(m.code, '', 50).trim();
    maintenanceProjects.push({
      id,
      code: rawCode || fallbackCode,
      name: str(m.name, 'Maintenance Project', 160).trim() || 'Maintenance Project',
      clientOrSite: str(m.clientOrSite, '', 160),
      notes: str(m.notes, '', 2000),
      createdAt: str(m.createdAt, nowISO, 64),
    });
  }

  const rawProjectTaskCategories = Array.isArray(obj.projectTaskCategories)
    ? obj.projectTaskCategories
    : [];
  const projectTaskCategories: DbProjectTaskCategory[] = [];
  const seenProjectTaskCategoryProjectMap = new Map<string, string>();

  for (const item of rawProjectTaskCategories) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const id = str(c.id, '', 120).trim();
    const projectId = str(c.projectId, '', 120).trim();
    const name = str(c.name, '', 60).trim();
    if (
      !id ||
      !projectId ||
      !seenProjectIds.has(projectId) ||
      !name ||
      seenProjectTaskCategoryProjectMap.has(id)
    ) {
      continue;
    }
    seenProjectTaskCategoryProjectMap.set(id, projectId);
    const color = /^#[0-9a-fA-F]{6}$/.test(str(c.color, '', 16).trim())
      ? str(c.color, '', 16).trim()
      : '#2563eb';
    projectTaskCategories.push({
      id,
      projectId,
      name,
      color,
      createdAt: str(c.createdAt, nowISO, 64),
    });
  }

  const rawBudgetAllocations = Array.isArray(obj.projectBudgetAllocations)
    ? obj.projectBudgetAllocations
    : [];
  const projectBudgetAllocations: DbProjectBudgetAllocation[] = [];
  const seenBudgetAllocationProjectMap = new Map<string, string>();

  for (const item of rawBudgetAllocations) {
    if (!item || typeof item !== 'object') continue;
    const b = item as Record<string, unknown>;
    const id = str(b.id, '', 120).trim();
    const projectId = str(b.projectId, '', 120).trim();
    const name = str(b.name, '', 60).trim();
    if (
      !id ||
      !projectId ||
      !seenProjectIds.has(projectId) ||
      !name ||
      seenBudgetAllocationProjectMap.has(id)
    ) {
      continue;
    }
    seenBudgetAllocationProjectMap.set(id, projectId);
    const color = /^#[0-9a-fA-F]{6}$/.test(str(b.color, '', 16).trim())
      ? str(b.color, '', 16).trim()
      : '#2563eb';
    projectBudgetAllocations.push({
      id,
      projectId,
      name,
      allocatedAmount: Math.max(0, Math.round(num(b.allocatedAmount, 0))),
      color,
      createdAt: str(b.createdAt, nowISO, 64),
    });
  }

  for (const proj of projects) {
    if (
      proj.mandaysBudgetAllocationId &&
      seenBudgetAllocationProjectMap.get(proj.mandaysBudgetAllocationId) !== proj.id
    ) {
      delete proj.mandaysBudgetAllocationId;
    }
  }

  const rawTaskCategoryTemplates = Array.isArray(obj.taskCategoryTemplates)
    ? obj.taskCategoryTemplates
    : [];
  const taskCategoryTemplates: DbTaskCategoryTemplate[] = [];
  const seenTemplateIds = new Set<string>();

  for (const item of rawTaskCategoryTemplates) {
    if (!item || typeof item !== 'object') continue;
    const tpl = item as Record<string, unknown>;
    const id = str(tpl.id, '', 120).trim();
    const name = str(tpl.name, '', 80).trim();
    if (!id || !name || seenTemplateIds.has(id)) continue;
    seenTemplateIds.add(id);
    const rawItems = Array.isArray(tpl.categories) ? tpl.categories : [];
    const seenItemNames = new Set<string>();
    const categories: DbTaskCategoryTemplateItem[] = [];
    for (const rawCat of rawItems) {
      if (!rawCat || typeof rawCat !== 'object') continue;
      const rc = rawCat as Record<string, unknown>;
      const catName = str(rc.name, '', 60).trim();
      if (!catName) continue;
      const lower = catName.toLowerCase();
      if (seenItemNames.has(lower)) continue;
      seenItemNames.add(lower);
      const catColor = /^#[0-9a-fA-F]{6}$/.test(str(rc.color, '', 16).trim())
        ? str(rc.color, '', 16).trim()
        : '#2563eb';
      categories.push({ name: catName, color: catColor });
    }
    taskCategoryTemplates.push({
      id,
      name,
      description: str(tpl.description, '', 300).trim(),
      categories,
      createdAt: str(tpl.createdAt, nowISO, 64),
    });
  }

  const rawTasks = Array.isArray(obj.tasks) ? obj.tasks : [];
  const tasks: DbTask[] = [];
  const seenTaskIds = new Set<string>();
  const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

  for (const item of rawTasks) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Record<string, unknown>;
    const id = str(t.id, '', 120).trim();
    const rawProjectId = str(t.projectId, '', 120).trim();
    const rawMaintenanceId = str(t.maintenanceProjectId, '', 120).trim();
    const hasRegularProject = Boolean(rawProjectId && seenProjectIds.has(rawProjectId));
    const hasMaintenanceProject = Boolean(
      rawMaintenanceId && seenMaintenanceIds.has(rawMaintenanceId)
    );
    if (!id || (!hasRegularProject && !hasMaintenanceProject) || seenTaskIds.has(id)) {
      continue;
    }
    seenTaskIds.add(id);
    const rawTaskCategoryId = str(t.taskCategoryId, '', 120).trim();
    const validTaskCategoryId =
      hasRegularProject &&
      rawTaskCategoryId &&
      seenProjectTaskCategoryProjectMap.get(rawTaskCategoryId) === rawProjectId
        ? rawTaskCategoryId
        : undefined;
    const priority =
      t.priority === 'low' || t.priority === 'medium' || t.priority === 'high' || t.priority === 'urgent'
        ? t.priority
        : 'medium';
    const status =
      t.status === 'in_progress' || t.status === 'done' ? t.status : 'todo';

    const rawSinglePlan = typeof t.planDate === 'string' ? t.planDate.trim() : '';
    const validSinglePlan = isoDatePattern.test(rawSinglePlan) ? rawSinglePlan : '';
    const planDates = Array.isArray(t.planDates)
      ? Array.from(
          new Set(
            t.planDates
              .filter((d): d is string => typeof d === 'string' && isoDatePattern.test(d.trim()))
              .map((d) => d.trim())
          )
        ).sort((a, b) => a.localeCompare(b))
      : validSinglePlan
        ? [validSinglePlan]
        : [];
    const rawDeadline = typeof t.deadlineDate === 'string' ? t.deadlineDate.trim() : '';
    const deadlineDate = isoDatePattern.test(rawDeadline) ? rawDeadline : '';

    tasks.push({
      id,
      projectId: hasRegularProject ? rawProjectId : '',
      ...(hasMaintenanceProject ? { maintenanceProjectId: rawMaintenanceId } : {}),
      ...(validTaskCategoryId ? { taskCategoryId: validTaskCategoryId } : {}),
      title: str(t.title, 'Untitled Task', 240),
      notes: str(t.notes, '', 4000),
      priority,
      status,
      planDate: planDates[0] ?? '',
      planDates,
      deadlineDate,
      googleEventId: typeof t.googleEventId === 'string' ? t.googleEventId.slice(0, 512) : undefined,
      googleSyncedAt: typeof t.googleSyncedAt === 'string' ? t.googleSyncedAt.slice(0, 64) : undefined,
      outlookEventId: typeof t.outlookEventId === 'string' ? t.outlookEventId.slice(0, 512) : undefined,
      outlookSyncedAt: typeof t.outlookSyncedAt === 'string' ? t.outlookSyncedAt.slice(0, 64) : undefined,
      createdAt: str(t.createdAt, nowISO, 64),
      completedAt: typeof t.completedAt === 'string' ? t.completedAt.slice(0, 64) : undefined,
    });
  }

  const rawDailyTasks = Array.isArray(obj.dailyTasks) ? obj.dailyTasks : [];
  const dailyTasks: DbDailyTask[] = [];
  const seenDailyTaskIds = new Set<string>();

  for (const item of rawDailyTasks) {
    if (!item || typeof item !== 'object') continue;
    const d = item as Record<string, unknown>;
    const id = str(d.id, '', 120).trim();
    if (!id || seenDailyTaskIds.has(id)) continue;
    seenDailyTaskIds.add(id);
    const rawDate = typeof d.date === 'string' ? d.date.trim() : '';
    const date = isoDatePattern.test(rawDate) ? rawDate : nowISO.slice(0, 10);
    const priority =
      d.priority === 'low' || d.priority === 'medium' || d.priority === 'high' || d.priority === 'urgent'
        ? d.priority
        : 'medium';
    const rawProjectId = typeof d.projectId === 'string' ? d.projectId.trim() : '';
    const projectId = rawProjectId && seenProjectIds.has(rawProjectId) ? rawProjectId : undefined;
    const rawMaintenanceId =
      typeof d.maintenanceProjectId === 'string' ? d.maintenanceProjectId.trim() : '';
    const maintenanceProjectId =
      !projectId && rawMaintenanceId && seenMaintenanceIds.has(rawMaintenanceId)
        ? rawMaintenanceId
        : undefined;
    const rawLinkedTaskId = typeof d.linkedTaskId === 'string' ? d.linkedTaskId.trim() : '';
    const linkedTaskId = rawLinkedTaskId && seenTaskIds.has(rawLinkedTaskId) ? rawLinkedTaskId : undefined;

    dailyTasks.push({
      id,
      date,
      title: str(d.title, 'Daily task', 240).trim() || 'Daily task',
      notes: str(d.notes, '', 4000),
      priority,
      done: Boolean(d.done),
      ...(projectId ? { projectId } : {}),
      ...(maintenanceProjectId ? { maintenanceProjectId } : {}),
      ...(linkedTaskId ? { linkedTaskId } : {}),
      createdAt: str(d.createdAt, nowISO, 64),
      ...(typeof d.completedAt === 'string' ? { completedAt: d.completedAt.slice(0, 64) } : {}),
    });
  }

  const rawExpenses = Array.isArray(obj.expenses) ? obj.expenses : [];
  const expenses: DbExpense[] = [];
  const seenExpenseIds = new Set<string>();

  for (const item of rawExpenses) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Record<string, unknown>;
    const id = str(e.id, '', 120).trim();
    const projectId = str(e.projectId, '', 120).trim();
    if (!id || !projectId || !seenProjectIds.has(projectId) || seenExpenseIds.has(id)) continue;
    seenExpenseIds.add(id);
    const rawAllocId = str(e.budgetAllocationId, '', 120).trim();
    const validAllocId =
      rawAllocId && seenBudgetAllocationProjectMap.get(rawAllocId) === projectId
        ? rawAllocId
        : undefined;
    expenses.push({
      id,
      projectId,
      ...(validAllocId ? { budgetAllocationId: validAllocId } : {}),
      title: str(e.title, 'Expense', 240),
      category: sanitizeExpenseCategory(e.category),
      amount: Math.max(0, num(e.amount, 0)),
      date: str(e.date, nowISO.slice(0, 10), 20),
      notes: str(e.notes, '', 4000),
      linkedVisitId: typeof e.linkedVisitId === 'string' ? e.linkedVisitId.slice(0, 120) : undefined,
      createdAt: str(e.createdAt, nowISO, 64),
    });
  }

  const rawVisits = Array.isArray(obj.visits) ? obj.visits : [];
  const visits: DbVisit[] = [];
  const seenVisitIds = new Set<string>();

  for (const item of rawVisits) {
    if (!item || typeof item !== 'object') continue;
    const v = item as Record<string, unknown>;
    const id = str(v.id, '', 120).trim();
    const projectId = str(v.projectId, '', 120).trim();
    if (!id || !projectId || !seenProjectIds.has(projectId) || seenVisitIds.has(id)) continue;
    seenVisitIds.add(id);
    const status =
      v.status === 'completed' || v.status === 'cancelled' ? v.status : 'scheduled';
    const vehicleType = v.vehicleType === 'car' ? 'car' : 'motorcycle';
    visits.push({
      id,
      projectId,
      customerName: str(v.customerName, 'Customer', 200),
      location: str(v.location, '', 300),
      visitDate: str(v.visitDate, nowISO.slice(0, 10), 20),
      visitTime: str(v.visitTime, '09:00', 16),
      purpose: str(v.purpose, '', 2000),
      status,
      vehicleType,
      gasCost: Math.max(0, num(v.gasCost, 0)),
      tollCost: Math.max(0, num(v.tollCost, 0)),
      linkedExpenseId: typeof v.linkedExpenseId === 'string' ? v.linkedExpenseId.slice(0, 120) : undefined,
      googleEventId: typeof v.googleEventId === 'string' ? v.googleEventId.slice(0, 512) : undefined,
      googleSyncedAt: typeof v.googleSyncedAt === 'string' ? v.googleSyncedAt.slice(0, 64) : undefined,
      outlookEventId: typeof v.outlookEventId === 'string' ? v.outlookEventId.slice(0, 512) : undefined,
      outlookSyncedAt: typeof v.outlookSyncedAt === 'string' ? v.outlookSyncedAt.slice(0, 64) : undefined,
      createdAt: str(v.createdAt, nowISO, 64),
    });
  }

  const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

  const rawMeetings = Array.isArray(obj.meetings) ? obj.meetings : [];
  const meetings: DbMeeting[] = [];
  const seenMeetingIds = new Set<string>();

  for (const item of rawMeetings) {
    if (!item || typeof item !== 'object') continue;
    const m = item as Record<string, unknown>;
    const id = str(m.id, '', 120).trim();
    if (!id || seenMeetingIds.has(id)) continue;
    seenMeetingIds.add(id);
    const rawProjectId = typeof m.projectId === 'string' ? m.projectId.trim() : '';
    const projectId =
      rawProjectId && seenProjectIds.has(rawProjectId) ? rawProjectId : undefined;
    const rawMaintenanceId =
      typeof m.maintenanceProjectId === 'string' ? m.maintenanceProjectId.trim() : '';
    const maintenanceProjectId =
      !projectId && rawMaintenanceId && seenMaintenanceIds.has(rawMaintenanceId)
        ? rawMaintenanceId
        : undefined;
    const rawStart = typeof m.startTime === 'string' ? m.startTime.trim() : '';
    const startTime = timePattern.test(rawStart) ? rawStart : '09:00';
    const rawEnd = typeof m.endTime === 'string' ? m.endTime.trim() : '';
    const endTime = timePattern.test(rawEnd) ? rawEnd : undefined;
    const status =
      m.status === 'completed' || m.status === 'cancelled' ? m.status : 'scheduled';
    meetings.push({
      id,
      ...(projectId ? { projectId } : {}),
      ...(maintenanceProjectId ? { maintenanceProjectId } : {}),
      title: str(m.title, 'Meeting', 240).trim() || 'Meeting',
      meetingDate: str(m.meetingDate, nowISO.slice(0, 10), 20),
      startTime,
      ...(endTime ? { endTime } : {}),
      durationMinutes: Math.max(5, Math.min(720, Math.round(num(m.durationMinutes, 60)))),
      location: str(m.location, '', 300),
      attendees: str(m.attendees, '', 500),
      notes: str(m.notes, '', 4000),
      status,
      googleEventId: typeof m.googleEventId === 'string' ? m.googleEventId.slice(0, 512) : undefined,
      googleSyncedAt: typeof m.googleSyncedAt === 'string' ? m.googleSyncedAt.slice(0, 64) : undefined,
      outlookEventId: typeof m.outlookEventId === 'string' ? m.outlookEventId.slice(0, 512) : undefined,
      outlookSyncedAt: typeof m.outlookSyncedAt === 'string' ? m.outlookSyncedAt.slice(0, 64) : undefined,
      createdAt: str(m.createdAt, nowISO, 64),
    });
  }

  const rawLogs = Array.isArray(obj.workLogs) ? obj.workLogs : [];
  const workLogs: DbWorkLog[] = [];
  const seenLogIds = new Set<string>();

  for (const item of rawLogs) {
    if (!item || typeof item !== 'object') continue;
    const l = item as Record<string, unknown>;
    const id = str(l.id, '', 120).trim();
    if (!id || seenLogIds.has(id)) continue;
    seenLogIds.add(id);
    const rawProjectId = typeof l.projectId === 'string' ? l.projectId.trim() : '';
    const projectId = rawProjectId && seenProjectIds.has(rawProjectId) ? rawProjectId : undefined;
    const rawMaintenanceId =
      typeof l.maintenanceProjectId === 'string' ? l.maintenanceProjectId.trim() : '';
    const maintenanceProjectId =
      !projectId && rawMaintenanceId && seenMaintenanceIds.has(rawMaintenanceId)
        ? rawMaintenanceId
        : undefined;
    const rawLinkedTaskId =
      typeof l.linkedTaskId === 'string' ? l.linkedTaskId.trim() : '';
    const linkedTaskId =
      rawLinkedTaskId && seenTaskIds.has(rawLinkedTaskId)
        ? rawLinkedTaskId
        : undefined;
    const rawTaskCategoryId =
      typeof l.taskCategoryId === 'string' ? l.taskCategoryId.trim() : '';
    const taskCategoryId =
      projectId &&
      rawTaskCategoryId &&
      seenProjectTaskCategoryProjectMap.get(rawTaskCategoryId) === projectId
        ? rawTaskCategoryId
        : undefined;
    const rawStart = typeof l.startTime === 'string' ? l.startTime.trim() : '';
    const startTime = timePattern.test(rawStart) ? rawStart : undefined;
    const rawEnd = typeof l.endTime === 'string' ? l.endTime.trim() : '';
    const endTime = timePattern.test(rawEnd) ? rawEnd : undefined;
    workLogs.push({
      id,
      ...(projectId ? { projectId } : {}),
      ...(maintenanceProjectId ? { maintenanceProjectId } : {}),
      ...(linkedTaskId ? { linkedTaskId } : {}),
      ...(taskCategoryId ? { taskCategoryId } : {}),
      title: str(l.title, 'Daily entry', 240),
      status: l.status === 'done' ? 'done' : 'doing',
      date: str(l.date, nowISO.slice(0, 10), 20),
      ...(startTime ? { startTime } : {}),
      ...(endTime ? { endTime } : {}),
      durationMinutes: Math.max(1, Math.round(num(l.durationMinutes, 60))),
      notes: str(l.notes, '', 4000),
      createdAt: str(l.createdAt, nowISO, 64),
    });
  }

  const rawReminders = Array.isArray(obj.reminders) ? obj.reminders : [];
  const reminders: DbReminderAlert[] = [];
  const seenReminderIds = new Set<string>();

  for (const item of rawReminders) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const id = str(r.id, '', 120).trim();
    if (!id || seenReminderIds.has(id)) continue;
    seenReminderIds.add(id);

    const rawDate = typeof r.remindDate === 'string' ? r.remindDate.trim() : '';
    const remindDate = isoDatePattern.test(rawDate) ? rawDate : nowISO.slice(0, 10);
    const rawTime = typeof r.remindTime === 'string' ? r.remindTime.trim() : '';
    const remindTime = timePattern.test(rawTime) ? rawTime : '09:00';
    const repeat: DbReminderRepeat =
      r.repeat === 'daily' || r.repeat === 'weekdays' || r.repeat === 'weekly'
        ? r.repeat
        : 'none';
    const rawTaskId = typeof r.taskId === 'string' ? r.taskId.trim() : '';
    const taskId = rawTaskId && seenTaskIds.has(rawTaskId) ? rawTaskId : undefined;
    const rawProjectId = typeof r.projectId === 'string' ? r.projectId.trim() : '';
    const projectId =
      rawProjectId && seenProjectIds.has(rawProjectId) ? rawProjectId : undefined;
    const tzOffset = Math.max(
      -840,
      Math.min(840, Math.round(num(r.timezoneOffsetMinutes, 0)))
    );

    reminders.push({
      id,
      title: str(r.title, 'Reminder', 200).trim() || 'Reminder',
      message: str(r.message, '', 2000),
      remindDate,
      remindTime,
      timezoneOffsetMinutes: tzOffset,
      repeat,
      enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
      ...(taskId ? { taskId } : {}),
      ...(projectId ? { projectId } : {}),
      ...(typeof r.lastSentAt === 'string' && r.lastSentAt.trim()
        ? { lastSentAt: r.lastSentAt.trim().slice(0, 64) }
        : {}),
      ...(typeof r.lastSentKey === 'string' && r.lastSentKey.trim()
        ? { lastSentKey: r.lastSentKey.trim().slice(0, 64) }
        : {}),
      createdAt: str(r.createdAt, nowISO, 64),
      updatedAt: str(r.updatedAt, nowISO, 64),
    });
  }

  const rawSettings =
    obj.settings && typeof obj.settings === 'object'
      ? (obj.settings as Record<string, unknown>)
      : {};
  const rawDigestTime =
    typeof rawSettings.dailyDigestTime === 'string'
      ? rawSettings.dailyDigestTime.trim()
      : '';
  const settings: DbNotificationSettings = {
    deadlineLeadDays: Math.max(0, Math.min(30, Math.round(num(rawSettings.deadlineLeadDays, DEFAULT_SETTINGS.deadlineLeadDays)))),
    budgetWarningPercent: Math.max(10, Math.min(100, Math.round(num(rawSettings.budgetWarningPercent, DEFAULT_SETTINGS.budgetWarningPercent)))),
    hoursPerManday: Math.max(
      1,
      Math.min(24, Math.round(num(rawSettings.hoursPerManday, DEFAULT_SETTINGS.hoursPerManday) * 10) / 10)
    ),
    notificationDurationMs: Math.max(
      500,
      Math.min(
        10000,
        Math.round(num(rawSettings.notificationDurationMs, DEFAULT_SETTINGS.notificationDurationMs))
      )
    ),
    externalCalendarSyncEnabled:
      typeof rawSettings.externalCalendarSyncEnabled === 'boolean'
        ? rawSettings.externalCalendarSyncEnabled
        : DEFAULT_SETTINGS.externalCalendarSyncEnabled,
    autoSyncGoogleCalendar:
      typeof rawSettings.autoSyncGoogleCalendar === 'boolean'
        ? rawSettings.autoSyncGoogleCalendar
        : DEFAULT_SETTINGS.autoSyncGoogleCalendar,
    autoSyncOutlookCalendar:
      typeof rawSettings.autoSyncOutlookCalendar === 'boolean'
        ? rawSettings.autoSyncOutlookCalendar
        : DEFAULT_SETTINGS.autoSyncOutlookCalendar,
    browserNotificationsEnabled:
      typeof rawSettings.browserNotificationsEnabled === 'boolean'
        ? rawSettings.browserNotificationsEnabled
        : DEFAULT_SETTINGS.browserNotificationsEnabled,
    backgroundTaskRemindersEnabled:
      typeof rawSettings.backgroundTaskRemindersEnabled === 'boolean'
        ? rawSettings.backgroundTaskRemindersEnabled
        : DEFAULT_SETTINGS.backgroundTaskRemindersEnabled,
    dailyDigestTime: timePattern.test(rawDigestTime)
      ? rawDigestTime
      : DEFAULT_SETTINGS.dailyDigestTime,
    timezoneOffsetMinutes: Math.max(
      -840,
      Math.min(840, Math.round(num(rawSettings.timezoneOffsetMinutes, DEFAULT_SETTINGS.timezoneOffsetMinutes)))
    ),
    remindPlannedTasksEnabled:
      typeof rawSettings.remindPlannedTasksEnabled === 'boolean'
        ? rawSettings.remindPlannedTasksEnabled
        : DEFAULT_SETTINGS.remindPlannedTasksEnabled,
    remindDeadlinesEnabled:
      typeof rawSettings.remindDeadlinesEnabled === 'boolean'
        ? rawSettings.remindDeadlinesEnabled
        : DEFAULT_SETTINGS.remindDeadlinesEnabled,
    remindMeetingsEnabled:
      typeof rawSettings.remindMeetingsEnabled === 'boolean'
        ? rawSettings.remindMeetingsEnabled
        : DEFAULT_SETTINGS.remindMeetingsEnabled,
    meetingLeadMinutes: Math.max(
      5,
      Math.min(240, Math.round(num(rawSettings.meetingLeadMinutes, DEFAULT_SETTINGS.meetingLeadMinutes)))
    ),
    remindVisitsEnabled:
      typeof rawSettings.remindVisitsEnabled === 'boolean'
        ? rawSettings.remindVisitsEnabled
        : DEFAULT_SETTINGS.remindVisitsEnabled,
    visitLeadMinutes: Math.max(
      5,
      Math.min(240, Math.round(num(rawSettings.visitLeadMinutes, DEFAULT_SETTINGS.visitLeadMinutes)))
    ),
    defaultProjectBudget: Math.max(
      0,
      Math.round(num(rawSettings.defaultProjectBudget, DEFAULT_SETTINGS.defaultProjectBudget))
    ),
    defaultMandayCost: Math.max(
      0,
      Math.round(num(rawSettings.defaultMandayCost, DEFAULT_SETTINGS.defaultMandayCost))
    ),
    defaultExpenseAmount: Math.max(
      0,
      Math.round(num(rawSettings.defaultExpenseAmount, DEFAULT_SETTINGS.defaultExpenseAmount))
    ),
    defaultVisitCarGasCost: Math.max(
      0,
      Math.round(
        num(
          rawSettings.defaultVisitCarGasCost ?? rawSettings.defaultVisitGasCost,
          DEFAULT_SETTINGS.defaultVisitCarGasCost
        )
      )
    ),
    defaultVisitMotorcycleGasCost: Math.max(
      0,
      Math.round(
        num(
          rawSettings.defaultVisitMotorcycleGasCost,
          DEFAULT_SETTINGS.defaultVisitMotorcycleGasCost
        )
      )
    ),
    defaultVisitTollCost: Math.max(
      0,
      Math.round(num(rawSettings.defaultVisitTollCost, DEFAULT_SETTINGS.defaultVisitTollCost))
    ),
  };

  const dismissedAlertIds = Array.isArray(obj.dismissedAlertIds)
    ? Array.from(
        new Set(
          obj.dismissedAlertIds
            .filter((x): x is string => typeof x === 'string' && x.length <= 200)
        )
      )
    : [];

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
    reminders,
    settings,
    dismissedAlertIds,
  };
}

const writeWorkspaceTransaction = db.transaction((state: DbWorkspaceState) => {
  const nowISO = new Date().toISOString();

  const existingReminderMeta = new Map<
    string,
    { remindDate: string; remindTime: string; repeat: string; lastSentAt: string | null; lastSentKey: string | null }
  >();
  const existingReminderRows = db
    .prepare(
      'SELECT id, remind_date, remind_time, repeat, last_sent_at, last_sent_key FROM reminder_alerts'
    )
    .all() as Array<{
    id: string;
    remind_date: string;
    remind_time: string;
    repeat: string;
    last_sent_at: string | null;
    last_sent_key: string | null;
  }>;
  for (const row of existingReminderRows) {
    existingReminderMeta.set(row.id, {
      remindDate: row.remind_date,
      remindTime: row.remind_time,
      repeat: row.repeat,
      lastSentAt: row.last_sent_at,
      lastSentKey: row.last_sent_key,
    });
  }

  db.prepare('DELETE FROM reminder_alerts').run();
  db.prepare('DELETE FROM daily_tasks').run();
  db.prepare('DELETE FROM tasks').run();
  db.prepare('DELETE FROM project_task_categories').run();
  db.prepare('DELETE FROM task_category_templates').run();
  db.prepare('DELETE FROM expenses').run();
  db.prepare('DELETE FROM project_budget_allocations').run();
  db.prepare('DELETE FROM visits').run();
  db.prepare('DELETE FROM meetings').run();
  db.prepare('DELETE FROM work_logs').run();
  db.prepare('DELETE FROM projects').run();
  db.prepare('DELETE FROM maintenance_projects').run();
  db.prepare('DELETE FROM project_categories').run();

  const insertCategory = db.prepare(`
    INSERT INTO project_categories
    (id, name, code_prefix, color, created_at, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  state.projectCategories.forEach((cat, idx) => {
    insertCategory.run(
      cat.id,
      cat.name,
      cat.codePrefix,
      cat.color,
      cat.createdAt,
      idx
    );
  });

  const insertProject = db.prepare(`
    INSERT INTO projects
    (id, code, name, client_or_dept, track, status, budget_limit, budget_transport, budget_labour, allocated_mandays,
     mandays_as_budget_enabled, mandays_budget_allocation_id, mandays_unit_cost, description, start_date, target_end_date, accent_color, created_at, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  state.projects.forEach((p, idx) => {
    insertProject.run(
      p.id,
      p.code,
      p.name,
      p.clientOrDept,
      p.track,
      p.status,
      p.budgetLimit,
      p.budgetTransport,
      p.budgetLabour,
      p.allocatedMandays,
      p.mandaysAsBudgetEnabled ? 1 : 0,
      p.mandaysBudgetAllocationId ?? null,
      typeof p.mandaysUnitCost === 'number' && Number.isFinite(p.mandaysUnitCost)
        ? Math.max(0, Math.round(p.mandaysUnitCost))
        : 850000,
      p.description,
      p.startDate,
      p.targetEndDate,
      p.accentColor,
      p.createdAt,
      idx
    );
  });

  const insertMaintenanceProject = db.prepare(`
    INSERT INTO maintenance_projects
    (id, code, name, client_or_site, notes, created_at, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  state.maintenanceProjects.forEach((m, idx) => {
    insertMaintenanceProject.run(
      m.id,
      m.code,
      m.name,
      m.clientOrSite,
      m.notes,
      m.createdAt,
      idx
    );
  });

  const insertProjectTaskCategory = db.prepare(`
    INSERT INTO project_task_categories
    (id, project_id, name, color, created_at, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  state.projectTaskCategories.forEach((tc, idx) => {
    insertProjectTaskCategory.run(
      tc.id,
      tc.projectId,
      tc.name,
      tc.color,
      tc.createdAt,
      idx
    );
  });

  const insertProjectBudgetAllocation = db.prepare(`
    INSERT INTO project_budget_allocations
    (id, project_id, name, allocated_amount, color, created_at, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  state.projectBudgetAllocations.forEach((ba, idx) => {
    insertProjectBudgetAllocation.run(
      ba.id,
      ba.projectId,
      ba.name,
      ba.allocatedAmount,
      ba.color,
      ba.createdAt,
      idx
    );
  });

  const insertTaskCategoryTemplate = db.prepare(`
    INSERT INTO task_category_templates
    (id, name, description, categories_json, created_at, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  state.taskCategoryTemplates.forEach((tpl, idx) => {
    insertTaskCategoryTemplate.run(
      tpl.id,
      tpl.name,
      tpl.description,
      JSON.stringify(tpl.categories),
      tpl.createdAt,
      idx
    );
  });

  const insertTask = db.prepare(`
    INSERT INTO tasks
    (id, project_id, maintenance_project_id, task_category_id, title, notes, priority, status, plan_date, plan_dates, deadline_date,
     google_event_id, google_synced_at, outlook_event_id, outlook_synced_at, created_at, completed_at, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  state.tasks.forEach((t, idx) => {
    const normalizedPlanDates = Array.isArray(t.planDates)
      ? t.planDates
      : t.planDate
        ? [t.planDate]
        : [];
    insertTask.run(
      t.id,
      t.projectId ? t.projectId : null,
      t.maintenanceProjectId ?? null,
      t.taskCategoryId ?? null,
      t.title,
      t.notes,
      t.priority,
      t.status,
      normalizedPlanDates[0] ?? t.planDate ?? '',
      JSON.stringify(normalizedPlanDates),
      t.deadlineDate ?? '',
      t.googleEventId ?? null,
      t.googleSyncedAt ?? null,
      t.outlookEventId ?? null,
      t.outlookSyncedAt ?? null,
      t.createdAt,
      t.completedAt ?? null,
      idx
    );
  });

  const insertDailyTask = db.prepare(`
    INSERT INTO daily_tasks
    (id, date, title, notes, priority, done, project_id, maintenance_project_id, linked_task_id, created_at, completed_at, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  state.dailyTasks.forEach((d, idx) => {
    insertDailyTask.run(
      d.id,
      d.date,
      d.title,
      d.notes,
      d.priority,
      d.done ? 1 : 0,
      d.projectId ?? null,
      d.maintenanceProjectId ?? null,
      d.linkedTaskId ?? null,
      d.createdAt,
      d.completedAt ?? null,
      idx
    );
  });

  const insertExpense = db.prepare(`
    INSERT INTO expenses
    (id, project_id, budget_allocation_id, title, category, amount, date, notes, linked_visit_id, created_at, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  state.expenses.forEach((e, idx) => {
    insertExpense.run(
      e.id,
      e.projectId,
      e.budgetAllocationId ?? null,
      e.title,
      e.category,
      e.amount,
      e.date,
      e.notes,
      e.linkedVisitId ?? null,
      e.createdAt,
      idx
    );
  });

  const insertVisit = db.prepare(`
    INSERT INTO visits
    (id, project_id, customer_name, location, visit_date, visit_time, purpose, status,
     vehicle_type, gas_cost, toll_cost, linked_expense_id,
     google_event_id, google_synced_at, outlook_event_id, outlook_synced_at, created_at, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  state.visits.forEach((v, idx) => {
    insertVisit.run(
      v.id,
      v.projectId,
      v.customerName,
      v.location,
      v.visitDate,
      v.visitTime,
      v.purpose,
      v.status,
      v.vehicleType,
      v.gasCost,
      v.tollCost,
      v.linkedExpenseId ?? null,
      v.googleEventId ?? null,
      v.googleSyncedAt ?? null,
      v.outlookEventId ?? null,
      v.outlookSyncedAt ?? null,
      v.createdAt,
      idx
    );
  });

  const insertMeeting = db.prepare(`
    INSERT INTO meetings
    (id, project_id, maintenance_project_id, title, meeting_date, start_time, end_time,
     duration_minutes, location, attendees, notes, status,
     google_event_id, google_synced_at, outlook_event_id, outlook_synced_at, created_at, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  state.meetings.forEach((m, idx) => {
    insertMeeting.run(
      m.id,
      m.projectId ?? null,
      m.maintenanceProjectId ?? null,
      m.title,
      m.meetingDate,
      m.startTime,
      m.endTime ?? null,
      m.durationMinutes,
      m.location,
      m.attendees,
      m.notes,
      m.status,
      m.googleEventId ?? null,
      m.googleSyncedAt ?? null,
      m.outlookEventId ?? null,
      m.outlookSyncedAt ?? null,
      m.createdAt,
      idx
    );
  });

  const insertWorkLog = db.prepare(`
    INSERT INTO work_logs
    (id, project_id, maintenance_project_id, linked_task_id, task_category_id, title, status, date, start_time, end_time, duration_minutes, notes, created_at, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  state.workLogs.forEach((l, idx) => {
    insertWorkLog.run(
      l.id,
      l.projectId ?? null,
      l.maintenanceProjectId ?? null,
      l.linkedTaskId ?? null,
      l.taskCategoryId ?? null,
      l.title,
      l.status,
      l.date,
      l.startTime ?? null,
      l.endTime ?? null,
      l.durationMinutes,
      l.notes,
      l.createdAt,
      idx
    );
  });

  const insertReminder = db.prepare(`
    INSERT INTO reminder_alerts
    (id, title, message, remind_date, remind_time, timezone_offset_minutes, repeat, enabled, task_id, project_id, last_sent_at, last_sent_key, created_at, updated_at, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  state.reminders.forEach((rem, idx) => {
    const prevMeta = existingReminderMeta.get(rem.id);
    const sameSchedule =
      prevMeta &&
      prevMeta.remindDate === rem.remindDate &&
      prevMeta.remindTime === rem.remindTime &&
      prevMeta.repeat === rem.repeat;
    const effectiveLastSentAt = rem.lastSentAt ?? (sameSchedule ? prevMeta?.lastSentAt ?? null : null);
    const effectiveLastSentKey = rem.lastSentKey ?? (sameSchedule ? prevMeta?.lastSentKey ?? null : null);

    insertReminder.run(
      rem.id,
      rem.title,
      rem.message,
      rem.remindDate,
      rem.remindTime,
      rem.timezoneOffsetMinutes,
      rem.repeat,
      rem.enabled ? 1 : 0,
      rem.taskId ?? null,
      rem.projectId ?? null,
      effectiveLastSentAt,
      effectiveLastSentKey,
      rem.createdAt,
      rem.updatedAt,
      idx
    );
  });

  const upsertSetting = db.prepare(`
    INSERT INTO app_settings (key, value_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      value_json = excluded.value_json,
      updated_at = excluded.updated_at
  `);

  upsertSetting.run('notification_settings', JSON.stringify(state.settings), nowISO);
  upsertSetting.run('dismissed_alert_ids', JSON.stringify(state.dismissedAlertIds), nowISO);
  upsertSetting.run('workspace_initialized', 'true', nowISO);
});

export function writeWorkspaceToDb(rawPayload: unknown): DbWorkspaceState {
  const clean = sanitizeWorkspacePayload(rawPayload);
  writeWorkspaceTransaction(clean);
  return clean;
}

// ---- Web Push & Reminder Delivery Persistence ----

export function getOrCreateVapidKeys(generateFn: () => VapidKeyPair): VapidKeyPair {
  const row = db
    .prepare("SELECT value_json FROM app_settings WHERE key = 'vapid_keys'")
    .get() as { value_json: string } | undefined;

  if (row) {
    try {
      const parsed = JSON.parse(row.value_json) as Partial<VapidKeyPair>;
      if (
        typeof parsed.publicKey === 'string' &&
        parsed.publicKey.trim() &&
        typeof parsed.privateKey === 'string' &&
        parsed.privateKey.trim()
      ) {
        return {
          publicKey: parsed.publicKey.trim(),
          privateKey: parsed.privateKey.trim(),
        };
      }
    } catch {
      // Fall through to regenerate
    }
  }

  const generated = generateFn();
  db.prepare(
    `INSERT INTO app_settings (key, value_json, updated_at)
     VALUES ('vapid_keys', ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       value_json = excluded.value_json,
       updated_at = excluded.updated_at`
  ).run(JSON.stringify(generated), new Date().toISOString());
  return generated;
}

interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string;
  timezone_offset_minutes: number;
  created_at: string;
  last_used_at: string | null;
}

function mapPushSubscriptionRow(row: PushSubscriptionRow): StoredPushSubscription {
  return {
    id: row.id,
    userId: row.user_id,
    endpoint: row.endpoint,
    p256dh: row.p256dh,
    auth: row.auth,
    userAgent: row.user_agent || '',
    timezoneOffsetMinutes: Number.isFinite(row.timezone_offset_minutes)
      ? Math.round(row.timezone_offset_minutes)
      : 0,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at ?? undefined,
  };
}

export function upsertPushSubscription(sub: StoredPushSubscription): StoredPushSubscription {
  db.prepare(
    `INSERT INTO push_subscriptions
     (id, user_id, endpoint, p256dh, auth, user_agent, timezone_offset_minutes, created_at, last_used_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET
       user_id = excluded.user_id,
       p256dh = excluded.p256dh,
       auth = excluded.auth,
       user_agent = excluded.user_agent,
       timezone_offset_minutes = excluded.timezone_offset_minutes,
       last_used_at = excluded.last_used_at`
  ).run(
    sub.id,
    sub.userId,
    sub.endpoint,
    sub.p256dh,
    sub.auth,
    sub.userAgent,
    sub.timezoneOffsetMinutes,
    sub.createdAt,
    sub.lastUsedAt ?? null
  );
  const row = db
    .prepare('SELECT * FROM push_subscriptions WHERE endpoint = ?')
    .get(sub.endpoint) as PushSubscriptionRow;
  return mapPushSubscriptionRow(row);
}

export function deletePushSubscriptionByEndpoint(userId: string, endpoint: string): boolean {
  const info = db
    .prepare('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?')
    .run(userId, endpoint);
  return info.changes > 0;
}

export function deletePushSubscriptionById(id: string): void {
  db.prepare('DELETE FROM push_subscriptions WHERE id = ?').run(id);
}

export function listPushSubscriptionsForUser(userId: string): StoredPushSubscription[] {
  const rows = db
    .prepare('SELECT * FROM push_subscriptions WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId) as PushSubscriptionRow[];
  return rows.map(mapPushSubscriptionRow);
}

export function listAllActivePushSubscriptions(): StoredPushSubscription[] {
  const rows = db
    .prepare('SELECT * FROM push_subscriptions ORDER BY created_at DESC')
    .all() as PushSubscriptionRow[];
  return rows.map(mapPushSubscriptionRow);
}

export function touchPushSubscriptionLastUsed(id: string, iso: string): void {
  db.prepare('UPDATE push_subscriptions SET last_used_at = ? WHERE id = ?').run(iso, id);
}

export function markReminderAlertSent(id: string, sentAtIso: string, sentKey: string): void {
  db.prepare(
    'UPDATE reminder_alerts SET last_sent_at = ?, last_sent_key = ? WHERE id = ?'
  ).run(sentAtIso, sentKey, id);
}

export function hasPushDeliveryBeenSent(deliveryKey: string): boolean {
  const row = db
    .prepare('SELECT delivery_key FROM push_delivery_log WHERE delivery_key = ?')
    .get(deliveryKey) as { delivery_key: string } | undefined;
  return Boolean(row);
}

export function recordPushDeliverySent(deliveryKey: string, sentAtIso: string): void {
  db.prepare(
    `INSERT INTO push_delivery_log (delivery_key, sent_at)
     VALUES (?, ?)
     ON CONFLICT(delivery_key) DO UPDATE SET sent_at = excluded.sent_at`
  ).run(deliveryKey, sentAtIso);
}

export function pruneOldPushDeliveryLogs(olderThanIso: string): void {
  db.prepare('DELETE FROM push_delivery_log WHERE sent_at < ?').run(olderThanIso);
}

let bootLogged = false;

export function initDatabase(): DatabaseInitResult {
  // Re-run pending migrations & schema drift check idempotently if called explicitly
  const { schemaVersion, appliedMigrations } = runSchemaMigrations(db);
  const addedColumns = syncExpectedColumns(db);
  const tableRows = db
    .prepare(
      `SELECT name FROM sqlite_master
       WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
       ORDER BY name ASC`
    )
    .all() as Array<{ name: string }>;

  const result: DatabaseInitResult = {
    dbPath: initialBootResult.dbPath,
    existedBefore: initialBootResult.existedBefore,
    integrityOk: initialBootResult.integrityOk,
    schemaVersion,
    appliedMigrations: Array.from(
      new Set([...initialBootResult.appliedMigrations, ...appliedMigrations])
    ),
    addedColumns: Array.from(
      new Set([...initialBootResult.addedColumns, ...addedColumns])
    ),
    tablesVerified: tableRows.map((t) => t.name),
  };

  if (!bootLogged) {
    bootLogged = true;
    const modeLabel = result.existedBefore
      ? 'Verified existing SQLite database'
      : 'Created new SQLite database';
    const migrationNote =
      result.appliedMigrations.length > 0
        ? `, applied migrations: [${result.appliedMigrations.join(', ')}]`
        : '';
    const columnNote =
      result.addedColumns.length > 0
        ? `, auto-added columns: [${result.addedColumns.join(', ')}]`
        : '';
    console.log(
      `[SQLite] ${modeLabel} at ${result.dbPath} (schema v${result.schemaVersion}, ${result.tablesVerified.length} tables${migrationNote}${columnNote})`
    );
  }

  return result;
}

// Allow standalone verification/migration via `npm run db:check`
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const summary = initDatabase();
  console.log(JSON.stringify(summary, null, 2));
}
