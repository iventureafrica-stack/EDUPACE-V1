import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  cleanText,
  computeInvoiceBalance,
  isExecutiveAdmin,
  isFinanceAuthorized,
  loadDb,
  logAudit,
  nowIso,
  saveDb,
  uid,
  type StoredUser,
} from './store.ts';
import type { GatewayQueryResult } from '../src/types.ts';

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

export function createRequestGatewayRouter(
  requireAuth: (req: AuthedRequest, res: Response, next: NextFunction) => void,
  requireActive: (req: AuthedRequest, res: Response, next: NextFunction) => void,
): Router {
  const router = Router();

  // Honest AI & Gateway Status Endpoint — Gemini Developer API strictly DISABLED by default
  router.get('/api/gateway/status', requireAuth, requireActive, (_req: AuthedRequest, res) => {
    res.json({
      gatewayActive: true,
      engine: 'deterministic-database',
      externalGeminiEnabled: false,
      paidAiAllowed: false,
      autoUpgradeAllowed: false,
      reason:
        'External Gemini Developer API is intentionally disabled in EduPACE to comply with minor-access terms and protect confidential institutional data. All operational queries run directly against your isolated institutional database at zero external AI cost.',
      supportedPrompts: [
        'How much money did the school receive today?',
        'Which students have passed their assessments?',
        'Which teachers have outstanding lesson plans?',
        'Which utility bills are overdue?',
        'How many students were admitted this month?',
        'Which employees are approaching contract renewal?',
        "Prepare the Headmaster's weekly report.",
        'Draft a notice for parents.',
      ],
    });
  });

  // Central Intelligent Request Gateway (100% deterministic DB queries + human-confirmation drafts)
  router.post('/api/gateway/query', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isExecutiveAdmin(actor) && !isFinanceAuthorized(actor)) {
      res.status(403).json({
        error: 'The Executive Request Gateway is restricted to verified institutional leadership and finance staff.',
      });
      return;
    }

    const rawQuery = cleanText(req.body?.query, 500);
    if (!rawQuery) {
      res.status(400).json({ error: 'Enter an institutional question or report request.' });
      return;
    }

    const q = rawQuery.toLowerCase();
    const db = loadDb();
    const tid = actor.tenantId;
    const inst = db.institutions.find((i) => i.id === tid);
    const currency = inst?.currency || 'UGX';
    const fmtMoney = (minor: number) => `${currency} ${(minor / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const monthStartStr = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    const weekAgoStr = new Date(now.getTime() - 6 * 86400000).toISOString().slice(0, 10);

    let result: GatewayQueryResult = {
      id: uid('gw'),
      query: rawQuery,
      intent: 'institutional_summary',
      engine: 'deterministic-database',
      externalAiUsed: false,
      authorizedScope: actor.adminPosition || actor.role,
      timestamp: nowIso(),
      title: 'Institutional Snapshot',
      summary: 'No specific keyword matched, so here is a live deterministic overview of your workspace records.',
      metrics: [],
    };

    // 1. Money received / Finance queries
    if (/(money|receive|payment|revenue|collect|cash|fee)/.test(q)) {
      const verified = db.payments.filter((p) => p.tenantId === tid && p.status === 'verified');
      const pending = db.payments.filter((p) => p.tenantId === tid && p.status === 'pending');
      const isToday = q.includes('today');
      const isWeek = q.includes('week');
      const isMonth = q.includes('month');
      const scopedVerified = verified.filter((p) => {
        const d = (p.verifiedAt || p.createdAt).slice(0, 10);
        if (isToday) return d === todayStr;
        if (isWeek) return d >= weekAgoStr;
        if (isMonth) return d >= monthStartStr;
        return true;
      });
      const periodWord = isToday ? 'today' : isWeek ? 'this week' : isMonth ? 'this month' : 'across all periods';
      const receivedTotal = scopedVerified.reduce((a, p) => a + p.amountMinor, 0);
      const invoices = db.invoices.filter((i) => i.tenantId === tid).map((i) => computeInvoiceBalance(i, db.payments));
      const outstanding = invoices.reduce((a, i) => a + i.outstandingMinor, 0);

      result = {
        ...result,
        intent: 'finance_receipts',
        title: `Verified Receipts (${periodWord})`,
        summary: `Verified money received ${periodWord} totals ${fmtMoney(receivedTotal)} across ${scopedVerified.length} confirmed transaction(s). Pending submissions are kept strictly separate.`,
        metrics: [
          { label: `Verified (${periodWord})`, value: fmtMoney(receivedTotal) },
          { label: 'Pending verification', value: `${pending.length} (${fmtMoney(pending.reduce((a, p) => a + p.amountMinor, 0))})` },
          { label: 'Outstanding student fees', value: fmtMoney(outstanding) },
        ],
      };
    }
    // 2. Passed assessments / Academic performance
    else if (/(pass|assessment|result|exam|academic|grade|student.*perform)/.test(q)) {
      const passMark = inst?.academicPolicy?.passMarkPct ?? 50;
      const students = db.users.filter((u) => u.tenantId === tid && u.role === 'student' && u.status === 'active');
      const passed: { label: string; detail: string; status: string }[] = [];
      let insufficient = 0;

      for (const s of students) {
        const pub = db.results.filter((r) => r.tenantId === tid && r.studentId === s.id && r.published);
        if (pub.length === 0) {
          insufficient += 1;
          continue;
        }
        const avg = pub.reduce((acc, r) => acc + (r.maxScore > 0 ? (r.score / r.maxScore) * 100 : 0), 0) / pub.length;
        if (avg >= passMark) {
          passed.push({
            label: s.fullName,
            detail: `Avg ${avg.toFixed(1)}% across ${pub.length} published result(s)`,
            status: 'Meets pass criteria',
          });
        }
      }
      result = {
        ...result,
        intent: 'academic_pass_list',
        title: 'Students Meeting Approved Pass Criteria',
        summary: `${passed.length} active learner(s) currently meet the configured ${passMark}% pass mark. ${insufficient} learner(s) have no published results yet (never auto-failed).`,
        metrics: [
          { label: 'Meeting pass criteria', value: String(passed.length) },
          { label: 'Configured pass mark', value: `${passMark}%` },
          { label: 'Insufficient evidence', value: String(insufficient) },
        ],
        rows: passed.slice(0, 15),
      };
    }
    // 3. Teachers with outstanding lesson plans
    else if (/(teacher|lesson plan|outstanding lesson)/.test(q)) {
      const teachers = db.users.filter((u) => u.tenantId === tid && u.role === 'teacher' && u.status === 'active');
      const rows = teachers
        .map((t) => {
          const allocs = db.allocations.filter((a) => a.tenantId === tid && a.teacherId === t.id).length;
          const plans = db.lessonPlans.filter((lp) => lp.tenantId === tid && lp.teacherId === t.id);
          const draftOrPending = plans.filter((lp) => lp.status === 'Draft' || lp.status === 'Submitted').length;
          const published = plans.filter((lp) => lp.status === 'Published' || lp.status === 'Approved').length;
          return {
            label: t.fullName,
            detail: `${allocs} allocation(s) · ${published} approved/published · ${draftOrPending} draft/awaiting review`,
            status: published === 0 || draftOrPending > 0 ? 'Attention' : 'On track',
          };
        })
        .filter((r) => r.status === 'Attention');

      result = {
        ...result,
        intent: 'teacher_lesson_plans',
        title: 'Teachers with Outstanding Lesson Plans',
        summary: `${rows.length} of ${teachers.length} active teacher(s) have draft, unsubmitted, or awaiting-review lesson plans.`,
        metrics: [
          { label: 'Active teachers', value: String(teachers.length) },
          { label: 'Need attention', value: String(rows.length) },
        ],
        rows: rows.slice(0, 20),
      };
    }
    // 4. Overdue utility bills
    else if (/(utility|utilities|water|electric|gas|bill|overdue)/.test(q)) {
      const bills = db.utilityBills.filter((b) => b.tenantId === tid && b.status !== 'Paid' && b.status !== 'Rejected');
      const overdue = bills.filter((b) => b.dueDate < todayStr);
      result = {
        ...result,
        intent: 'utilities_overdue',
        title: 'Overdue Utility Bills',
        summary: `${overdue.length} utility bill(s) are currently past due (${fmtMoney(overdue.reduce((a, b) => a + b.amountMinor, 0))}). ${bills.length} total unpaid bills remain open.`,
        metrics: [
          { label: 'Overdue bills', value: String(overdue.length) },
          { label: 'Overdue total', value: fmtMoney(overdue.reduce((a, b) => a + b.amountMinor, 0)) },
          { label: 'All unpaid utility bills', value: String(bills.length) },
        ],
        rows: overdue.slice(0, 15).map((b) => ({
          label: `${b.category} — ${b.supplier}`,
          detail: `Inv ${b.invoiceNumber} · Due ${b.dueDate} · ${fmtMoney(b.amountMinor)}`,
          status: b.status,
        })),
      };
    }
    // 5. Admissions this month
    else if (/(admit|admission|enrol|enroll)/.test(q)) {
      const students = db.users.filter((u) => u.tenantId === tid && u.role === 'student');
      const admittedThisMonth = students.filter((u) => u.status === 'active' && (u.verifiedAt || u.createdAt).slice(0, 10) >= monthStartStr);
      const pendingApps = students.filter((u) => u.status === 'pending');
      result = {
        ...result,
        intent: 'admissions_count',
        title: 'Admissions & Enrolment Summary',
        summary: `${admittedThisMonth.length} student(s) were admitted this month. ${pendingApps.length} application(s) are awaiting verification.`,
        metrics: [
          { label: 'Admitted this month', value: String(admittedThisMonth.length) },
          { label: 'Pending applications', value: String(pendingApps.length) },
          { label: 'Total enrolled', value: String(students.filter((u) => u.status === 'active').length) },
        ],
        rows: admittedThisMonth.slice(0, 15).map((s) => ({
          label: s.fullName,
          detail: `${s.studentNumber || 'No admission no.'} · Verified ${(s.verifiedAt || s.createdAt).slice(0, 10)}`,
          status: 'Active',
        })),
      };
    }
    // 6. Contract renewals
    else if (/(contract|renew|probation|employee|staff)/.test(q)) {
      const in60DaysStr = new Date(now.getTime() + 60 * 86400000).toISOString().slice(0, 10);
      const due = db.staffAppointments.filter(
        (a) =>
          a.tenantId === tid &&
          a.stage !== 'Offboarded' &&
          a.stage !== 'Declined' &&
          ((a.contractRenewalDate && a.contractRenewalDate <= in60DaysStr) ||
            (a.probationEndsAt && a.probationEndsAt <= in60DaysStr)),
      );
      result = {
        ...result,
        intent: 'staff_renewals',
        title: 'Employees Approaching Contract Renewal or Probation End',
        summary: `${due.length} employee record(s) have a contract renewal or probation milestone within the next 60 days.`,
        metrics: [
          { label: 'Upcoming renewals/probation', value: String(due.length) },
          { label: 'Total appointment records', value: String(db.staffAppointments.filter((a) => a.tenantId === tid).length) },
        ],
        rows: due.slice(0, 15).map((a) => ({
          label: `${a.applicantName} (${a.position})`,
          detail: `Renewal: ${a.contractRenewalDate || '—'} · Probation ends: ${a.probationEndsAt || '—'}`,
          status: a.stage,
        })),
      };
    }
    // 7. Weekly Headmaster report
    else if (/(weekly report|headmaster|briefing|report)/.test(q)) {
      const activeStudents = db.users.filter((u) => u.tenantId === tid && u.role === 'student' && u.status === 'active').length;
      const activeTeachers = db.users.filter((u) => u.tenantId === tid && u.role === 'teacher' && u.status === 'active').length;
      const att = db.attendance.filter((a) => a.tenantId === tid && a.date >= weekAgoStr);
      const attPct = att.length > 0 ? `${Math.round((att.filter((a) => a.status === 'Present' || a.status === 'Late').length / att.length) * 100)}%` : 'No entries';
      const receivedWeek = db.payments
        .filter((p) => p.tenantId === tid && p.status === 'verified' && (p.verifiedAt || p.createdAt).slice(0, 10) >= weekAgoStr)
        .reduce((a, p) => a + p.amountMinor, 0);
      const overdueUtils = db.utilityBills.filter((b) => b.tenantId === tid && b.status !== 'Paid' && b.status !== 'Rejected' && b.dueDate < todayStr).length;

      result = {
        ...result,
        intent: 'headmaster_weekly_report',
        title: "Headmaster's Weekly Operational Briefing",
        summary: 'Prepared deterministically from verified institutional records for the last 7 days.',
        metrics: [
          { label: 'Active students', value: String(activeStudents) },
          { label: 'Active teachers', value: String(activeTeachers) },
          { label: '7-day attendance rate', value: attPct },
          { label: '7-day verified receipts', value: fmtMoney(receivedWeek) },
          { label: 'Overdue utility bills', value: String(overdueUtils) },
        ],
        draftProposal: {
          actionLabel: 'Open Full Reports Centre',
          targetTab: 'reports',
          requiresHumanConfirmation: true,
        },
      };
    }
    // 8. Draft notice for parents (ALWAYS human confirmation — never auto-sends!)
    else if (/(draft|notice|email|message|parent|guardian)/.test(q)) {
      const subject = `Important Institutional Notice — ${inst?.name || 'School'}`;
      const body = `Dear Parents and Guardians,\n\nPlease note this update from ${inst?.name || 'the school administration'}. Kindly review your EduPACE Guardian Portal for full details regarding upcoming schedules, attendance, and academic progress.\n\nWarm regards,\n${actor.fullName}\n${actor.adminPosition || actor.role}`;
      result = {
        ...result,
        intent: 'draft_parent_notice',
        title: 'Proposed Parent Notice Draft (Human Review Required)',
        summary: 'Generated locally using an approved institutional template. No message has been sent automatically.',
        draftProposal: {
          actionLabel: 'Review & Compose in Communications Centre',
          targetTab: 'communications',
          subject,
          body,
          requiresHumanConfirmation: true,
        },
      };
    } else {
      const studentsCount = db.users.filter((u) => u.tenantId === tid && u.role === 'student' && u.status === 'active').length;
      const teachersCount = db.users.filter((u) => u.tenantId === tid && u.role === 'teacher' && u.status === 'active').length;
      const pendingApps = db.users.filter((u) => u.tenantId === tid && u.role === 'student' && u.status === 'pending').length;
      const unpaidUtils = db.utilityBills.filter((b) => b.tenantId === tid && b.status !== 'Paid' && b.status !== 'Rejected').length;
      result.metrics = [
        { label: 'Active students', value: String(studentsCount) },
        { label: 'Active teachers', value: String(teachersCount) },
        { label: 'Pending admissions', value: String(pendingApps) },
        { label: 'Unpaid utility bills', value: String(unpaidUtils) },
      ];
    }

    logAudit(tid, actor, 'GATEWAY_QUERY', 'request_gateway', result.id, `Intent: ${result.intent} (no external AI used)`);
    saveDb();
    res.json({ result });
  });

  return router;
}
