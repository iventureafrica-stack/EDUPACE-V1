import React from 'react';
import { ArrowLeft, CheckCircle2, Info } from 'lucide-react';
import { EduLogo } from './EduLogo';

interface ArchitectureViewProps {
  onBack: () => void;
}

export const ArchitectureView: React.FC<ArchitectureViewProps> = ({
  onBack,
}) => (
  <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--brand-canvas)' }}>
    <header
      className="text-white px-6 md:px-10 py-5 flex items-center justify-between gap-4"
      style={{ backgroundColor: 'var(--brand-banner-bg)' }}
    >
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/90 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <EduLogo variant="light" size="sm" />
      </div>
    </header>

    <main className="max-w-4xl mx-auto px-6 md:px-10 py-12 space-y-10 animate-page-enter">
      <div className="space-y-3">
        <h1 className="text-3xl font-bold tracking-tight" style={{ color: 'var(--brand-text)' }}>
          Technical Architecture &amp; Production Readiness
        </h1>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
          EduPACE separates what is currently enforced on the Node.js application server from
          external infrastructure services that must be connected before broad production rollout.
        </p>
      </div>

      <section
        className="p-6 rounded-2xl space-y-4"
        style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
      >
        <h2 className="text-lg font-bold" style={{ color: 'var(--brand-text)' }}>
          Implemented &amp; enforced safeguards
        </h2>
        <ul className="space-y-3 text-sm">
          {[
            'Empty-workspace multi-tenancy: every registered institution starts with zero fictional students, classes, subjects, fees, lesson plans, notices, or statistics.',
            'Server-side authentication: scrypt password hashing with per-user random salt and constant-time comparison; HMAC-signed bearer session tokens held strictly in browser memory.',
            'Independent server-side RBAC: every API route checks verified session tenantId, active verification status, role, and class/subject/child scope.',
            'Role verification gate: selecting Student, Administrator, Teacher, Finance, or Guardian during signup always creates a pending account until approved by authorized personnel.',
            'Private document storage: uploaded files live outside public static directories, enforce MIME and size validation, normalize paths, and restrict sensitive identity documents solely to Registrar / Head Teacher verification.',
            'Double-entry financial ledger: minor-unit integer arithmetic, duplicate reference/idempotency blocking, pending payments excluded from outstanding balances until verified, and immutable reversing entries.',
            'Lesson-plan lifecycle: Draft → Submitted → Reviewed → Approved → Published → Archived enforced on the server.',
            'CMS isolation: version history and independent publication approval without access to protected grades, financial records, or permissions.',
          ].map((text) => (
            <li key={text} className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--brand-primary)' }} />
              <span className="leading-relaxed">{text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section
        className="p-6 rounded-2xl space-y-4"
        style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
      >
        <h2 className="text-lg font-bold" style={{ color: 'var(--brand-text)' }}>
          External integrations required for production deployment
        </h2>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
          In accordance with honest engineering standards, these external services are documented
          below rather than simulated:
        </p>
        <ul className="space-y-3 text-sm">
          {[
            'Managed PostgreSQL database: this preview persists structured data to a durable local server file (.edupace-data/store.json). Connect a managed PostgreSQL instance with Row-Level Security (RLS) policies and transactional migrations for horizontal scaling.',
            'External encrypted object storage (S3 / Cloud Storage): files are currently persisted in a private server directory (.edupace-storage/). Migrate to private encrypted buckets with virus scanning and signed short-lived URLs.',
            'Identity, email & SMS verification: automated institutional email/SMS invitations, password resets, and MFA/SSO providers require SMTP/SMS provider credentials.',
            'Live payment gateway webhooks: guardians and students can submit payment references into the Finance verification queue; automated card/mobile-money settlement requires signed gateway webhooks.',
            'Background job queues & automated CI testing: move bulk report exports, scheduled notifications, and integration security tests into dedicated worker queues and CI pipelines.',
          ].map((text) => (
            <li key={text} className="flex items-start gap-2.5">
              <Info className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--brand-text-muted)' }} />
              <span className="leading-relaxed">{text}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  </div>
);
