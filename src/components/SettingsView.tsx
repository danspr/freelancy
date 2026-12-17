import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Bell,
  Calendar,
  ChevronRight,
  Edit2,
  FolderKanban,
  KeyRound,
  Layers,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import {
  LocalUser,
  MaintenanceProject,
  NotificationSettings,
  OutlookUser,
  Project,
  ProjectCategory,
  TaskCategoryTemplate,
  TaskCategoryTemplateItem,
  WorkspaceSection,
} from '../types';
import { changeOwnPassword } from '../services/localAuth';
import { formatCurrency } from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { useNotifications } from '../utils/notifications';
import { FormattedNumberInput } from './FormattedNumberInput';
import { GoogleSignInButton } from './GoogleSignInButton';
import { MicrosoftSignInButton } from './MicrosoftSignInButton';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  currentUser: LocalUser;
  googleUser: User | null;
  googleConnected: boolean;
  isGoogleLoggingIn: boolean;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onRefreshGoogleEvents: () => void;
  outlookUser: OutlookUser | null;
  outlookConnected: boolean;
  isOutlookLoggingIn: boolean;
  outlookConfigured: boolean;
  outlookRedirectUri: string;
  onOutlookSignIn: () => void;
  onOutlookSignOut: () => void;
  onRefreshOutlookEvents: () => void;
  isSyncingCalendar: boolean;
  calendarStatusMessage: string | null;
  settings: NotificationSettings;
  onUpdateSettings: (next: Partial<NotificationSettings>) => void;
  projectCategories: ProjectCategory[];
  projects: Project[];
  onAddProjectCategory: (data: Omit<ProjectCategory, 'id' | 'createdAt'>) => void;
  onUpdateProjectCategory: (
    id: string,
    data: Omit<ProjectCategory, 'id' | 'createdAt'>
  ) => void;
  onDeleteProjectCategory: (category: ProjectCategory) => void;
  taskCategoryTemplates: TaskCategoryTemplate[];
  onAddTaskCategoryTemplate: (
    data: Omit<TaskCategoryTemplate, 'id' | 'createdAt'>
  ) => void;
  onUpdateTaskCategoryTemplate: (
    id: string,
    data: Omit<TaskCategoryTemplate, 'id' | 'createdAt'>
  ) => void;
  onDeleteTaskCategoryTemplate: (template: TaskCategoryTemplate) => void;
  maintenanceProjects: MaintenanceProject[];
  onAddMaintenanceProject: (
    data: Omit<MaintenanceProject, 'id' | 'createdAt'>
  ) => void;
  onUpdateMaintenanceProject: (
    id: string,
    data: Omit<MaintenanceProject, 'id' | 'createdAt'>
  ) => void;
  onDeleteMaintenanceProject: (project: MaintenanceProject) => void;
  onLogout: () => void;
  onOpenUsersAccess?: () => void;
  isPushSupported?: boolean;
  devicePushSubscribed?: boolean;
  pushBusy?: boolean;
  onEnableBackgroundPush?: () => Promise<boolean>;
  onDisableBackgroundPush?: () => Promise<void>;
  onSendTestPush?: () => Promise<void>;
  onOpenReminders?: () => void;
}

const SECTION_NAMES: Record<WorkspaceSection, string> = {
  dashboard: 'Dashboard',
  projects: 'Projects',
  daily_tasks: 'Daily Task',
  tasks: 'All Tasks',
  calendar: 'Calendar Timeline',
  visits: 'Customer Visits',
  budgets: 'Budgets & Expenses',
  logs: 'Work Log & Reports',
  settings: 'Settings',
  users: 'Access & Users',
};

const CATEGORY_SWATCHES = [
  '#2563eb',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#e11d48',
  '#0891b2',
  '#475569',
];

