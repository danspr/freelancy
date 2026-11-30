import React, { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  useBodyScrollLock(showGuideModal);

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  if (variant === 'card') {
    if (isInstalled) {
      return (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <div className="font-semibold">App Installed</div>
              <div className="text-[11px] text-emerald-700">
                Freelancy is running as an installed app on this device.
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="Freelancy app icon"
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-lg border border-slate-200 shrink-0 object-cover"
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900">
                Install Freelancy on Your Device
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {isInstallable
                  ? 'Add to your home screen or desktop for one-tap access and full-screen mode.'
                  : isIOS
                    ? 'Add Freelancy to your iPhone or iPad Home Screen via Safari Share menu.'
                    : 'Add Freelancy to your phone home screen via your browser menu for faster access.'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="inline-flex min-h-[40px] sm:min-h-0 shrink-0 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            {isInstallable ? (
              <>
                <Download className="h-3.5 w-3.5" />
                <span>Install App</span>
              </>
            ) : (
              <>
                <Smartphone className="h-3.5 w-3.5" />
                <span>{isIOS ? 'iOS Install Guide' : 'How to Install'}</span>
              </>
            )}
          </button>
        </div>

        {showGuideModal && (
          <InstallGuideModal
            isIOS={isIOS}
            onClose={() => setShowGuideModal(false)}
          />
        )}
      </>
    );
  }

  // Already running in standalone mode: suppress header/sidebar install triggers
  if (isInstalled) {
    return null;
  }

  if (variant === 'sidebar') {
    if (!isInstallable && !isIOS) {
      return null;
    }

    return (
      <>
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <Download className="h-4 w-4 shrink-0" />
          <span>{isInstallable ? 'Install App' : 'Install on iOS'}</span>
        </button>

        {showGuideModal && (
          <InstallGuideModal
            isIOS={isIOS}
            onClose={() => setShowGuideModal(false)}
          />
        )}
      </>
    );
  }

  // Default: 'header'
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex h-10 sm:h-[38px] items-center justify-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 sm:px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        aria-label="Install Freelancy app"
        title="Install Freelancy app"
      >
        <Download className="h-4 w-4 shrink-0" />
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuideModal(true)}
          className="inline-flex h-10 sm:h-[38px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 sm:px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          aria-label="Install Freelancy on iOS"
          title="Install on iPhone or iPad"
        >
          <Download className="h-4 w-4 text-blue-600 shrink-0" />
          <span className="hidden sm:inline">Install App</span>
          <span className="sm:hidden">Install</span>
        </button>

        {showGuideModal && (
          <InstallGuideModal
            isIOS={true}
            onClose={() => setShowGuideModal(false)}
          />
        )}
      </>
    );
  }

  return null;
};

interface InstallGuideModalProps {
  isIOS: boolean;
  onClose: () => void;
}

const InstallGuideModal: React.FC<InstallGuideModalProps> = ({ isIOS, onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
    >
      <div className="w-full max-w-sm rounded-t-2xl sm:rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="Freelancy app icon"
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-lg border border-slate-200 shrink-0 object-cover"
            />
            <div>
              <h3
                id="pwa-install-guide-title"
                className="font-display text-base font-semibold text-slate-900"
              >
                {isIOS ? 'Install on iPhone / iPad' : 'Install Freelancy App'}
              </h3>
              <p className="text-[11px] text-slate-500">
                Add to your Home Screen for quick one-tap access
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close installation guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isIOS ? (
          <ol className="mt-4 space-y-2.5 text-xs text-slate-700">
            <li className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 font-mono text-[11px] font-semibold text-white">
                1
              </span>
              <span>
                Tap the <strong className="text-slate-900">Share</strong> button{' '}
                <Share className="inline h-3.5 w-3.5 text-blue-600 align-text-bottom" />{' '}
                in the Safari toolbar.
              </span>
            </li>
            <li className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 font-mono text-[11px] font-semibold text-white">
                2
              </span>
              <span>
                Scroll down and tap{' '}
                <strong className="text-slate-900">Add to Home Screen</strong>, then tap{' '}
                <strong className="text-slate-900">Add</strong>.
              </span>
            </li>
          </ol>
        ) : (
          <ol className="mt-4 space-y-2.5 text-xs text-slate-700">
            <li className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 font-mono text-[11px] font-semibold text-white">
                1
              </span>
              <span>
                Open your browser menu (three dots or address bar install icon).
              </span>
            </li>
            <li className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 font-mono text-[11px] font-semibold text-white">
                2
              </span>
              <span>
                Choose <strong className="text-slate-900">Install app</strong> or{' '}
                <strong className="text-slate-900">Add to Home screen</strong>.
              </span>
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full min-h-[42px] rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
        >
          Got It
        </button>
      </div>
    </div>
  );
};
