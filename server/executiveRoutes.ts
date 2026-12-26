import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  canToggleModules,
  cleanText,
  computeInvoiceBalance,
  hashPassword,
  isAcademicAdmin,
  isExecutiveAdmin,
  isFinanceAuthorized,
  isHrAuthorized,
  isIdentityVerifier,
  isLibrarianAuthorized,
  isNurseAuthorized,
  isOperationsAuthorized,
  isPayrollAuthorized,
  isSafeguardingOfficer,
  isValidEmail,
  loadDb,
  logAudit,
  nowIso,
  sanitizeUser,
  saveDb,
  uid,
  type DatabaseState,
  type StoredUser,
} from './store.ts';
import type {
  AcademicPolicyConfig,
  DataQualityFlag,
  DataQualityStatus,
  ExpenseCategory,
  ModuleKey,
  OperationsRecord,
} from '../src/types.ts';

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

const DEFAULT_POLICY: AcademicPolicyConfig = {
  passMarkPct: 50,
  masteryThresholdPct: 80,
  interventionThresholdPct: 50,
  minimumAssessmentsRequired: 1,
  aceCurriculumEnabled: false,
  examWeightPct: 60,
  courseworkWeightPct: 40,
  creditsRequiredForPromotion: 0,
  retakeMaxPct: 49,
};

const MODULE_KEYS: ModuleKey[] = [
  'library',
  'nurse',
  'boarding',
  'transport',
  'catering',
  'procurement',
  'inventory',
  'hr',
  'maintenance',
];

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Salaries & Staff Costs',
  'Utilities',
  'Academic Materials',
  'Feeding',
  'Transport',
  'Maintenance',
  'Procurement',
  'School Activities',
  'Other',
];

function getPeriodRange(
  period: string,
  customStart?: string,
  customEnd?: string,
  activeTerm?: { startDate: string; endDate: string },
  activeYear?: { startDate: string; endDate: string },
): { startMs: number; endMs: number; label: string } {
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

  if (period === 'today') {
    return { startMs: startOfDay(now).getTime(), endMs: endOfDay(now).getTime(), label: 'Today' };
  }
  if (period === 'yesterday') {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    return { startMs: startOfDay(y).getTime(), endMs: endOfDay(y).getTime(), label: 'Yesterday' };
  }
  if (period === 'week') {
    const w = new Date(now);
    w.setDate(w.getDate() - 6);
    return { startMs: startOfDay(w).getTime(), endMs: endOfDay(now).getTime(), label: 'This week' };
  }
  if (period === 'month') {
    const m = new Date(now.getFullYear(), now.getMonth(), 1);
    return { startMs: m.getTime(), endMs: endOfDay(now).getTime(), label: 'This month' };
  }
  if (period === 'term' && activeTerm?.startDate && activeTerm?.endDate) {
    return {
      startMs: new Date(activeTerm.startDate).getTime(),
      endMs: endOfDay(new Date(activeTerm.endDate)).getTime(),
      label: 'Academic term',
    };
  }
  if (period === 'year' && activeYear?.startDate && activeYear?.endDate) {
    return {
      startMs: new Date(activeYear.startDate).getTime(),
      endMs: endOfDay(new Date(activeYear.endDate)).getTime(),
      label: 'Academic year',
    };
  }
  if (period === 'custom' && customStart && customEnd) {
    const s = new Date(customStart).getTime();
    const e = endOfDay(new Date(customEnd)).getTime();
    if (Number.isFinite(s) && Number.isFinite(e)) {
      return { startMs: s, endMs: e, label: `${customStart} to ${customEnd}` };
    }
  }
  return { startMs: 0, endMs: Number.MAX_SAFE_INTEGER, label: 'All recorded periods' };
}

function inRange(dateStr: string | undefined, startMs: number, endMs: number): boolean {
  if (!dateStr) return false;
  const ms = new Date(dateStr).getTime();
  if (!Number.isFinite(ms)) return false;
  return ms >= startMs && ms <= endMs;
}

function computeAcademicClassifications(db: DatabaseState, tid: string, campusId?: string, classId?: string) {
  const inst = db.institutions.find((i) => i.id === tid);
  const policy: AcademicPolicyConfig = { ...DEFAULT_POLICY, ...(inst?.academicPolicy || {}) };

  const scopedClasses = db.classes.filter(
    (c) =>
      c.tenantId === tid &&
      !c.archived &&
      (!campusId || c.campusId === campusId) &&
      (!classId || c.id === classId),
  );
  const scopedClassIds = new Set(scopedClasses.map((c) => c.id));

  const students = db.users.filter(
    (u) =>
      u.tenantId === tid &&
      u.role === 'student' &&
      u.status === 'active' &&
      (scopedClasses.length === 0 && !campusId && !classId
        ? true
        : u.assignedClassIds.some((cid) => scopedClassIds.has(cid))),
  );

  const items = students.map((st) => {
    const stAllResults = db.results.filter((r) => r.tenantId === tid && r.studentId === st.id);
    const publishedResults = stAllResults.filter((r) => r.published);
    const unpublishedCount = stAllResults.length - publishedResults.length;

    const avgPct =
      publishedResults.length > 0
        ? Math.round(
            (publishedResults.reduce(
              (acc, r) => acc + (r.maxScore > 0 ? (r.score / r.maxScore) * 100 : 0),
              0,
            ) /
              publishedResults.length) *
              10,
          ) / 10
        : null;

    let category:
      | 'Meets approved pass criteria'
      | 'Does not meet approved criteria'
      | 'Requires academic intervention'
      | 'Incomplete assessment'
      | 'Insufficient evidence'
      | 'Pending supervisor approval';
    let reason = '';

    if (publishedResults.length === 0 && unpublishedCount > 0) {
      category = 'Pending supervisor approval';
      reason = `${unpublishedCount} recorded assessment${unpublishedCount === 1 ? '' : 's'} awaiting publication approval.`;
    } else if (publishedResults.length === 0) {
      category = 'Insufficient evidence';
      reason = 'No published assessment results recorded yet. Missing results never trigger automatic failure.';
    } else if (publishedResults.length < policy.minimumAssessmentsRequired) {
      category = 'Incomplete assessment';
      reason = `${publishedResults.length} of ${policy.minimumAssessmentsRequired} required published assessments recorded.`;
    } else if (avgPct !== null && avgPct >= policy.passMarkPct) {
      category = 'Meets approved pass criteria';
      reason = `Average ${avgPct}% meets configured pass threshold (${policy.passMarkPct}%) across ${publishedResults.length} published result${publishedResults.length === 1 ? '' : 's'}.`;
    } else if (avgPct !== null && avgPct < policy.interventionThresholdPct) {
      category = 'Requires academic intervention';
      reason = `Average ${avgPct}% is below intervention threshold (${policy.interventionThresholdPct}%). Academic support review recommended.`;
    } else {
      category = 'Does not meet approved criteria';
      reason = `Average ${avgPct}% is below configured pass mark (${policy.passMarkPct}%).`;
    }

    const classNames = st.assignedClassIds
      .map((cid) => db.classes.find((c) => c.id === cid)?.name)
      .filter(Boolean) as string[];

    return {
      studentId: st.id,
      studentName: st.fullName,
      studentNumber: st.studentNumber || '—',
      classNames,
      publishedCount: publishedResults.length,
      unpublishedCount,
      averagePct: avgPct,
      category,
      reason,
      masteryReached: avgPct !== null && avgPct >= policy.masteryThresholdPct,
      evidence: publishedResults.map((r) => ({
        id: r.id,
        title: r.title,
        subjectName: db.subjects.find((s) => s.id === r.subjectId)?.name || 'Subject',
        score: r.score,
        maxScore: r.maxScore,
        termName: r.termName,
      })),
    };
  });

  const counts = {
    meetsPass: items.filter((i) => i.category === 'Meets approved pass criteria').length,
    doesNotMeet: items.filter((i) => i.category === 'Does not meet approved criteria').length,
    intervention: items.filter((i) => i.category === 'Requires academic intervention').length,
    incomplete: items.filter((i) => i.category === 'Incomplete assessment').length,
    insufficient: items.filter((i) => i.category === 'Insufficient evidence').length,
    pendingApproval: items.filter((i) => i.category === 'Pending supervisor approval').length,
  };

  return { policy, items, counts };
}

