import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, MailCheck, ShieldCheck, UserCog, UserPlus, X } from 'lucide-react';
import { googleSignIn } from '../lib/googleAuth';
import { UserProfile } from '../types';
import { AppLogo } from './AppLogo';
import { GoogleSignInButton } from './GoogleSignInButton';

interface AuthModalProps {
  isOpen: boolean;
  initialTab?: 'login' | 'register' | 'admin' | 'profile';
  currentUser: UserProfile | null;
  token: string | null;
  onClose: () => void;
  onAuthenticated: (token: string, user: UserProfile) => void;
  onProfileUpdated: (user: UserProfile) => void;
  onLogout: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialTab = 'login',
  currentUser,
  token,
  onClose,
  onAuthenticated,
  onProfileUpdated,
  onLogout,
}) => {
  const [tab, setTab] = useState<'login' | 'register' | 'admin' | 'profile'>(initialTab);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Login form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register + OTP form
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regDept, setRegDept] = useState('Computer Science');
  const [regRole, setRegRole] = useState<'Student' | 'Advisor'>('Student');
  const [regPassword, setRegPassword] = useState('');
  const [otpStage, setOtpStage] = useState<'form' | 'verify' | 'done'>('form');
  const [otpInput, setOtpInput] = useState('');
  const [devOtpPreview, setDevOtpPreview] = useState<string | null>(null);

  // Admin setup / login
  const [adminStatus, setAdminStatus] = useState<{ adminClaimed: boolean; envAdminPasscodeConfigured: boolean }>({
    adminClaimed: false,
    envAdminPasscodeConfigured: false,
  });
  const [adminName, setAdminName] = useState('System Administrator');
  const [adminEmail, setAdminEmail] = useState('admin@comsats.edu.pk');
  const [adminPassword, setAdminPassword] = useState('');

  // Profile form
  const [profName, setProfName] = useState(currentUser?.full_name || '');
  const [profPhone, setProfPhone] = useState(currentUser?.phone || '');
  const [profDept, setProfDept] = useState(currentUser?.department || 'Computer Science');
  const [profNewPw, setProfNewPw] = useState('');

  useEffect(() => {
    if (isOpen) {
      setTab(currentUser && initialTab === 'profile' ? 'profile' : initialTab);
      setError(null);
      setNotice(null);
      setProfName(currentUser?.full_name || '');
      setProfPhone(currentUser?.phone || '');
      setProfDept(currentUser?.department || 'Computer Science');
      fetch('/api/auth/status')
        .then((r) => r.json())
        .then((d) => setAdminStatus(d))
        .catch(() => {});
    }
  }, [isOpen, initialTab, currentUser]);

  if (!isOpen) return null;

  const handleGoogleAuth = async () => {
    setGoogleLoading(true);
    setError(null);
    try {
      const { accessToken } = await googleSignIn();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Google sign-in failed');
      onAuthenticated(data.token, data.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sign in failed');
      onAuthenticated(data.token, data.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSession = async (role: 'Student' | 'Advisor') => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/demo-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to switch demo workspace');
      onAuthenticated(data.token, data.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to switch workspace');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: regName,
          username: regUsername,
          email: regEmail,
          phone: regPhone,
          department: regDept,
          role: regRole,
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');
      setDevOtpPreview(data.dev_otp_preview || null);
      setOtpStage('verify');
      setNotice(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: regEmail, otp: otpInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'OTP verification failed');
      setOtpStage('done');
      setNotice(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: regEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not resend OTP');
      setDevOtpPreview(data.dev_otp_preview || null);
      setNotice(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Resend failed');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const endpoint =
        adminStatus.adminClaimed && !adminStatus.envAdminPasscodeConfigured
          ? '/api/auth/login'
          : '/api/auth/claim-admin';

      const payload =
        endpoint === '/api/auth/login'
          ? { email: adminEmail, password: adminPassword }
          : { full_name: adminName, email: adminEmail, password: adminPassword };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Administrator sign in failed');
      onAuthenticated(data.token, data.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator setup failed');
    } finally {
      setLoading(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          full_name: profName,
          phone: profPhone,
          department: profDept,
          new_password: profNewPw || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update profile');
      onProfileUpdated(data.user);
      setProfNewPw('');
      setNotice('Profile saved securely.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Account and role authentication"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-6">
        <div className="flex items-center justify-between bg-[#065F46] px-5 sm:px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <AppLogo className="h-9 w-9 shrink-0" variant="navbar" />
            <div>
              <h2 className="text-base font-bold tracking-tight">Account &amp; Role Access</h2>
              <p className="text-xs text-emerald-100">Google OAuth, RBAC &amp; 5-minute OTP security</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-emerald-100 hover:bg-white/15 hover:text-white cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 bg-[#F5EFE6]/60 px-3 sm:px-4 pt-3 gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => { setTab('login'); setError(null); setNotice(null); }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'login' ? 'bg-white text-[#065F46] border border-b-white border-slate-200 -mb-px' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setTab('register'); setError(null); setNotice(null); }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'register' ? 'bg-white text-[#065F46] border border-b-white border-slate-200 -mb-px' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Register &amp; OTP
          </button>
          <button
            type="button"
            onClick={() => { setTab('admin'); setError(null); setNotice(null); }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'admin' ? 'bg-white text-[#065F46] border border-b-white border-slate-200 -mb-px' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Admin Access
          </button>
          {currentUser && token && (
            <button
              type="button"
              onClick={() => { setTab('profile'); setError(null); setNotice(null); }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'profile' ? 'bg-white text-[#065F46] border border-b-white border-slate-200 -mb-px' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              My Profile
            </button>
          )}
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-[#065F46]">
              {notice}
            </div>
          )}

          {tab === 'login' && (
            <div className="space-y-4">
              <GoogleSignInButton
                fullWidth
                loading={googleLoading}
                disabled={loading}
                onClick={handleGoogleAuth}
                label="Sign in with Google"
              />

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="mx-3 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  or with email &amp; password
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <form onSubmit={handleLogin} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Institutional Email</label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="rabiazafar.web@gmail.com"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#065F46] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#065F46] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading || googleLoading}
                  className="w-full rounded-xl bg-[#065F46] py-2.5 text-sm font-semibold text-white hover:bg-[#054d39] transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {loading ? 'Signing in...' : 'Sign In'}
                </button>
              </form>

              <div className="border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold text-slate-500 mb-2.5">Quick Preview Role Switch (Student / Advisor):</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={loading || googleLoading}
                    onClick={() => handleDemoSession('Student')}
                    className="rounded-xl border border-slate-200 bg-[#F5EFE6] px-3 py-2.5 text-xs font-semibold text-slate-800 hover:border-[#065F46] transition-colors cursor-pointer"
                  >
                    Student: Rabia Zafar
                  </button>
                  <button
                    type="button"
                    disabled={loading || googleLoading}
                    onClick={() => handleDemoSession('Advisor')}
                    className="rounded-xl border border-slate-200 bg-[#F5EFE6] px-3 py-2.5 text-xs font-semibold text-slate-800 hover:border-[#065F46] transition-colors cursor-pointer"
                  >
                    Advisor: Yasmeen Jana
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'register' && (
            <div className="space-y-4">
              {otpStage === 'form' && (
                <>
                  <GoogleSignInButton
                    fullWidth
                    loading={googleLoading}
                    disabled={loading}
                    onClick={handleGoogleAuth}
                    label="Continue with Google"
                  />

                  <div className="relative flex items-center">
                    <div className="flex-grow border-t border-slate-200" />
                    <span className="mx-3 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      or register manually
                    </span>
                    <div className="flex-grow border-t border-slate-200" />
                  </div>

                  <form onSubmit={handleRegister} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                        <input
                          type="text"
                          required
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                          placeholder="Rabia Zafar"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#065F46] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
                        <input
                          type="text"
                          required
                          value={regUsername}
                          onChange={(e) => setRegUsername(e.target.value)}
                          placeholder="rabia.zafar"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#065F46] focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Institutional Email</label>
                        <input
                          type="email"
                          required
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="student@comsats.edu.pk"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#065F46] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                        <input
                          type="text"
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          placeholder="+92-300-0000000"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#065F46] focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                        <select
                          value={regDept}
                          onChange={(e) => setRegDept(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#065F46] focus:outline-none bg-white"
                        >
                          <option>Computer Science</option>
                          <option>Software Engineering</option>
                          <option>Data Science</option>
                          <option>Information Systems</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
                        <select
                          value={regRole}
                          onChange={(e) => setRegRole(e.target.value as 'Student' | 'Advisor')}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#065F46] focus:outline-none bg-white"
                        >
                          <option value="Student">Student</option>
                          <option value="Advisor">Academic Advisor</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Password (min 8 chars, upper, lower, number, special)
                      </label>
                      <input
                        type="password"
                        required
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="e.g. Campus@2026"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#065F46] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading || googleLoading}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#065F46] py-2.5 text-sm font-semibold text-white hover:bg-[#054d39] transition-colors cursor-pointer"
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      <span>{loading ? 'Creating account...' : 'Register & Send OTP'}</span>
                    </button>
                  </form>
                </>
              )}

              {otpStage === 'verify' && (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="rounded-xl bg-[#F5EFE6] p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#065F46]">
                      <MailCheck className="h-4 w-4" aria-hidden="true" />
                      <span>5-Minute OTP Verification (SDD FR-1.2)</span>
                    </div>
                    <p className="text-xs text-slate-700">
                      Enter the 6-digit verification code sent to <strong>{regEmail}</strong>.
                    </p>
                    {devOtpPreview && (
                      <p className="font-mono-tabular text-xs font-bold text-[#B57C8E] pt-1">
                        Preview Email Inbox OTP: {devOtpPreview}
                      </p>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value)}
                    placeholder="Enter 6-digit OTP"
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-center font-mono-tabular text-lg tracking-widest focus:border-[#065F46] focus:outline-none"
                  />
                  <div className="flex gap-2.5">
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 rounded-xl bg-[#065F46] py-2.5 text-sm font-semibold text-white hover:bg-[#054d39] cursor-pointer"
                    >
                      Verify OTP
                    </button>
                    <button
                      type="button"
                      onClick={handleResendOtp}
                      disabled={loading}
                      className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Resend OTP
                    </button>
                  </div>
                </form>
              )}

              {otpStage === 'done' && (
                <div className="rounded-xl bg-[#F5EFE6] p-5 text-center space-y-3">
                  <CheckCircle2 className="h-9 w-9 text-[#065F46] mx-auto" />
                  <h3 className="text-sm font-bold text-slate-900">OTP Verified</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Your account status is now <strong>PENDING_ADMIN_VERIFICATION</strong>. An Administrator can approve it inside the Admin Console.
                  </p>
                  <button
                    type="button"
                    onClick={() => { setOtpStage('form'); setTab('login'); }}
                    className="rounded-xl bg-[#065F46] px-5 py-2 text-xs font-semibold text-white hover:bg-[#054d39] cursor-pointer"
                  >
                    Return to Sign In
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'admin' && (
            <form onSubmit={handleAdminSubmit} className="space-y-3.5">
              <div className="rounded-xl bg-[#F5EFE6] p-3.5 text-xs text-slate-700 flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 text-[#065F46] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {!adminStatus.adminClaimed && !adminStatus.envAdminPasscodeConfigured
                    ? 'First-run setup: Claim the initial Administrator account by setting a strong password below.'
                    : adminStatus.envAdminPasscodeConfigured
                      ? 'Administrator access is protected by your server ADMIN_PASSCODE secret.'
                      : 'Sign in with your claimed Administrator credentials.'}
                </span>
              </div>

              {!adminStatus.adminClaimed && !adminStatus.envAdminPasscodeConfigured && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Administrator Name</label>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#065F46] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Administrator Email</label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#065F46] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {adminStatus.envAdminPasscodeConfigured ? 'Server Admin Passcode' : 'Administrator Password (min 8 chars, upper, lower, number, symbol)'}
                </label>
                <input
                  type="password"
                  required
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Enter strong administrator password"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#065F46] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#065F46] py-2.5 text-sm font-semibold text-white hover:bg-[#054d39] transition-colors cursor-pointer"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>
                  {!adminStatus.adminClaimed && !adminStatus.envAdminPasscodeConfigured
                    ? 'Claim & Sign In as Admin'
                    : 'Sign In to Admin Console'}
                </span>
              </button>
            </form>
          )}

          {tab === 'profile' && currentUser && (
            <form onSubmit={handleProfileSave} className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F5EFE6] px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <UserCog className="h-4 w-4 text-[#065F46] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{currentUser.email}</p>
                    <p className="text-[11px] text-slate-600">Role: {currentUser.role}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { onLogout(); onClose(); }}
                  className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 shrink-0 cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={profName}
                  onChange={(e) => setProfName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#065F46] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={profPhone}
                    onChange={(e) => setProfPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#065F46] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                  <input
                    type="text"
                    value={profDept}
                    onChange={(e) => setProfDept(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#065F46] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Password (optional)</label>
                <input
                  type="password"
                  value={profNewPw}
                  onChange={(e) => setProfNewPw(e.target.value)}
                  placeholder="Leave blank to keep current password"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#065F46] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#065F46] py-2.5 text-sm font-semibold text-white hover:bg-[#054d39] cursor-pointer"
              >
                {loading ? 'Saving...' : 'Update Profile'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
