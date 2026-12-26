import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Mail, ShieldAlert, Sparkles } from 'lucide-react';
import { EduLogo } from './EduLogo';
import { FieldLabel, InlineAlert } from './UiPrimitives';
import { StudentRegistrationWizard } from './student/StudentRegistrationWizard';
import { GuardianRegistrationWizard } from './guardian/GuardianRegistrationWizard';
import { apiRequest, setAuthToken } from '../lib/api';
import type { AdminPosition, PortalRole, SessionState } from '../types';

const ROLE_META: Record<PortalRole, { title: string; subtitle: string; registerLabel: string }> = {
  student: {
    title: 'Student Portal',
    subtitle: 'Access your subjects, timetable, assignments, published results, and verified fee balance.',
    registerLabel: 'Student admissions registration',
  },
  admin: {
    title: 'Administrator Portal',
    subtitle: 'Institutional governance, campus oversight, verification approvals, and executive reporting.',
    registerLabel: 'Administrator appointment application',
  },
  teacher: {
    title: 'Teacher Portal',
    subtitle: 'Lesson-plan builder, assigned classes, student submissions, attendance, and assessments.',
    registerLabel: 'Faculty registration',
  },
  finance: {
    title: 'Finance Portal',
    subtitle: 'Fee structures, invoices, receipts, payment verification, reconciliation, and ledger history.',
    registerLabel: 'Finance officer application',
  },
  guardian: {
    title: 'Guardian Portal',
    subtitle: 'Track linked children, published reports, attendance, communications, and fee balances.',
    registerLabel: 'Guardian registration',
  },
};

const ADMIN_POSITIONS: AdminPosition[] = [
  'Rector / CEO',
  'Head Teacher',
  'Deputy Head Teacher',
  'Academic Administrator',
  'Registrar',
  'Finance Officer',
  'Nurse / Health Officer',
  'Librarian',
  'Operations Manager',
  'Human Resources Officer',
];

const CURRENCIES = ['UGX', 'USD', 'EUR', 'GBP', 'KES', 'NGN', 'ZAR', 'TZS', 'GHS', 'INR', 'CAD', 'AUD'];

const SAMPLE_INFO = {
  institutionName: 'iVenture Academy',
  institutionCode: 'IVENTURE',
  tagline: 'McKinnon Road, Nakasero',
  address: 'McKinnon Road, Nakasero, Kampala',
  curriculum: 'International & National Hybrid',
  currency: 'UGX',
  contactPhone: '+256 700 000 000',
  fullName: 'Mrs. Clarisa Ananura',
  email: 'clarisa.ananura@iventureacademy.edu',
  adminPosition: 'Rector / CEO' as AdminPosition,
};

const spaciousInputClass =
  'w-full px-4 py-3.5 text-sm sm:text-[15px] rounded-xl border transition-colors bg-white text-slate-900 placeholder:text-slate-400';

const spaciousInputStyle: React.CSSProperties = {
  borderColor: 'var(--brand-border)',
  backgroundColor: 'var(--brand-surface)',
  color: 'var(--brand-text)',
};

interface AuthViewProps {
  role: PortalRole;
  initialMode: 'login' | 'register' | 'new-institution';
  onBack: () => void;
  onAuthenticated: (session: SessionState) => void;
  onRoleSwitch: (role: PortalRole) => void;
}

