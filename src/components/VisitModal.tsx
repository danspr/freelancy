import React, { useEffect, useMemo, useState } from 'react';
import { Car, Bike, X } from 'lucide-react';
import { CustomerVisit, Project, VehicleType, VisitStatus } from '../types';
import {
  formatCurrency,
  getTodayISO,
  splitAndSortProjects,
} from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { FormattedNumberInput } from './FormattedNumberInput';

interface VisitModalProps {
  open: boolean;
  projects: Project[];
  editingVisit: CustomerVisit | null;
  defaultProjectId?: string;
  defaultDate?: string;
  defaultCarGasCost?: number;
  defaultMotorcycleGasCost?: number;
  defaultTollCost?: number;
  externalCalendarSyncEnabled: boolean;
  googleConnected: boolean;
  autoSyncDefault: boolean;
  outlookConnected: boolean;
  autoSyncOutlookDefault: boolean;
  onClose: () => void;
  onSave: (
    data: Omit<CustomerVisit, 'id' | 'createdAt' | 'linkedExpenseId'>,
    options: {
      existingVisit?: CustomerVisit;
      syncToGoogle: boolean;
      syncToOutlook: boolean;
    }
  ) => void;
}

export const VisitModal: React.FC<VisitModalProps> = ({
  open,
  projects,
  editingVisit,
  defaultProjectId,
  defaultDate,
  defaultCarGasCost = 50000,
  defaultMotorcycleGasCost = 20000,
  defaultTollCost = 0,
  externalCalendarSyncEnabled,
  googleConnected,
  autoSyncDefault,
  outlookConnected,
  autoSyncOutlookDefault,
  onClose,
  onSave,
}) => {
  const groupedProjects = useMemo(
    () => splitAndSortProjects(projects),
    [projects]
  );
  const activeProjects = useMemo(
    () => groupedProjects.ordered.filter((p) => p.status !== 'archived'),
    [groupedProjects]
  );

  const [projectId, setProjectId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [location, setLocation] = useState('');
  const [visitDate, setVisitDate] = useState(getTodayISO());
  const [visitTime, setVisitTime] = useState('10:00');
  const [purpose, setPurpose] = useState('');
  const [status, setStatus] = useState<VisitStatus>('scheduled');
  const [vehicleType, setVehicleType] = useState<VehicleType>('car');
  const [gasCost, setGasCost] = useState<number | ''>(defaultCarGasCost);
  const [gasCostManuallyEdited, setGasCostManuallyEdited] = useState(false);
  const [tollCost, setTollCost] = useState<number | ''>(defaultTollCost);
  const [syncToGoogle, setSyncToGoogle] = useState(true);
  const [syncToOutlook, setSyncToOutlook] = useState(true);
  const [error, setError] = useState('');

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    if (editingVisit) {
      setProjectId(editingVisit.projectId);
      setCustomerName(editingVisit.customerName);
      setLocation(editingVisit.location);
      setVisitDate(editingVisit.visitDate);
      setVisitTime(editingVisit.visitTime);
      setPurpose(editingVisit.purpose);
      setStatus(editingVisit.status);
      setVehicleType(editingVisit.vehicleType);
      setGasCost(editingVisit.gasCost);
      setGasCostManuallyEdited(true);
      setTollCost(editingVisit.tollCost);
      setSyncToGoogle(
        Boolean(editingVisit.googleEventId) || (googleConnected && autoSyncDefault)
      );
      setSyncToOutlook(
        Boolean(editingVisit.outlookEventId) ||
          (outlookConnected && autoSyncOutlookDefault)
      );
    } else {
      const initialProjId =
        defaultProjectId ||
        activeProjects[0]?.id ||
        groupedProjects.ordered[0]?.id ||
        '';
      const initialProj = projects.find((p) => p.id === initialProjId);
      setProjectId(initialProjId);
      setCustomerName(initialProj?.clientOrDept || '');
      setLocation('');
      setVisitDate(defaultDate || getTodayISO());
      setVisitTime('10:00');
      setPurpose('');
      setStatus('scheduled');
      setVehicleType('car');
      setGasCost(defaultCarGasCost);
      setGasCostManuallyEdited(false);
      setTollCost(defaultTollCost);
      setSyncToGoogle(googleConnected && autoSyncDefault);
      setSyncToOutlook(outlookConnected && autoSyncOutlookDefault);
    }
    setError('');
  }, [
    open,
    editingVisit,
    defaultProjectId,
    defaultDate,
    defaultCarGasCost,
    defaultMotorcycleGasCost,
    defaultTollCost,
    projects,
    googleConnected,
    autoSyncDefault,
    outlookConnected,
    autoSyncOutlookDefault,
  ]);

  if (!open) return null;

  const parsedGas = Math.max(0, Number(gasCost === '' ? 0 : gasCost) || 0);
  const parsedToll = Math.max(0, Number(tollCost === '' ? 0 : tollCost) || 0);
  const totalTripCost = parsedGas + parsedToll;

  const handleVehicleTypeChange = (nextVehicle: VehicleType) => {
    setVehicleType(nextVehicle);
    if (!editingVisit && !gasCostManuallyEdited) {
      setGasCost(nextVehicle === 'car' ? defaultCarGasCost : defaultMotorcycleGasCost);
    }
  };

  const handleProjectChange = (nextProjectId: string) => {
    setProjectId(nextProjectId);
    if (!editingVisit && !customerName.trim()) {
      const proj = projects.find((p) => p.id === nextProjectId);
      if (proj) setCustomerName(proj.clientOrDept);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) {
      setError('Please select a project for this visit.');
      return;
    }
    if (!customerName.trim()) {
      setError('Customer or site name is required.');
      return;
    }
    if (!visitDate) {
      setError('Visit date is required.');
      return;
    }

    onSave(
      {
        projectId,
        customerName: customerName.trim(),
        location: location.trim(),
        visitDate,
        visitTime: visitTime || '09:00',
        purpose: purpose.trim(),
        status,
        vehicleType,
        gasCost: parsedGas,
        tollCost: parsedToll,
      },
      {
        existingVisit: editingVisit || undefined,
        syncToGoogle: externalCalendarSyncEnabled && googleConnected && syncToGoogle,
        syncToOutlook: externalCalendarSyncEnabled && outlookConnected && syncToOutlook,
      }
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="visit-modal-title"
    >
      <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[92dvh] sm:max-w-lg sm:rounded-xl sm:border sm:border-slate-200">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <h2 id="visit-modal-title" className="font-display text-base font-semibold text-slate-900">
            {editingVisit ? 'Edit Customer Visit & Trip Cost' : 'Schedule Customer Visit'}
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
            Project (Budget & Schedule Link)
            <select
              value={projectId}
              onChange={(e) => handleProjectChange(e.target.value)}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-700">
              Customer / Site Name
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Kestrel Advisory HQ"
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Location / Address
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Downtown Tower, Floor 12"
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-xs font-medium text-slate-700">
              Visit Date
              <input
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Visit Time
              <input
                type="time"
                value={visitTime}
                onChange={(e) => setVisitTime(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Visit Status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as VisitStatus)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="scheduled">Scheduled</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
          </div>

          <label className="block text-xs font-medium text-slate-700">
            Visit Purpose / Agenda
            <input
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g. On-site UX walkthrough and hardware check"
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </label>

          {/* Trip Cost Breakdown */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                Trip Cost Calculation
              </span>
              <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                Total: {formatCurrency(totalTripCost)}
              </span>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700">Vehicle Category</span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleVehicleTypeChange('car')}
                  className={`flex min-h-[42px] sm:min-h-0 items-center justify-center gap-2 rounded-md border py-2 text-xs font-medium transition-colors ${
                    vehicleType === 'car'
                      ? 'border-blue-600 bg-white text-blue-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Car className="h-4 w-4" />
                  <span>Car</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleVehicleTypeChange('motorcycle')}
                  className={`flex min-h-[42px] sm:min-h-0 items-center justify-center gap-2 rounded-md border py-2 text-xs font-medium transition-colors ${
                    vehicleType === 'motorcycle'
                      ? 'border-blue-600 bg-white text-blue-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Bike className="h-4 w-4" />
                  <span>Motorcycle</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-slate-700">
                Gas / Oil Cost
                <div className="mt-1.5">
                  <FormattedNumberInput
                    min={0}
                    value={gasCost}
                    onChange={(val) => {
                      setGasCostManuallyEdited(true);
                      setGasCost(val);
                    }}
                    placeholder="50.000"
                    aria-label="Gas or oil cost"
                  />
                </div>
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Toll Cost
                <div className="mt-1.5">
                  <FormattedNumberInput
                    min={0}
                    value={tollCost}
                    onChange={setTollCost}
                    placeholder="0"
                    aria-label="Toll cost"
                  />
                </div>
              </label>
            </div>

            <p className="text-[11px] text-slate-500">
              {status === 'cancelled'
                ? 'Cancelled visits do not add expenses to the project budget.'
                : 'Automatically logged as a Travel expense under the selected project budget.'}
            </p>
          </div>

          {externalCalendarSyncEnabled && (
            <div className="space-y-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={googleConnected && syncToGoogle}
                    onChange={(e) => setSyncToGoogle(e.target.checked)}
                    disabled={!googleConnected}
                    className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600 disabled:opacity-50"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      {editingVisit?.googleEventId
                        ? 'Update linked Google Calendar visit event'
                        : 'Sync visit schedule to Google Calendar'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {googleConnected
                        ? 'Adds this customer visit to your primary Google Calendar.'
                        : 'Connect Google Calendar to also sync to Google.'}
                    </div>
                  </div>
                </label>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={outlookConnected && syncToOutlook}
                    onChange={(e) => setSyncToOutlook(e.target.checked)}
                    disabled={!outlookConnected}
                    className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600 disabled:opacity-50"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      {editingVisit?.outlookEventId
                        ? 'Update linked Outlook Calendar visit event'
                        : 'Sync visit schedule to Outlook Calendar'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {outlookConnected
                        ? 'Adds this customer visit to your connected Outlook Calendar.'
                        : 'Sign in with Outlook to also sync to Outlook Calendar.'}
                    </div>
                  </div>
                </label>
              </div>
            </div>
          )}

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
              {editingVisit ? 'Save Visit' : 'Schedule Visit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
