import React, { useState } from 'react';
import { User } from 'lucide-react';
import { AdminConsole } from './components/AdminConsole';
import { AdvisorPortal } from './components/AdvisorPortal';
import { AppLogo } from './components/AppLogo';
import { AuthModal } from './components/AuthModal';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { StudentDashboard } from './components/StudentDashboard';
import { googleSignIn, googleSignOut } from './lib/googleAuth';
import { UserProfile } from './types';

type ActivePortal = 'student' | 'history' | 'advisor' | 'admin';

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [activePortal, setActivePortal] = useState<ActivePortal>('student');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'login' | 'register' | 'admin' | 'profile'>('login');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  const displayName = currentUser?.full_name || 'Rabia Zafar';

  const openAuth = (tab: 'login' | 'register' | 'admin' | 'profile' = 'login') => {
    setGoogleError(null);
    setAuthInitialTab(tab);
    setAuthModalOpen(true);
  };

  const handleAuthenticated = (newToken: string, user: UserProfile) => {
    setToken(newToken);
    setCurrentUser(user);
    setGoogleError(null);
    if (user.role === 'Advisor') setActivePortal('advisor');
    else if (user.role === 'Admin') setActivePortal('admin');
    else setActivePortal('student');
  };

  const handleQuickGoogleSignIn = async () => {
    setGoogleLoading(true);
    setGoogleError(null);
    try {
      const { accessToken } = await googleSignIn();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Google sign-in verification failed.');
      }
      handleAuthenticated(data.token, data.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled or unavailable.';
      setGoogleError(msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleLogout = async () => {
    await googleSignOut();
    setToken(null);
    setCurrentUser(null);
    setActivePortal('student');
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-slate-900 flex flex-col">
      {/* Top Navbar: Deep Emerald Green (#065F46) with crisp white text */}
      <header className="sticky top-0 z-40 bg-[#065F46] text-white shadow-sm no-print">
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-5">
          {/* Left: App Logo + Title "AI GPA PREDICTOR" */}
          <button
            type="button"
            onClick={() => setActivePortal('student')}
            className="inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white rounded-lg"
          >
            <AppLogo className="h-8 w-8 sm:h-9 sm:w-9 shrink-0" variant="navbar" />
            <span className="text-sm sm:text-base lg:text-lg font-bold tracking-wide text-white">
              AI GPA PREDICTOR
            </span>
          </button>

          {/* Center: Clean single-line portal navigation */}
          <nav className="hidden lg:flex items-center gap-5 text-xs font-semibold text-emerald-100" aria-label="Primary navigation">
            <button
              type="button"
              onClick={() => setActivePortal('student')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activePortal === 'student'
                  ? 'text-white border-[#B57C8E]'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Predictor
            </button>
            <button
              type="button"
              onClick={() => setActivePortal('history')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activePortal === 'history'
                  ? 'text-white border-[#B57C8E]'
                  : 'border-transparent hover:text-white'
              }`}
            >
              History &amp; Messages
            </button>
            <button
              type="button"
              onClick={() => setActivePortal('advisor')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activePortal === 'advisor'
                  ? 'text-white border-[#B57C8E]'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Advisor Portal
            </button>
            <button
              type="button"
              onClick={() => setActivePortal('admin')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activePortal === 'admin'
                  ? 'text-white border-[#B57C8E]'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Admin Console
            </button>
          </nav>

          {/* Right: PWA Install + Google Sign-In (desktop) + User Profile Pill Badge */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />

            {!currentUser && (
              <div className="hidden md:inline-flex">
                <GoogleSignInButton
                  compact
                  loading={googleLoading}
                  onClick={handleQuickGoogleSignIn}
                  label="Sign in with Google"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => openAuth(currentUser ? 'profile' : 'login')}
              className="inline-flex items-center gap-2 rounded-full bg-white/15 px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold text-white ring-1 ring-white/25 transition-colors hover:bg-white/25 whitespace-nowrap shrink-0 cursor-pointer"
              title="Manage account, sign in, or switch role"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#B57C8E] text-white shrink-0">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="max-w-[96px] sm:max-w-[130px] truncate">{displayName}</span>
            </button>
          </div>
        </div>

        {/* Tablet & Mobile Sub-Nav */}
        <div className="flex lg:hidden items-center justify-between gap-2 border-t border-white/15 px-3 py-2 text-[11px] font-semibold text-emerald-100 overflow-x-auto">
          <div className="flex items-center gap-1.5 sm:gap-3">
            {(
              [
                { id: 'student', label: 'Predictor' },
                { id: 'history', label: 'History' },
                { id: 'advisor', label: 'Advisor' },
                { id: 'admin', label: 'Admin' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePortal(item.id)}
                className={`px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                  activePortal === item.id ? 'bg-white/20 text-white' : 'hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {!currentUser && (
            <div className="md:hidden shrink-0">
              <GoogleSignInButton
                compact
                loading={googleLoading}
                onClick={handleQuickGoogleSignIn}
                label="Google"
              />
            </div>
          )}
        </div>
      </header>

      {googleError && (
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pt-4 no-print">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
            <span>{googleError}</span>
            <button type="button" onClick={() => setGoogleError(null)} className="underline shrink-0 cursor-pointer">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content Workspace (Pure White #FFFFFF) */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {(activePortal === 'student' || activePortal === 'history') && (
          <StudentDashboard
            token={token}
            activeSubTab={activePortal === 'history' ? 'history' : 'predictor'}
            onOpenAuth={() => openAuth('login')}
          />
        )}

        {activePortal === 'advisor' && (
          <AdvisorPortal
            token={token && (currentUser?.role === 'Advisor' || currentUser?.role === 'Admin') ? token : null}
            onOpenAuth={() => openAuth('login')}
          />
        )}

        {activePortal === 'admin' && (
          <AdminConsole
            token={token && currentUser?.role === 'Admin' ? token : null}
            onOpenAdminAuth={() => openAuth('admin')}
          />
        )}
      </main>

      <footer className="border-t border-slate-100 py-5 px-4 text-center text-xs text-slate-400 no-print">
        AI Based GPA Prediction System · Predictive Academic Analytics &amp; Early Intervention Platform
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        initialTab={authInitialTab}
        currentUser={currentUser}
        token={token}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
        onProfileUpdated={(u) => setCurrentUser(u)}
        onLogout={handleLogout}
      />

      <OfflineIndicator />
    </div>
  );
}
