import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { AuthStatusResponse, LocalUser } from '../types';
import { loginLocalUser, setupFirstAdmin } from '../services/localAuth';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateViewProps {
  authStatus: AuthStatusResponse | null;
  statusError: string | null;
  sessionNotice: string | null;
  onAuthenticated: (token: string, user: LocalUser) => void;
  onRetryStatus: () => void;
}

export const AuthGateView: React.FC<AuthGateViewProps> = ({
  authStatus,
  statusError,
  sessionNotice,
  onAuthenticated,
  onRetryStatus,
}) => {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFirstRunSetup = authStatus !== null && !authStatus.initialized;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanUser = username.trim().toLowerCase();
    if (!cleanUser) {
      setError('Please enter a username.');
      return;
    }
    if (!password) {
      setError('Please enter a password.');
      return;
    }

    if (isFirstRunSetup) {
      if (!/^[a-z0-9._-]{3,32}$/.test(cleanUser)) {
        setError(
          'Username must be 3-32 characters (letters, numbers, dots, underscores, or hyphens).'
        );
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Password confirmation does not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const result = isFirstRunSetup
        ? await setupFirstAdmin({
            username: cleanUser,
            displayName: displayName.trim() || cleanUser,
            password,
          })
        : await loginLocalUser({
            username: cleanUser,
            password,
          });
      onAuthenticated(result.sessionToken, result.user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto overscroll-contain bg-slate-50 text-slate-900">
      <div className="min-h-full flex flex-col justify-center px-3.5 py-6 sm:px-6 sm:py-12 lg:px-8">
        <div className="mx-auto w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-slate-200 bg-white overflow-hidden">
        {/* Left context panel */}
        <div className="lg:col-span-5 bg-slate-900 text-white p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <img
                src="/src/assets/images/freelancy_app_icon_1796069454425.jpg"
                alt="Freelancy"
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-lg shrink-0 object-cover"
              />
              <div className="font-display text-xl font-bold tracking-tight text-white">
                Freelancy
              </div>
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Full-Time & Freelance Productivity Workspace
            </p>

            <h1 className="mt-5 sm:mt-8 font-display text-xl sm:text-2xl font-bold tracking-tight text-white leading-snug">
              {isFirstRunSetup
                ? 'Initialize Workspace Access'
                : 'Sign in to Your Workspace'}
            </h1>
            <p className="mt-2.5 sm:mt-3 text-xs sm:text-sm text-slate-300 leading-relaxed">
              {isFirstRunSetup
                ? 'Create the primary administrator username and password to secure projects, travel expenses, budgets, and calendar integrations.'
                : 'Enter your local account credentials to access projects, task timelines, customer visits, and calendar settings.'}
            </p>
          </div>

          <div className="mt-6 sm:mt-10 border-t border-slate-800 pt-4 sm:pt-5 space-y-2 sm:space-y-2.5 text-xs text-slate-400">
            <div className="flex items-center gap-2 text-slate-300">
              <ShieldCheck className="h-4 w-4 text-blue-400 shrink-0" />
              <span>Role-based section authorization</span>
            </div>
            <div className="flex items-center gap-2 text-slate-300">
              <Lock className="h-4 w-4 text-blue-400 shrink-0" />
              <span>Server-verified password authentication</span>
            </div>
          </div>
        </div>

        {/* Right form panel */}
        <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
          {statusError ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                {statusError}
              </div>
              <button
                type="button"
                onClick={onRetryStatus}
                className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Retry Connection
              </button>
            </div>
          ) : authStatus === null ? (
            <div className="space-y-4 py-8">
              <div className="h-5 w-40 rounded bg-slate-100 animate-pulse" />
              <div className="h-10 w-full rounded bg-slate-100 animate-pulse" />
              <div className="h-10 w-full rounded bg-slate-100 animate-pulse" />
              <div className="h-10 w-32 rounded bg-slate-100 animate-pulse" />
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    {isFirstRunSetup ? 'Create Administrator Account' : 'Account Sign In'}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {isFirstRunSetup
                      ? 'First-run setup runs once. You can add additional users and configure permissions afterward in Access & Users.'
                      : 'Use your assigned workspace username and password.'}
                  </p>
                </div>
                <PWAInstallButton variant="header" />
              </div>

              {sessionNotice && (
                <div className="rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  {sessionNotice}
                </div>
              )}

              {error && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              {isFirstRunSetup && (
                <label className="block text-xs text-slate-700">
                  <span className="font-medium">Display Name</span>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g., Alex Morgan"
                    autoComplete="name"
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>
              )}

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Username *</span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={isFirstRunSetup ? 'e.g., admin' : 'Enter username'}
                  autoComplete="username"
                  required
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Password *</span>
                <div className="relative mt-1.5">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isFirstRunSetup ? 'Minimum 6 characters' : 'Enter password'}
                    autoComplete={isFirstRunSetup ? 'new-password' : 'current-password'}
                    required
                    className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 pr-10 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </label>

              {isFirstRunSetup && (
                <label className="block text-xs text-slate-700">
                  <span className="font-medium">Confirm Password *</span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    required
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] sm:min-h-0 w-full items-center justify-center gap-2 rounded-md bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                {isFirstRunSetup ? (
                  <>
                    <UserPlus className="h-4 w-4" />
                    <span>{submitting ? 'Creating Admin...' : 'Create Admin & Enter Workspace'}</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="h-4 w-4" />
                    <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
    </div>
  );
};