function runDataQualityScan(db: DatabaseState, tid: string): DataQualityFlag[] {
  const existingByFp = new Map(
    db.dataQualityFlags
      .filter((f) => f.tenantId === tid)
      .map((f) => [f.fingerprint, f]),
  );
  const now = nowIso();
  const discovered: DataQualityFlag[] = [];

  const registerFlag = (
    fingerprint: string,
    issueType: DataQualityFlag['issueType'],
    category: string,
    description: string,
    affectedEntity: string,
    supportingDetails: string,
    severity: DataQualityFlag['severity'],
    recommendedAction: string,
    affectedId?: string,
  ) => {
    const prev = existingByFp.get(fingerprint);
    if (prev) {
      prev.description = description;
      prev.supportingDetails = supportingDetails;
      prev.updatedAt = now;
      discovered.push(prev);
      return;
    }
    const flag: DataQualityFlag = {
      id: uid('dqf'),
      tenantId: tid,
      fingerprint,
      issueType,
      category,
      description,
      affectedEntity,
      affectedId,
      supportingDetails,
      severity,
      recommendedAction,
      status: 'New',
      detectedAt: now,
      updatedAt: now,
    };
    db.dataQualityFlags.unshift(flag);
    discovered.push(flag);
  };

  const students = db.users.filter((u) => u.tenantId === tid && u.role === 'student');

  // 1. Duplicate student admission numbers
  const admCounts = new Map<string, StoredUser[]>();
  for (const s of students) {
    if (!s.studentNumber) continue;
    const key = s.studentNumber.trim().toUpperCase();
    admCounts.set(key, [...(admCounts.get(key) || []), s]);
  }
  for (const [adm, list] of admCounts.entries()) {
    if (list.length > 1) {
      registerFlag(
        `dup_adm_${adm}`,
        'Suspected Inconsistency',
        'Student Registry',
        `Multiple student records share admission number ${adm}.`,
        list.map((x) => x.fullName).join(', '),
        `Found ${list.length} records carrying the same admission number.`,
        'High',
        'Verify admission ledger and issue unique admission numbers.',
      );
    }
  }

  // 2. Duplicate student name + DOB
  const nameDobMap = new Map<string, StoredUser[]>();
  for (const s of students) {
    const key = `${s.fullName.trim().toLowerCase()}|${s.dateOfBirth || ''}`;
    nameDobMap.set(key, [...(nameDobMap.get(key) || []), s]);
  }
  for (const [key, list] of nameDobMap.entries()) {
    if (list.length > 1) {
      registerFlag(
        `dup_student_${key}`,
        'Suspected Inconsistency',
        'Admissions',
        `Potential duplicate student registration detected for ${list[0].fullName}.`,
        list[0].fullName,
        `${list.length} profiles share matching name${list[0].dateOfBirth ? ` and DOB (${list[0].dateOfBirth})` : ''}.`,
        'Medium',
        'Confirm whether these represent separate learners or duplicate entries.',
      );
    }
  }

  // 3. Missing guardian information on active students
  for (const s of students.filter((x) => x.status === 'active')) {
    const hasLinkedGuardian = db.users.some(
      (g) => g.tenantId === tid && g.role === 'guardian' && g.linkedStudentIds.includes(s.id),
    );
    const hasBioGuardian = Boolean(
      s.guardianEmail || s.guardianPhone || s.guardianName || (s.bioData?.guardians && s.bioData.guardians.length > 0),
    );
    if (!hasLinkedGuardian && !hasBioGuardian) {
      registerFlag(
        `missing_grd_${s.id}`,
        'Missing Information',
        'Guardian Records',
        `No guardian contact or verified family link is recorded for ${s.fullName}.`,
        s.fullName,
        'Neither bio-data guardian fields nor an active linked guardian account were found.',
        'Medium',
        'Request verified parent/guardian contact details from the Registrar.',
        s.id,
      );
    }
  }

  // 4. Impossible examination marks
  for (const r of db.results.filter((x) => x.tenantId === tid)) {
    if (r.maxScore <= 0 || r.score < 0 || r.score > r.maxScore) {
      registerFlag(
        `bad_mark_${r.id}`,
        'Invalid Information',
        'Academic Results',
        `Recorded score (${r.score}/${r.maxScore}) falls outside valid range.`,
        r.title,
        `Assessment result ID ${r.id} has score ${r.score} against maximum ${r.maxScore}.`,
        'High',
        'Confirm official marking sheet and correct the entry before publication.',
        r.id,
      );
    }
  }

  // 5. Duplicate attendance entries (same student + date + class)
  const attMap = new Map<string, number>();
  for (const a of db.attendance.filter((x) => x.tenantId === tid)) {
    const k = `${a.studentId}|${a.date}|${a.classId}`;
    attMap.set(k, (attMap.get(k) || 0) + 1);
  }
  for (const [k, count] of attMap.entries()) {
    if (count > 1) {
      const [sid, date] = k.split('|');
      const st = db.users.find((u) => u.id === sid);
      registerFlag(
        `dup_att_${k}`,
        'Suspected Inconsistency',
        'Attendance',
        `Multiple attendance entries recorded on ${date} for ${st?.fullName || 'learner'}.`,
        st?.fullName || sid,
        `${count} entries exist for the same student, class, and date.`,
        'Low',
        'Review roll call records and confirm the single authoritative entry.',
        sid,
      );
    }
  }

  // 6. Allocations missing assigned teacher
  for (const al of db.allocations.filter((x) => x.tenantId === tid && !x.teacherId)) {
    const cls = db.classes.find((c) => c.id === al.classId)?.name || 'Class';
    const sbj = db.subjects.find((s) => s.id === al.subjectId)?.name || 'Subject';
    registerFlag(
      `missing_tch_${al.id}`,
      'Missing Information',
      'Staffing',
      `${sbj} in ${cls} has no assigned teacher.`,
      `${cls} · ${sbj}`,
      `Class-subject allocation ${al.id} is unassigned.`,
      'Medium',
      'Assign an authorized teacher inside Class & Academic Management.',
      al.id,
    );
  }

  // 7. Timetable teacher conflicts
  const ttMap = new Map<string, typeof db.timetable>();
  for (const slot of db.timetable.filter((x) => x.tenantId === tid && x.teacherId)) {
    const k = `${slot.teacherId}|${slot.dayOfWeek.toLowerCase()}|${slot.startTime}`;
    ttMap.set(k, [...(ttMap.get(k) || []), slot]);
  }
  for (const [k, slots] of ttMap.entries()) {
    if (slots.length > 1) {
      const tch = db.users.find((u) => u.id === slots[0].teacherId)?.fullName || 'Teacher';
      registerFlag(
        `tt_conflict_${k}`,
        'Suspected Inconsistency',
        'Timetable',
        `Overlapping timetable entries detected for ${tch} (${slots[0].dayOfWeek} ${slots[0].startTime}).`,
        tch,
        `${slots.length} classes are scheduled at the same start time.`,
        'Medium',
        'Adjust one of the conflicting timetable slots.',
      );
    }
  }

  // 8. Duplicate payment references
  const payRefMap = new Map<string, number>();
  for (const p of db.payments.filter((x) => x.tenantId === tid && x.reference)) {
    const ref = p.reference.trim().toUpperCase();
    payRefMap.set(ref, (payRefMap.get(ref) || 0) + 1);
  }
  for (const [ref, count] of payRefMap.entries()) {
    if (count > 1) {
      registerFlag(
        `dup_pay_${ref}`,
        'Suspected Inconsistency',
        'Finance Verification',
        `Payment reference ${ref} appears on multiple submissions.`,
        ref,
        `${count} payment entries share reference ${ref}. This is flagged for review only and does not imply misconduct.`,
        'High',
        'Confirm bank statement and verify whether entries represent duplicates or split receipts.',
      );
    }
  }

  // 9. Unverified pending payments
  const pendingPays = db.payments.filter((x) => x.tenantId === tid && x.status === 'pending');
  if (pendingPays.length > 0) {
    registerFlag(
      `pending_pay_queue`,
      'Missing Information',
      'Finance Verification',
      `${pendingPays.length} payment submission${pendingPays.length === 1 ? '' : 's'} await verification.`,
      'Finance Queue',
      'Pending payments do not reduce invoice balances until verified by a Finance Officer.',
      'Medium',
      'Reconcile pending references against bank or mobile money statements.',
    );
  }

  return discovered;
}

