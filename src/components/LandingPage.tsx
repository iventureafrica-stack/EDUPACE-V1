import React, { useEffect, useState } from 'react';
import { ArrowRight, Building2, CheckCircle2, Lock, ShieldCheck, Users } from 'lucide-react';
import { EduLogo } from './EduLogo';
import { FieldLabel, InlineAlert, ModalDialog, inputClassName, inputStyle } from './UiPrimitives';
import { apiRequest } from '../lib/api';
import type { PortalRole } from '../types';

interface LandingPageProps {
  onOpenGateway: (role: PortalRole, mode: 'login' | 'register') => void;
  onRegisterSchool: () => void;
  onOpenArchitecture: () => void;
}

interface PublicInstitutionSummary {
  id: string;
  code: string;
  name: string;
  tagline: string;
  theme: string;
  curriculum: string;
  publishedPages: { id: string; title: string; section: string; content: string }[];
}

const PORTAL_GATEWAYS: { role: PortalRole; title: string; subtitle: string }[] = [
  { role: 'student', title: 'Student Portal', subtitle: 'Learning, assignments & goals' },
  { role: 'admin', title: 'Administrator', subtitle: 'Executive intelligence & ops' },
  { role: 'finance', title: 'Finance', subtitle: 'Fees, invoices & receipts' },
  { role: 'teacher', title: 'Teacher', subtitle: 'Classes, plans & grading' },
  { role: 'guardian', title: 'Guardian', subtitle: 'Reports, fees & attendance' },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenGateway,
  onRegisterSchool,
  onOpenArchitecture,
}) => {
  const [pilotOpen, setPilotOpen] = useState(false);
  const [pilotSaving, setPilotSaving] = useState(false);
  const [pilotMessage, setPilotMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [pilotForm, setPilotForm] = useState({
    institutionName: '',
    contactName: '',
    email: '',
    phone: '',
    studentCount: '',
    message: '',
  });
  const [publicInstitutions, setPublicInstitutions] = useState<PublicInstitutionSummary[]>([]);

  useEffect(() => {
    apiRequest<{ institutions: PublicInstitutionSummary[] }>('/api/public/institutions')
      .then((res) => setPublicInstitutions(res.institutions || []))
      .catch(() => {
        // Keep silent on empty initial state
      });
  }, []);

  const submitPilot = async (e: React.FormEvent) => {
    e.preventDefault();
    setPilotSaving(true);
    setPilotMessage(null);
    try {
      await apiRequest('/api/public/pilot-inquiry', {
        method: 'POST',
        body: JSON.stringify(pilotForm),
      });
      setPilotMessage({
        type: 'success',
        text: 'Thank you. Your pilot request has been recorded securely.',
      });
      setPilotForm({
        institutionName: '',
        contactName: '',
        email: '',
        phone: '',
        studentCount: '',
        message: '',
      });
    } catch (err) {
      setPilotMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit request.',
      });
    } finally {
      setPilotSaving(false);
    }
  };

  return (
    <div className="min-h-screen w-full max-w-full flex flex-col overflow-x-clip" style={{ backgroundColor: 'var(--brand-canvas)' }}>
      {/* Hero section with transparent graduates photo over Deep Teal gradient */}
      <div
        className="relative overflow-hidden text-white w-full max-w-full"
        style={{
          background:
            'linear-gradient(125deg, var(--brand-hero-start) 0%, var(--brand-hero-mid) 50%, var(--brand-hero-end) 100%)',
        }}
      >
        {/* Subtle teal atmospheric layer */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 68% 62% at 62% 28%, var(--brand-hero-glow), transparent 62%), radial-gradient(ellipse 55% 55% at 18% 82%, rgba(11, 46, 43, 0.55), transparent 65%)',
          }}
          aria-hidden="true"
        />
        {/* Joyful graduating students PNG floating directly on the Teal backdrop */}
        <img
          src="/assets/aistudio/Gemini_Generated_Image_75b3c2e791c614a5_489871a9.png"
          alt="Students celebrating graduation"
          referrerPolicy="no-referrer"
          className="absolute bottom-0 right-0 left-0 mx-auto w-full max-w-6xl h-full object-contain object-bottom opacity-35 sm:opacity-45 animate-ken-burns pointer-events-none select-none"
        />
        {/* Contrast scrim behind text for crisp WCAG contrast */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(108deg, rgba(11, 46, 43, 0.84) 0%, rgba(19, 78, 74, 0.44) 48%, rgba(15, 118, 110, 0.52) 100%)',
          }}
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 pointer-events-none opacity-[0.05]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.45) 1px, transparent 1px)',
            backgroundSize: '88px 88px',
          }}
          aria-hidden="true"
        />

        {/* Top bar */}
        <header className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 md:px-10 py-4 min-h-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10">
          <a href="#top" className="shrink-0">
            <EduLogo variant="light" size="sm" />
          </a>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-white/85">
            <a href="#architecture" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Platform
            </a>
            <a href="#portals" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Portals
            </a>
            <a href="#governance" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Security
            </a>
          </nav>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenGateway('student', 'register')}
              className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-full text-xs font-semibold text-white border border-white/30 hover:bg-white/10 transition-colors cursor-pointer"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={onRegisterSchool}
              className="inline-flex items-center px-3.5 py-2 rounded-full text-xs font-semibold text-white border border-white/30 hover:bg-white/10 transition-colors cursor-pointer"
            >
              Register school
            </button>
            <button
              type="button"
              onClick={() => onOpenGateway('admin', 'login')}
              className="inline-flex items-center px-3.5 py-2 rounded-full text-xs font-semibold bg-white/15 hover:bg-white/25 border border-white/25 text-white transition-colors cursor-pointer"
            >
              Sign in
            </button>
          </div>
        </header>

        {/* Golden-ratio split hero */}
        <section
          id="top"
          className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 md:px-10 py-12 md:py-20 lg:py-24 grid grid-cols-1 lg:grid-cols-[1.618fr_1fr] gap-10 lg:gap-16 items-center"
        >
          <div className="animate-page-enter space-y-6 min-w-0">
            <p className="text-xs sm:text-sm font-medium tracking-wide text-white/85">
              Every learner matters. Every school is different.
            </p>

            <div>
              <EduLogo variant="hero" size="lg" />
            </div>

            <h1
              className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight leading-tight text-white"
              style={{ textWrap: 'balance' }}
            >
              Built for the way you educate.
            </h1>

            <p className="text-sm sm:text-base text-white/85 max-w-xl leading-relaxed">
              One secure platform for guided learning, school operations and meaningful family
              engagement, configured around your institution.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onRegisterSchool}
                className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 rounded-full text-xs sm:text-sm font-semibold bg-white/18 hover:bg-white/28 border border-white/30 text-white transition-colors cursor-pointer max-w-full"
              >
                <span>Create Institution Workspace</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => setPilotOpen(true)}
                className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 rounded-full text-xs sm:text-sm font-semibold bg-black/25 hover:bg-black/40 border border-white/25 text-white transition-colors cursor-pointer max-w-full"
              >
                Request a Pilot
              </button>
            </div>

            <div className="pt-4">
              <span className="text-xs font-medium text-white/80">
                Your curriculum. Your institution. Your decisions.
              </span>
            </div>
          </div>

          {/* Right-hand 5 Portal Gateway Card */}
          <div
            id="portals"
            className="rounded-3xl bg-white text-slate-900 p-6 sm:p-7 shadow-2xl shadow-black/25 animate-reveal-up"
          >
            <div className="mb-3 px-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Select your gateway</span>
              <span className="text-xs text-slate-400">Role-verified access</span>
            </div>
            <div className="divide-y divide-slate-100">
              {PORTAL_GATEWAYS.map((g) => (
                <button
                  key={g.role}
                  type="button"
                  onClick={() => onOpenGateway(g.role, 'login')}
                  className="w-full py-4 px-2.5 flex items-center justify-between gap-4 text-left rounded-xl hover:bg-slate-50 transition-transform duration-150 hover:translate-x-0.5 group cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900 group-hover:text-[var(--brand-primary)] transition-colors">
                      {g.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{g.subtitle}</div>
                  </div>
                  <ArrowRight
                    className="w-4 h-4 shrink-0 transition-transform duration-150 group-hover:translate-x-1"
                    style={{ color: 'var(--brand-primary)' }}
                  />
                </button>
              ))}
            </div>
            <div className="mt-4 pt-4 border-t border-slate-100 px-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>New to an existing school?</span>
              <button
                type="button"
                onClick={() => onOpenGateway('student', 'register')}
                className="font-semibold underline cursor-pointer shrink-0"
                style={{ color: 'var(--brand-primary)' }}
              >
                Submit application
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Section 2: Institution-Agnostic Foundation */}
      <section id="architecture" className="max-w-7xl mx-auto px-6 md:px-10 py-16 md:py-24 w-full">
        <div className="max-w-2xl mb-12">
          <h2
            className="text-2xl sm:text-3xl font-bold tracking-tight"
            style={{ color: 'var(--brand-text)', textWrap: 'balance' }}
          >
            Every new institution starts with a clean, empty workspace
          </h2>
          <p className="text-sm sm:text-base mt-3 leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
            EduPACE never preloads fictional schools, students, classes, fees, or notices. Your
            team configures identity, curriculum, academic years, campuses, subjects, and policies
            to reflect how your school actually operates.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div
            className="p-6 rounded-2xl"
            style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
          >
            <Building2 className="w-5 h-5 mb-4" style={{ color: 'var(--brand-primary)' }} />
            <h3 className="text-base font-bold mb-2" style={{ color: 'var(--brand-text)' }}>
              01. Configure your structure
            </h3>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
              Define campuses, academic years, terms, unlimited classes, streams, and subjects per
              class with dedicated class workspaces.
            </p>
          </div>
          <div
            className="p-6 rounded-2xl"
            style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
          >
            <ShieldCheck className="w-5 h-5 mb-4" style={{ color: 'var(--brand-primary)' }} />
            <h3 className="text-base font-bold mb-2" style={{ color: 'var(--brand-text)' }}>
              02. Verify every appointment
            </h3>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
              Selecting a role during signup never grants permissions automatically. Leadership and
              registrars approve accounts and assign exact scope.
            </p>
          </div>
          <div
            className="p-6 rounded-2xl"
            style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
          >
            <Users className="w-5 h-5 mb-4" style={{ color: 'var(--brand-primary)' }} />
            <h3 className="text-base font-bold mb-2" style={{ color: 'var(--brand-text)' }}>
              03. Connect learning and finance
            </h3>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
              Lesson plans move from Draft to Published. Students submit work to their assigned
              teacher. Finance verifies payments before balances change.
            </p>
          </div>
        </div>
      </section>

      {/* Section 3: Security & Tenant Isolation */}
      <section
        id="governance"
        className="w-full py-16 md:py-20 border-y"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
      >
        <div className="max-w-7xl mx-auto px-6 md:px-10 grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
          <div>
            <h2
              className="text-2xl sm:text-3xl font-bold tracking-tight"
              style={{ color: 'var(--brand-text)', textWrap: 'balance' }}
            >
              Enforced isolation at every layer
            </h2>
            <p className="text-sm sm:text-base mt-3 leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
              Permissions are validated independently on the server for every record, file download,
              report export, and financial mutation—never merely hidden in the interface.
            </p>
            <button
              type="button"
              onClick={onOpenArchitecture}
              className="mt-6 inline-flex items-center gap-2 text-sm font-semibold underline cursor-pointer"
              style={{ color: 'var(--brand-primary)' }}
            >
              Read architecture and production readiness documentation
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <ul className="space-y-4 text-sm" style={{ color: 'var(--brand-text)' }}>
            {[
              'Tenant isolation keeps every institution completely separated across all endpoints and stored files.',
              'Sensitive identity documents are accessible strictly to authorized verification personnel (Registrar / Head Teacher).',
              'Pending payments never reduce an invoice balance until verified by an authorized Finance Officer.',
              'Reversals append immutable reversing entries to preserve a complete audit trail.',
              'Guardians and students view only their own published academic records and verified fee balances.',
            ].map((item) => (
              <li key={item} className="flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--brand-primary)' }} />
                <span className="leading-relaxed">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Registered Public Institutions (only shown when real institutions exist) */}
      {publicInstitutions.length > 0 && (
        <section className="max-w-7xl mx-auto px-6 md:px-10 py-14 w-full">
          <h2 className="text-xl font-bold mb-6" style={{ color: 'var(--brand-text)' }}>
            Active institution workspaces
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {publicInstitutions.map((inst) => (
              <div
                key={inst.id}
                className="p-5 rounded-xl flex flex-col justify-between gap-4"
                style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
              >
                <div>
                  <div className="text-xs font-medium mb-1" style={{ color: 'var(--brand-text-muted)' }}>
                    Code: <span className="font-mono font-semibold">{inst.code}</span> · {inst.curriculum}
                  </div>
                  <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
                    {inst.name}
                  </h3>
                  {inst.tagline && (
                    <p className="text-xs mt-1" style={{ color: 'var(--brand-text-muted)' }}>
                      {inst.tagline}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenGateway('student', 'register')}
                  className="text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start"
                  style={{ color: 'var(--brand-primary)' }}
                >
                  Apply to this school <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quiet Footer */}
      <footer
        className="mt-auto border-t py-8 px-6 md:px-10"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
      >
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <EduLogo variant="dark" size="sm" />
            <span className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
              Institution-agnostic school operations and guided learning.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium" style={{ color: 'var(--brand-text-muted)' }}>
            <button
              type="button"
              onClick={onOpenArchitecture}
              className="hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              Architecture &amp; Readiness
            </button>
            <button
              type="button"
              onClick={onRegisterSchool}
              className="hover:underline cursor-pointer"
            >
              Register school
            </button>
            <span>© {new Date().getFullYear()} EduPACE</span>
          </div>
        </div>
      </footer>

      {/* Pilot Inquiry Modal */}
      <ModalDialog
        open={pilotOpen}
        onClose={() => {
          setPilotOpen(false);
          setPilotMessage(null);
        }}
        title="Request an EduPACE pilot"
        subtitle="Share your institution's context to schedule a guided onboarding review."
      >
        <form onSubmit={submitPilot} className="space-y-4">
          {pilotMessage && (
            <InlineAlert type={pilotMessage.type} message={pilotMessage.text} />
          )}
          <div>
            <FieldLabel required>Institution name</FieldLabel>
            <input
              required
              className={inputClassName}
              style={inputStyle}
              value={pilotForm.institutionName}
              onChange={(e) => setPilotForm({ ...pilotForm, institutionName: e.target.value })}
              placeholder="Enter school or group name"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel required>Your name</FieldLabel>
              <input
                required
                className={inputClassName}
                style={inputStyle}
                value={pilotForm.contactName}
                onChange={(e) => setPilotForm({ ...pilotForm, contactName: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>Work email</FieldLabel>
              <input
                required
                type="email"
                className={inputClassName}
                style={inputStyle}
                value={pilotForm.email}
                onChange={(e) => setPilotForm({ ...pilotForm, email: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel>Phone</FieldLabel>
              <input
                className={inputClassName}
                style={inputStyle}
                value={pilotForm.phone}
                onChange={(e) => setPilotForm({ ...pilotForm, phone: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel>Approximate learners</FieldLabel>
              <input
                className={inputClassName}
                style={inputStyle}
                value={pilotForm.studentCount}
                onChange={(e) => setPilotForm({ ...pilotForm, studentCount: e.target.value })}
                placeholder="e.g. 450"
              />
            </div>
          </div>
          <div>
            <FieldLabel>Notes</FieldLabel>
            <textarea
              rows={3}
              className={inputClassName}
              style={inputStyle}
              value={pilotForm.message}
              onChange={(e) => setPilotForm({ ...pilotForm, message: e.target.value })}
              placeholder="Curriculum, campuses, or timelines..."
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPilotOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pilotSaving}
              className="px-5 py-2 text-sm font-semibold text-white rounded-lg cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {pilotSaving ? 'Submitting…' : 'Submit request'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