export const AuthGateways: React.FC<AuthViewProps> = ({
  role,
  initialMode,
  onBack,
  onAuthenticated,
  onRoleSwitch,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'new-institution'>(initialMode);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Tester provider quick-login state (Gmail / Work Email / Apple)
  const [providerModal, setProviderModal] = useState<'google' | 'work' | 'apple' | null>(null);
  const [providerEmail, setProviderEmail] = useState(SAMPLE_INFO.email);
  const [providerName, setProviderName] = useState(SAMPLE_INFO.fullName);

  // Standard email + password Login state
  const [loginForm, setLoginForm] = useState({
    institutionCode: SAMPLE_INFO.institutionCode,
    email: '',
    password: '',
  });

  // New institution onboarding state
  const [instForm, setInstForm] = useState({
    institutionName: SAMPLE_INFO.institutionName,
    tagline: SAMPLE_INFO.tagline,
    curriculum: SAMPLE_INFO.curriculum,
    currency: SAMPLE_INFO.currency,
    theme: 'teal' as const,
    address: SAMPLE_INFO.address,
    contactPhone: SAMPLE_INFO.contactPhone,
    fullName: SAMPLE_INFO.fullName,
    adminPosition: SAMPLE_INFO.adminPosition,
    email: SAMPLE_INFO.email,
    password: '',
  });

  // Join existing institution state
  const [regForm, setRegForm] = useState({
    institutionCode: SAMPLE_INFO.institutionCode,
    fullName: SAMPLE_INFO.fullName,
    email: SAMPLE_INFO.email,
    password: '',
    phone: SAMPLE_INFO.contactPhone,
    adminPosition: SAMPLE_INFO.adminPosition,
    dateOfBirth: '',
    nationalIdRef: '',
    guardianName: '',
    guardianPhone: '',
    guardianEmail: '',
    previousSchool: '',
    requestedClassId: '',
  });

  // Password recovery state (real hashed expiring server tokens; honest SMTP disclosure)
  const [showReset, setShowReset] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetMessage, setResetMessage] = useState<{ text: string; sandboxCode?: string } | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
    setProviderModal(null);
    setShowReset(false);
    setResetMessage(null);
  }, [role, initialMode]);

  const fillSampleDetails = () => {
    setInstForm((f) => ({
      ...f,
      institutionName: SAMPLE_INFO.institutionName,
      tagline: SAMPLE_INFO.tagline,
      address: SAMPLE_INFO.address,
      curriculum: SAMPLE_INFO.curriculum,
      currency: SAMPLE_INFO.currency,
      contactPhone: SAMPLE_INFO.contactPhone,
      fullName: SAMPLE_INFO.fullName,
      email: SAMPLE_INFO.email,
      adminPosition: SAMPLE_INFO.adminPosition,
    }));
    setRegForm((f) => ({
      ...f,
      institutionCode: SAMPLE_INFO.institutionCode,
      fullName: SAMPLE_INFO.fullName,
      email: SAMPLE_INFO.email,
      phone: SAMPLE_INFO.contactPhone,
      adminPosition: SAMPLE_INFO.adminPosition,
    }));
    setLoginForm((f) => ({
      ...f,
      institutionCode: SAMPLE_INFO.institutionCode,
      email: SAMPLE_INFO.email,
    }));
  };

  const handleQuickClarisaLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      const session = await apiRequest<SessionState>('/api/auth/provider-login', {
        method: 'POST',
        body: JSON.stringify({
          provider: 'work',
          email: SAMPLE_INFO.email,
          fullName: SAMPLE_INFO.fullName,
          role,
          adminPosition: role === 'admin' ? SAMPLE_INFO.adminPosition : undefined,
        }),
      });
      setAuthToken(session.token);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in as Mrs. Clarisa Ananura.');
    } finally {
      setLoading(false);
    }
  };

  const handleProviderContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!providerModal) return;
    setLoading(true);
    setError(null);
    try {
      const session = await apiRequest<SessionState>('/api/auth/provider-login', {
        method: 'POST',
        body: JSON.stringify({
          provider: providerModal,
          email: providerEmail.trim(),
          fullName: providerName.trim() || SAMPLE_INFO.fullName,
          role,
          adminPosition: role === 'admin' ? SAMPLE_INFO.adminPosition : undefined,
        }),
      });
      setAuthToken(session.token);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to continue with tester email.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const session = await apiRequest<SessionState>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ ...loginForm, role }),
      });
      setAuthToken(session.token);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const session = await apiRequest<SessionState>('/api/institutions/register', {
        method: 'POST',
        body: JSON.stringify({ ...instForm, theme: 'teal' }),
      });
      setAuthToken(session.token);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create institution workspace.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async () => {
    if (!resetEmail.trim()) {
      setError('Enter your account email address first.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ message: string; sandboxResetCode?: string }>(
        '/api/auth/request-password-reset',
        {
          method: 'POST',
          body: JSON.stringify({
            email: resetEmail.trim(),
            institutionCode: loginForm.institutionCode.trim() || undefined,
          }),
        },
      );
      setResetMessage({ text: res.message, sandboxCode: res.sandboxResetCode });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start password reset.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ code: resetCode.trim(), newPassword: resetPassword }),
      });
      setShowReset(false);
      setResetMessage(null);
      setResetCode('');
      setResetPassword('');
      setError(null);
      setLoginForm((f) => ({ ...f, email: resetEmail.trim(), password: '' }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const session = await apiRequest<SessionState>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ ...regForm, role }),
      });
      setAuthToken(session.token);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const meta = ROLE_META[role];

  return (
    <div className="min-h-screen w-full max-w-full flex flex-col overflow-x-clip" style={{ backgroundColor: 'var(--brand-canvas)' }}>
      {/* Full-width Hero Banner matching Landing Page (Deep Teal + Graduates photo) */}
      <div
        className="relative overflow-hidden text-white w-full max-w-full"
        style={{
          background:
            'linear-gradient(125deg, var(--brand-hero-start) 0%, var(--brand-hero-mid) 50%, var(--brand-hero-end) 100%)',
        }}
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 65% 75% at 72% 35%, var(--brand-hero-glow), transparent 64%)',
          }}
          aria-hidden="true"
        />
        <img
          src="/assets/aistudio/Gemini_Generated_Image_75b3c2e791c614a5_489871a9.png"
          alt="Students celebrating graduation"
          referrerPolicy="no-referrer"
          className="absolute bottom-0 right-4 lg:right-12 h-[115%] max-h-[340px] w-auto object-contain object-bottom opacity-35 sm:opacity-45 pointer-events-none select-none"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(108deg, rgba(11, 46, 43, 0.86) 0%, rgba(19, 78, 74, 0.44) 52%, rgba(15, 118, 110, 0.52) 100%)',
          }}
          aria-hidden="true"
        />

        {/* Identical top navigation header */}
        <header className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 md:px-10 py-3 min-h-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10">
          <div className="flex items-center gap-3 sm:gap-5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/85 hover:text-white cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              Home
            </button>
            <EduLogo variant="light" size="sm" />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className="px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer"
              style={{
                backgroundColor: mode === 'login' ? 'rgba(255,255,255,0.22)' : 'transparent',
                borderColor: 'rgba(255,255,255,0.32)',
                color: '#FFFFFF',
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className="px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer"
              style={{
                backgroundColor: mode === 'register' ? 'rgba(255,255,255,0.22)' : 'transparent',
                borderColor: 'rgba(255,255,255,0.32)',
                color: '#FFFFFF',
              }}
            >
              Register
            </button>
            {role !== 'guardian' && role !== 'student' && (
              <button
                type="button"
                onClick={() => {
                  setMode('new-institution');
                  setError(null);
                }}
                className="hidden sm:inline-flex px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer"
                style={{
                  backgroundColor: mode === 'new-institution' ? '#FFFFFF' : 'rgba(255,255,255,0.12)',
                  borderColor: 'rgba(255,255,255,0.35)',
                  color: mode === 'new-institution' ? 'var(--brand-primary-deep)' : '#FFFFFF',
                }}
              >
                Register school
              </button>
            )}
          </div>
        </header>

        {/* Expansive Hero Title Strip */}
        <div className="relative z-10 max-w-6xl mx-auto px-6 md:px-10 pt-10 pb-20 sm:pt-12 sm:pb-24 space-y-5">
          {role !== 'guardian' && role !== 'student' && mode !== 'new-institution' && (
            <div className="flex flex-wrap items-center gap-2">
              {(['admin', 'teacher', 'finance'] as PortalRole[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onRoleSwitch(r)}
                  className="px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer capitalize border"
                  style={{
                    backgroundColor: r === role ? '#FFFFFF' : 'rgba(255,255,255,0.12)',
                    borderColor: r === role ? '#FFFFFF' : 'rgba(255,255,255,0.25)',
                    color: r === role ? 'var(--brand-primary-deep)' : '#FFFFFF',
                  }}
                >
                  {r}
                </button>
              ))}
            </div>
          )}

          <div className="max-w-3xl space-y-3">
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white">
              {mode === 'new-institution'
                ? 'Register your institution'
                : mode === 'register'
                  ? meta.registerLabel
                  : `Sign in to ${meta.title}`}
            </h1>
            <p className="text-sm sm:text-base text-white/85 leading-relaxed max-w-2xl">
              {mode === 'new-institution'
                ? 'Create a spacious, empty institutional workspace configured around your curriculum, campuses, and policies. Sample details for Mrs. Clarisa Ananura of iVenture Academy (McKinnon Road, Nakasero) are pre-filled for quick testing.'
                : meta.subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* LARGE, SPACIOUS FULL-PAGE FORM CANVAS overlapping the banner gracefully */}
      <main className="relative z-20 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 md:px-10 -mt-12 pb-16 animate-page-enter">
        <div
          className="rounded-3xl p-7 sm:p-10 lg:p-14 shadow-xl shadow-black/8 space-y-8"
          style={{
            backgroundColor: 'var(--brand-surface)',
            border: '1px solid var(--brand-border)',
          }}
        >
          {/* Top toolbar row inside spacious card */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b" style={{ borderColor: 'var(--brand-border)' }}>
            <div className="flex items-start gap-2.5 text-xs sm:text-sm max-w-2xl" style={{ color: 'var(--brand-text-muted)' }}>
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--brand-primary)' }} />
              <span>
                Real account creation uses salted password hashing and role verification. Gmail, Work
                Mail, and Apple quick sign-in enter the iVenture Academy tester workspace with any
                valid email.
              </span>
            </div>

            <button
              type="button"
              onClick={fillSampleDetails}
              className="inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl border cursor-pointer shrink-0 text-center"
              style={{
                borderColor: 'var(--brand-primary-border)',
                backgroundColor: 'var(--brand-primary-soft)',
                color: 'var(--brand-primary)',
              }}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              Fill Clarisa / iVenture sample
            </button>
          </div>

          {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}

          {/* SIGN IN VIEW (Spacious 2-Column Layout) */}
          {mode === 'login' && (
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.15fr] gap-10 lg:gap-14 items-start min-w-0">
              {/* Left: Gmail / Work Mail / Apple Tester Sign-in */}
              <div className="space-y-6 min-w-0">
                <div>
                  <h2 className="text-xl font-bold" style={{ color: 'var(--brand-text)' }}>
                    Quick tester sign-in
                  </h2>
                  <p className="text-sm mt-1.5 leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
                    Sign straight in as <strong>Mrs. Clarisa Ananura</strong> or choose Gmail, Work
                    Mail, or Apple with any valid email to explore the <strong>{meta.title}</strong>{' '}
                    inside <strong>iVenture Academy</strong> (McKinnon Road, Nakasero).
                  </p>
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleQuickClarisaLogin}
                  className="w-full flex items-center justify-center gap-2.5 px-5 py-4 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 text-center"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  <span>
                    {loading
                      ? 'Entering portal…'
                      : 'Sign in as Mrs. Clarisa Ananura (iVenture Academy)'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => {
                      setProviderModal('google');
                      setError(null);
                    }}
                    className="w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-xl border text-sm font-semibold hover:bg-black/5 transition-colors cursor-pointer"
                    style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
                  >
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.5c-.2 1.2-.9 2.3-2 3v2.5h3.2c1.9-1.7 3.1-4.3 3.1-7.4z" />
                      <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.2-2.5c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.9v2.6C4.6 19.8 8 22 12 22z" />
                      <path fill="#FBBC05" d="M6.2 13.8c-.2-.6-.3-1.2-.3-1.8s.1-1.2.3-1.8V7.6H2.9C2.3 8.9 2 10.4 2 12s.3 3.1.9 4.4l3.3-2.6z" />
                      <path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.9 1.5l2.9-2.9C17 2.9 14.7 2 12 2 8 2 4.6 4.2 2.9 7.6l3.3 2.6C7 7.7 9.3 5.9 12 5.9z" />
                    </svg>
                    Continue with Gmail
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProviderModal('work');
                      setError(null);
                    }}
                    className="w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-xl border text-sm font-semibold hover:bg-black/5 transition-colors cursor-pointer"
                    style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
                  >
                    <Mail className="w-5 h-5 shrink-0" style={{ color: 'var(--brand-primary)' }} />
                    Continue with Work Mail
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProviderModal('apple');
                      setError(null);
                    }}
                    className="w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-xl border text-sm font-semibold hover:bg-black/5 transition-colors cursor-pointer"
                    style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
                  >
                    <svg className="w-5 h-5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M16.7 12.6c0-2.1 1.7-3.1 1.8-3.2-1-1.5-2.5-1.7-3.1-1.7-1.3-.1-2.6.8-3.2.8-.7 0-1.7-.8-2.8-.8-1.4 0-2.7.8-3.5 2.1-1.5 2.6-.4 6.5 1.1 8.6.7 1 1.6 2.2 2.7 2.1 1.1 0 1.5-.7 2.8-.7s1.7.7 2.8.7c1.2 0 1.9-1 2.6-2.1.8-1.2 1.2-2.4 1.2-2.4 0 0-2.4-.9-2.4-3.4zM14.6 6.2c.6-.7 1-1.7.9-2.7-.9 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6 1 .1 1.9-.5 2.5-1.2z" />
                    </svg>
                    Continue with Apple
                  </button>
                </div>

                {providerModal && (
                  <form
                    onSubmit={handleProviderContinue}
                    className="p-6 rounded-2xl space-y-4 animate-page-enter"
                    style={{
                      backgroundColor: 'var(--brand-primary-soft)',
                      border: '1px solid var(--brand-primary-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold" style={{ color: 'var(--brand-primary-deep)' }}>
                        Enter email for{' '}
                        {providerModal === 'google'
                          ? 'Gmail'
                          : providerModal === 'apple'
                            ? 'Apple'
                            : 'Work Mail'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setProviderModal(null)}
                        className="text-xs font-semibold underline cursor-pointer"
                        style={{ color: 'var(--brand-primary)' }}
                      >
                        Close
                      </button>
                    </div>
                    <div>
                      <FieldLabel required>Display name</FieldLabel>
                      <input
                        required
                        className={spaciousInputClass}
                        style={spaciousInputStyle}
                        value={providerName}
                        onChange={(e) => setProviderName(e.target.value)}
                      />
                    </div>
                    <div>
                      <FieldLabel required>Any valid email address</FieldLabel>
                      <input
                        required
                        type="email"
                        className={spaciousInputClass}
                        style={spaciousInputStyle}
                        value={providerEmail}
                        onChange={(e) => setProviderEmail(e.target.value)}
                        placeholder="any.tester@email.com"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3.5 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
                      style={{ backgroundColor: 'var(--brand-primary)' }}
                    >
                      {loading ? 'Entering portal…' : `Enter ${meta.title}`}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                )}
              </div>

              {/* Right: Standard Institution Credentials Login */}
              <form
                onSubmit={handleLogin}
                className="space-y-5 lg:pl-12 lg:border-l"
                style={{ borderColor: 'var(--brand-border)' }}
              >
                <div>
                  <h2 className="text-xl font-bold" style={{ color: 'var(--brand-text)' }}>
                    Sign in with institution password
                  </h2>
                  <p className="text-sm mt-1.5" style={{ color: 'var(--brand-text-muted)' }}>
                    For registered institutions and password-protected accounts.
                  </p>
                </div>
                <div>
                  <FieldLabel>Institution code (optional if email is unique)</FieldLabel>
                  <input
                    className={spaciousInputClass}
                    style={spaciousInputStyle}
                    value={loginForm.institutionCode}
                    onChange={(e) =>
                      setLoginForm({ ...loginForm, institutionCode: e.target.value.toUpperCase() })
                    }
                    placeholder="e.g. IVENTURE"
                  />
                </div>
                <div>
                  <FieldLabel required>Email address</FieldLabel>
                  <input
                    required
                    type="email"
                    className={spaciousInputClass}
                    style={spaciousInputStyle}
                    value={loginForm.email}
                    onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                    placeholder="clarisa.ananura@iventureacademy.edu"
                  />
                </div>
                <div>
                  <FieldLabel required>Password</FieldLabel>
                  <input
                    required
                    type="password"
                    className={spaciousInputClass}
                    style={spaciousInputStyle}
                    value={loginForm.password}
                    onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                    placeholder="Enter your password"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  {loading ? 'Verifying…' : `Sign in as ${role}`}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setShowReset((v) => !v);
                      setResetEmail(loginForm.email);
                    }}
                    className="text-xs font-semibold underline cursor-pointer"
                    style={{ color: 'var(--brand-primary)' }}
                  >
                    {showReset ? 'Hide password recovery' : 'Forgot password?'}
                  </button>
                </div>
                {showReset && (
                  <div
                    className="p-4 rounded-2xl space-y-3 text-xs"
                    style={{
                      backgroundColor: 'var(--brand-surface-alt)',
                      border: '1px solid var(--brand-border)',
                    }}
                  >
                    <div className="font-bold">Secure password recovery</div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="email"
                        className={spaciousInputClass}
                        style={spaciousInputStyle}
                        placeholder="Your account email"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                      />
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => void handleRequestReset()}
                        className="px-4 py-2.5 rounded-xl font-semibold text-white cursor-pointer shrink-0 disabled:opacity-60"
                        style={{ backgroundColor: 'var(--brand-primary)' }}
                      >
                        Request code
                      </button>
                    </div>
                    {resetMessage && (
                      <div className="space-y-2 pt-1">
                        <p style={{ color: 'var(--brand-text-muted)' }}>{resetMessage.text}</p>
                        {resetMessage.sandboxCode && (
                          <p className="font-mono break-all">
                            <strong>iVenture sandbox code:</strong> {resetMessage.sandboxCode}
                          </p>
                        )}
                        <input
                          className={spaciousInputClass}
                          style={spaciousInputStyle}
                          placeholder="Reset code"
                          value={resetCode}
                          onChange={(e) => setResetCode(e.target.value)}
                        />
                        <input
                          type="password"
                          minLength={8}
                          className={spaciousInputClass}
                          style={spaciousInputStyle}
                          placeholder="New password (min 8 characters)"
                          value={resetPassword}
                          onChange={(e) => setResetPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={(e) => void handleCompleteReset(e)}
                          className="w-full py-2.5 rounded-xl font-semibold text-white cursor-pointer"
                          style={{ backgroundColor: 'var(--brand-primary)' }}
                        >
                          Update password
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </form>
            </div>
          )}

          {/* NEW INSTITUTION REGISTRATION (Spacious Full-Width Multi-Section Layout) */}
          {mode === 'new-institution' && (
            <form onSubmit={handleCreateInstitution} className="space-y-10">
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold" style={{ color: 'var(--brand-text)' }}>
                    01. Institutional identity &amp; campus details
                  </h2>
                  <p className="text-sm mt-1" style={{ color: 'var(--brand-text-muted)' }}>
                    Starts with an empty workspace—edit any pre-filled sample detail below to create
                    your own school.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  <div className="md:col-span-2">
                    <FieldLabel required>Institution name</FieldLabel>
                    <input
                      required
                      className={spaciousInputClass}
                      style={spaciousInputStyle}
                      value={instForm.institutionName}
                      onChange={(e) =>
                        setInstForm({ ...instForm, institutionName: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <FieldLabel required>Default currency</FieldLabel>
                    <select
                      className={spaciousInputClass}
                      style={spaciousInputStyle}
                      value={instForm.currency}
                      onChange={(e) => setInstForm({ ...instForm, currency: e.target.value })}
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <FieldLabel>Street address &amp; campus location</FieldLabel>
                    <input
                      className={spaciousInputClass}
                      style={spaciousInputStyle}
                      value={instForm.address}
                      onChange={(e) => setInstForm({ ...instForm, address: e.target.value })}
                    />
                  </div>
                  <div>
                    <FieldLabel>Institution phone</FieldLabel>
                    <input
                      className={spaciousInputClass}
                      style={spaciousInputStyle}
                      value={instForm.contactPhone}
                      onChange={(e) => setInstForm({ ...instForm, contactPhone: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <FieldLabel>Curriculum framework</FieldLabel>
                    <input
                      className={spaciousInputClass}
                      style={spaciousInputStyle}
                      value={instForm.curriculum}
                      onChange={(e) => setInstForm({ ...instForm, curriculum: e.target.value })}
                    />
                  </div>
                  <div>
                    <FieldLabel>Short tagline</FieldLabel>
                    <input
                      className={spaciousInputClass}
                      style={spaciousInputStyle}
                      value={instForm.tagline}
                      onChange={(e) => setInstForm({ ...instForm, tagline: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="pt-8 border-t space-y-6" style={{ borderColor: 'var(--brand-border)' }}>
                <div>
                  <h2 className="text-xl font-bold" style={{ color: 'var(--brand-text)' }}>
                    02. Founding administrator appointment
                  </h2>
                  <p className="text-sm mt-1" style={{ color: 'var(--brand-text-muted)' }}>
                    This account will initialize your institution structure, campuses, and approvals.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <FieldLabel required>Full name</FieldLabel>
                    <input
                      required
                      className={spaciousInputClass}
                      style={spaciousInputStyle}
                      value={instForm.fullName}
                      onChange={(e) => setInstForm({ ...instForm, fullName: e.target.value })}
                    />
                  </div>
                  <div>
                    <FieldLabel required>Institutional position</FieldLabel>
                    <select
                      className={spaciousInputClass}
                      style={spaciousInputStyle}
                      value={instForm.adminPosition}
                      onChange={(e) =>
                        setInstForm({
                          ...instForm,
                          adminPosition: e.target.value as AdminPosition,
                        })
                      }
                    >
                      {ADMIN_POSITIONS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <FieldLabel required>Administrator email</FieldLabel>
                    <input
                      required
                      type="email"
                      className={spaciousInputClass}
                      style={spaciousInputStyle}
                      value={instForm.email}
                      onChange={(e) => setInstForm({ ...instForm, email: e.target.value })}
                    />
                  </div>
                  <div>
                    <FieldLabel required>Password (min 8 characters)</FieldLabel>
                    <input
                      required
                      minLength={8}
                      type="password"
                      className={spaciousInputClass}
                      style={spaciousInputStyle}
                      value={instForm.password}
                      onChange={(e) => setInstForm({ ...instForm, password: e.target.value })}
                      placeholder="Choose a strong password"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-6 border-t" style={{ borderColor: 'var(--brand-border)' }}>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="text-sm font-semibold underline cursor-pointer text-left"
                  style={{ color: 'var(--brand-primary)' }}
                >
                  Already have an institutional account? Sign in
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl text-sm sm:text-base font-semibold text-white cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  {loading ? 'Creating workspace…' : 'Create empty institution workspace'}
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </form>
          )}

          {/* JOIN EXISTING INSTITUTION: STAFF (Spacious 2-Column Form) */}
          {mode === 'register' && role !== 'student' && role !== 'guardian' && (
            <form onSubmit={handleRegisterExisting} className="space-y-8">
              <div>
                <h2 className="text-xl font-bold" style={{ color: 'var(--brand-text)' }}>
                  {meta.registerLabel}
                </h2>
                <p className="text-sm mt-1.5" style={{ color: 'var(--brand-text-muted)' }}>
                  Applications enter pending verification until approved by an authorized
                  administrator. Nothing is unlocked automatically on signup.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <FieldLabel required>Institution code</FieldLabel>
                  <input
                    required
                    className={spaciousInputClass}
                    style={spaciousInputStyle}
                    value={regForm.institutionCode}
                    onChange={(e) =>
                      setRegForm({ ...regForm, institutionCode: e.target.value.toUpperCase() })
                    }
                    placeholder="e.g. IVENTURE"
                  />
                </div>
                {role === 'admin' ? (
                  <div>
                    <FieldLabel required>Institutional position</FieldLabel>
                    <select
                      required
                      className={spaciousInputClass}
                      style={spaciousInputStyle}
                      value={regForm.adminPosition}
                      onChange={(e) =>
                        setRegForm({
                          ...regForm,
                          adminPosition: e.target.value as AdminPosition,
                        })
                      }
                    >
                      {ADMIN_POSITIONS.map((pos) => (
                        <option key={pos} value={pos}>
                          {pos}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <FieldLabel>Contact phone</FieldLabel>
                    <input
                      className={spaciousInputClass}
                      style={spaciousInputStyle}
                      value={regForm.phone}
                      onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                    />
                  </div>
                )}
                <div>
                  <FieldLabel required>Full legal name</FieldLabel>
                  <input
                    required
                    className={spaciousInputClass}
                    style={spaciousInputStyle}
                    value={regForm.fullName}
                    onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                  />
                </div>
                <div>
                  <FieldLabel required>Email address</FieldLabel>
                  <input
                    required
                    type="email"
                    className={spaciousInputClass}
                    style={spaciousInputStyle}
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                  />
                </div>
                {role === 'admin' && (
                  <div>
                    <FieldLabel>Contact phone</FieldLabel>
                    <input
                      className={spaciousInputClass}
                      style={spaciousInputStyle}
                      value={regForm.phone}
                      onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                    />
                  </div>
                )}
                <div>
                  <FieldLabel required>Password (min 8 characters)</FieldLabel>
                  <input
                    required
                    minLength={8}
                    type="password"
                    className={spaciousInputClass}
                    style={spaciousInputStyle}
                    value={regForm.password}
                    onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                    placeholder="Choose a strong password"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-6 border-t" style={{ borderColor: 'var(--brand-border)' }}>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="text-sm font-semibold underline cursor-pointer text-left"
                  style={{ color: 'var(--brand-primary)' }}
                >
                  Already registered? Sign in here
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl text-sm sm:text-base font-semibold text-white cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  {loading ? 'Submitting application…' : 'Submit for institutional verification'}
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </form>
          )}

          {/* STUDENT PROGRESSIVE BIO-DATA & ADMISSIONS WIZARD */}
          {mode === 'register' && role === 'student' && (
            <StudentRegistrationWizard
              onAuthenticated={onAuthenticated}
              onError={setError}
            />
          )}

          {/* GUARDIAN PROGRESSIVE SAVE-AND-RESUME REGISTRATION WIZARD */}
          {mode === 'register' && role === 'guardian' && (
            <GuardianRegistrationWizard
              onAuthenticated={onAuthenticated}
              onError={setError}
              onSwitchToLogin={() => setMode('login')}
            />
          )}
        </div>
      </main>
    </div>
  );
};