type MobileDetailItem =
  | { type: 'category'; id: string }
  | { type: 'task_template'; id: string }
  | { type: 'maintenance'; id: string }
  | null;

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  googleUser,
  googleConnected,
  isGoogleLoggingIn,
  onGoogleSignIn,
  onGoogleSignOut,
  onRefreshGoogleEvents,
  outlookUser,
  outlookConnected,
  isOutlookLoggingIn,
  outlookConfigured,
  outlookRedirectUri,
  onOutlookSignIn,
  onOutlookSignOut,
  onRefreshOutlookEvents,
  isSyncingCalendar,
  calendarStatusMessage,
  settings,
  onUpdateSettings,
  projectCategories,
  projects,
  onAddProjectCategory,
  onUpdateProjectCategory,
  onDeleteProjectCategory,
  taskCategoryTemplates,
  onAddTaskCategoryTemplate,
  onUpdateTaskCategoryTemplate,
  onDeleteTaskCategoryTemplate,
  maintenanceProjects,
  onAddMaintenanceProject,
  onUpdateMaintenanceProject,
  onDeleteMaintenanceProject,
  onLogout,
  onOpenUsersAccess,
  isPushSupported = false,
  devicePushSubscribed = false,
  pushBusy = false,
  onEnableBackgroundPush,
  onDisableBackgroundPush,
  onSendTestPush,
  onOpenReminders,
}) => {
  const { notifyError, notifyInfo, notifySuccess, setBackgroundBusy } =
    useNotifications();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const [draftProjectBudget, setDraftProjectBudget] = useState<number | ''>(
    settings.defaultProjectBudget
  );
  const [draftMandayCost, setDraftMandayCost] = useState<number | ''>(
    settings.defaultMandayCost ?? 850000
  );
  const [draftExpenseAmount, setDraftExpenseAmount] = useState<number | ''>(
    settings.defaultExpenseAmount
  );
  const [draftVisitCarGasCost, setDraftVisitCarGasCost] = useState<number | ''>(
    settings.defaultVisitCarGasCost
  );
  const [draftVisitMotorcycleGasCost, setDraftVisitMotorcycleGasCost] = useState<
    number | ''
  >(settings.defaultVisitMotorcycleGasCost);
  const [draftVisitTollCost, setDraftVisitTollCost] = useState<number | ''>(
    settings.defaultVisitTollCost
  );
  const [draftHoursPerManday, setDraftHoursPerManday] = useState<string>(
    String(settings.hoursPerManday || 8)
  );
  const [draftNotificationSeconds, setDraftNotificationSeconds] = useState<string>(
    String(Number(((settings.notificationDurationMs ?? 1500) / 1000).toFixed(1)))
  );

  // Project Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catPrefix, setCatPrefix] = useState('');
  const [catColor, setCatColor] = useState('#2563eb');
  const [catError, setCatError] = useState('');

  // Task Category Template modal state
  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplDescription, setTplDescription] = useState('');
  const [tplItems, setTplItems] = useState<TaskCategoryTemplateItem[]>([]);
  const [tplError, setTplError] = useState('');

  // Maintenance Project modal state
  const [mntFormOpen, setMntFormOpen] = useState(false);
  const [editingMntId, setEditingMntId] = useState<string | null>(null);
  const [mntCode, setMntCode] = useState('');
  const [mntName, setMntName] = useState('');
  const [mntClientOrSite, setMntClientOrSite] = useState('');
  const [mntNotes, setMntNotes] = useState('');
  const [mntError, setMntError] = useState('');

  // Mobile fullscreen form modals & detail subpage
  const [defaultsModalOpen, setDefaultsModalOpen] = useState(false);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [mobileDetail, setMobileDetail] = useState<MobileDetailItem>(null);

  useBodyScrollLock(
    catModalOpen ||
      tplModalOpen ||
      mntFormOpen ||
      defaultsModalOpen ||
      rulesModalOpen ||
      passwordModalOpen
  );

  useEffect(() => {
    setDraftProjectBudget(settings.defaultProjectBudget);
  }, [settings.defaultProjectBudget]);

  useEffect(() => {
    setDraftMandayCost(settings.defaultMandayCost ?? 850000);
  }, [settings.defaultMandayCost]);

  useEffect(() => {
    setDraftExpenseAmount(settings.defaultExpenseAmount);
  }, [settings.defaultExpenseAmount]);

  useEffect(() => {
    setDraftVisitCarGasCost(settings.defaultVisitCarGasCost);
  }, [settings.defaultVisitCarGasCost]);

  useEffect(() => {
    setDraftVisitMotorcycleGasCost(settings.defaultVisitMotorcycleGasCost);
  }, [settings.defaultVisitMotorcycleGasCost]);

  useEffect(() => {
    setDraftVisitTollCost(settings.defaultVisitTollCost);
  }, [settings.defaultVisitTollCost]);

  useEffect(() => {
    setDraftHoursPerManday(String(settings.hoursPerManday || 8));
  }, [settings.hoursPerManday]);

  useEffect(() => {
    setDraftNotificationSeconds(
      String(Number(((settings.notificationDurationMs ?? 1500) / 1000).toFixed(1)))
    );
  }, [settings.notificationDurationMs]);

  const isViewer = currentUser.role === 'viewer';

  const openNewCategoryModal = () => {
    if (isViewer) return;
    setEditingCatId(null);
    setCatName('');
    setCatPrefix('');
    setCatColor('#2563eb');
    setCatError('');
    setCatModalOpen(true);
  };

  const openEditCategoryModal = (cat: ProjectCategory) => {
    if (isViewer) return;
    setEditingCatId(cat.id);
    setCatName(cat.name);
    setCatPrefix(cat.codePrefix);
    setCatColor(cat.color || '#2563eb');
    setCatError('');
    setCatModalOpen(true);
  };

  const closeCategoryModal = () => {
    setCatModalOpen(false);
    setEditingCatId(null);
    setCatError('');
  };

  const handleCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer) return;
    const cleanName = catName.trim();
    if (!cleanName) {
      setCatError('Category name is required.');
      return;
    }
    const cleanPrefix =
      catPrefix
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
        .slice(0, 12) ||
      cleanName
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 3)
        .toUpperCase() ||
      'CAT';

    const payload = {
      name: cleanName,
      codePrefix: cleanPrefix,
      color: catColor,
    };
    if (editingCatId) {
      onUpdateProjectCategory(editingCatId, payload);
    } else {
      onAddProjectCategory(payload);
    }
    closeCategoryModal();
  };

  const openNewTemplateModal = () => {
    if (isViewer) return;
    setEditingTplId(null);
    setTplName('');
    setTplDescription('');
    setTplItems([
      { name: 'Documentation', color: CATEGORY_SWATCHES[0] },
      { name: 'Implementation', color: CATEGORY_SWATCHES[1] },
    ]);
    setTplError('');
    setTplModalOpen(true);
  };

  const openEditTemplateModal = (tpl: TaskCategoryTemplate) => {
    if (isViewer) return;
    setEditingTplId(tpl.id);
    setTplName(tpl.name);
    setTplDescription(tpl.description);
    setTplItems(
      tpl.categories.length > 0
        ? tpl.categories.map((c) => ({ ...c }))
        : [{ name: '', color: CATEGORY_SWATCHES[0] }]
    );
    setTplError('');
    setTplModalOpen(true);
  };

  const closeTemplateModal = () => {
    setTplModalOpen(false);
    setEditingTplId(null);
    setTplError('');
  };

  const handleAddTemplateRow = () => {
    const nextColor =
      CATEGORY_SWATCHES[tplItems.length % CATEGORY_SWATCHES.length] || '#2563eb';
    setTplItems((prev) => [...prev, { name: '', color: nextColor }]);
  };

  const handleUpdateTemplateRow = (
    index: number,
    patch: Partial<TaskCategoryTemplateItem>
  ) => {
    setTplItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  };

  const handleRemoveTemplateRow = (index: number) => {
    setTplItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleTemplateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer) return;
    const cleanName = tplName.trim();
    if (!cleanName) {
      setTplError('Template name is required.');
      return;
    }
    const seenNames = new Set<string>();
    const cleanCategories: TaskCategoryTemplateItem[] = [];
    for (const item of tplItems) {
      const catName = item.name.trim().slice(0, 60);
      if (!catName) continue;
      const lower = catName.toLowerCase();
      if (seenNames.has(lower)) continue;
      seenNames.add(lower);
      cleanCategories.push({
        name: catName,
        color: /^#[0-9a-fA-F]{6}$/.test(item.color) ? item.color : '#2563eb',
      });
    }
    if (cleanCategories.length === 0) {
      setTplError('Add at least one task category to this template.');
      return;
    }

    const payload = {
      name: cleanName.slice(0, 80),
      description: tplDescription.trim().slice(0, 300),
      categories: cleanCategories,
    };
    if (editingTplId) {
      onUpdateTaskCategoryTemplate(editingTplId, payload);
    } else {
      onAddTaskCategoryTemplate(payload);
    }
    closeTemplateModal();
  };

  const openNewMaintenanceForm = () => {
    if (isViewer) return;
    setEditingMntId(null);
    setMntCode(`MNT-${String(maintenanceProjects.length + 1).padStart(2, '0')}`.slice(0, 50));
    setMntName('');
    setMntClientOrSite('');
    setMntNotes('');
    setMntError('');
    setMntFormOpen(true);
  };

  const openEditMaintenanceForm = (project: MaintenanceProject) => {
    if (isViewer) return;
    setEditingMntId(project.id);
    setMntCode(project.code.slice(0, 50));
    setMntName(project.name);
    setMntClientOrSite(project.clientOrSite);
    setMntNotes(project.notes);
    setMntError('');
    setMntFormOpen(true);
  };

  const closeMaintenanceForm = () => {
    setMntFormOpen(false);
    setEditingMntId(null);
    setMntError('');
  };

  const handleMaintenanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer) return;
    if (!mntName.trim()) {
      setMntError('Maintenance project name is required.');
      return;
    }
    const trimmedCode = mntCode.trim().slice(0, 50);
    const payload = {
      code:
        trimmedCode ||
        `MNT-${String(maintenanceProjects.length + 1).padStart(2, '0')}`,
      name: mntName.trim(),
      clientOrSite: mntClientOrSite.trim(),
      notes: mntNotes.trim(),
    };
    if (editingMntId) {
      onUpdateMaintenanceProject(editingMntId, payload);
    } else {
      onAddMaintenanceProject(payload);
    }
    closeMaintenanceForm();
  };

  const handleResetCostDefaults = () => {
    if (isViewer) return;
    onUpdateSettings({
      defaultProjectBudget: 10000000,
      defaultMandayCost: 850000,
      defaultExpenseAmount: 0,
      defaultVisitCarGasCost: 50000,
      defaultVisitMotorcycleGasCost: 20000,
      defaultVisitTollCost: 0,
    });
  };

  const handleToggleBrowserAlerts = async () => {
    if (!settings.browserNotificationsEnabled && typeof Notification !== 'undefined') {
      if (isPushSupported && onEnableBackgroundPush) {
        await onEnableBackgroundPush();
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        notifyError(
          'Browser notifications blocked',
          'Allow notifications in your browser site settings to receive desktop alerts.'
        );
      }
      onUpdateSettings({ browserNotificationsEnabled: perm === 'granted' });
    } else {
      if (devicePushSubscribed && onDisableBackgroundPush) {
        await onDisableBackgroundPush();
      }
      onUpdateSettings({
        browserNotificationsEnabled: false,
      });
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);
    if (newPassword.length < 6) {
      setPasswordStatus({
        type: 'error',
        text: 'New password must be at least 6 characters.',
      });
      notifyError('Password update failed', 'New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordStatus({
        type: 'error',
        text: 'New password confirmation does not match.',
      });
      notifyError('Password update failed', 'New password confirmation does not match.');
      return;
    }

    setSavingPassword(true);
    setBackgroundBusy('change-password', true);
    try {
      await changeOwnPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordStatus({
        type: 'success',
        text: 'Your password has been updated.',
      });
      notifySuccess('Password updated', 'Your local workspace password was changed.');
      setPasswordModalOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update password.';
      setPasswordStatus({
        type: 'error',
        text: msg,
      });
      notifyError('Password update failed', msg);
    } finally {
      setSavingPassword(false);
      setBackgroundBusy('change-password', false);
    }
  };

  const selectedMobileCategory =
    mobileDetail?.type === 'category'
      ? projectCategories.find((c) => c.id === mobileDetail.id) ?? null
      : null;

  const selectedMobileTaskTemplate =
    mobileDetail?.type === 'task_template'
      ? taskCategoryTemplates.find((t) => t.id === mobileDetail.id) ?? null
      : null;

  const selectedMobileMaintenance =
    mobileDetail?.type === 'maintenance'
      ? maintenanceProjects.find((m) => m.id === mobileDetail.id) ?? null
      : null;

  const isMobileDetailActive = Boolean(
    selectedMobileCategory || selectedMobileTaskTemplate || selectedMobileMaintenance
  );

  return (
    <div className="space-y-6">
      {/* Mobile Detail Subpage */}
      {isMobileDetailActive && (
        <div className="md:hidden space-y-4">
          <button
            type="button"
            onClick={() => setMobileDetail(null)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Settings</span>
          </button>

          {selectedMobileCategory && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
              <div className="flex items-start gap-3">
                <span
                  className="mt-1 h-4 w-4 rounded shrink-0 border border-slate-200"
                  style={{ backgroundColor: selectedMobileCategory.color || '#2563eb' }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-mono font-semibold text-slate-500">
                    Prefix: {selectedMobileCategory.codePrefix}
                  </div>
                  <h2 className="mt-0.5 font-display text-lg font-bold text-slate-900">
                    {selectedMobileCategory.name}
                  </h2>
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Linked Projects</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {projects.filter((p) => p.track === selectedMobileCategory.id).length}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Badge Color</span>
                  <span className="font-mono text-slate-700">
                    {selectedMobileCategory.color}
                  </span>
                </div>
              </div>

              {!isViewer && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openEditCategoryModal(selectedMobileCategory)}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    disabled={projectCategories.length <= 1}
                    onClick={() => {
                      onDeleteProjectCategory(selectedMobileCategory);
                      setMobileDetail(null);
                    }}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {selectedMobileTaskTemplate && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
              <div>
                <div className="font-mono text-xs font-semibold text-slate-500">
                  {selectedMobileTaskTemplate.categories.length}{' '}
                  {selectedMobileTaskTemplate.categories.length === 1
                    ? 'task category'
                    : 'task categories'}
                </div>
                <h2 className="mt-0.5 font-display text-lg font-bold text-slate-900 break-words">
                  {selectedMobileTaskTemplate.name}
                </h2>
                {selectedMobileTaskTemplate.description && (
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {selectedMobileTaskTemplate.description}
                  </p>
                )}
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 divide-y divide-slate-200">
                {selectedMobileTaskTemplate.categories.map((item, idx) => (
                  <div
                    key={`${item.name}-${idx}`}
                    className="px-3 py-2.5 flex items-center gap-2.5 text-xs"
                  >
                    <span
                      className="h-3 w-3 rounded-sm shrink-0"
                      style={{ backgroundColor: item.color }}
                      aria-hidden="true"
                    />
                    <span className="font-medium text-slate-900">{item.name}</span>
                  </div>
                ))}
              </div>

              {!isViewer && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openEditTemplateModal(selectedMobileTaskTemplate)}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteTaskCategoryTemplate(selectedMobileTaskTemplate);
                      setMobileDetail(null);
                    }}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {selectedMobileMaintenance && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
              <div>
                <span className="inline-block rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-xs font-semibold text-amber-800">
                  {selectedMobileMaintenance.code}
                </span>
                <h2 className="mt-1.5 font-display text-lg font-bold text-slate-900 break-words">
                  {selectedMobileMaintenance.name}
                </h2>
                {selectedMobileMaintenance.clientOrSite && (
                  <p className="mt-0.5 text-xs text-slate-600">
                    Client / Site: {selectedMobileMaintenance.clientOrSite}
                  </p>
                )}
              </div>

              {selectedMobileMaintenance.notes && (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 leading-relaxed">
                  {selectedMobileMaintenance.notes}
                </div>
              )}

              {!isViewer && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openEditMaintenanceForm(selectedMobileMaintenance)}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteMaintenanceProject(selectedMobileMaintenance);
                      setMobileDetail(null);
                    }}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Settings Content (hidden on mobile when viewing mobile detail subpage) */}
      <div className={isMobileDetailActive ? 'hidden md:block space-y-6' : 'space-y-6'}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Settings & Integrations
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage project categories, calendar sync, workspace defaults, and account security.
            </p>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-[42px] sm:min-h-0 w-full sm:w-auto items-center justify-center gap-2 self-start sm:self-auto rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5 text-slate-500" />
            <span>Sign Out (@{currentUser.username})</span>
          </button>
        </div>

        <PWAInstallButton variant="card" />

        {settings.externalCalendarSyncEnabled && calendarStatusMessage && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-900">
            <div>{calendarStatusMessage}</div>
            {!outlookConfigured &&
              calendarStatusMessage.toLowerCase().includes('outlook') && (
                <div className="mt-1.5 font-mono text-[11px] text-blue-800 break-all">
                  Callback URL: {outlookRedirectUri}
                </div>
              )}
          </div>
        )}

        {/* Project Categories Management */}
        <section
          id="project-categories"
          className="rounded-lg border border-slate-200 bg-white"
        >
          <div className="border-b border-slate-200 px-4 py-4 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start sm:items-center gap-2.5">
              <FolderKanban className="h-4 w-4 text-blue-600 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Project Categories ({projectCategories.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Define project tracks such as Full-time, Freelance, Retainer, or Internal R&D.
                </p>
              </div>
            </div>

            {!isViewer && (
              <button
                type="button"
                onClick={openNewCategoryModal}
                className="inline-flex min-h-[38px] sm:min-h-0 items-center justify-center gap-1.5 self-start sm:self-auto rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Category</span>
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-200">
            {projectCategories.map((cat) => {
              const linkedCount = projects.filter((p) => p.track === cat.id).length;
              return (
                <div key={cat.id}>
                  {/* Mobile list row (taps into detail subpage) */}
                  <button
                    type="button"
                    onClick={() => setMobileDetail({ type: 'category', id: cat.id })}
                    className="md:hidden w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-3 w-3 rounded-sm shrink-0"
                        style={{ backgroundColor: cat.color || '#2563eb' }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 truncate">
                            {cat.name}
                          </span>
                          <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                            {cat.codePrefix}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {linkedCount} {linkedCount === 1 ? 'project' : 'projects'}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                  </button>

                  {/* Desktop row */}
                  <div className="hidden md:flex px-6 py-3.5 items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-3 w-3 rounded-sm shrink-0"
                        style={{ backgroundColor: cat.color || '#2563eb' }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {cat.name}
                          </span>
                          <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            {cat.codePrefix}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">
                          {linkedCount} {linkedCount === 1 ? 'linked project' : 'linked projects'}
                        </div>
                      </div>
                    </div>

                    {!isViewer && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditCategoryModal(cat)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Edit2 className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={projectCategories.length <= 1}
                          onClick={() => onDeleteProjectCategory(cat)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Task Category Templates Management */}
        <section
          id="task-category-templates"
          className="rounded-lg border border-slate-200 bg-white"
        >
          <div className="border-b border-slate-200 px-4 py-4 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start sm:items-center gap-2.5">
              <Layers className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Task Category Templates ({taskCategoryTemplates.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Create reusable task category presets (e.g. Documentation, Implementation, QA) to apply inside any project&apos;s Task menu.
                </p>
              </div>
            </div>

            {!isViewer && (
              <button
                type="button"
                onClick={openNewTemplateModal}
                className="inline-flex min-h-[38px] sm:min-h-0 items-center justify-center gap-1.5 self-start sm:self-auto rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Template</span>
              </button>
            )}
          </div>

          {taskCategoryTemplates.length === 0 ? (
            <div className="px-6 py-6 text-center text-xs text-slate-500">
              No task category templates yet. Create a template to quickly populate standard task categories across projects.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {taskCategoryTemplates.map((tpl) => (
                <div key={tpl.id}>
                  {/* Mobile list row */}
                  <button
                    type="button"
                    onClick={() => setMobileDetail({ type: 'task_template', id: tpl.id })}
                    className="md:hidden w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {tpl.name}
                        </span>
                        <span className="font-mono text-[11px] font-medium text-slate-500 shrink-0 tabular-nums">
                          {tpl.categories.length}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {tpl.categories.map((c) => c.name).join(' · ')}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                  </button>

                  {/* Desktop row */}
                  <div className="hidden md:flex px-6 py-3.5 items-center justify-between gap-4">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {tpl.name}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          ({tpl.categories.length}{' '}
                          {tpl.categories.length === 1 ? 'category' : 'categories'})
                        </span>
                      </div>
                      {tpl.description && (
                        <p className="text-xs text-slate-500">{tpl.description}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-700">
                        {tpl.categories.map((cat, idx) => (
                          <span
                            key={`${cat.name}-${idx}`}
                            className="inline-flex items-center gap-1.5"
                          >
                            {idx > 0 && (
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                            )}
                            <span
                              className="h-2 w-2 rounded-xs shrink-0"
                              style={{ backgroundColor: cat.color }}
                              aria-hidden="true"
                            />
                            <span>{cat.name}</span>
                          </span>
                        ))}
                      </div>
                    </div>

                    {!isViewer && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditTemplateModal(tpl)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Edit2 className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTaskCategoryTemplate(tpl)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Calendar & Email Account Connections */}
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-4 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start sm:items-center gap-2.5">
              <Calendar className="h-4 w-4 text-slate-500 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  External Calendar Sync
                </h2>
                <p className="text-xs text-slate-500">
                  {settings.externalCalendarSyncEnabled
                    ? 'Connect Google Calendar or Outlook email to sync deadlines and customer visits.'
                    : 'External calendar sync is disabled. All Google and Outlook controls are hidden across the workspace.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isViewer}
              onClick={() =>
                onUpdateSettings({
                  externalCalendarSyncEnabled: !settings.externalCalendarSyncEnabled,
                })
              }
              className={`inline-flex min-h-[40px] sm:min-h-0 items-center justify-center gap-2 self-start sm:self-auto rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                settings.externalCalendarSyncEnabled
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
              aria-pressed={settings.externalCalendarSyncEnabled}
            >
              <span>
                {settings.externalCalendarSyncEnabled
                  ? 'External Sync: Enabled'
                  : 'External Sync: Disabled'}
              </span>
            </button>
          </div>

          {settings.externalCalendarSyncEnabled ? (
            <div className="divide-y divide-slate-200">
              {/* Google Calendar */}
              <div className="p-4 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1 min-w-0">
                  <div className="text-sm font-semibold text-slate-900">
                    Google Calendar
                  </div>
                  <div className="text-xs text-slate-600">
                    {googleConnected && googleUser ? (
                      <>
                        Connected as{' '}
                        <span className="font-medium text-slate-900">
                          {googleUser.email || googleUser.displayName || 'Google Account'}
                        </span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span className="text-emerald-700 font-medium">Sync ready</span>
                      </>
                    ) : (
                      'Not connected · Sign in to push task deadlines and customer visits to Google Calendar.'
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {googleConnected ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          notifyInfo('Refreshing Google Calendar...');
                          onRefreshGoogleEvents();
                        }}
                        disabled={isSyncingCalendar}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${isSyncingCalendar ? 'animate-spin' : ''}`}
                        />
                        <span>Refresh Google</span>
                      </button>
                      <button
                        type="button"
                        onClick={onGoogleSignOut}
                        className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Disconnect</span>
                      </button>
                    </>
                  ) : (
                    <GoogleSignInButton
                      onClick={onGoogleSignIn}
                      disabled={isGoogleLoggingIn || isViewer}
                      label={isGoogleLoggingIn ? 'Connecting...' : 'Sign in with Google'}
                    />
                  )}
                </div>
              </div>

              {/* Microsoft Outlook */}
              <div className="p-4 sm:p-6 space-y-3">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-semibold text-slate-900">
                      Microsoft Outlook Email & Calendar
                    </div>
                    <div className="text-xs text-slate-600">
                      {outlookConnected && outlookUser ? (
                        <>
                          Connected as{' '}
                          <span className="font-medium text-slate-900">
                            {outlookUser.email || outlookUser.displayName}
                          </span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="text-emerald-700 font-medium">Sync ready</span>
                        </>
                      ) : (
                        'Not connected · Sign in with your Microsoft Outlook email to sync calendar events.'
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {outlookConnected ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            notifyInfo('Refreshing Outlook Calendar...');
                            onRefreshOutlookEvents();
                          }}
                          disabled={isSyncingCalendar}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${isSyncingCalendar ? 'animate-spin' : ''}`}
                          />
                          <span>Refresh Outlook</span>
                        </button>
                        <button
                          type="button"
                          onClick={onOutlookSignOut}
                          className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>Disconnect</span>
                        </button>
                      </>
                    ) : (
                      <MicrosoftSignInButton
                        onClick={onOutlookSignIn}
                        disabled={isOutlookLoggingIn || isViewer}
                        label={
                          isOutlookLoggingIn ? 'Connecting...' : 'Sign in with Outlook'
                        }
                      />
                    )}
                  </div>
                </div>

                {!outlookConfigured && (
                  <div className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                    <span className="font-medium text-slate-800">
                      Outlook OAuth Configuration:
                    </span>{' '}
                    Set <code className="font-mono text-slate-900">OUTLOOK_CLIENT_ID</code>{' '}
                    and <code className="font-mono text-slate-900">OUTLOOK_CLIENT_SECRET</code>{' '}
                    in Secrets and register callback{' '}
                    <span className="font-mono text-[11px] text-slate-800 break-all">
                      {outlookRedirectUri}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="px-6 py-5 text-xs text-slate-600">
              External calendar integrations are turned off. Enable the toggle above whenever you want to connect or sync tasks and visits with external calendars.
            </div>
          )}
        </section>

        {/* Maintenance Projects Management */}
        <section
          id="maintenance-projects"
          className="rounded-lg border border-slate-200 bg-white"
        >
          <div className="border-b border-slate-200 px-4 py-4 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start sm:items-center gap-2.5">
              <Wrench className="h-4 w-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Maintenance Projects
                </h2>
                <p className="text-xs text-slate-500">
                  Keep infrequent maintenance work separate from regular projects. Selectable under &ldquo;Maintenance Project&rdquo; in tasks and daily logs.
                </p>
              </div>
            </div>

            {!isViewer && (
              <button
                type="button"
                onClick={openNewMaintenanceForm}
                className="inline-flex min-h-[38px] sm:min-h-0 items-center justify-center gap-1.5 self-start sm:self-auto rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Maintenance Project</span>
              </button>
            )}
          </div>

          {maintenanceProjects.length === 0 ? (
            <div className="px-6 py-6 text-center text-xs text-slate-500">
              No maintenance projects configured yet. Add one above so seldom maintenance work stays separate from active regular projects.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {maintenanceProjects.map((mnt) => (
                <div key={mnt.id}>
                  {/* Mobile list row */}
                  <button
                    type="button"
                    onClick={() => setMobileDetail({ type: 'maintenance', id: mnt.id })}
                    className="md:hidden w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
                          {mnt.code}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {mnt.name}
                        </span>
                      </div>
                      {mnt.clientOrSite && (
                        <div className="text-xs text-slate-500 truncate">
                          {mnt.clientOrSite}
                        </div>
                      )}
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                  </button>

                  {/* Desktop row */}
                  <div className="hidden md:flex px-6 py-3.5 items-center justify-between gap-4">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
                          {mnt.code}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 break-words">
                          {mnt.name}
                        </span>
                        {mnt.clientOrSite && (
                          <span className="text-xs text-slate-500">
                            · {mnt.clientOrSite}
                          </span>
                        )}
                      </div>
                      {mnt.notes && (
                        <p className="text-xs text-slate-500 leading-relaxed">
                          {mnt.notes}
                        </p>
                      )}
                    </div>

                    {!isViewer && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditMaintenanceForm(mnt)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Edit2 className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMaintenanceProject(mnt)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Mobile summary card for Default Cost & Budget Setup */}
        <section className="md:hidden rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-slate-500" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Default Cost & Budget Setup
              </h2>
            </div>
            {!isViewer && (
              <button
                type="button"
                onClick={() => setDefaultsModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Edit2 className="h-3 w-3" />
                <span>Edit</span>
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-200 text-xs">
            <div className="px-4 py-2.5 flex items-center justify-between">
              <span className="text-slate-500">Default Project Budget</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatCurrency(settings.defaultProjectBudget)}
              </span>
            </div>
            <div className="px-4 py-2.5 flex items-center justify-between">
              <span className="text-slate-500">Default Cost / 1 Manday</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatCurrency(settings.defaultMandayCost ?? 850000)}
              </span>
            </div>
            <div className="px-4 py-2.5 flex items-center justify-between">
              <span className="text-slate-500">Default Expense Amount</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatCurrency(settings.defaultExpenseAmount)}
              </span>
            </div>
            <div className="px-4 py-2.5 flex items-center justify-between">
              <span className="text-slate-500">Car Gas / Oil Cost</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatCurrency(settings.defaultVisitCarGasCost)}
              </span>
            </div>
            <div className="px-4 py-2.5 flex items-center justify-between">
              <span className="text-slate-500">Motorcycle Gas / Oil Cost</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatCurrency(settings.defaultVisitMotorcycleGasCost)}
              </span>
            </div>
            <div className="px-4 py-2.5 flex items-center justify-between">
              <span className="text-slate-500">Default Visit Toll Cost</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatCurrency(settings.defaultVisitTollCost)}
              </span>
            </div>
          </div>
        </section>

        {/* Desktop Default Cost & Budget Setup */}
        <section className="hidden md:block rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Wallet className="h-4 w-4 text-slate-500 shrink-0" />
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Default Cost & Budget Setup
                </h2>
                <p className="text-xs text-slate-500">
                  Pre-filled cost defaults when creating new projects, logging expenses, or scheduling customer visits.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isViewer}
              onClick={handleResetCostDefaults}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
              <span>Reset Defaults</span>
            </button>
          </div>

          <div className="p-6 grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <label className="block text-xs text-slate-700">
              <span className="font-medium">Default Project Budget</span>
              <div className="mt-1.5">
                <FormattedNumberInput
                  min={0}
                  value={draftProjectBudget}
                  disabled={isViewer}
                  onChange={(val) => {
                    setDraftProjectBudget(val);
                    if (val !== '') {
                      onUpdateSettings({ defaultProjectBudget: val });
                    }
                  }}
                  onBlur={() => {
                    if (draftProjectBudget === '') {
                      setDraftProjectBudget(0);
                      onUpdateSettings({ defaultProjectBudget: 0 });
                    }
                  }}
                  placeholder="10.000.000"
                  aria-label="Default project budget"
                />
              </div>
              <span className="mt-1.5 block text-[11px] text-slate-500">
                Applied to new projects.
              </span>
            </label>

            <label className="block text-xs text-slate-700">
              <span className="font-medium">Default Manday Cost (1 md)</span>
              <div className="mt-1.5">
                <FormattedNumberInput
                  min={0}
                  value={draftMandayCost}
                  disabled={isViewer}
                  onChange={(val) => {
                    setDraftMandayCost(val);
                    if (val !== '') {
                      onUpdateSettings({ defaultMandayCost: val });
                    }
                  }}
                  onBlur={() => {
                    if (draftMandayCost === '') {
                      setDraftMandayCost(850000);
                      onUpdateSettings({ defaultMandayCost: 850000 });
                    }
                  }}
                  placeholder="850.000"
                  aria-label="Default cost per 1 manday"
                />
              </div>
              <span className="mt-1.5 block text-[11px] text-slate-500">
                Used when mandays budget is enabled.
              </span>
            </label>

            <label className="block text-xs text-slate-700">
              <span className="font-medium">Default Expense Amount</span>
              <div className="mt-1.5">
                <FormattedNumberInput
                  min={0}
                  value={draftExpenseAmount}
                  disabled={isViewer}
                  onChange={(val) => {
                    setDraftExpenseAmount(val);
                    if (val !== '') {
                      onUpdateSettings({ defaultExpenseAmount: val });
                    }
                  }}
                  onBlur={() => {
                    if (draftExpenseAmount === '') {
                      setDraftExpenseAmount(0);
                      onUpdateSettings({ defaultExpenseAmount: 0 });
                    }
                  }}
                  placeholder="0"
                  aria-label="Default expense amount"
                />
              </div>
              <span className="mt-1.5 block text-[11px] text-slate-500">
                Set 0 to leave new expense amounts blank.
              </span>
            </label>

            <label className="block text-xs text-slate-700">
              <span className="font-medium">Car Gas / Oil Cost</span>
              <div className="mt-1.5">
                <FormattedNumberInput
                  min={0}
                  value={draftVisitCarGasCost}
                  disabled={isViewer}
                  onChange={(val) => {
                    setDraftVisitCarGasCost(val);
                    if (val !== '') {
                      onUpdateSettings({ defaultVisitCarGasCost: val });
                    }
                  }}
                  onBlur={() => {
                    if (draftVisitCarGasCost === '') {
                      setDraftVisitCarGasCost(0);
                      onUpdateSettings({ defaultVisitCarGasCost: 0 });
                    }
                  }}
                  placeholder="50.000"
                  aria-label="Default car gas or oil cost"
                />
              </div>
              <span className="mt-1.5 block text-[11px] text-slate-500">
                Pre-filled when Car is selected.
              </span>
            </label>

            <label className="block text-xs text-slate-700">
              <span className="font-medium">Motorcycle Gas / Oil Cost</span>
              <div className="mt-1.5">
                <FormattedNumberInput
                  min={0}
                  value={draftVisitMotorcycleGasCost}
                  disabled={isViewer}
                  onChange={(val) => {
                    setDraftVisitMotorcycleGasCost(val);
                    if (val !== '') {
                      onUpdateSettings({ defaultVisitMotorcycleGasCost: val });
                    }
                  }}
                  onBlur={() => {
                    if (draftVisitMotorcycleGasCost === '') {
                      setDraftVisitMotorcycleGasCost(0);
                      onUpdateSettings({ defaultVisitMotorcycleGasCost: 0 });
                    }
                  }}
                  placeholder="20.000"
                  aria-label="Default motorcycle gas or oil cost"
                />
              </div>
              <span className="mt-1.5 block text-[11px] text-slate-500">
                Pre-filled when Motorcycle is selected.
              </span>
            </label>

            <label className="block text-xs text-slate-700">
              <span className="font-medium">Default Visit Toll Cost</span>
              <div className="mt-1.5">
                <FormattedNumberInput
                  min={0}
                  value={draftVisitTollCost}
                  disabled={isViewer}
                  onChange={(val) => {
                    setDraftVisitTollCost(val);
                    if (val !== '') {
                      onUpdateSettings({ defaultVisitTollCost: val });
                    }
                  }}
                  onBlur={() => {
                    if (draftVisitTollCost === '') {
                      setDraftVisitTollCost(0);
                      onUpdateSettings({ defaultVisitTollCost: 0 });
                    }
                  }}
                  placeholder="0"
                  aria-label="Default visit toll cost"
                />
              </div>
              <span className="mt-1.5 block text-[11px] text-slate-500">
                Pre-filled toll fee on new visits.
              </span>
            </label>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Sync & Notification Preferences */}
          <section className="lg:col-span-6 rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-4 sm:px-6 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <Bell className="h-4 w-4 text-slate-500 shrink-0" />
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Sync & Notification Rules
                  </h2>
                  <p className="text-xs text-slate-500">
                    Defaults for automatic calendar sync and alert thresholds.
                  </p>
                </div>
              </div>
              {!isViewer && (
                <button
                  type="button"
                  onClick={() => setRulesModalOpen(true)}
                  className="md:hidden inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
                >
                  <Edit2 className="h-3 w-3" />
                  <span>Edit</span>
                </button>
              )}
            </div>

            {/* Mobile Summary Listing */}
            <div className="md:hidden divide-y divide-slate-200 text-xs">
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-slate-500">Deadline lead time</span>
                <span className="font-mono font-semibold text-slate-900">
                  {settings.deadlineLeadDays} days
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-slate-500">Budget warning</span>
                <span className="font-mono font-semibold text-slate-900">
                  {settings.budgetWarningPercent}%
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-slate-500">Hours per manday</span>
                <span className="font-mono font-semibold text-slate-900">
                  {settings.hoursPerManday || 8}h / md
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-slate-500">Notification duration</span>
                <span className="font-mono font-semibold text-slate-900">
                  {Number(((settings.notificationDurationMs ?? 1500) / 1000).toFixed(1))}s
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-slate-500">Background alerts</span>
                <span
                  className={`font-semibold ${
                    devicePushSubscribed ? 'text-emerald-700' : 'text-slate-900'
                  }`}
                >
                  {devicePushSubscribed
                    ? 'Active on device'
                    : settings.browserNotificationsEnabled
                      ? 'Browser only'
                      : 'Disabled'}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-slate-500">Daily task reminder</span>
                <span className="font-mono font-semibold text-slate-900">
                  {settings.backgroundTaskRemindersEnabled
                    ? settings.dailyDigestTime || '08:30'
                    : 'Off'}
                </span>
              </div>
            </div>

            {/* Desktop Form Inputs */}
            <div className="hidden md:block p-6 space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <label className="block text-xs text-slate-700">
                  <span className="font-medium">Deadline lead time (days)</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={settings.deadlineLeadDays}
                    disabled={isViewer}
                    onChange={(e) =>
                      onUpdateSettings({
                        deadlineLeadDays: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                  />
                </label>

                <label className="block text-xs text-slate-700">
                  <span className="font-medium">Budget warning (%)</span>
                  <input
                    type="number"
                    min={10}
                    max={100}
                    value={settings.budgetWarningPercent}
                    disabled={isViewer}
                    onChange={(e) =>
                      onUpdateSettings({
                        budgetWarningPercent: Math.min(
                          100,
                          Math.max(10, Number(e.target.value) || 80)
                        ),
                      })
                    }
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                  />
                </label>

                <label className="block text-xs text-slate-700">
                  <span className="font-medium">Hours per manday</span>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    step="0.5"
                    value={draftHoursPerManday}
                    disabled={isViewer}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setDraftHoursPerManday(raw);
                      const parsed = Number(raw.replace(',', '.'));
                      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 24) {
                        onUpdateSettings({
                          hoursPerManday: Math.round(parsed * 10) / 10,
                        });
                      }
                    }}
                    onBlur={() => {
                      const parsed = Number(draftHoursPerManday.replace(',', '.'));
                      const clamped =
                        Number.isFinite(parsed) && parsed >= 1
                          ? Math.min(24, Math.round(parsed * 10) / 10)
                          : 8;
                      setDraftHoursPerManday(String(clamped));
                      onUpdateSettings({ hoursPerManday: clamped });
                    }}
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                  />
                  <span className="mt-1 block text-[11px] text-slate-500">
                    1 manday = {settings.hoursPerManday || 8} work hours
                  </span>
                </label>

                <label className="block text-xs text-slate-700">
                  <span className="font-medium">Notification duration (sec)</span>
                  <input
                    type="number"
                    min={0.5}
                    max={10}
                    step="0.5"
                    value={draftNotificationSeconds}
                    disabled={isViewer}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setDraftNotificationSeconds(raw);
                      const parsed = Number(raw.replace(',', '.'));
                      if (Number.isFinite(parsed) && parsed >= 0.5 && parsed <= 10) {
                        onUpdateSettings({
                          notificationDurationMs: Math.round(parsed * 1000),
                        });
                      }
                    }}
                    onBlur={() => {
                      const parsed = Number(draftNotificationSeconds.replace(',', '.'));
                      const clampedSec =
                        Number.isFinite(parsed) && parsed >= 0.5
                          ? Math.min(10, Math.round(parsed * 10) / 10)
                          : 1.5;
                      setDraftNotificationSeconds(String(clampedSec));
                      onUpdateSettings({
                        notificationDurationMs: Math.round(clampedSec * 1000),
                      });
                    }}
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                  />
                  <span className="mt-1 block text-[11px] text-slate-500">
                    Auto-dismiss speed (default 1.5s, range 0.5s – 10s).
                  </span>
                </label>
              </div>

              <div className="divide-y divide-slate-200 border-t border-slate-200 pt-2">
                {settings.externalCalendarSyncEnabled && (
                  <>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-medium text-slate-900">
                          Auto-sync new items to Google Calendar
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Pre-checks Google sync when creating tasks or customer visits.
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isViewer}
                        onClick={() =>
                          onUpdateSettings({
                            autoSyncGoogleCalendar: !settings.autoSyncGoogleCalendar,
                          })
                        }
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                          settings.autoSyncGoogleCalendar
                            ? 'border-blue-200 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {settings.autoSyncGoogleCalendar ? 'Enabled' : 'Manual'}
                      </button>
                    </div>

                    <div className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-medium text-slate-900">
                          Auto-sync new items to Outlook Calendar
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Pre-checks Outlook sync when creating tasks or customer visits.
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isViewer}
                        onClick={() =>
                          onUpdateSettings({
                            autoSyncOutlookCalendar: !settings.autoSyncOutlookCalendar,
                          })
                        }
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                          settings.autoSyncOutlookCalendar
                            ? 'border-blue-200 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {settings.autoSyncOutlookCalendar ? 'Enabled' : 'Manual'}
                      </button>
                    </div>
                  </>
                )}

                <div className="pt-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-medium text-slate-900">
                      Background push notifications (this device)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {devicePushSubscribed
                        ? 'Subscribed — reminders and pending task alerts arrive even when Freelancy is closed.'
                        : 'Receive reminder alerts in the background without keeping the web app open.'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {devicePushSubscribed && onSendTestPush && (
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={() => void onSendTestPush()}
                        className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap disabled:opacity-50"
                      >
                        Test Push
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={() => void handleToggleBrowserAlerts()}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                        devicePushSubscribed || settings.browserNotificationsEnabled
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {pushBusy
                        ? 'Working...'
                        : devicePushSubscribed
                          ? 'Active'
                          : settings.browserNotificationsEnabled
                            ? 'Enabled'
                            : 'Enable'}
                    </button>
                  </div>
                </div>

                <div className="pt-3 mt-3 border-t border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-medium text-slate-900">
                        Automatic schedule & task reminders
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Automatically notifies from your Plan Dates, Deadlines, Meetings, and Visits without extra reminder entries.
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {settings.backgroundTaskRemindersEnabled && (
                        <input
                          type="time"
                          aria-label="Daily reminder time"
                          disabled={isViewer}
                          value={settings.dailyDigestTime || '08:30'}
                          onChange={(e) =>
                            onUpdateSettings({
                              dailyDigestTime: e.target.value || '08:30',
                              timezoneOffsetMinutes: new Date().getTimezoneOffset(),
                            })
                          }
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                        />
                      )}
                      <button
                        type="button"
                        disabled={isViewer}
                        onClick={() =>
                          onUpdateSettings({
                            backgroundTaskRemindersEnabled:
                              !settings.backgroundTaskRemindersEnabled,
                            timezoneOffsetMinutes: new Date().getTimezoneOffset(),
                          })
                        }
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                          settings.backgroundTaskRemindersEnabled
                            ? 'border-blue-200 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {settings.backgroundTaskRemindersEnabled ? 'Enabled' : 'Off'}
                      </button>
                    </div>
                  </div>

                  {settings.backgroundTaskRemindersEnabled && (
                    <div className="rounded-md border border-slate-200 bg-slate-50/60 divide-y divide-slate-200">
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-medium text-slate-900">
                            Tasks based on Plan Date
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Notifies at {settings.dailyDigestTime || '08:30'} for tasks planned today
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isViewer}
                          onClick={() =>
                            onUpdateSettings({
                              remindPlannedTasksEnabled:
                                settings.remindPlannedTasksEnabled === false,
                            })
                          }
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                            settings.remindPlannedTasksEnabled !== false
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {settings.remindPlannedTasksEnabled !== false ? 'On' : 'Off'}
                        </button>
                      </div>

                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-medium text-slate-900">
                            Task Deadlines
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Overdue & due within {settings.deadlineLeadDays}d lead time
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isViewer}
                          onClick={() =>
                            onUpdateSettings({
                              remindDeadlinesEnabled:
                                settings.remindDeadlinesEnabled === false,
                            })
                          }
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                            settings.remindDeadlinesEnabled !== false
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {settings.remindDeadlinesEnabled !== false ? 'On' : 'Off'}
                        </button>
                      </div>

                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-medium text-slate-900">
                            Meetings
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Morning heads-up & pre-meeting alert
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {settings.remindMeetingsEnabled !== false && (
                            <select
                              aria-label="Meeting reminder lead time"
                              disabled={isViewer}
                              value={settings.meetingLeadMinutes ?? 15}
                              onChange={(e) =>
                                onUpdateSettings({
                                  meetingLeadMinutes: Number(e.target.value) || 15,
                                })
                              }
                              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800"
                            >
                              <option value={10}>10m before</option>
                              <option value={15}>15m before</option>
                              <option value={30}>30m before</option>
                              <option value={60}>60m before</option>
                            </select>
                          )}
                          <button
                            type="button"
                            disabled={isViewer}
                            onClick={() =>
                              onUpdateSettings({
                                remindMeetingsEnabled:
                                  settings.remindMeetingsEnabled === false,
                              })
                            }
                            className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                              settings.remindMeetingsEnabled !== false
                                ? 'border-blue-200 bg-blue-50 text-blue-700'
                                : 'border-slate-200 bg-white text-slate-600'
                            }`}
                          >
                            {settings.remindMeetingsEnabled !== false ? 'On' : 'Off'}
                          </button>
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-medium text-slate-900">
                            Customer Visits
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Morning heads-up & pre-visit alert
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {settings.remindVisitsEnabled !== false && (
                            <select
                              aria-label="Customer visit reminder lead time"
                              disabled={isViewer}
                              value={settings.visitLeadMinutes ?? 30}
                              onChange={(e) =>
                                onUpdateSettings({
                                  visitLeadMinutes: Number(e.target.value) || 30,
                                })
                              }
                              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800"
                            >
                              <option value={15}>15m before</option>
                              <option value={30}>30m before</option>
                              <option value={60}>1h before</option>
                              <option value={120}>2h before</option>
                            </select>
                          )}
                          <button
                            type="button"
                            disabled={isViewer}
                            onClick={() =>
                              onUpdateSettings({
                                remindVisitsEnabled:
                                  settings.remindVisitsEnabled === false,
                              })
                            }
                            className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                              settings.remindVisitsEnabled !== false
                                ? 'border-blue-200 bg-blue-50 text-blue-700'
                                : 'border-slate-200 bg-white text-slate-600'
                            }`}
                          >
                            {settings.remindVisitsEnabled !== false ? 'On' : 'Off'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {onOpenReminders && (
                    <div className="flex items-center justify-between gap-4 pt-1">
                      <span className="text-[11px] text-slate-500">
                        View active alerts & optional one-off follow-ups
                      </span>
                      <button
                        type="button"
                        onClick={onOpenReminders}
                        className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50 whitespace-nowrap shrink-0"
                      >
                        Open Reminders
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* My Account & Local Password */}
          <section className="lg:col-span-6 rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Shield className="h-4 w-4 text-slate-500 shrink-0" />
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    My Workspace Account
                  </h2>
                  <p className="text-xs text-slate-500">
                    Signed in local credentials and authorized access scope.
                  </p>
                </div>
              </div>
              {onOpenUsersAccess && (
                <button
                  type="button"
                  onClick={onOpenUsersAccess}
                  className="py-1 sm:py-0 text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
                >
                  Manage All Users
                </button>
              )}
            </div>

            <div className="p-4 sm:p-6 space-y-5">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">User</span>
                  <span className="font-semibold text-slate-900">
                    {currentUser.displayName} (@{currentUser.username})
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Role</span>
                  <span className="font-medium capitalize text-slate-900">
                    {currentUser.role}
                  </span>
                </div>
                <div>
                  <div className="text-slate-500">Authorized Menus</div>
                  <div className="mt-1 text-slate-700">
                    {currentUser.allowedSections
                      .map((s) => SECTION_NAMES[s] ?? s)
                      .join(' · ')}
                  </div>
                </div>
              </div>

              {currentUser.isEnvManaged ? (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                  This administrator account is authenticated via{' '}
                  <code className="font-mono text-slate-900">
                    LOCAL_ADMIN_PASSWORD
                  </code>{' '}
                  in server Secrets. Update that Secret to rotate this password.
                </div>
              ) : (
                <>
                  {/* Mobile button -> Fullscreen Password Modal */}
                  <button
                    type="button"
                    onClick={() => {
                      setPasswordStatus(null);
                      setPasswordModalOpen(true);
                    }}
                    className="md:hidden inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Change My Password</span>
                  </button>

                  {/* Desktop inline password form */}
                  <form
                    onSubmit={handlePasswordChange}
                    className="hidden md:block space-y-3"
                  >
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                      <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                      <span>Change My Password</span>
                    </div>

                    {passwordStatus && (
                      <div
                        className={`rounded-md border px-3 py-2 text-xs font-medium ${
                          passwordStatus.type === 'success'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-red-200 bg-red-50 text-red-700'
                        }`}
                      >
                        {passwordStatus.text}
                      </div>
                    )}

                    <label className="block text-xs text-slate-700">
                      <span className="font-medium">Current Password</span>
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        autoComplete="current-password"
                        required
                        className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </label>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="block text-xs text-slate-700">
                        <span className="font-medium">New Password</span>
                        <input
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          autoComplete="new-password"
                          placeholder="Min 6 chars"
                          required
                          className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                      </label>
                      <label className="block text-xs text-slate-700">
                        <span className="font-medium">Confirm Password</span>
                        <input
                          type="password"
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          autoComplete="new-password"
                          placeholder="Repeat password"
                          required
                          className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={savingPassword}
                      className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors"
                    >
                      {savingPassword ? 'Updating...' : 'Update Password'}
                    </button>
                  </form>
                </>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Fullscreen-on-Mobile Project Category Modal */}
      {catModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label={editingCatId ? 'Edit Project Category' : 'Add Project Category'}
        >
          <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-md sm:rounded-xl sm:border sm:border-slate-200 sm:shadow-xl">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editingCatId ? 'Edit Project Category' : 'New Project Category'}
              </h2>
              <button
                type="button"
                onClick={closeCategoryModal}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>
            </div>

            <form
              onSubmit={handleCategorySubmit}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4"
            >
              {catError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {catError}
                </div>
              )}

              <label className="block text-xs font-medium text-slate-700">
                Category Name
                <input
                  type="text"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="e.g. Retainer, R&D, Client Consulting"
                  required
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Code Prefix (Max 12 chars)
                <input
                  type="text"
                  maxLength={12}
                  value={catPrefix}
                  onChange={(e) => setCatPrefix(e.target.value.toUpperCase())}
                  placeholder="e.g. RET, RND, FT"
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm uppercase text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <div>
                <span className="block text-xs font-medium text-slate-700">
                  Category Color
                </span>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {CATEGORY_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setCatColor(swatch)}
                      className={`h-8 w-8 rounded-md border-2 transition-transform ${
                        catColor.toLowerCase() === swatch
                          ? 'border-slate-900 scale-105'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: swatch }}
                      aria-label={`Select color ${swatch}`}
                    />
                  ))}
                  <input
                    type="color"
                    value={catColor}
                    onChange={(e) => setCatColor(e.target.value)}
                    aria-label="Custom category color"
                    className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={closeCategoryModal}
                  className="min-h-[42px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] sm:min-h-0 rounded-md bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  {editingCatId ? 'Save Changes' : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fullscreen-on-Mobile Task Category Template Modal */}
      {tplModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label={
            editingTplId ? 'Edit Task Category Template' : 'New Task Category Template'
          }
        >
          <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-lg sm:rounded-xl sm:border sm:border-slate-200 sm:shadow-xl">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editingTplId ? 'Edit Task Category Template' : 'New Task Category Template'}
              </h2>
              <button
                type="button"
                onClick={closeTemplateModal}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close template modal"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>
            </div>

            <form
              onSubmit={handleTemplateSubmit}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                {tplError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {tplError}
                  </div>
                )}

                <label className="block text-xs font-medium text-slate-700">
                  Template Name
                  <input
                    type="text"
                    maxLength={80}
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="e.g. Standard Software Delivery"
                    required
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  Description <span className="font-normal text-slate-400">(Optional)</span>
                  <input
                    type="text"
                    maxLength={300}
                    value={tplDescription}
                    onChange={(e) => setTplDescription(e.target.value)}
                    placeholder="e.g. Documentation, implementation, testing, and deployment phases"
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700">
                      Categories in Template ({tplItems.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleAddTemplateRow}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add Row</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {tplItems.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50/70 p-2"
                      >
                        <input
                          type="color"
                          value={item.color}
                          onChange={(e) =>
                            handleUpdateTemplateRow(idx, { color: e.target.value })
                          }
                          aria-label={`Category ${idx + 1} color`}
                          className="h-8 w-8 shrink-0 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
                        />
                        <input
                          type="text"
                          maxLength={60}
                          value={item.name}
                          onChange={(e) =>
                            handleUpdateTemplateRow(idx, { name: e.target.value })
                          }
                          placeholder={`Category ${idx + 1} (e.g. Documentation)`}
                          className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={tplItems.length <= 1}
                          onClick={() => handleRemoveTemplateRow(idx)}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                          aria-label={`Remove category row ${idx + 1}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-slate-200 bg-white px-4 py-3.5 sm:px-6 sm:py-4">
                <button
                  type="button"
                  onClick={closeTemplateModal}
                  className="min-h-[42px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] sm:min-h-0 rounded-md bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  {editingTplId ? 'Save Template' : 'Create Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fullscreen-on-Mobile Maintenance Project Modal */}
      {mntFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label={editingMntId ? 'Edit Maintenance Project' : 'New Maintenance Project'}
        >
          <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-lg sm:rounded-xl sm:border sm:border-slate-200 sm:shadow-xl">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editingMntId ? 'Edit Maintenance Project' : 'New Maintenance Project'}
              </h2>
              <button
                type="button"
                onClick={closeMaintenanceForm}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close maintenance modal"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>
            </div>

            <form
              onSubmit={handleMaintenanceSubmit}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4"
            >
              {mntError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {mntError}
                </div>
              )}

              <label className="block text-xs font-medium text-slate-700">
                <div className="flex items-center justify-between">
                  <span>Code</span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {mntCode.length}/50
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={50}
                  value={mntCode}
                  onChange={(e) => setMntCode(e.target.value)}
                  placeholder="MNT-01"
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Project / System Name
                <input
                  type="text"
                  value={mntName}
                  onChange={(e) => setMntName(e.target.value)}
                  placeholder="e.g., Legacy Server Upkeep"
                  required
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Client / Site (Optional)
                <input
                  type="text"
                  value={mntClientOrSite}
                  onChange={(e) => setMntClientOrSite(e.target.value)}
                  placeholder="e.g., Internal Ops or Client Name"
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Notes (Optional)
                <textarea
                  rows={3}
                  value={mntNotes}
                  onChange={(e) => setMntNotes(e.target.value)}
                  placeholder="Scope, SLA, or recurring maintenance reminders"
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={closeMaintenanceForm}
                  className="min-h-[42px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] sm:min-h-0 rounded-md bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  {editingMntId ? 'Save Changes' : 'Add Maintenance Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Fullscreen Cost Defaults Modal */}
      {defaultsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/45 p-0 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Default Cost & Budget Setup"
        >
          <div className="flex h-full w-full flex-col bg-white overflow-hidden">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Default Cost & Budget Setup
              </h2>
              <button
                type="button"
                onClick={() => setDefaultsModalOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">
              <label className="block text-xs text-slate-700">
                <span className="font-medium">Default Project Budget</span>
                <div className="mt-1.5">
                  <FormattedNumberInput
                    min={0}
                    value={draftProjectBudget}
                    onChange={(val) => {
                      setDraftProjectBudget(val);
                      if (val !== '') onUpdateSettings({ defaultProjectBudget: val });
                    }}
                    onBlur={() => {
                      if (draftProjectBudget === '') {
                        setDraftProjectBudget(0);
                        onUpdateSettings({ defaultProjectBudget: 0 });
                      }
                    }}
                  />
                </div>
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Default Cost per 1 Manday</span>
                <div className="mt-1.5">
                  <FormattedNumberInput
                    min={0}
                    value={draftMandayCost}
                    onChange={(val) => {
                      setDraftMandayCost(val);
                      if (val !== '') onUpdateSettings({ defaultMandayCost: val });
                    }}
                    onBlur={() => {
                      if (draftMandayCost === '') {
                        setDraftMandayCost(850000);
                        onUpdateSettings({ defaultMandayCost: 850000 });
                      }
                    }}
                  />
                </div>
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Default Expense Amount</span>
                <div className="mt-1.5">
                  <FormattedNumberInput
                    min={0}
                    value={draftExpenseAmount}
                    onChange={(val) => {
                      setDraftExpenseAmount(val);
                      if (val !== '') onUpdateSettings({ defaultExpenseAmount: val });
                    }}
                    onBlur={() => {
                      if (draftExpenseAmount === '') {
                        setDraftExpenseAmount(0);
                        onUpdateSettings({ defaultExpenseAmount: 0 });
                      }
                    }}
                  />
                </div>
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Car Gas / Oil Cost</span>
                <div className="mt-1.5">
                  <FormattedNumberInput
                    min={0}
                    value={draftVisitCarGasCost}
                    onChange={(val) => {
                      setDraftVisitCarGasCost(val);
                      if (val !== '') onUpdateSettings({ defaultVisitCarGasCost: val });
                    }}
                    onBlur={() => {
                      if (draftVisitCarGasCost === '') {
                        setDraftVisitCarGasCost(0);
                        onUpdateSettings({ defaultVisitCarGasCost: 0 });
                      }
                    }}
                  />
                </div>
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Motorcycle Gas / Oil Cost</span>
                <div className="mt-1.5">
                  <FormattedNumberInput
                    min={0}
                    value={draftVisitMotorcycleGasCost}
                    onChange={(val) => {
                      setDraftVisitMotorcycleGasCost(val);
                      if (val !== '') {
                        onUpdateSettings({ defaultVisitMotorcycleGasCost: val });
                      }
                    }}
                    onBlur={() => {
                      if (draftVisitMotorcycleGasCost === '') {
                        setDraftVisitMotorcycleGasCost(0);
                        onUpdateSettings({ defaultVisitMotorcycleGasCost: 0 });
                      }
                    }}
                  />
                </div>
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Default Visit Toll Cost</span>
                <div className="mt-1.5">
                  <FormattedNumberInput
                    min={0}
                    value={draftVisitTollCost}
                    onChange={(val) => {
                      setDraftVisitTollCost(val);
                      if (val !== '') onUpdateSettings({ defaultVisitTollCost: val });
                    }}
                    onBlur={() => {
                      if (draftVisitTollCost === '') {
                        setDraftVisitTollCost(0);
                        onUpdateSettings({ defaultVisitTollCost: 0 });
                      }
                    }}
                  />
                </div>
              </label>

              <div className="flex flex-col gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleResetCostDefaults}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Defaults</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDefaultsModalOpen(false)}
                  className="min-h-[42px] rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Fullscreen Sync & Notification Rules Modal */}
      {rulesModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/45 p-0 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Sync & Notification Rules"
        >
          <div className="flex h-full w-full flex-col bg-white overflow-hidden">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Sync & Notification Rules
              </h2>
              <button
                type="button"
                onClick={() => setRulesModalOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">
              <label className="block text-xs text-slate-700">
                <span className="font-medium">Deadline lead time (days)</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={settings.deadlineLeadDays}
                  onChange={(e) =>
                    onUpdateSettings({
                      deadlineLeadDays: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Budget warning (%)</span>
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={settings.budgetWarningPercent}
                  onChange={(e) =>
                    onUpdateSettings({
                      budgetWarningPercent: Math.min(
                        100,
                        Math.max(10, Number(e.target.value) || 80)
                      ),
                    })
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Hours per manday</span>
                <input
                  type="number"
                  min={1}
                  max={24}
                  step="0.5"
                  value={draftHoursPerManday}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setDraftHoursPerManday(raw);
                    const parsed = Number(raw.replace(',', '.'));
                    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 24) {
                      onUpdateSettings({ hoursPerManday: Math.round(parsed * 10) / 10 });
                    }
                  }}
                  onBlur={() => {
                    const parsed = Number(draftHoursPerManday.replace(',', '.'));
                    const clamped =
                      Number.isFinite(parsed) && parsed >= 1
                        ? Math.min(24, Math.round(parsed * 10) / 10)
                        : 8;
                    setDraftHoursPerManday(String(clamped));
                    onUpdateSettings({ hoursPerManday: clamped });
                  }}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Notification duration (sec)</span>
                <input
                  type="number"
                  min={0.5}
                  max={10}
                  step="0.5"
                  value={draftNotificationSeconds}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setDraftNotificationSeconds(raw);
                    const parsed = Number(raw.replace(',', '.'));
                    if (Number.isFinite(parsed) && parsed >= 0.5 && parsed <= 10) {
                      onUpdateSettings({
                        notificationDurationMs: Math.round(parsed * 1000),
                      });
                    }
                  }}
                  onBlur={() => {
                    const parsed = Number(draftNotificationSeconds.replace(',', '.'));
                    const clampedSec =
                      Number.isFinite(parsed) && parsed >= 0.5
                        ? Math.min(10, Math.round(parsed * 10) / 10)
                        : 1.5;
                    setDraftNotificationSeconds(String(clampedSec));
                    onUpdateSettings({
                      notificationDurationMs: Math.round(clampedSec * 1000),
                    });
                  }}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              {settings.externalCalendarSyncEnabled && (
                <>
                  <div className="flex items-center justify-between py-2 border-t border-slate-200">
                    <span className="text-xs font-medium text-slate-900">
                      Auto-sync Google Calendar
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          autoSyncGoogleCalendar: !settings.autoSyncGoogleCalendar,
                        })
                      }
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                        settings.autoSyncGoogleCalendar
                          ? 'border-blue-200 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {settings.autoSyncGoogleCalendar ? 'Enabled' : 'Manual'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between py-2 border-t border-slate-200">
                    <span className="text-xs font-medium text-slate-900">
                      Auto-sync Outlook Calendar
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          autoSyncOutlookCalendar: !settings.autoSyncOutlookCalendar,
                        })
                      }
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                        settings.autoSyncOutlookCalendar
                          ? 'border-blue-200 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {settings.autoSyncOutlookCalendar ? 'Enabled' : 'Manual'}
                    </button>
                  </div>
                </>
              )}

              <div className="flex items-center justify-between gap-2 py-2 border-t border-slate-200">
                <div>
                  <span className="text-xs font-medium text-slate-900 block">
                    Background push notifications
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Notify even when web app is closed
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {devicePushSubscribed && onSendTestPush && (
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={() => void onSendTestPush()}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                    >
                      Test
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={() => void handleToggleBrowserAlerts()}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                      devicePushSubscribed || settings.browserNotificationsEnabled
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {pushBusy
                      ? '...'
                      : devicePushSubscribed
                        ? 'Active'
                        : settings.browserNotificationsEnabled
                          ? 'Enabled'
                          : 'Enable'}
                  </button>
                </div>
              </div>

              <div className="py-2 border-t border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-900">
                    Auto schedule reminders
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {settings.backgroundTaskRemindersEnabled && (
                      <input
                        type="time"
                        aria-label="Daily reminder time"
                        value={settings.dailyDigestTime || '08:30'}
                        onChange={(e) =>
                          onUpdateSettings({
                            dailyDigestTime: e.target.value || '08:30',
                            timezoneOffsetMinutes: new Date().getTimezoneOffset(),
                          })
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          backgroundTaskRemindersEnabled:
                            !settings.backgroundTaskRemindersEnabled,
                          timezoneOffsetMinutes: new Date().getTimezoneOffset(),
                        })
                      }
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                        settings.backgroundTaskRemindersEnabled
                          ? 'border-blue-200 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {settings.backgroundTaskRemindersEnabled ? 'On' : 'Off'}
                    </button>
                  </div>
                </div>

                {settings.backgroundTaskRemindersEnabled && (
                  <div className="space-y-2 pl-2 border-l-2 border-slate-200 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-700">Planned tasks (Plan Date)</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            remindPlannedTasksEnabled:
                              settings.remindPlannedTasksEnabled === false,
                          })
                        }
                        className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                          settings.remindPlannedTasksEnabled !== false
                            ? 'border-blue-200 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {settings.remindPlannedTasksEnabled !== false ? 'On' : 'Off'}
                      </button>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-700">Task deadlines</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            remindDeadlinesEnabled:
                              settings.remindDeadlinesEnabled === false,
                          })
                        }
                        className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                          settings.remindDeadlinesEnabled !== false
                            ? 'border-blue-200 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {settings.remindDeadlinesEnabled !== false ? 'On' : 'Off'}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-700">Meetings</span>
                      <div className="flex items-center gap-1.5">
                        {settings.remindMeetingsEnabled !== false && (
                          <select
                            value={settings.meetingLeadMinutes ?? 15}
                            onChange={(e) =>
                              onUpdateSettings({
                                meetingLeadMinutes: Number(e.target.value) || 15,
                              })
                            }
                            className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
                          >
                            <option value={10}>10m</option>
                            <option value={15}>15m</option>
                            <option value={30}>30m</option>
                            <option value={60}>60m</option>
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              remindMeetingsEnabled:
                                settings.remindMeetingsEnabled === false,
                            })
                          }
                          className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                            settings.remindMeetingsEnabled !== false
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {settings.remindMeetingsEnabled !== false ? 'On' : 'Off'}
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-700">Customer visits</span>
                      <div className="flex items-center gap-1.5">
                        {settings.remindVisitsEnabled !== false && (
                          <select
                            value={settings.visitLeadMinutes ?? 30}
                            onChange={(e) =>
                              onUpdateSettings({
                                visitLeadMinutes: Number(e.target.value) || 30,
                              })
                            }
                            className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
                          >
                            <option value={15}>15m</option>
                            <option value={30}>30m</option>
                            <option value={60}>1h</option>
                            <option value={120}>2h</option>
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              remindVisitsEnabled:
                                settings.remindVisitsEnabled === false,
                            })
                          }
                          className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                            settings.remindVisitsEnabled !== false
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {settings.remindVisitsEnabled !== false ? 'On' : 'Off'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {onOpenReminders && (
                <div className="flex items-center justify-between py-2 border-t border-slate-200">
                  <span className="text-xs font-medium text-slate-900">
                    Active reminders & alerts
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRulesModalOpen(false);
                      onOpenReminders();
                    }}
                    className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-600"
                  >
                    View Alerts
                  </button>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setRulesModalOpen(false)}
                  className="min-h-[42px] w-full rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Fullscreen Password Change Modal */}
      {passwordModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/45 p-0 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Change Password"
        >
          <div className="flex h-full w-full flex-col bg-white overflow-hidden">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Change My Password
              </h2>
              <button
                type="button"
                onClick={() => setPasswordModalOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              onSubmit={handlePasswordChange}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 space-y-4"
            >
              {passwordStatus && (
                <div
                  className={`rounded-md border px-3 py-2 text-xs font-medium ${
                    passwordStatus.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-red-200 bg-red-50 text-red-700'
                  }`}
                >
                  {passwordStatus.text}
                </div>
              )}

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Current Password</span>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">New Password</span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Min 6 chars"
                  required
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Confirm Password</span>
                <input
                  type="password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Repeat password"
                  required
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <div className="flex flex-col-reverse gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setPasswordModalOpen(false)}
                  className="min-h-[42px] rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="min-h-[42px] rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
