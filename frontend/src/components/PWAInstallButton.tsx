import React, { useState } from 'react';
import { Download, MonitorSmartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full bg-white/15 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-white ring-1 ring-white/25 transition-colors hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0 cursor-pointer"
        title="Install AI GPA Predictor to Chrome or Desktop"
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#065F46] text-white">
                  <MonitorSmartphone className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="pwa-install-title" className="text-base font-bold text-slate-900">
                    Install AI GPA Predictor
                  </h3>
                  <p className="text-xs text-slate-500">Works offline on Chrome Desktop, Android &amp; iOS</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label="Close install instructions"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl bg-[#F5EFE6] p-4 text-sm text-slate-700 space-y-2.5">
              {isIOS ? (
                <>
                  <p className="font-semibold text-slate-900">On iPhone / iPad (Safari):</p>
                  <ol className="list-decimal pl-5 space-y-1 text-xs leading-relaxed">
                    <li>Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</li>
                    <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                    <li>Tap <strong>Add</strong> to launch AI GPA Predictor as a standalone app.</li>
                  </ol>
                </>
              ) : (
                <>
                  <p className="font-semibold text-slate-900">On Chrome / Edge (Desktop &amp; Android):</p>
                  <ol className="list-decimal pl-5 space-y-1 text-xs leading-relaxed">
                    <li>Open the browser address bar or 3-dot menu (<strong>⋮</strong>).</li>
                    <li>Select <strong>Install AI GPA Predictor</strong> (or <strong>Cast, save, and share → Install page as app</strong>).</li>
                    <li>If viewed inside an embedded preview frame, open the app URL in a dedicated browser tab to trigger one-click Chrome install.</li>
                  </ol>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-xl bg-[#065F46] py-2.5 text-sm font-semibold text-white hover:bg-[#054d39] transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#065F46] px-4 py-2 text-xs font-medium text-white shadow-lg border border-white/15">
      <WifiOff className="h-3.5 w-3.5 text-[#F5EFE6]" aria-hidden="true" />
      <span>Offline Mode — Cached predictions &amp; study plans active</span>
    </div>
  );
};