export function createExecutiveRouter(
  requireAuth: (req: AuthedRequest, res: Response, next: NextFunction) => void,
  requireActive: (req: AuthedRequest, res: Response, next: NextFunction) => void,
): Router {
  const router = Router();

  const requireExec = (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser || !isExecutiveAdmin(req.authUser)) {
      res.status(403).json({ error: 'Authorized administrative leadership access required.' });
      return;
    }
    next();
  };

  // ---------------------------------------------------------------------------
  // 1. MASTER COMMAND CENTRE OVERVIEW (Real timestamped stats + module gating)
  // ---------------------------------------------------------------------------
  router.get('/api/exec/command-centre', requireAuth, requireActive, requireExec, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = loadDb();
    const tid = user.tenantId;
    const inst = db.institutions.find((i) => i.id === tid);
    if (!inst) {
      res.status(404).json({ error: 'Institution not found.' });
      return;
    }

    const period = cleanText(req.query.period, 20) || 'all';
    const campusId = cleanText(req.query.campusId, 80);
    const classId = cleanText(req.query.classId, 80);
    const customStart = cleanText(req.query.startDate, 30);
    const customEnd = cleanText(req.query.endDate, 30);

    const activeYear = db.academicYears.find((y) => y.tenantId === tid && y.isCurrent) || db.academicYears.find((y) => y.tenantId === tid);
    const activeTerm = activeYear?.terms?.[0];
    const range = getPeriodRange(period, customStart, customEnd, activeTerm, activeYear);

    const classes = db.classes.filter(
      (c) => c.tenantId === tid && !c.archived && (!campusId || c.campusId === campusId) && (!classId || c.id === classId),
    );
    const classIds = new Set(classes.map((c) => c.id));

    const students = db.users.filter((u) => u.tenantId === tid && u.role === 'student');
    const scopedStudents = students.filter((s) =>
      classId || campusId ? s.assignedClassIds.some((cid) => classIds.has(cid)) : true,
    );
    const activeStudents = scopedStudents.filter((s) => s.status === 'active');
    const pendingApplications = students.filter((s) => s.status === 'pending');
    const newAdmissions = activeStudents.filter((s) => inRange(s.verifiedAt || s.createdAt, range.startMs, range.endMs));
    const activeTeachers = db.users.filter((u) => u.tenantId === tid && u.role === 'teacher' && u.status === 'active');

    const att = db.attendance.filter(
      (a) =>
        a.tenantId === tid &&
        (!classId && !campusId ? true : classIds.has(a.classId)) &&
        inRange(a.date, range.startMs, range.endMs),
    );
    const attendanceRatePct =
      att.length > 0
        ? Math.round((att.filter((a) => a.status === 'Present' || a.status === 'Late').length / att.length) * 100)
        : null;

    const intel = computeAcademicClassifications(db, tid, campusId || undefined, classId || undefined);
    const publishedResults = db.results.filter(
      (r) =>
        r.tenantId === tid &&
        r.published &&
        (!classId && !campusId ? true : classIds.has(r.classId)) &&
        inRange(r.createdAt, range.startMs, range.endMs),
    );
    const avgAcademicPct =
      publishedResults.length > 0
        ? Math.round(
            publishedResults.reduce((s, r) => s + (r.maxScore > 0 ? (r.score / r.maxScore) * 100 : 0), 0) /
              publishedResults.length,
          )
        : null;

    // Financial overview (aggregate only; no salary raw rows leaked to unauthorized roles)
    const scopedStudentIds = new Set(scopedStudents.map((s) => s.id));
    const invoices = db.invoices
      .filter((i) => i.tenantId === tid && (!classId && !campusId ? true : scopedStudentIds.has(i.studentId)))
      .map((i) => computeInvoiceBalance(i, db.payments));
    const verifiedPaymentsInRange = db.payments.filter(
      (p) => p.tenantId === tid && p.status === 'verified' && inRange(p.verifiedAt || p.createdAt, range.startMs, range.endMs),
    );
    const pendingPayments = db.payments.filter((p) => p.tenantId === tid && p.status === 'pending');
    const paidExpensesInRange = db.expenses.filter(
      (e) => e.tenantId === tid && e.status === 'paid' && inRange(e.paidAt || e.date, range.startMs, range.endMs),
    );
    const pendingExpenses = db.expenses.filter((e) => e.tenantId === tid && (e.status === 'pending' || e.status === 'approved'));

    const modules = inst.enabledModules || {};

    // Aggregate Nurse Summary ONLY (NO clinical notes or diagnoses exposed here!)
    let nurseSummary: {
      enabled: boolean;
      visitsToday: number;
      visitsPeriod: number;
      pendingFollowUps: number;
      referralsCount: number;
      guardianAttentionCount: number;
      lowSuppliesCount: number;
      emergencyAlertsCount: number;
    } | null = null;
    if (modules.nurse) {
      const todayIso = new Date().toISOString().slice(0, 10);
      const visits = db.clinicVisits.filter((v) => v.tenantId === tid);
      nurseSummary = {
        enabled: true,
        visitsToday: visits.filter((v) => v.visitDate === todayIso).length,
        visitsPeriod: visits.filter((v) => inRange(v.visitDate, range.startMs, range.endMs)).length,
        pendingFollowUps: visits.filter((v) => v.followUpRequired && !v.followUpCompleted).length,
        referralsCount: visits.filter((v) => v.referralStatus !== 'None').length,
        guardianAttentionCount: visits.filter((v) => v.guardianNotificationStatus === 'Pending').length,
        lowSuppliesCount: db.clinicSupplies.filter((s) => s.tenantId === tid && s.quantity <= s.reorderLevel).length,
        emergencyAlertsCount: visits.filter((v) => v.emergencyEscalation && !v.followUpCompleted).length,
      };
    }

    // Aggregate Library Summary ONLY when enabled
    let librarySummary: {
      enabled: boolean;
      totalTitles: number;
      availableCopies: number;
      issuedCount: number;
      overdueCount: number;
    } | null = null;
    if (modules.library) {
      const books = db.libraryBooks.filter((b) => b.tenantId === tid);
      const loans = db.libraryLoans.filter((l) => l.tenantId === tid);
      const today = new Date().toISOString().slice(0, 10);
      librarySummary = {
        enabled: true,
        totalTitles: books.length,
        availableCopies: books.reduce((a, b) => a + b.availableCopies, 0),
        issuedCount: loans.filter((l) => l.status === 'Issued' || l.status === 'Overdue').length,
        overdueCount: loans.filter((l) => l.status === 'Overdue' || (l.status === 'Issued' && l.dueDate < today)).length,
      };
    }

    const pendingLessons = db.lessonPlans.filter((lp) => lp.tenantId === tid && lp.status === 'Submitted').length;
    const pendingLinkRequests = db.childLinkRequests.filter((r) => r.tenantId === tid && r.status === 'Pending').length;
    const openDqFlags = db.dataQualityFlags.filter((f) => f.tenantId === tid && f.status !== 'Resolved' && f.status !== 'False Positive').length;
    const openSafeguarding = db.safeguarding.filter((s) => s.tenantId === tid && s.status !== 'Resolved').length;

    const pendingDecisions =
      pendingApplications.length + pendingLessons + pendingLinkRequests + pendingPayments.length + pendingExpenses.length;

    res.json({
      generatedAt: nowIso(),
      periodLabel: range.label,
      role: user.adminPosition || user.role,
      enabledModules: modules,
      metrics: {
        totalEnrolled: scopedStudents.length,
        activeStudents: activeStudents.length,
        newAdmissions: newAdmissions.length,
        pendingApplications: pendingApplications.length,
        attendanceRatePct,
        avgAcademicPct,
        meetingPassCriteria: intel.counts.meetsPass,
        requiringIntervention: intel.counts.intervention,
        activeTeachers: activeTeachers.length,
        moneyReceivedMinor: verifiedPaymentsInRange.reduce((a, p) => a + p.amountMinor, 0),
        expenditurePaidMinor: paidExpensesInRange.reduce((a, e) => a + e.amountMinor, 0),
        outstandingFeesMinor: invoices.reduce((a, i) => a + i.outstandingMinor, 0),
        pendingPaymentsCount: pendingPayments.length,
        pendingPaymentsMinor: pendingPayments.reduce((a, p) => a + p.amountMinor, 0),
        pendingDecisions,
        openDataQualityFlags: openDqFlags,
        openSafeguardingCount: openSafeguarding,
      },
      academicDistribution: intel.counts,
      nurseSummary,
      librarySummary,
      recentPendingApplications: pendingApplications.slice(0, 5).map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        createdAt: u.createdAt,
      })),
    });
  });

  // ---------------------------------------------------------------------------
  // 2. SETTINGS -> MODULE MANAGEMENT (Optional modules default OFF)
  // ---------------------------------------------------------------------------
  router.get('/api/exec/modules', requireAuth, requireActive, requireExec, (req: AuthedRequest, res) => {
    const db = loadDb();
    const inst = db.institutions.find((i) => i.id === req.authUser!.tenantId);
    res.json({
      enabledModules: inst?.enabledModules || {},
      canManage: canToggleModules(req.authUser!),
    });
  });

  router.put('/api/exec/modules', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!canToggleModules(actor)) {
      res.status(403).json({ error: 'Only the Rector / CEO or Head Teacher may enable or disable institutional modules.' });
      return;
    }
    const db = loadDb();
    const inst = db.institutions.find((i) => i.id === actor.tenantId);
    if (!inst) {
      res.status(404).json({ error: 'Institution not found.' });
      return;
    }
    const incoming = req.body?.enabledModules || {};
    const next: Partial<Record<ModuleKey, boolean>> = { ...(inst.enabledModules || {}) };
    for (const key of MODULE_KEYS) {
      if (typeof incoming[key] === 'boolean') {
        next[key] = incoming[key];
      }
    }
    inst.enabledModules = next;
    logAudit(actor.tenantId, actor, 'MODULES_UPDATED', 'institution', inst.id, `Updated modules: ${MODULE_KEYS.filter((k) => next[k]).join(', ') || 'none'}`);
    saveDb();
    res.json({ institution: inst, enabledModules: next });
  });

  // ---------------------------------------------------------------------------
  // 3. ACADEMIC POLICY & AUTOMATIC ACHIEVEMENT INTELLIGENCE
  // ---------------------------------------------------------------------------
  router.get('/api/exec/academic-policy', requireAuth, requireActive, requireExec, (req: AuthedRequest, res) => {
    const db = loadDb();
    const inst = db.institutions.find((i) => i.id === req.authUser!.tenantId);
    res.json({ policy: { ...DEFAULT_POLICY, ...(inst?.academicPolicy || {}) } });
  });

  router.put('/api/exec/academic-policy', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isAcademicAdmin(actor)) {
      res.status(403).json({ error: 'Academic leadership authorization required to modify grading policies.' });
      return;
    }
    const db = loadDb();
    const inst = db.institutions.find((i) => i.id === actor.tenantId);
    if (!inst) {
      res.status(404).json({ error: 'Institution not found.' });
      return;
    }
    const body = req.body || {};
    const clamp = (n: unknown, min: number, max: number, fallback: number) => {
      const v = Number(n);
      return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
    };
    const examWeightPct = clamp(body.examWeightPct, 0, 100, 60);
    inst.academicPolicy = {
      passMarkPct: clamp(body.passMarkPct, 1, 100, 50),
      masteryThresholdPct: clamp(body.masteryThresholdPct, 1, 100, 80),
      interventionThresholdPct: clamp(body.interventionThresholdPct, 1, 100, 50),
      minimumAssessmentsRequired: Math.round(clamp(body.minimumAssessmentsRequired, 1, 20, 1)),
      aceCurriculumEnabled: Boolean(body.aceCurriculumEnabled),
      examWeightPct,
      courseworkWeightPct: 100 - examWeightPct,
      creditsRequiredForPromotion: Math.round(clamp(body.creditsRequiredForPromotion, 0, 100, 0)),
      retakeMaxPct: clamp(body.retakeMaxPct, 0, 100, 49),
      updatedAt: nowIso(),
    };
    logAudit(actor.tenantId, actor, 'ACADEMIC_POLICY_UPDATED', 'institution', inst.id, `Pass mark ${inst.academicPolicy.passMarkPct}%, A.C.E.=${inst.academicPolicy.aceCurriculumEnabled}`);
    saveDb();
    res.json({ policy: inst.academicPolicy, institution: inst });
  });

  router.get('/api/exec/academic-intelligence', requireAuth, requireActive, requireExec, (req: AuthedRequest, res) => {
    const db = loadDb();
    const campusId = cleanText(req.query.campusId, 80) || undefined;
    const classId = cleanText(req.query.classId, 80) || undefined;
    const result = computeAcademicClassifications(db, req.authUser!.tenantId, campusId, classId);
    res.json({ ...result, generatedAt: nowIso() });
  });

  // ---------------------------------------------------------------------------
  // 4. DATA QUALITY CENTRE (Rule-based discrepancy detection & workflow)
  // ---------------------------------------------------------------------------
  router.get('/api/exec/data-quality', requireAuth, requireActive, requireExec, (req: AuthedRequest, res) => {
    const db = loadDb();
    const flags = db.dataQualityFlags
      .filter((f) => f.tenantId === req.authUser!.tenantId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ flags });
  });

  router.post('/api/exec/data-quality/scan', requireAuth, requireActive, requireExec, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const db = loadDb();
    const scanned = runDataQualityScan(db, actor.tenantId);
    logAudit(actor.tenantId, actor, 'DATA_QUALITY_SCAN', 'data_quality', actor.tenantId, `Scanned records; ${scanned.length} active flag(s)`);
    saveDb();
    res.json({
      flags: db.dataQualityFlags.filter((f) => f.tenantId === actor.tenantId),
      scannedCount: scanned.length,
    });
  });

  router.patch('/api/exec/data-quality/:id', requireAuth, requireActive, requireExec, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const db = loadDb();
    const flag = db.dataQualityFlags.find((f) => f.id === req.params.id && f.tenantId === actor.tenantId);
    if (!flag) {
      res.status(404).json({ error: 'Data quality flag not found.' });
      return;
    }
    const allowedStatuses: DataQualityStatus[] = [
      'New',
      'Assigned',
      'Under Review',
      'Confirmed Discrepancy',
      'False Positive',
      'Resolved',
    ];
    if (req.body?.status && allowedStatuses.includes(req.body.status)) {
      flag.status = req.body.status;
    }
    if (req.body?.assignedReviewer !== undefined) {
      flag.assignedReviewer = cleanText(req.body.assignedReviewer, 120) || undefined;
    }
    if (req.body?.resolutionNote !== undefined) {
      flag.resolutionNote = cleanText(req.body.resolutionNote, 600) || undefined;
    }
    flag.updatedAt = nowIso();
    logAudit(actor.tenantId, actor, 'DATA_QUALITY_UPDATED', 'data_quality_flag', flag.id, `${flag.status}`);
    saveDb();
    res.json({ flag });
  });

  // ---------------------------------------------------------------------------
  // 5. EXECUTIVE FINANCIAL MONITORING (Strict verified vs pending separation)
  // ---------------------------------------------------------------------------
  router.get('/api/exec/finance-oversight', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!isExecutiveAdmin(user) && !isFinanceAuthorized(user)) {
      res.status(403).json({ error: 'Finance oversight authorization required.' });
      return;
    }
    const db = loadDb();
    const tid = user.tenantId;
    const period = cleanText(req.query.period, 20) || 'all';
    const customStart = cleanText(req.query.startDate, 30);
    const customEnd = cleanText(req.query.endDate, 30);
    const activeYear = db.academicYears.find((y) => y.tenantId === tid && y.isCurrent);
    const range = getPeriodRange(period, customStart, customEnd, activeYear?.terms?.[0], activeYear);

    const verifiedReceipts = db.payments.filter(
      (p) => p.tenantId === tid && p.status === 'verified' && inRange(p.verifiedAt || p.createdAt, range.startMs, range.endMs),
    );
    const pendingReceipts = db.payments.filter((p) => p.tenantId === tid && p.status === 'pending');

    const byMethodMap = new Map<string, number>();
    for (const p of verifiedReceipts) {
      byMethodMap.set(p.method, (byMethodMap.get(p.method) || 0) + p.amountMinor);
    }

    const canSeeSalaryDetail = isPayrollAuthorized(user);
    const allExpenses = db.expenses.filter((e) => e.tenantId === tid);
    const paidExpenses = allExpenses.filter(
      (e) => e.status === 'paid' && inRange(e.paidAt || e.date, range.startMs, range.endMs),
    );
    const pendingCommitments = allExpenses.filter((e) => e.status === 'pending' || e.status === 'approved');

    const byCategory = EXPENSE_CATEGORIES.map((cat) => {
      const restricted = cat === 'Salaries & Staff Costs' && !canSeeSalaryDetail;
      const paid = paidExpenses.filter((e) => e.category === cat).reduce((a, e) => a + e.amountMinor, 0);
      const committed = pendingCommitments.filter((e) => e.category === cat).reduce((a, e) => a + e.amountMinor, 0);
      const budget = db.budgets.find((b) => b.tenantId === tid && b.category === cat)?.allocatedMinor || 0;
      return {
        category: cat,
        restricted,
        paidMinor: paid,
        committedMinor: committed,
        budgetMinor: budget,
      };
    });

    const invoices = db.invoices
      .filter((i) => i.tenantId === tid)
      .map((i) => computeInvoiceBalance(i, db.payments));

    const classCollectionRates = db.classes
      .filter((c) => c.tenantId === tid && !c.archived)
      .map((cls) => {
        const clsStudentIds = new Set(
          db.users.filter((u) => u.tenantId === tid && u.role === 'student' && u.assignedClassIds.includes(cls.id)).map((u) => u.id),
        );
        const clsInvoices = invoices.filter((i) => clsStudentIds.has(i.studentId));
        const net = clsInvoices.reduce((a, i) => a + i.netDueMinor, 0);
        const paid = clsInvoices.reduce((a, i) => a + i.verifiedPaidMinor, 0);
        return {
          classId: cls.id,
          className: cls.name,
          invoicedMinor: net,
          collectedMinor: paid,
          outstandingMinor: Math.max(0, net - paid),
          collectionRatePct: net > 0 ? Math.round((paid / net) * 100) : null,
        };
      });

    const verifiedTotalMinor = verifiedReceipts.reduce((a, p) => a + p.amountMinor, 0);
    const paidExpTotalMinor = paidExpenses.reduce((a, e) => a + e.amountMinor, 0);

    res.json({
      periodLabel: range.label,
      canMutateFinance: isFinanceAuthorized(user),
      canSeeSalaryDetail,
      summary: {
        verifiedReceivedMinor: verifiedTotalMinor,
        pendingReceiptsMinor: pendingReceipts.reduce((a, p) => a + p.amountMinor, 0),
        pendingReceiptsCount: pendingReceipts.length,
        paidExpenditureMinor: paidExpTotalMinor,
        pendingCommitmentsMinor: pendingCommitments.reduce((a, e) => a + e.amountMinor, 0),
        pendingCommitmentsCount: pendingCommitments.length,
        netCashMovementMinor: verifiedTotalMinor - paidExpTotalMinor,
        outstandingFeesMinor: invoices.reduce((a, i) => a + i.outstandingMinor, 0),
      },
      receiptsByMethod: Array.from(byMethodMap.entries()).map(([method, amountMinor]) => ({ method, amountMinor })),
      expenditureByCategory: byCategory,
      classCollectionRates,
      expenses: allExpenses
        .filter((e) => !e.isConfidentialSalary || canSeeSalaryDetail)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      budgets: db.budgets.filter((b) => b.tenantId === tid),
    });
  });

  router.post('/api/exec/expenses', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isFinanceAuthorized(actor) && !isOperationsAuthorized(actor) && actor.adminPosition !== 'Rector / CEO') {
      res.status(403).json({ error: 'Not authorized to record expenditure requests.' });
      return;
    }
    const category = cleanText(req.body?.category, 60) as ExpenseCategory;
    if (!EXPENSE_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Select a valid expense category.' });
      return;
    }
    const vendor = cleanText(req.body?.vendor, 120);
    const description = cleanText(req.body?.description, 300);
    const amountMinor = Math.round(Number(req.body?.amountMinor));
    if (!vendor || !description || !Number.isFinite(amountMinor) || amountMinor <= 0) {
      res.status(400).json({ error: 'Vendor, description, and positive amount are required.' });
      return;
    }
    const paymentMethod = ['Cash', 'Bank Transfer', 'Mobile Money', 'Cheque', 'Card'].includes(req.body?.paymentMethod)
      ? req.body.paymentMethod
      : 'Bank Transfer';
    const isConfidentialSalary = category === 'Salaries & Staff Costs';
    const db = loadDb();
    const record = {
      id: uid('exp'),
      tenantId: actor.tenantId,
      category,
      vendor,
      description,
      amountMinor,
      paymentMethod,
      reference: cleanText(req.body?.reference, 80) || undefined,
      // Always enters pending commitment unless explicitly processed later by authorized Finance Officer
      status: 'pending' as const,
      isConfidentialSalary,
      date: cleanText(req.body?.date, 20) || new Date().toISOString().slice(0, 10),
      recordedBy: actor.fullName,
      createdAt: nowIso(),
    };
    db.expenses.unshift(record);
    logAudit(actor.tenantId, actor, 'EXPENSE_REQUESTED', 'expense', record.id, `${category} · ${vendor}`);
    saveDb();
    res.status(201).json({ expense: record });
  });

  router.patch('/api/exec/expenses/:id', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const db = loadDb();
    const exp = db.expenses.find((e) => e.id === req.params.id && e.tenantId === actor.tenantId);
    if (!exp) {
      res.status(404).json({ error: 'Expense record not found.' });
      return;
    }
    const action = cleanText(req.body?.action, 20);
    if (action === 'approve' && (actor.adminPosition === 'Rector / CEO' || actor.adminPosition === 'Head Teacher' || isFinanceAuthorized(actor))) {
      exp.status = 'approved';
      exp.approvedBy = actor.fullName;
    } else if (action === 'pay' && isFinanceAuthorized(actor)) {
      exp.status = 'paid';
      exp.paidAt = nowIso();
    } else if (action === 'reject' && (isFinanceAuthorized(actor) || actor.adminPosition === 'Rector / CEO' || actor.adminPosition === 'Head Teacher')) {
      exp.status = 'rejected';
    } else {
      res.status(403).json({ error: 'You are not authorized to perform that financial transition.' });
      return;
    }
    logAudit(actor.tenantId, actor, `EXPENSE_${action.toUpperCase()}`, 'expense', exp.id, `${exp.vendor}`);
    saveDb();
    res.json({ expense: exp });
  });

  router.put('/api/exec/budgets', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isFinanceAuthorized(actor) && actor.adminPosition !== 'Rector / CEO') {
      res.status(403).json({ error: 'Budget authorization required.' });
      return;
    }
    const category = cleanText(req.body?.category, 60) as ExpenseCategory;
    const allocatedMinor = Math.round(Number(req.body?.allocatedMinor));
    const periodLabel = cleanText(req.body?.periodLabel, 60) || 'Current Year';
    if (!EXPENSE_CATEGORIES.includes(category) || !Number.isFinite(allocatedMinor) || allocatedMinor < 0) {
      res.status(400).json({ error: 'Valid category and non-negative amount required.' });
      return;
    }
    const db = loadDb();
    const existing = db.budgets.find((b) => b.tenantId === actor.tenantId && b.category === category);
    if (existing) {
      existing.allocatedMinor = allocatedMinor;
      existing.periodLabel = periodLabel;
      existing.updatedAt = nowIso();
    } else {
      db.budgets.push({
        id: uid('bdg'),
        tenantId: actor.tenantId,
        category,
        periodLabel,
        allocatedMinor,
        updatedAt: nowIso(),
      });
    }
    saveDb();
    res.json({ budgets: db.budgets.filter((b) => b.tenantId === actor.tenantId) });
  });

  // ---------------------------------------------------------------------------
  // 6. STUDENT INFORMATION SYSTEM & MOVEMENTS (Add, transfer, promote, withdraw)
  // ---------------------------------------------------------------------------
  router.get('/api/exec/students', requireAuth, requireActive, requireExec, (req: AuthedRequest, res) => {
    const db = loadDb();
    const tid = req.authUser!.tenantId;
    const students = db.users
      .filter((u) => u.tenantId === tid && u.role === 'student')
      .map((u) => ({
        ...sanitizeUser(u),
        files: isIdentityVerifier(req.authUser!)
          ? db.files.filter((f) => f.tenantId === tid && f.ownerUserId === u.id).map((f) => ({
              id: f.id,
              originalName: f.originalName,
              category: f.category,
              isPrivateSensitive: f.isPrivateSensitive,
            }))
          : [],
      }));
    const movements = db.studentMovements
      .filter((m) => m.tenantId === tid)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ students, movements });
  });

  router.post('/api/exec/students', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isAcademicAdmin(actor)) {
      res.status(403).json({ error: 'Only Registrar or Academic leadership can enrol students.' });
      return;
    }
    const fullName = cleanText(req.body?.fullName, 120);
    const email = cleanText(req.body?.email, 160).toLowerCase();
    if (!fullName || !isValidEmail(email)) {
      res.status(400).json({ error: 'Full name and a valid email address are required.' });
      return;
    }
    const db = loadDb();
    const tid = actor.tenantId;
    if (db.users.some((u) => u.tenantId === tid && u.email === email)) {
      res.status(409).json({ error: 'A user with this email already exists in this institution.' });
      return;
    }
    const inst = db.institutions.find((i) => i.id === tid);
    const year = new Date().getFullYear();
    const existingCount = db.users.filter((u) => u.tenantId === tid && u.role === 'student').length + 1;
    const autoAdmNo = `${(inst?.code || 'SCH').slice(0, 4).toUpperCase()}-${year}-${String(existingCount).padStart(4, '0')}`;
    const studentNumber = cleanText(req.body?.studentNumber, 60) || autoAdmNo;
    const classId = cleanText(req.body?.classId, 80);
    const { hash, salt } = hashPassword(uid('initpw'));

    const student: StoredUser = {
      id: uid('usr'),
      tenantId: tid,
      email,
      fullName,
      role: 'student',
      status: 'active',
      phone: cleanText(req.body?.phone, 60) || undefined,
      dateOfBirth: cleanText(req.body?.dateOfBirth, 30) || undefined,
      guardianName: cleanText(req.body?.guardianName, 120) || undefined,
      guardianPhone: cleanText(req.body?.guardianPhone, 60) || undefined,
      guardianEmail: cleanText(req.body?.guardianEmail, 160).toLowerCase() || undefined,
      studentNumber,
      assignedClassIds: classId && db.classes.some((c) => c.id === classId && c.tenantId === tid) ? [classId] : [],
      assignedSubjectIds: [],
      linkedStudentIds: [],
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: nowIso(),
      verifiedAt: nowIso(),
      verifiedBy: actor.id,
    };
    db.users.push(student);
    db.studentMovements.unshift({
      id: uid('smv'),
      tenantId: tid,
      studentId: student.id,
      studentName: student.fullName,
      type: 'Admission',
      toClass: db.classes.find((c) => c.id === classId)?.name,
      effectiveDate: new Date().toISOString().slice(0, 10),
      notes: 'Enrolled directly via Student Information System.',
      approvedBy: actor.fullName,
      createdAt: nowIso(),
    });
    logAudit(tid, actor, 'STUDENT_ENROLLED', 'user', student.id, `${student.fullName} (${studentNumber})`);
    saveDb();
    res.status(201).json({ student: sanitizeUser(student) });
  });

  router.post('/api/exec/students/:id/movement', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isAcademicAdmin(actor)) {
      res.status(403).json({ error: 'Authorized academic leadership required to record student movements.' });
      return;
    }
    const db = loadDb();
    const student = db.users.find((u) => u.id === req.params.id && u.tenantId === actor.tenantId && u.role === 'student');
    if (!student) {
      res.status(404).json({ error: 'Student record not found.' });
      return;
    }
    const type = cleanText(req.body?.type, 40) as 'Class Transfer' | 'Promotion' | 'Withdrawal' | 'Graduation';
    if (!['Class Transfer', 'Promotion', 'Withdrawal', 'Graduation'].includes(type)) {
      res.status(400).json({ error: 'Select a valid movement type.' });
      return;
    }
    const fromClass = student.assignedClassIds
      .map((cid) => db.classes.find((c) => c.id === cid)?.name)
      .filter(Boolean)
      .join(', ');
    const toClassId = cleanText(req.body?.toClassId, 80);
    const toClass = db.classes.find((c) => c.id === toClassId && c.tenantId === actor.tenantId)?.name;

    if ((type === 'Class Transfer' || type === 'Promotion') && toClassId && toClass) {
      student.assignedClassIds = [toClassId];
    }
    if (type === 'Withdrawal' || type === 'Graduation') {
      student.status = 'suspended';
    }
    const mov = {
      id: uid('smv'),
      tenantId: actor.tenantId,
      studentId: student.id,
      studentName: student.fullName,
      type,
      fromClass: fromClass || undefined,
      toClass: toClass || undefined,
      effectiveDate: cleanText(req.body?.effectiveDate, 20) || new Date().toISOString().slice(0, 10),
      notes: cleanText(req.body?.notes, 400) || undefined,
      approvedBy: actor.fullName,
      createdAt: nowIso(),
    };
    db.studentMovements.unshift(mov);
    logAudit(actor.tenantId, actor, `STUDENT_${type.toUpperCase().replace(/\s+/g, '_')}`, 'user', student.id, `${student.fullName}`);
    saveDb();
    res.status(201).json({ movement: mov, student: sanitizeUser(student) });
  });

  // ---------------------------------------------------------------------------
  // 7. NURSE'S OFFICE (Confidential clinical records restricted strictly to Nurse!)
  // ---------------------------------------------------------------------------
  router.get('/api/exec/nurse/summary', requireAuth, requireActive, requireExec, (req: AuthedRequest, res) => {
    const db = loadDb();
    const tid = req.authUser!.tenantId;
    const inst = db.institutions.find((i) => i.id === tid);
    if (!inst?.enabledModules?.nurse) {
      res.json({ enabled: false, summary: null, canAccessClinicalRecords: isNurseAuthorized(req.authUser!) });
      return;
    }
    const visits = db.clinicVisits.filter((v) => v.tenantId === tid);
    const today = new Date().toISOString().slice(0, 10);
    const weekAgo = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
    res.json({
      enabled: true,
      canAccessClinicalRecords: isNurseAuthorized(req.authUser!),
      summary: {
        visitsToday: visits.filter((v) => v.visitDate === today).length,
        visitsThisWeek: visits.filter((v) => v.visitDate >= weekAgo).length,
        visitsThisMonth: visits.filter((v) => v.visitDate >= monthStart).length,
        pendingFollowUps: visits.filter((v) => v.followUpRequired && !v.followUpCompleted).length,
        referrals: visits.filter((v) => v.referralStatus !== 'None').length,
        guardianNotificationsPending: visits.filter((v) => v.guardianNotificationStatus === 'Pending').length,
        emergencyEscalations: visits.filter((v) => v.emergencyEscalation && !v.followUpCompleted).length,
        lowStockSupplies: db.clinicSupplies.filter((s) => s.tenantId === tid && s.quantity <= s.reorderLevel).length,
      },
      supplies: db.clinicSupplies.filter((s) => s.tenantId === tid),
    });
  });

  router.get('/api/exec/nurse/visits', requireAuth, requireActive, (req: AuthedRequest, res) => {
    if (!isNurseAuthorized(req.authUser!)) {
      res.status(403).json({
        error: 'Confidential clinical records are restricted exclusively to authorized Nurse / Health Officer personnel.',
      });
      return;
    }
    const db = loadDb();
    res.json({
      visits: db.clinicVisits
        .filter((v) => v.tenantId === req.authUser!.tenantId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    });
  });

  router.post('/api/exec/nurse/visits', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isNurseAuthorized(actor)) {
      res.status(403).json({ error: 'Only an authorized Nurse / Health Officer can record clinical visits.' });
      return;
    }
    const db = loadDb();
    const studentId = cleanText(req.body?.studentId, 80);
    const student = db.users.find((u) => u.id === studentId && u.tenantId === actor.tenantId && u.role === 'student');
    if (!student) {
      res.status(404).json({ error: 'Select a valid enrolled learner.' });
      return;
    }
    const symptoms = cleanText(req.body?.symptoms, 500);
    const observations = cleanText(req.body?.observations, 1000);
    if (!symptoms) {
      res.status(400).json({ error: 'Reported symptoms or visit reason is required.' });
      return;
    }
    const visit = {
      id: uid('cln'),
      tenantId: actor.tenantId,
      studentId: student.id,
      studentName: student.fullName,
      visitDate: cleanText(req.body?.visitDate, 20) || new Date().toISOString().slice(0, 10),
      visitTime: cleanText(req.body?.visitTime, 10) || new Date().toTimeString().slice(0, 5),
      symptoms,
      observations,
      injuryOrIncident: cleanText(req.body?.injuryOrIncident, 400) || undefined,
      authorizedCare: cleanText(req.body?.authorizedCare, 500) || undefined,
      referralStatus: ['None', 'Pending Referral', 'Referred to Clinic/Hospital'].includes(req.body?.referralStatus)
        ? req.body.referralStatus
        : 'None',
      guardianContacted: Boolean(req.body?.guardianContacted),
      guardianNotificationStatus: ['Not Needed', 'Pending', 'Contacted', 'Reached'].includes(req.body?.guardianNotificationStatus)
        ? req.body.guardianNotificationStatus
        : 'Not Needed',
      followUpRequired: Boolean(req.body?.followUpRequired),
      followUpDate: cleanText(req.body?.followUpDate, 20) || undefined,
      followUpCompleted: false,
      emergencyEscalation: Boolean(req.body?.emergencyEscalation),
      carePlanNote: cleanText(req.body?.carePlanNote, 500) || undefined,
      recordedBy: actor.fullName,
      createdAt: nowIso(),
    };
    db.clinicVisits.unshift(visit);
    logAudit(actor.tenantId, actor, 'CLINIC_VISIT_RECORDED', 'clinic_visit', visit.id, 'Confidential visit logged (aggregate count updated)');
    saveDb();
    res.status(201).json({ visit });
  });

  router.post('/api/exec/nurse/supplies', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isNurseAuthorized(actor) && !isOperationsAuthorized(actor)) {
      res.status(403).json({ error: 'Authorized clinic or operations staff required.' });
      return;
    }
    const name = cleanText(req.body?.name, 120);
    const quantity = Math.max(0, Math.round(Number(req.body?.quantity)));
    const reorderLevel = Math.max(0, Math.round(Number(req.body?.reorderLevel || 5)));
    if (!name) {
      res.status(400).json({ error: 'Supply name is required.' });
      return;
    }
    const db = loadDb();
    const item = {
      id: uid('csup'),
      tenantId: actor.tenantId,
      name,
      quantity,
      reorderLevel,
      unit: cleanText(req.body?.unit, 40) || 'units',
      updatedAt: nowIso(),
    };
    db.clinicSupplies.unshift(item);
    saveDb();
    res.status(201).json({ supply: item });
  });

  // ---------------------------------------------------------------------------
  // 8. LIBRARY & LIBRARIAN MANAGEMENT (Optional Module)
  // ---------------------------------------------------------------------------
  router.get('/api/exec/library', requireAuth, requireActive, requireExec, (req: AuthedRequest, res) => {
    const db = loadDb();
    const tid = req.authUser!.tenantId;
    const inst = db.institutions.find((i) => i.id === tid);
    const today = new Date().toISOString().slice(0, 10);
    const books = db.libraryBooks.filter((b) => b.tenantId === tid);
    const loans = db.libraryLoans
      .filter((l) => l.tenantId === tid)
      .map((l) => ({
        ...l,
        status: l.status === 'Issued' && l.dueDate < today ? ('Overdue' as const) : l.status,
      }));
    res.json({
      enabled: Boolean(inst?.enabledModules?.library),
      canManage: isLibrarianAuthorized(req.authUser!),
      books,
      loans,
      acquisitions: db.libraryAcquisitions.filter((a) => a.tenantId === tid),
      summary: {
        totalTitles: books.length,
        totalCopies: books.reduce((a, b) => a + b.totalCopies, 0),
        availableCopies: books.reduce((a, b) => a + b.availableCopies, 0),
        issuedCount: loans.filter((l) => l.status === 'Issued' || l.status === 'Overdue').length,
        overdueCount: loans.filter((l) => l.status === 'Overdue').length,
      },
    });
  });

  router.post('/api/exec/library/books', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isLibrarianAuthorized(actor)) {
      res.status(403).json({ error: 'Librarian authorization required.' });
      return;
    }
    const title = cleanText(req.body?.title, 180);
    const author = cleanText(req.body?.author, 140);
    const totalCopies = Math.max(1, Math.round(Number(req.body?.totalCopies || 1)));
    if (!title || !author) {
      res.status(400).json({ error: 'Book title and author are required.' });
      return;
    }
    const db = loadDb();
    const book = {
      id: uid('bk'),
      tenantId: actor.tenantId,
      title,
      author,
      publisher: cleanText(req.body?.publisher, 120) || undefined,
      isbn: cleanText(req.body?.isbn, 40) || undefined,
      barcode: cleanText(req.body?.barcode, 60) || undefined,
      category: cleanText(req.body?.category, 80) || 'General',
      shelfLocation: cleanText(req.body?.shelfLocation, 60) || undefined,
      totalCopies,
      availableCopies: totalCopies,
      createdAt: nowIso(),
    };
    db.libraryBooks.unshift(book);
    saveDb();
    res.status(201).json({ book });
  });

  router.post('/api/exec/library/loans', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isLibrarianAuthorized(actor)) {
      res.status(403).json({ error: 'Librarian authorization required.' });
      return;
    }
    const db = loadDb();
    const book = db.libraryBooks.find((b) => b.id === cleanText(req.body?.bookId, 80) && b.tenantId === actor.tenantId);
    if (!book || book.availableCopies <= 0) {
      res.status(400).json({ error: 'Book not available for lending.' });
      return;
    }
    const borrowerId = cleanText(req.body?.borrowerId, 80);
    const borrower = db.users.find((u) => u.id === borrowerId && u.tenantId === actor.tenantId);
    if (!borrower) {
      res.status(404).json({ error: 'Borrower account not found.' });
      return;
    }
    const dueDate = cleanText(req.body?.dueDate, 20) || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    book.availableCopies -= 1;
    const loan = {
      id: uid('ln'),
      tenantId: actor.tenantId,
      bookId: book.id,
      bookTitle: book.title,
      borrowerId: borrower.id,
      borrowerName: borrower.fullName,
      borrowerRole: (borrower.role === 'student' ? 'student' : 'staff') as 'student' | 'staff',
      issuedAt: nowIso(),
      dueDate,
      renewedCount: 0,
      status: 'Issued' as const,
    };
    db.libraryLoans.unshift(loan);
    saveDb();
    res.status(201).json({ loan });
  });

  router.patch('/api/exec/library/loans/:id', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isLibrarianAuthorized(actor)) {
      res.status(403).json({ error: 'Librarian authorization required.' });
      return;
    }
    const db = loadDb();
    const loan = db.libraryLoans.find((l) => l.id === req.params.id && l.tenantId === actor.tenantId);
    if (!loan) {
      res.status(404).json({ error: 'Loan record not found.' });
      return;
    }
    const action = cleanText(req.body?.action, 20);
    const book = db.libraryBooks.find((b) => b.id === loan.bookId);
    if (action === 'return' && loan.status !== 'Returned') {
      loan.status = 'Returned';
      loan.returnedAt = nowIso();
      if (book && book.availableCopies < book.totalCopies) book.availableCopies += 1;
    } else if (action === 'renew') {
      const nextDue = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
      loan.dueDate = cleanText(req.body?.dueDate, 20) || nextDue;
      loan.renewedCount += 1;
      loan.status = 'Issued';
    } else if (action === 'lost' || action === 'damaged') {
      loan.status = action === 'lost' ? 'Lost' : 'Damaged';
    }
    saveDb();
    res.json({ loan });
  });

  router.post('/api/exec/library/acquisitions', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isLibrarianAuthorized(actor)) {
      res.status(403).json({ error: 'Librarian authorization required.' });
      return;
    }
    const title = cleanText(req.body?.title, 180);
    const author = cleanText(req.body?.author, 140);
    if (!title) {
      res.status(400).json({ error: 'Acquisition title is required.' });
      return;
    }
    const db = loadDb();
    const acq = {
      id: uid('acq'),
      tenantId: actor.tenantId,
      title,
      author: author || 'Unspecified',
      requestedBy: actor.fullName,
      quantity: Math.max(1, Math.round(Number(req.body?.quantity || 1))),
      estimatedCostMinor: Number.isFinite(Number(req.body?.estimatedCostMinor)) ? Math.round(Number(req.body.estimatedCostMinor)) : undefined,
      status: 'Requested' as const,
      createdAt: nowIso(),
    };
    db.libraryAcquisitions.unshift(acq);
    saveDb();
    res.status(201).json({ acquisition: acq });
  });

  // ---------------------------------------------------------------------------
  // 9. HUMAN RESOURCES & STAFF OVERSIGHT (Payroll strictly restricted!)
  // ---------------------------------------------------------------------------
  router.get('/api/exec/hr', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isHrAuthorized(actor)) {
      res.status(403).json({ error: 'Human Resources authorization required.' });
      return;
    }
    const db = loadDb();
    const tid = actor.tenantId;
    const canSeePayroll = isPayrollAuthorized(actor);
    const staff = db.staffRecords
      .filter((s) => s.tenantId === tid)
      .map((s) => ({
        ...s,
        confidentialPayrollMinor: canSeePayroll ? s.confidentialPayrollMinor : undefined,
      }));
    const teachers = db.users.filter((u) => u.tenantId === tid && u.role === 'teacher' && u.status === 'active');
    const teacherWorkload = teachers.map((t) => ({
      teacherId: t.id,
      teacherName: t.fullName,
      allocationsCount: db.allocations.filter((a) => a.tenantId === tid && a.teacherId === t.id).length,
      lessonPlansCount: db.lessonPlans.filter((lp) => lp.tenantId === tid && lp.teacherId === t.id).length,
      pendingReviewsCount: db.lessonPlans.filter((lp) => lp.tenantId === tid && lp.teacherId === t.id && lp.status === 'Submitted').length,
    }));
    res.json({
      enabled: Boolean(db.institutions.find((i) => i.id === tid)?.enabledModules?.hr),
      canSeePayroll,
      staff,
      leaveRequests: db.leaveRequests.filter((l) => l.tenantId === tid),
      teacherWorkload,
      missingAllocationsCount: db.allocations.filter((a) => a.tenantId === tid && !a.teacherId).length,
    });
  });

  router.post('/api/exec/hr/staff', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isHrAuthorized(actor)) {
      res.status(403).json({ error: 'Human Resources authorization required.' });
      return;
    }
    const fullName = cleanText(req.body?.fullName, 120);
    const email = cleanText(req.body?.email, 160).toLowerCase();
    const department = cleanText(req.body?.department, 100);
    const position = cleanText(req.body?.position, 100);
    if (!fullName || !department || !position) {
      res.status(400).json({ error: 'Full name, department, and position are required.' });
      return;
    }
    const db = loadDb();
    const inst = db.institutions.find((i) => i.id === actor.tenantId);
    const now = nowIso();
    const rec = {
      id: uid('stf'),
      tenantId: actor.tenantId,
      fullName,
      email,
      department,
      position,
      employmentStatus: 'Active' as const,
      phone: cleanText(req.body?.phone, 60) || undefined,
      professionalDevelopment: cleanText(req.body?.professionalDevelopment, 400) || undefined,
      confidentialPayrollMinor:
        isPayrollAuthorized(actor) && Number.isFinite(Number(req.body?.confidentialPayrollMinor))
          ? Math.round(Number(req.body.confidentialPayrollMinor))
          : undefined,
      payrollCurrency: inst?.currency || 'UGX',
      createdAt: now,
      updatedAt: now,
    };
    db.staffRecords.unshift(rec);
    saveDb();
    res.status(201).json({ staff: rec });
  });

  router.post('/api/exec/hr/leave', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isHrAuthorized(actor)) {
      res.status(403).json({ error: 'Human Resources authorization required.' });
      return;
    }
    const staffName = cleanText(req.body?.staffName, 120);
    const startDate = cleanText(req.body?.startDate, 20);
    const endDate = cleanText(req.body?.endDate, 20);
    if (!staffName || !startDate || !endDate) {
      res.status(400).json({ error: 'Staff name, start date, and end date are required.' });
      return;
    }
    const db = loadDb();
    const leave = {
      id: uid('lvr'),
      tenantId: actor.tenantId,
      staffName,
      department: cleanText(req.body?.department, 80) || 'General',
      leaveType: (['Annual', 'Sick', 'Compassionate', 'Study', 'Unpaid'].includes(req.body?.leaveType) ? req.body.leaveType : 'Annual') as
        | 'Annual'
        | 'Sick'
        | 'Compassionate'
        | 'Study'
        | 'Unpaid',
      startDate,
      endDate,
      reason: cleanText(req.body?.reason, 500),
      status: 'Pending' as const,
      createdAt: nowIso(),
    };
    db.leaveRequests.unshift(leave);
    saveDb();
    res.status(201).json({ leave });
  });

  router.patch('/api/exec/hr/leave/:id', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isHrAuthorized(actor)) {
      res.status(403).json({ error: 'Human Resources authorization required.' });
      return;
    }
    const db = loadDb();
    const leave = db.leaveRequests.find((l) => l.id === req.params.id && l.tenantId === actor.tenantId);
    if (!leave) {
      res.status(404).json({ error: 'Leave request not found.' });
      return;
    }
    if (req.body?.status === 'Approved' || req.body?.status === 'Declined') {
      leave.status = req.body.status;
      leave.reviewedBy = actor.fullName;
    }
    saveDb();
    res.json({ leave });
  });

  // ---------------------------------------------------------------------------
  // 10. OPTIONAL CAMPUS OPERATIONS (Boarding, Transport, Catering, Maintenance, Procurement, Inventory)
  // ---------------------------------------------------------------------------
  const OPS_MODULES = new Set(['boarding', 'transport', 'catering', 'maintenance', 'procurement', 'inventory']);

  router.get('/api/exec/operations/:module', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isOperationsAuthorized(actor)) {
      res.status(403).json({ error: 'Operations authorization required.' });
      return;
    }
    const mod = cleanText(req.params.module, 30);
    if (!OPS_MODULES.has(mod)) {
      res.status(400).json({ error: 'Invalid operations module.' });
      return;
    }
    const db = loadDb();
    const inst = db.institutions.find((i) => i.id === actor.tenantId);
    res.json({
      module: mod,
      enabled: Boolean(inst?.enabledModules?.[mod as ModuleKey]),
      records: db.operationsRecords
        .filter((r) => r.tenantId === actor.tenantId && r.module === mod)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    });
  });

  router.post('/api/exec/operations/:module', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isOperationsAuthorized(actor)) {
      res.status(403).json({ error: 'Operations authorization required.' });
      return;
    }
    const mod = cleanText(req.params.module, 30) as OperationsRecord['module'];
    if (!OPS_MODULES.has(mod)) {
      res.status(400).json({ error: 'Invalid operations module.' });
      return;
    }
    const title = cleanText(req.body?.title, 160);
    if (!title) {
      res.status(400).json({ error: 'Title is required.' });
      return;
    }
    const db = loadDb();
    const now = nowIso();
    const record: OperationsRecord = {
      id: uid('ops'),
      tenantId: actor.tenantId,
      module: mod,
      title,
      category: cleanText(req.body?.category, 80) || 'General',
      assignee: cleanText(req.body?.assignee, 100) || undefined,
      locationOrRoute: cleanText(req.body?.locationOrRoute, 140) || undefined,
      quantity: Number.isFinite(Number(req.body?.quantity)) ? Number(req.body.quantity) : undefined,
      estimatedCostMinor: Number.isFinite(Number(req.body?.estimatedCostMinor)) ? Math.round(Number(req.body.estimatedCostMinor)) : undefined,
      dueDate: cleanText(req.body?.dueDate, 20) || undefined,
      status: ['Active', 'Pending', 'In Progress', 'Completed', 'Overdue', 'Low Stock'].includes(req.body?.status)
        ? req.body.status
        : 'Pending',
      notes: cleanText(req.body?.notes, 600) || undefined,
      createdAt: now,
      updatedAt: now,
    };
    db.operationsRecords.unshift(record);
    saveDb();
    res.status(201).json({ record });
  });

  router.patch('/api/exec/operations/:module/:id', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isOperationsAuthorized(actor)) {
      res.status(403).json({ error: 'Operations authorization required.' });
      return;
    }
    const db = loadDb();
    const record = db.operationsRecords.find((r) => r.id === req.params.id && r.tenantId === actor.tenantId);
    if (!record) {
      res.status(404).json({ error: 'Record not found.' });
      return;
    }
    if (['Active', 'Pending', 'In Progress', 'Completed', 'Overdue', 'Low Stock'].includes(req.body?.status)) {
      record.status = req.body.status;
    }
    record.updatedAt = nowIso();
    saveDb();
    res.json({ record });
  });

  // ---------------------------------------------------------------------------
  // 11. EXECUTIVE ALERTS & DECISION CENTRE (Live computed from actual data)
  // ---------------------------------------------------------------------------
  router.get('/api/exec/alerts', requireAuth, requireActive, requireExec, (req: AuthedRequest, res) => {
    const db = loadDb();
    const tid = req.authUser!.tenantId;
    const alerts: {
      id: string;
      category: string;
      severity: 'Low' | 'Medium' | 'High';
      title: string;
      details: string;
      department: string;
      nextAction: string;
      targetTab: string;
    }[] = [];

    const pendingApps = db.users.filter((u) => u.tenantId === tid && u.role === 'student' && u.status === 'pending').length;
    if (pendingApps > 0) {
      alerts.push({
        id: 'al_pending_apps',
        category: 'Admissions',
        severity: 'Medium',
        title: `${pendingApps} pending student application${pendingApps === 1 ? '' : 's'}`,
        details: 'Submitted applications await Registrar identity verification and class placement.',
        department: 'Registrar',
        nextAction: 'Review applications',
        targetTab: 'students',
      });
    }

    for (const cls of db.classes.filter((c) => c.tenantId === tid && !c.archived && c.capacity && c.capacity > 0)) {
      const count = db.users.filter((u) => u.tenantId === tid && u.role === 'student' && u.status === 'active' && u.assignedClassIds.includes(cls.id)).length;
      if (count / cls.capacity! >= 0.9) {
        alerts.push({
          id: `al_cap_${cls.id}`,
          category: 'Capacity',
          severity: 'Medium',
          title: `${cls.name} approaching capacity (${count}/${cls.capacity})`,
          details: 'Enrolment is at or above 90% of configured class capacity.',
          department: 'Academic Administration',
          nextAction: 'Inspect class',
          targetTab: 'academics',
        });
      }
    }

    const unpubResults = db.results.filter((r) => r.tenantId === tid && !r.published).length;
    if (unpubResults > 0) {
      alerts.push({
        id: 'al_unpub_res',
        category: 'Academics',
        severity: 'Low',
        title: `${unpubResults} assessment result${unpubResults === 1 ? '' : 's'} pending approval/publication`,
        details: 'Unpublished results do not appear to students or guardians.',
        department: 'Academic Office',
        nextAction: 'Review academics',
        targetTab: 'intelligence',
      });
    }

    const intel = computeAcademicClassifications(db, tid);
    if (intel.counts.intervention > 0) {
      alerts.push({
        id: 'al_interv',
        category: 'Academics',
        severity: 'High',
        title: `${intel.counts.intervention} learner${intel.counts.intervention === 1 ? '' : 's'} require academic intervention`,
        details: 'Average published performance is below the configured intervention threshold.',
        department: 'Academic Support',
        nextAction: 'Open Academic Intelligence',
        targetTab: 'intelligence',
      });
    }

    const unassignedAlloc = db.allocations.filter((a) => a.tenantId === tid && !a.teacherId).length;
    if (unassignedAlloc > 0) {
      alerts.push({
        id: 'al_unassigned_tch',
        category: 'Staffing',
        severity: 'Medium',
        title: `${unassignedAlloc} subject allocation${unassignedAlloc === 1 ? '' : 's'} missing a teacher`,
        details: 'Assign qualified teachers so timetables and grading remain complete.',
        department: 'Academic & HR',
        nextAction: 'Manage allocations',
        targetTab: 'academics',
      });
    }

    const pendingPays = db.payments.filter((p) => p.tenantId === tid && p.status === 'pending').length;
    if (pendingPays > 0) {
      alerts.push({
        id: 'al_pend_pay',
        category: 'Finance',
        severity: 'Medium',
        title: `${pendingPays} payment reference${pendingPays === 1 ? '' : 's'} awaiting verification`,
        details: 'Pending submissions do not reduce student fee balances until reconciled.',
        department: 'Finance Office',
        nextAction: 'Open Finance Oversight',
        targetTab: 'finance',
      });
    }

    const openDq = db.dataQualityFlags.filter((f) => f.tenantId === tid && f.status !== 'Resolved' && f.status !== 'False Positive').length;
    if (openDq > 0) {
      alerts.push({
        id: 'al_dq',
        category: 'Data Quality',
        severity: 'Medium',
        title: `${openDq} open data quality discrepancy flag${openDq === 1 ? '' : 's'}`,
        details: 'Review flagged records in the Data Quality Centre.',
        department: 'Registrar & Governance',
        nextAction: 'Open Data Quality',
        targetTab: 'data-quality',
      });
    }

    const overdueMaint = db.operationsRecords.filter((r) => r.tenantId === tid && r.module === 'maintenance' && r.status === 'Overdue').length;
    if (overdueMaint > 0) {
      alerts.push({
        id: 'al_maint',
        category: 'Maintenance',
        severity: 'High',
        title: `${overdueMaint} overdue maintenance work order${overdueMaint === 1 ? '' : 's'}`,
        details: 'Requires facilities attention.',
        department: 'Operations',
        nextAction: 'Open Operations',
        targetTab: 'operations',
      });
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const overdueUtils = db.utilityBills.filter(
      (b) => b.tenantId === tid && b.status !== 'Paid' && b.status !== 'Rejected' && b.dueDate < todayStr,
    ).length;
    if (overdueUtils > 0) {
      alerts.push({
        id: 'al_util_overdue',
        category: 'Utilities',
        severity: 'High',
        title: `${overdueUtils} overdue utility bill${overdueUtils === 1 ? '' : 's'}`,
        details: 'Past-due water, electricity, gas, internet, or recurring facility bills require attention.',
        department: 'Operations & Finance',
        nextAction: 'Open Utilities',
        targetTab: 'utilities',
      });
    }

    const in60DaysStr = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
    const dueRenewals = db.staffAppointments.filter(
      (a) =>
        a.tenantId === tid &&
        a.stage !== 'Offboarded' &&
        a.stage !== 'Declined' &&
        a.contractRenewalDate &&
        a.contractRenewalDate <= in60DaysStr,
    ).length;
    if (dueRenewals > 0) {
      alerts.push({
        id: 'al_renewals',
        category: 'Staffing',
        severity: 'Medium',
        title: `${dueRenewals} staff contract renewal${dueRenewals === 1 ? '' : 's'} due within 60 days`,
        details: 'Review contracts and executive renewal approvals.',
        department: 'HR & Executive',
        nextAction: 'Open Appointments',
        targetTab: 'appointments',
      });
    }

    if (isSafeguardingOfficer(req.authUser!)) {
      const openSfg = db.safeguarding.filter((s) => s.tenantId === tid && s.status !== 'Resolved').length;
      if (openSfg > 0) {
        alerts.push({
          id: 'al_sfg',
          category: 'Welfare',
          severity: 'High',
          title: `${openSfg} open confidential safeguarding item${openSfg === 1 ? '' : 's'}`,
          details: 'Visible exclusively to Head Teacher / Deputy Head Teacher.',
          department: 'Safeguarding',
          nextAction: 'Open Welfare',
          targetTab: 'welfare',
        });
      }
    }

    res.json({ alerts, generatedAt: nowIso() });
  });

  // ---------------------------------------------------------------------------
  // 12. AUTOMATED EXECUTIVE REPORT GENERATOR (17 Real Report Types)
  // ---------------------------------------------------------------------------
  router.get('/api/exec/reports/:type', requireAuth, requireActive, requireExec, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const db = loadDb();
    const tid = actor.tenantId;
    const inst = db.institutions.find((i) => i.id === tid);
    const type = cleanText(req.params.type, 50);
    const period = cleanText(req.query.period, 20) || 'all';
    const range = getPeriodRange(period, cleanText(req.query.startDate, 30), cleanText(req.query.endDate, 30));

    let title = 'Institutional Report';
    let dataSource = 'Verified institutional database records';
    let headers: string[] = [];
    let rows: (string | number)[][] = [];
    let note: string | undefined;

    if (type === 'enrolment' || type === 'admissions') {
      title = type === 'admissions' ? 'Admissions Report' : 'Student Enrolment Report';
      headers = ['Student Name', 'Admission No.', 'Status', 'Classes', 'Guardian Contact', 'Created'];
      rows = db.users
        .filter((u) => u.tenantId === tid && u.role === 'student' && (type === 'admissions' ? inRange(u.createdAt, range.startMs, range.endMs) : true))
        .map((u) => [
          u.fullName,
          u.studentNumber || '—',
          u.status,
          u.assignedClassIds.map((id) => db.classes.find((c) => c.id === id)?.name || '').filter(Boolean).join(', ') || 'Unassigned',
          u.guardianPhone || u.guardianEmail || '—',
          u.createdAt.slice(0, 10),
        ]);
    } else if (type === 'attendance') {
      title = 'Attendance Report';
      headers = ['Date', 'Student', 'Class', 'Status', 'Note'];
      rows = db.attendance
        .filter((a) => a.tenantId === tid && inRange(a.date, range.startMs, range.endMs))
        .map((a) => [
          a.date,
          db.users.find((u) => u.id === a.studentId)?.fullName || a.studentId,
          db.classes.find((c) => c.id === a.classId)?.name || a.classId,
          a.status,
          a.note || '',
        ]);
    } else if (type === 'academic' || type === 'pass-rate') {
      title = type === 'pass-rate' ? 'Pass-Rate & Achievement Classification Report' : 'Academic Performance Report';
      const intel = computeAcademicClassifications(db, tid);
      headers = ['Student', 'Admission No.', 'Classes', 'Published Results', 'Average (%)', 'Classification', 'Evidence Reason'];
      rows = intel.items.map((i) => [
        i.studentName,
        i.studentNumber,
        i.classNames.join(', ') || 'Unassigned',
        i.publishedCount,
        i.averagePct ?? 'N/A',
        i.category,
        i.reason,
      ]);
    } else if (type === 'teacher-activity') {
      title = 'Teacher Activity & Lesson Coverage Report';
      headers = ['Teacher', 'Email', 'Allocations', 'Lesson Plans Total', 'Published Plans'];
      rows = db.users
        .filter((u) => u.tenantId === tid && u.role === 'teacher')
        .map((t) => [
          t.fullName,
          t.email,
          db.allocations.filter((a) => a.tenantId === tid && a.teacherId === t.id).length,
          db.lessonPlans.filter((lp) => lp.tenantId === tid && lp.teacherId === t.id).length,
          db.lessonPlans.filter((lp) => lp.tenantId === tid && lp.teacherId === t.id && lp.status === 'Published').length,
        ]);
    } else if (type === 'finance' || type === 'fee-collection') {
      title = type === 'fee-collection' ? 'School Fee Collection Report' : 'Finance & Expenditure Report';
      if (type === 'fee-collection') {
        headers = ['Invoice No.', 'Student', 'Description', 'Net Due', 'Verified Paid', 'Pending', 'Balance', 'Status'];
        rows = db.invoices
          .filter((i) => i.tenantId === tid)
          .map((i) => {
            const b = computeInvoiceBalance(i, db.payments);
            return [
              b.invoiceNumber,
              db.users.find((u) => u.id === b.studentId)?.fullName || b.studentId,
              b.description,
              (b.netDueMinor / 100).toFixed(2),
              (b.verifiedPaidMinor / 100).toFixed(2),
              (b.pendingMinor / 100).toFixed(2),
              (b.outstandingMinor / 100).toFixed(2),
              b.status,
            ];
          });
      } else {
        const canSalary = isPayrollAuthorized(actor);
        headers = ['Date', 'Category', 'Vendor', 'Description', 'Amount', 'Status'];
        rows = db.expenses
          .filter((e) => e.tenantId === tid && (!e.isConfidentialSalary || canSalary) && inRange(e.date, range.startMs, range.endMs))
          .map((e) => [e.date, e.category, e.vendor, e.description, (e.amountMinor / 100).toFixed(2), e.status]);
        if (!canSalary) note = 'Confidential salary rows are excluded from this report scope.';
      }
    } else if (type === 'health') {
      title = 'Approved Student Health Summary (Aggregate Only)';
      headers = ['Metric', 'Count'];
      if (!inst?.enabledModules?.nurse) {
        rows = [['Module Status', 'Nurse’s Office module is currently disabled']];
      } else {
        const visits = db.clinicVisits.filter((v) => v.tenantId === tid && inRange(v.visitDate, range.startMs, range.endMs));
        rows = [
          ['Clinic visits in period', visits.length],
          ['Pending follow-ups', visits.filter((v) => v.followUpRequired && !v.followUpCompleted).length],
          ['Referrals', visits.filter((v) => v.referralStatus !== 'None').length],
          ['Guardian notifications pending', visits.filter((v) => v.guardianNotificationStatus === 'Pending').length],
          ['Low-stock supplies', db.clinicSupplies.filter((s) => s.tenantId === tid && s.quantity <= s.reorderLevel).length],
        ];
        note = 'Confidential clinical records are excluded from executive reports.';
      }
    } else if (type === 'library') {
      title = 'Library Utilization Report';
      headers = ['Title', 'Author', 'Category', 'Total Copies', 'Available'];
      rows = db.libraryBooks
        .filter((b) => b.tenantId === tid)
        .map((b) => [b.title, b.author, b.category, b.totalCopies, b.availableCopies]);
    } else if (type === 'operations') {
      title = 'Campus Operations Report';
      headers = ['Module', 'Title', 'Category', 'Location/Route', 'Status', 'Due Date'];
      rows = db.operationsRecords
        .filter((r) => r.tenantId === tid)
        .map((r) => [r.module, r.title, r.category, r.locationOrRoute || '—', r.status, r.dueDate || '—']);
    } else if (type === 'data-quality') {
      title = 'Data Quality & Governance Report';
      headers = ['Type', 'Category', 'Severity', 'Status', 'Description', 'Affected'];
      rows = db.dataQualityFlags
        .filter((f) => f.tenantId === tid)
        .map((f) => [f.issueType, f.category, f.severity, f.status, f.description, f.affectedEntity]);
    } else {
      // daily, weekly, monthly, term, annual executive briefing
      title = `${type.charAt(0).toUpperCase() + type.slice(1)} Executive Briefing`;
      const intel = computeAcademicClassifications(db, tid);
      const invoices = db.invoices.filter((i) => i.tenantId === tid).map((i) => computeInvoiceBalance(i, db.payments));
      const verifiedRecv = db.payments.filter((p) => p.tenantId === tid && p.status === 'verified').reduce((a, p) => a + p.amountMinor, 0);
      const paidExp = db.expenses.filter((e) => e.tenantId === tid && e.status === 'paid').reduce((a, e) => a + e.amountMinor, 0);
      headers = ['Indicator', 'Value'];
      rows = [
        ['Total students', db.users.filter((u) => u.tenantId === tid && u.role === 'student').length],
        ['Active students', db.users.filter((u) => u.tenantId === tid && u.role === 'student' && u.status === 'active').length],
        ['Pending applications', db.users.filter((u) => u.tenantId === tid && u.role === 'student' && u.status === 'pending').length],
        ['Active teachers', db.users.filter((u) => u.tenantId === tid && u.role === 'teacher' && u.status === 'active').length],
        ['Meeting approved pass criteria', intel.counts.meetsPass],
        ['Requiring academic intervention', intel.counts.intervention],
        ['Verified receipts (total)', `${inst?.currency || 'UGX'} ${(verifiedRecv / 100).toFixed(2)}`],
        ['Paid expenditure (total)', `${inst?.currency || 'UGX'} ${(paidExp / 100).toFixed(2)}`],
        ['Outstanding fees', `${inst?.currency || 'UGX'} ${(invoices.reduce((a, i) => a + i.outstandingMinor, 0) / 100).toFixed(2)}`],
        ['Open data quality flags', db.dataQualityFlags.filter((f) => f.tenantId === tid && f.status !== 'Resolved').length],
      ];
    }

    res.json({
      report: {
        type,
        title,
        institutionName: inst?.name || 'Institution',
        institutionCode: inst?.code || '',
        periodLabel: range.label,
        dataSource,
        authorizedScope: actor.adminPosition || actor.role,
        generatedAt: nowIso(),
        scheduledDeliveryNote: 'Automated email scheduling is pending SMTP delivery configuration.',
        note,
        headers,
        rows,
      },
    });
  });

  return router;
}
