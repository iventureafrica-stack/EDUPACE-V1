import crypto from 'crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { ACE_SUBJECT_TEMPLATE } from './aceTemplate.ts';
import { runGuidedTutor, type TutorTurn } from './geminiTutor.ts';
import {
  cleanText,
  computeInvoiceBalance,
  hashPassword,
  isExecutiveAdmin,
  isValidEmail,
  loadDb,
  logAudit,
  nowIso,
  sanitizeFile,
  sanitizeUser,
  saveDb,
  uid,
  type StoredUser,
} from './store.ts';
import type {
  CourseMaterialStatus,
  CourseMaterialType,
  GuardianBioEntry,
  InboxCategory,
  NotebookItemKind,
  PaceGoalStatus,
  StudentBioData,
} from '../src/types.ts';

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

const MATERIAL_TRANSITIONS: Record<CourseMaterialStatus, CourseMaterialStatus[]> = {
  Draft: ['Review', 'Archived'],
  Review: ['Approved', 'Draft'],
  Approved: ['Published', 'Draft'],
  Published: ['Archived'],
  Archived: ['Draft'],
};

const VALID_MATERIAL_TYPES = new Set<CourseMaterialType>([
  'pdf',
  'word',
  'presentation',
  'video',
  'audio',
  'image',
  'notes',
  'link',
  'worksheet',
  'practice',
]);

const VALID_NOTEBOOK_KINDS = new Set<NotebookItemKind>([
  'note',
  'bookmark',
  'checklist',
  'study_goal',
  'flashcard',
  'practice',
  'saved_resource',
  'reminder',
  'portfolio',
  'offline_pack',
]);

function sha256(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function createStudentPortalRouter(
  requireAuth: (req: AuthedRequest, res: Response, next: NextFunction) => void,
  requireActive: (req: AuthedRequest, res: Response, next: NextFunction) => void,
  requireExecutive: (req: AuthedRequest, res: Response, next: NextFunction) => void,
): Router {
  const router = Router();

  // ---------------------------------------------------------------------------
  // 1. EMAIL VERIFICATION & PASSWORD RECOVERY (hashed expiring server tokens)
  // ---------------------------------------------------------------------------
  router.post('/api/auth/request-email-verification', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = loadDb();
    const rawToken = crypto.randomBytes(16).toString('hex');
    db.authTokens.push({
      id: uid('tok'),
      userId: user.id,
      tenantId: user.tenantId,
      email: user.email,
      tokenHash: sha256(rawToken),
      purpose: 'verify_email',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      createdAt: nowIso(),
    });
    saveDb();

    const inst = db.institutions.find((i) => i.id === user.tenantId);
    res.json({
      sent: false,
      deliveryMode: 'pending_smtp_configuration',
      message:
        'Verification token created. External email delivery is not configured on this environment.',
      // Expose preview token ONLY inside the isolated IVENTURE tester sandbox
      ...(inst?.code === 'IVENTURE' ? { sandboxVerificationCode: rawToken } : {}),
    });
  });

  router.post('/api/auth/verify-email', (req, res) => {
    const code = cleanText(req.body?.code, 128);
    if (!code) {
      res.status(400).json({ error: 'Verification code is required.' });
      return;
    }
    const db = loadDb();
    const hash = sha256(code);
    const record = db.authTokens.find(
      (t) =>
        t.purpose === 'verify_email' &&
        t.tokenHash === hash &&
        !t.usedAt &&
        new Date(t.expiresAt).getTime() > Date.now(),
    );
    if (!record) {
      res.status(400).json({ error: 'Verification code is invalid or expired.' });
      return;
    }
    const user = db.users.find((u) => u.id === record.userId && u.tenantId === record.tenantId);
    if (!user) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    record.usedAt = nowIso();
    user.emailVerified = true;
    logAudit(user.tenantId, user, 'EMAIL_VERIFIED', 'user', user.id, `Email verified: ${user.email}`);
    saveDb();
    res.json({ ok: true, user: sanitizeUser(user) });
  });

  router.post('/api/auth/request-password-reset', (req, res) => {
    const email = cleanText(req.body?.email, 160).toLowerCase();
    const institutionCode = cleanText(req.body?.institutionCode, 40).toUpperCase();
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    const db = loadDb();
    const inst = institutionCode
      ? db.institutions.find((i) => i.code.toUpperCase() === institutionCode)
      : undefined;
    const user = db.users.find((u) => u.email === email && (!inst || u.tenantId === inst.id));

    let sandboxResetCode: string | undefined;
    if (user) {
      const rawToken = crypto.randomBytes(16).toString('hex');
      db.authTokens.push({
        id: uid('tok'),
        userId: user.id,
        tenantId: user.tenantId,
        email: user.email,
        tokenHash: sha256(rawToken),
        purpose: 'reset_password',
        expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        createdAt: nowIso(),
      });
      saveDb();
      const matchedInst = db.institutions.find((i) => i.id === user.tenantId);
      if (matchedInst?.code === 'IVENTURE') {
        sandboxResetCode = rawToken;
      }
    }

    res.json({
      sent: false,
      deliveryMode: 'pending_smtp_configuration',
      message:
        'If an account matches that email, a password reset token has been generated. External SMTP delivery is not yet configured in this environment.',
      ...(sandboxResetCode ? { sandboxResetCode } : {}),
    });
  });

  router.post('/api/auth/reset-password', (req, res) => {
    const code = cleanText(req.body?.code, 128);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!code || newPassword.length < 8) {
      res.status(400).json({ error: 'Valid reset code and a password of at least 8 characters are required.' });
      return;
    }
    const db = loadDb();
    const hash = sha256(code);
    const record = db.authTokens.find(
      (t) =>
        t.purpose === 'reset_password' &&
        t.tokenHash === hash &&
        !t.usedAt &&
        new Date(t.expiresAt).getTime() > Date.now(),
    );
    if (!record) {
      res.status(400).json({ error: 'Reset code is invalid or expired.' });
      return;
    }
    const user = db.users.find((u) => u.id === record.userId && u.tenantId === record.tenantId);
    if (!user) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    const { hash: passwordHash, salt } = hashPassword(newPassword);
    user.passwordHash = passwordHash;
    user.passwordSalt = salt;
    record.usedAt = nowIso();
    logAudit(user.tenantId, user, 'PASSWORD_RESET_COMPLETED', 'user', user.id, 'Password updated via reset token');
    saveDb();
    res.json({ ok: true, message: 'Password updated. You may now sign in.' });
  });

  // ---------------------------------------------------------------------------
  // 2. STUDENT BIO-DATA & ADMIN CORRECTION REQUESTS
  // ---------------------------------------------------------------------------
  router.get('/api/student/biodata', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = loadDb();
    const files = db.files
      .filter((f) => f.tenantId === user.tenantId && f.ownerUserId === user.id)
      .map(sanitizeFile);
    res.json({ user: sanitizeUser(user), files });
  });

  router.put('/api/student/biodata', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'student') {
      res.status(403).json({ error: 'Student bio-data updates are restricted to student accounts.' });
      return;
    }
    const body = req.body || {};
    const incomingBio = (body.bioData || {}) as StudentBioData;
    const guardians: GuardianBioEntry[] = Array.isArray(incomingBio.guardians)
      ? incomingBio.guardians.slice(0, 6).map((g) => ({
          id: cleanText(g?.id, 60) || uid('grd'),
          fullName: cleanText(g?.fullName, 120),
          relationship: cleanText(g?.relationship, 60),
          phone: cleanText(g?.phone, 60) || undefined,
          email: cleanText(g?.email, 160).toLowerCase() || undefined,
          residentialAddress: cleanText(g?.residentialAddress, 240) || undefined,
          occupation: cleanText(g?.occupation, 100) || undefined,
          emergencyContact: cleanText(g?.emergencyContact, 120) || undefined,
          isPrimary: Boolean(g?.isPrimary),
          authorizedPickup: Boolean(g?.authorizedPickup),
        })).filter((g) => g.fullName.length > 0)
      : user.bioData?.guardians || [];

    user.bioData = {
      ...user.bioData,
      firstName: cleanText(incomingBio.firstName, 80) || user.bioData?.firstName,
      middleName: cleanText(incomingBio.middleName, 80) || undefined,
      surname: cleanText(incomingBio.surname, 80) || user.bioData?.surname,
      preferredName: cleanText(incomingBio.preferredName, 80) || undefined,
      gender: cleanText(incomingBio.gender, 40) || undefined,
      nationality: cleanText(incomingBio.nationality, 80) || undefined,
      residentialAddress: cleanText(incomingBio.residentialAddress, 240) || undefined,
      emailType: incomingBio.emailType || user.bioData?.emailType || 'personal',
      previousCurriculum: cleanText(incomingBio.previousCurriculum, 120) || undefined,
      requestedAcademicYear: cleanText(incomingBio.requestedAcademicYear, 60) || undefined,
      guardians,
      draftSavedAt: nowIso(),
    };
    if (body.phone !== undefined) user.phone = cleanText(body.phone, 60);
    if (body.dateOfBirth !== undefined) user.dateOfBirth = cleanText(body.dateOfBirth, 40);
    if (body.previousSchool !== undefined) user.previousSchool = cleanText(body.previousSchool, 160);
    if (body.nationalIdRef !== undefined) user.nationalIdRef = cleanText(body.nationalIdRef, 80);

    const primary = guardians.find((g) => g.isPrimary) || guardians[0];
    if (primary) {
      user.guardianName = primary.fullName;
      user.guardianPhone = primary.phone;
      user.guardianEmail = primary.email;
    }

    const db = loadDb();
    logAudit(user.tenantId, user, 'STUDENT_BIODATA_UPDATED', 'user', user.id, 'Updated progressive student bio-data');
    saveDb();
    res.json({ user: sanitizeUser(user), totalDocs: db.files.filter((f) => f.ownerUserId === user.id).length });
  });

  router.post('/api/users/:id/request-correction', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const db = loadDb();
    const target = db.users.find((u) => u.id === req.params.id && u.tenantId === actor.tenantId);
    if (!target) {
      res.status(404).json({ error: 'Applicant not found.' });
      return;
    }
    const note = cleanText(req.body?.note, 600);
    if (!note) {
      res.status(400).json({ error: 'Please explain which details need correction.' });
      return;
    }
    target.bioData = {
      ...target.bioData,
      correctionRequestedNote: note,
      correctionRequestedAt: nowIso(),
    };
    logAudit(actor.tenantId, actor, 'APPLICATION_CORRECTION_REQUESTED', 'user', target.id, note);
    saveDb();
    res.json({ user: sanitizeUser(target) });
  });

  // ---------------------------------------------------------------------------
  // 3. OPTIONAL EDITABLE A.C.E.-ALIGNED SUBJECT CATALOGUE (Opt-in only)
  // ---------------------------------------------------------------------------
  router.get('/api/subjects/ace-template', requireAuth, requireActive, (_req, res) => {
    res.json({ subjects: ACE_SUBJECT_TEMPLATE });
  });

  router.post('/api/subjects/import-ace', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const db = loadDb();
    const selectedCodes: string[] | null = Array.isArray(req.body?.codes)
      ? req.body.codes.map((c: unknown) => cleanText(c, 40).toUpperCase())
      : null;

    let added = 0;
    for (const tpl of ACE_SUBJECT_TEMPLATE) {
      if (selectedCodes && !selectedCodes.includes(tpl.code)) continue;
      if (db.subjects.some((s) => s.tenantId === actor.tenantId && s.code.toUpperCase() === tpl.code)) continue;
      const subjectId = uid('sbj');
      db.subjects.push({
        id: subjectId,
        tenantId: actor.tenantId,
        name: tpl.name,
        code: tpl.code,
        category: tpl.category,
        academicLevel: tpl.academicLevel,
        credits: tpl.credits,
        progressionRules: tpl.progressionRules,
        paceCategories: tpl.paceCategories,
        isElective: tpl.isElective,
        isEarlyLearning: tpl.isEarlyLearning,
        isAceAligned: true,
        description: tpl.description,
        units: tpl.units.map((u, idx) => ({
          id: `${subjectId}_u${idx + 1}`,
          title: u.title,
          paceRef: u.paceRef,
          level: u.level,
          summary: u.summary,
        })),
        archived: false,
        createdAt: nowIso(),
      });
      added++;
    }
    logAudit(
      actor.tenantId,
      actor,
      'ACE_CATALOGUE_IMPORTED',
      'subject',
      actor.tenantId,
      `Imported ${added} editable A.C.E.-aligned subjects`,
    );
    saveDb();
    res.status(201).json({ added, total: db.subjects.filter((s) => s.tenantId === actor.tenantId).length });
  });

  // ---------------------------------------------------------------------------
  // 4. STUDENT COMPREHENSIVE DASHBOARD & SUBJECT WORKSPACE
  // ---------------------------------------------------------------------------
  router.get('/api/student/dashboard', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'student') {
      res.status(403).json({ error: 'Student portal access only.' });
      return;
    }
    const db = loadDb();
    const tid = user.tenantId;
    const myClassIds = new Set(user.assignedClassIds);

    const allocations = db.allocations
      .filter((a) => a.tenantId === tid && myClassIds.has(a.classId))
      .map((a) => {
        const subject = db.subjects.find((s) => s.id === a.subjectId);
        const teacher = db.users.find((u) => u.id === a.teacherId);
        const goalsCount = db.paceGoals.filter(
          (g) => g.tenantId === tid && g.studentId === user.id && g.subjectId === a.subjectId,
        ).length;
        const publishedMaterialsCount = db.courseMaterials.filter(
          (m) =>
            m.tenantId === tid &&
            m.subjectId === a.subjectId &&
            m.status === 'Published' &&
            (m.audience === 'all' || m.audience === 'students') &&
            (!m.classId || myClassIds.has(m.classId)),
        ).length;
        return {
          ...a,
          subjectName: subject?.name || 'Subject',
          subjectCode: subject?.code || '',
          category: subject?.category || 'Core',
          academicLevel: a.studentLevel || subject?.academicLevel || 'Standard',
          isEarlyLearning: Boolean(subject?.isEarlyLearning),
          isElective: Boolean(subject?.isElective),
          className: db.classes.find((c) => c.id === a.classId)?.name || 'Class',
          teacherName: teacher?.fullName || 'Unassigned',
          teacherId: teacher?.id || '',
          goalsCount,
          publishedMaterialsCount,
          unitsCount: subject?.units?.length || 0,
        };
      });

    const todayObjectives = db.lessonPlans
      .filter((lp) => lp.tenantId === tid && myClassIds.has(lp.classId) && lp.status === 'Published')
      .slice(0, 6)
      .map((lp) => ({
        id: lp.id,
        title: lp.title,
        weekLabel: lp.weekLabel,
        termName: lp.termName,
        subjectId: lp.subjectId,
        subjectName: db.subjects.find((s) => s.id === lp.subjectId)?.name || 'Subject',
        objectives: lp.learningObjectives,
        resources: lp.resources,
      }));

    const paceGoals = db.paceGoals
      .filter((g) => g.tenantId === tid && g.studentId === user.id)
      .map((g) => ({
        ...g,
        subjectName: db.subjects.find((s) => s.id === g.subjectId)?.name || 'Subject',
      }));

    const assignments = db.assignments
      .filter((a) => a.tenantId === tid && myClassIds.has(a.classId) && a.published)
      .map((a) => ({
        ...a,
        subjectName: db.subjects.find((s) => s.id === a.subjectId)?.name || 'Subject',
        teacherName: db.users.find((u) => u.id === a.teacherId)?.fullName || 'Teacher',
        mySubmission: db.submissions.find((s) => s.assignmentId === a.id && s.studentId === user.id) || null,
      }));

    const results = db.results
      .filter((r) => r.tenantId === tid && r.studentId === user.id && r.published)
      .map((r) => ({ ...r, subjectName: db.subjects.find((s) => s.id === r.subjectId)?.name || 'Subject' }));

    const attendance = db.attendance
      .filter((a) => a.tenantId === tid && a.studentId === user.id)
      .sort((a, b) => b.date.localeCompare(a.date));

    const attendanceSummary = {
      total: attendance.length,
      present: attendance.filter((a) => a.status === 'Present').length,
      absent: attendance.filter((a) => a.status === 'Absent').length,
      late: attendance.filter((a) => a.status === 'Late').length,
      excused: attendance.filter((a) => a.status === 'Excused').length,
      ratePct:
        attendance.length > 0
          ? Math.round(
              (attendance.filter((a) => a.status === 'Present' || a.status === 'Late').length /
                attendance.length) *
                100,
            )
          : null,
    };

    const invoices = db.invoices
      .filter((i) => i.tenantId === tid && i.studentId === user.id)
      .map((i) => computeInvoiceBalance(i, db.payments));
    const myPayments = db.payments
      .filter((p) => p.tenantId === tid && p.studentId === user.id && p.status === 'verified')
      .map((p) => ({
        id: p.id,
        receiptNumber: p.receiptNumber,
        reference: p.reference,
        amountMinor: p.amountMinor,
        method: p.method,
        verifiedAt: p.verifiedAt,
        invoiceId: p.invoiceId,
      }));

    const feeSummary = {
      netDueMinor: invoices.reduce((a, i) => a + i.netDueMinor, 0),
      totalChargedMinor: invoices.reduce((a, i) => a + i.amountMinor, 0),
      totalDiscountsMinor: invoices.reduce((a, i) => a + i.discountMinor, 0),
      verifiedPaidMinor: invoices.reduce((a, i) => a + i.verifiedPaidMinor, 0),
      pendingMinor: invoices.reduce((a, i) => a + i.pendingMinor, 0),
      outstandingMinor: invoices.reduce((a, i) => a + i.outstandingMinor, 0),
    };

    const timetable = db.timetable
      .filter((t) => t.tenantId === tid && myClassIds.has(t.classId))
      .map((t) => ({
        ...t,
        subjectName: db.subjects.find((s) => s.id === t.subjectId)?.name || 'Subject',
        teacherName: db.users.find((u) => u.id === t.teacherId)?.fullName || '',
      }));

    const notices = db.notices
      .filter(
        (n) =>
          n.tenantId === tid &&
          n.published &&
          (n.audience.includes('all') || n.audience.includes('student')),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const unreadMessagesCount = db.messages.filter(
      (m) => m.tenantId === tid && m.recipientId === user.id && !m.isDraft && !m.readByRecipient,
    ).length;

    const supervisors = Array.from(
      new Map(
        allocations
          .filter((a) => a.teacherId)
          .map((a) => [a.teacherId, { id: a.teacherId, fullName: a.teacherName, subjectName: a.subjectName }]),
      ).values(),
    );

    const progressSummary = {
      verifiedGoals: paceGoals.filter((g) => g.completionStatus === 'verified').length,
      totalGoals: paceGoals.length,
      completedAssignments: assignments.filter((a) => a.mySubmission && a.mySubmission.status !== 'draft').length,
      outstandingAssignments: assignments.filter((a) => !a.mySubmission || a.mySubmission.status === 'draft').length,
      avgScorePct:
        results.length > 0
          ? Math.round(
              (results.reduce((acc, r) => acc + (r.maxScore > 0 ? r.score / r.maxScore : 0), 0) /
                results.length) *
                100,
            )
          : null,
    };

    res.json({
      subjects: allocations,
      todayObjectives,
      paceGoals,
      assignments,
      results,
      attendance,
      attendanceSummary,
      feeSummary,
      invoices,
      receipts: myPayments,
      timetable,
      notices,
      unreadMessagesCount,
      supervisors,
      progressSummary,
      aiTutorEnabled: db.institutions.find((i) => i.id === tid)?.policies.aiTutorEnabled !== false,
    });
  });

  router.get('/api/student/subjects/:subjectId/workspace', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'student') {
      res.status(403).json({ error: 'Student portal access only.' });
      return;
    }
    const db = loadDb();
    const tid = user.tenantId;
    const subjectId = req.params.subjectId;
    const myClassIds = new Set(user.assignedClassIds);

    const subject = db.subjects.find((s) => s.id === subjectId && s.tenantId === tid);
    if (!subject) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }
    const allocation = db.allocations.find(
      (a) => a.tenantId === tid && a.subjectId === subjectId && myClassIds.has(a.classId),
    );
    if (!allocation) {
      res.status(403).json({ error: 'You are not enrolled in this subject.' });
      return;
    }
    const teacher = db.users.find((u) => u.id === allocation.teacherId && u.tenantId === tid);

    // Strictly ONLY published resources authorized for student's class/subject
    const materials = db.courseMaterials
      .filter(
        (m) =>
          m.tenantId === tid &&
          m.subjectId === subjectId &&
          m.status === 'Published' &&
          (m.audience === 'all' || m.audience === 'students') &&
          (!m.classId || myClassIds.has(m.classId)),
      )
      .map((m) => ({
        ...m,
        files: m.fileIds
          .map((fid) => db.files.find((f) => f.id === fid && f.tenantId === tid))
          .filter(Boolean)
          .map((f) => sanitizeFile(f!)),
      }));

    const goals = db.paceGoals.filter(
      (g) => g.tenantId === tid && g.studentId === user.id && g.subjectId === subjectId,
    );

    const assignments = db.assignments
      .filter((a) => a.tenantId === tid && a.subjectId === subjectId && myClassIds.has(a.classId) && a.published)
      .map((a) => ({
        ...a,
        teacherName: db.users.find((u) => u.id === a.teacherId)?.fullName || 'Supervisor',
        mySubmission: db.submissions.find((s) => s.assignmentId === a.id && s.studentId === user.id) || null,
      }));

    const notes = db.notebookItems.filter(
      (n) => n.tenantId === tid && n.studentId === user.id && n.subjectId === subjectId,
    );

    const results = db.results.filter(
      (r) => r.tenantId === tid && r.studentId === user.id && r.subjectId === subjectId && r.published,
    );

    const lessonPlans = db.lessonPlans.filter(
      (lp) => lp.tenantId === tid && lp.subjectId === subjectId && myClassIds.has(lp.classId) && lp.status === 'Published',
    );

    res.json({
      subject,
      allocation: {
        ...allocation,
        className: db.classes.find((c) => c.id === allocation.classId)?.name || 'Class',
      },
      teacher: teacher ? { id: teacher.id, fullName: teacher.fullName, role: teacher.role } : null,
      units: subject.units || [],
      lessonPlans,
      materials,
      goals,
      assignments,
      notes,
      results,
    });
  });

  // ---------------------------------------------------------------------------
  // 5. COURSE MATERIALS LIFECYCLE (Draft -> Review -> Approved -> Published -> Archived)
  // ---------------------------------------------------------------------------
  router.get('/api/materials', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = loadDb();
    const subjectId = cleanText(req.query.subjectId, 80);
    let list = db.courseMaterials.filter((m) => m.tenantId === user.tenantId);
    if (subjectId) list = list.filter((m) => m.subjectId === subjectId);
    if (user.role === 'student') {
      const myClasses = new Set(user.assignedClassIds);
      list = list.filter(
        (m) =>
          m.status === 'Published' &&
          (m.audience === 'all' || m.audience === 'students') &&
          (!m.classId || myClasses.has(m.classId)),
      );
    }
    res.json({
      materials: list.map((m) => ({
        ...m,
        files: m.fileIds
          .map((fid) => db.files.find((f) => f.id === fid && f.tenantId === user.tenantId))
          .filter(Boolean)
          .map((f) => sanitizeFile(f!)),
      })),
    });
  });

  router.post('/api/materials', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher' && !isExecutiveAdmin(user)) {
      res.status(403).json({ error: 'Only authorized teachers or academic administrators can publish subject materials.' });
      return;
    }
    const db = loadDb();
    const subjectId = cleanText(req.body?.subjectId, 80);
    const title = cleanText(req.body?.title, 180);
    const materialType = cleanText(req.body?.materialType, 40) as CourseMaterialType;
    if (!subjectId || !title || !VALID_MATERIAL_TYPES.has(materialType)) {
      res.status(400).json({ error: 'Valid subject, title, and material type are required.' });
      return;
    }
    const externalUrl = cleanText(req.body?.externalUrl, 400);
    if (externalUrl && !isSafeHttpUrl(externalUrl)) {
      res.status(400).json({ error: 'Resource links must use http:// or https://.' });
      return;
    }
    const fileIds = Array.isArray(req.body?.fileIds)
      ? req.body.fileIds.filter((id: string) =>
          db.files.some((f) => f.id === id && f.tenantId === user.tenantId),
        )
      : [];
    const now = nowIso();
    const material = {
      id: uid('mat'),
      tenantId: user.tenantId,
      subjectId,
      classId: cleanText(req.body?.classId, 80) || undefined,
      academicLevel: cleanText(req.body?.academicLevel, 80) || undefined,
      unitOrPaceRef: cleanText(req.body?.unitOrPaceRef, 80) || undefined,
      title,
      materialType,
      learningObjective: cleanText(req.body?.learningObjective, 400),
      description: cleanText(req.body?.description, 1000),
      audience: (cleanText(req.body?.audience, 20) || 'students') as 'students' | 'teachers' | 'all',
      externalUrl: externalUrl || undefined,
      notesContent: cleanText(req.body?.notesContent, 8000) || undefined,
      fileIds,
      status: 'Draft' as CourseMaterialStatus,
      createdBy: user.id,
      createdByName: user.fullName,
      createdAt: now,
      updatedAt: now,
    };
    db.courseMaterials.unshift(material);
    logAudit(user.tenantId, user, 'MATERIAL_CREATED', 'course_material', material.id, `Created Draft material: ${title}`);
    saveDb();
    res.status(201).json({ material });
  });

  router.post('/api/materials/:id/transition', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher' && !isExecutiveAdmin(user)) {
      res.status(403).json({ error: 'Not authorized to change material status.' });
      return;
    }
    const db = loadDb();
    const mat = db.courseMaterials.find((m) => m.id === req.params.id && m.tenantId === user.tenantId);
    if (!mat) {
      res.status(404).json({ error: 'Course material not found.' });
      return;
    }
    const nextStatus = cleanText(req.body?.status, 30) as CourseMaterialStatus;
    if (!MATERIAL_TRANSITIONS[mat.status]?.includes(nextStatus)) {
      res.status(400).json({ error: `Cannot move material from ${mat.status} to ${nextStatus}.` });
      return;
    }
    if ((nextStatus === 'Approved' || nextStatus === 'Published') && !isExecutiveAdmin(user)) {
      res.status(403).json({ error: 'Only authorized academic administrators may approve or publish official materials.' });
      return;
    }
    mat.status = nextStatus;
    mat.updatedAt = nowIso();
    if (nextStatus === 'Published') mat.publishedAt = mat.updatedAt;
    logAudit(user.tenantId, user, 'MATERIAL_TRANSITION', 'course_material', mat.id, `Moved to ${nextStatus}`);
    saveDb();
    res.json({ material: mat });
  });

  // ---------------------------------------------------------------------------
  // 6. DIGITAL PACE GOAL CARDS (No auto-promotion; unscored Scripture reflection)
  // ---------------------------------------------------------------------------
  router.get('/api/pace-goals', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = loadDb();
    let list = db.paceGoals.filter((g) => g.tenantId === user.tenantId);
    if (user.role === 'student') {
      list = list.filter((g) => g.studentId === user.id);
    } else if (user.role === 'guardian') {
      list = list.filter((g) => user.linkedStudentIds.includes(g.studentId));
    }
    const subjectId = cleanText(req.query.subjectId, 80);
    if (subjectId) list = list.filter((g) => g.subjectId === subjectId);
    res.json({
      goals: list.map((g) => ({
        ...g,
        subjectName: db.subjects.find((s) => s.id === g.subjectId)?.name || 'Subject',
      })),
    });
  });

  router.post('/api/pace-goals', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'student' && user.role !== 'teacher' && !isExecutiveAdmin(user)) {
      res.status(403).json({ error: 'Not authorized to create goal cards.' });
      return;
    }
    const db = loadDb();
    const subjectId = cleanText(req.body?.subjectId, 80);
    const paceIdentifier = cleanText(req.body?.paceIdentifier, 120);
    const dailyTarget = cleanText(req.body?.dailyTarget, 240);
    if (!subjectId || !paceIdentifier || !dailyTarget) {
      res.status(400).json({ error: 'Subject, PACE identifier, and daily target are required.' });
      return;
    }
    const studentId = user.role === 'student' ? user.id : cleanText(req.body?.studentId, 80);
    if (!studentId) {
      res.status(400).json({ error: 'Target student is required.' });
      return;
    }
    const now = nowIso();
    const goal = {
      id: uid('pg'),
      tenantId: user.tenantId,
      studentId,
      subjectId,
      paceIdentifier,
      currentPageOrActivity: cleanText(req.body?.currentPageOrActivity, 140) || 'Starting activity',
      dailyTarget,
      startDate: cleanText(req.body?.startDate, 30) || now.slice(0, 10),
      expectedCompletionDate: cleanText(req.body?.expectedCompletionDate, 30) || now.slice(0, 10),
      studentNote: cleanText(req.body?.studentNote, 1000) || undefined,
      workMode: (req.body?.workMode === 'assisted' ? 'assisted' : 'independent') as 'assisted' | 'independent',
      completionStatus: 'in_progress' as PaceGoalStatus,
      scriptureReflection: cleanText(req.body?.scriptureReflection, 1000) || undefined,
      createdAt: now,
      updatedAt: now,
    };
    db.paceGoals.unshift(goal);
    saveDb();
    res.status(201).json({ goal });
  });

  router.patch('/api/pace-goals/:id', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = loadDb();
    const goal = db.paceGoals.find((g) => g.id === req.params.id && g.tenantId === user.tenantId);
    if (!goal) {
      res.status(404).json({ error: 'Goal card not found.' });
      return;
    }
    if (user.role === 'student' && goal.studentId !== user.id) {
      res.status(403).json({ error: 'You may only update your own goal cards.' });
      return;
    }
    if (req.body?.currentPageOrActivity !== undefined) {
      goal.currentPageOrActivity = cleanText(req.body.currentPageOrActivity, 140);
    }
    if (req.body?.studentNote !== undefined) {
      goal.studentNote = cleanText(req.body.studentNote, 1000);
    }
    if (req.body?.workMode === 'assisted' || req.body?.workMode === 'independent') {
      goal.workMode = req.body.workMode;
    }
    if (req.body?.scriptureReflection !== undefined) {
      goal.scriptureReflection = cleanText(req.body.scriptureReflection, 1000);
    }
    // Students may ONLY request supervisor review — never self-verify mastery!
    if (req.body?.requestReview === true && goal.completionStatus !== 'verified') {
      goal.completionStatus = 'awaiting_review';
    }
    goal.updatedAt = nowIso();
    saveDb();
    res.json({ goal });
  });

  router.post('/api/pace-goals/:id/review', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher' && !isExecutiveAdmin(user)) {
      res.status(403).json({ error: 'Only learning supervisors or academic administrators can verify mastery or retakes.' });
      return;
    }
    const db = loadDb();
    const goal = db.paceGoals.find((g) => g.id === req.params.id && g.tenantId === user.tenantId);
    if (!goal) {
      res.status(404).json({ error: 'Goal card not found.' });
      return;
    }
    const status = cleanText(req.body?.status, 30) as PaceGoalStatus;
    if (!['in_progress', 'awaiting_review', 'verified', 'retake_required'].includes(status)) {
      res.status(400).json({ error: 'Invalid supervisor review status.' });
      return;
    }
    goal.completionStatus = status;
    goal.supervisorId = user.id;
    goal.supervisorFeedback = cleanText(req.body?.feedback, 1000) || goal.supervisorFeedback;
    goal.updatedAt = nowIso();
    if (status === 'verified') goal.verifiedAt = goal.updatedAt;
    logAudit(user.tenantId, user, 'PACE_GOAL_REVIEWED', 'pace_goal', goal.id, `Status set to ${status}`);
    saveDb();
    res.json({ goal });
  });

  // ---------------------------------------------------------------------------
  // 7. PRIVATE STUDENT STUDY NOTEBOOK
  // ---------------------------------------------------------------------------
  router.get('/api/notebook', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = loadDb();
    if (user.role === 'student') {
      const items = db.notebookItems.filter((n) => n.tenantId === user.tenantId && n.studentId === user.id);
      res.json({ items });
      return;
    }
    if (user.role === 'teacher' || isExecutiveAdmin(user)) {
      // Teachers see ONLY notebook items explicitly shared with them
      const items = db.notebookItems.filter(
        (n) => n.tenantId === user.tenantId && n.sharedWithTeacherId === user.id,
      );
      res.json({ items });
      return;
    }
    res.status(403).json({ error: 'Private notebooks are restricted.' });
  });

  router.post('/api/notebook', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'student') {
      res.status(403).json({ error: 'Student notebook entries belong solely to students.' });
      return;
    }
    const title = cleanText(req.body?.title, 180);
    const kind = cleanText(req.body?.kind, 30) as NotebookItemKind;
    if (!title || !VALID_NOTEBOOK_KINDS.has(kind)) {
      res.status(400).json({ error: 'Valid title and item type are required.' });
      return;
    }
    const db = loadDb();
    const sharedWithTeacherId = cleanText(req.body?.sharedWithTeacherId, 80) || undefined;
    if (sharedWithTeacherId) {
      const allowed = db.allocations.some(
        (a) =>
          a.tenantId === user.tenantId &&
          user.assignedClassIds.includes(a.classId) &&
          a.teacherId === sharedWithTeacherId,
      );
      if (!allowed) {
        res.status(403).json({ error: 'You may share notes only with your assigned teacher or supervisor.' });
        return;
      }
    }
    const now = nowIso();
    const item = {
      id: uid('nb'),
      tenantId: user.tenantId,
      studentId: user.id,
      subjectId: cleanText(req.body?.subjectId, 80) || undefined,
      kind,
      title,
      content: cleanText(req.body?.content, 5000),
      answerOrBack: cleanText(req.body?.answerOrBack, 2000) || undefined,
      completed: Boolean(req.body?.completed),
      reminderDate: cleanText(req.body?.reminderDate, 40) || undefined,
      offlineReady: Boolean(req.body?.offlineReady),
      fileIds: Array.isArray(req.body?.fileIds)
        ? req.body.fileIds.filter((id: string) =>
            db.files.some((f) => f.id === id && f.tenantId === user.tenantId && f.ownerUserId === user.id),
          )
        : [],
      sharedWithTeacherId,
      createdAt: now,
      updatedAt: now,
    };
    db.notebookItems.unshift(item);
    saveDb();
    res.status(201).json({ item });
  });

  router.patch('/api/notebook/:id', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = loadDb();
    const item = db.notebookItems.find(
      (n) => n.id === req.params.id && n.tenantId === user.tenantId && n.studentId === user.id,
    );
    if (!item) {
      res.status(404).json({ error: 'Notebook item not found.' });
      return;
    }
    if (req.body?.title !== undefined) item.title = cleanText(req.body.title, 180);
    if (req.body?.content !== undefined) item.content = cleanText(req.body.content, 5000);
    if (req.body?.answerOrBack !== undefined) item.answerOrBack = cleanText(req.body.answerOrBack, 2000);
    if (typeof req.body?.completed === 'boolean') item.completed = req.body.completed;
    if (typeof req.body?.offlineReady === 'boolean') item.offlineReady = req.body.offlineReady;
    if (req.body?.sharedWithTeacherId !== undefined) {
      const tidVal = cleanText(req.body.sharedWithTeacherId, 80);
      if (tidVal) {
        const allowed = db.allocations.some(
          (a) =>
            a.tenantId === user.tenantId &&
            user.assignedClassIds.includes(a.classId) &&
            a.teacherId === tidVal,
        );
        if (!allowed) {
          res.status(403).json({ error: 'Cannot share with an unassigned teacher.' });
          return;
        }
        item.sharedWithTeacherId = tidVal;
      } else {
        item.sharedWithTeacherId = undefined;
      }
    }
    item.updatedAt = nowIso();
    saveDb();
    res.json({ item });
  });

  router.delete('/api/notebook/:id', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = loadDb();
    const idx = db.notebookItems.findIndex(
      (n) => n.id === req.params.id && n.tenantId === user.tenantId && n.studentId === user.id,
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Notebook item not found.' });
      return;
    }
    db.notebookItems.splice(idx, 1);
    saveDb();
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // 8. INTERNAL SCHOOL INBOX (strict allowlist; NO student-to-student or external)
  // ---------------------------------------------------------------------------
  router.get('/api/messages/contacts', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = loadDb();
    const tid = user.tenantId;
    if (user.role === 'student') {
      const assignedTeacherIds = new Set(
        db.allocations
          .filter((a) => a.tenantId === tid && user.assignedClassIds.includes(a.classId) && a.teacherId)
          .map((a) => a.teacherId!),
      );
      const allowed = db.users
        .filter(
          (u) =>
            u.tenantId === tid &&
            u.status === 'active' &&
            (assignedTeacherIds.has(u.id) ||
              (u.role === 'admin' &&
                (u.adminPosition === 'Head Teacher' ||
                  u.adminPosition === 'Deputy Head Teacher' ||
                  u.adminPosition === 'Registrar'))),
        )
        .map((u) => ({
          id: u.id,
          fullName: u.fullName,
          role: u.role,
          label: u.adminPosition || 'Assigned Teacher / Supervisor',
        }));
      res.json({ contacts: allowed });
      return;
    }
    const staffAndStudents = db.users
      .filter((u) => u.tenantId === tid && u.status === 'active' && u.id !== user.id)
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        role: u.role,
        label: u.adminPosition || u.role,
      }));
    res.json({ contacts: staffAndStudents });
  });

  router.get('/api/messages', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = loadDb();
    const messages = db.messages
      .filter(
        (m) =>
          m.tenantId === user.tenantId &&
          (m.recipientId === user.id || m.senderId === user.id),
      )
      .filter((m) => !(m.isDraft && m.senderId !== user.id))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((m) => ({
        ...m,
        files: m.fileIds
          .map((fid) => db.files.find((f) => f.id === fid && f.tenantId === user.tenantId))
          .filter(Boolean)
          .map((f) => sanitizeFile(f!)),
      }));
    res.json({ messages });
  });

  router.post('/api/messages', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = loadDb();
    const recipientId = cleanText(req.body?.recipientId, 80);
    const subject = cleanText(req.body?.subject, 180);
    const body = cleanText(req.body?.body, 4000);
    const isDraft = Boolean(req.body?.isDraft);

    if (!subject || !body) {
      res.status(400).json({ error: 'Subject and message body are required.' });
      return;
    }
    const recipient = db.users.find(
      (u) => u.id === recipientId && u.tenantId === user.tenantId && u.status === 'active',
    );
    if (!recipient && !isDraft) {
      res.status(404).json({ error: 'Authorized recipient not found.' });
      return;
    }
    // Enforce student recipient restriction (NO student-to-student or arbitrary staff)
    if (user.role === 'student' && recipient) {
      const assignedTeacherIds = new Set(
        db.allocations
          .filter((a) => a.tenantId === user.tenantId && user.assignedClassIds.includes(a.classId) && a.teacherId)
          .map((a) => a.teacherId!),
      );
      const isAllowedAdmin =
        recipient.role === 'admin' &&
        (recipient.adminPosition === 'Head Teacher' ||
          recipient.adminPosition === 'Deputy Head Teacher' ||
          recipient.adminPosition === 'Registrar');
      if (!assignedTeacherIds.has(recipient.id) && !isAllowedAdmin) {
        res.status(403).json({
          error: 'Students may message only their assigned teachers, supervisors, or authorized support personnel.',
        });
        return;
      }
    }
    if (user.role === 'guardian' && recipient) {
      const verifiedChildren = db.users.filter(
        (u) =>
          u.tenantId === user.tenantId &&
          u.role === 'student' &&
          u.status === 'active' &&
          user.linkedStudentIds.includes(u.id),
      );
      const childClassIds = new Set(verifiedChildren.flatMap((c) => c.assignedClassIds));
      const assignedTeacherIds = new Set(
        db.allocations
          .filter((a) => a.tenantId === user.tenantId && childClassIds.has(a.classId) && a.teacherId)
          .map((a) => a.teacherId!),
      );
      const isAllowedStaff =
        assignedTeacherIds.has(recipient.id) ||
        recipient.role === 'finance' ||
        recipient.role === 'admin';
      if (!isAllowedStaff) {
        res.status(403).json({
          error: 'Guardians may communicate only with their verified children’s assigned teachers, finance officers, or school administration.',
        });
        return;
      }
    }

    const fileIds = Array.isArray(req.body?.fileIds)
      ? req.body.fileIds.filter((id: string) =>
          db.files.some((f) => f.id === id && f.tenantId === user.tenantId && f.ownerUserId === user.id),
        )
      : [];

    const msg = {
      id: uid('msg'),
      tenantId: user.tenantId,
      threadId: cleanText(req.body?.threadId, 80) || uid('thr'),
      senderId: user.id,
      senderName: user.fullName,
      senderRole: user.role,
      recipientId: recipient?.id || '',
      recipientName: recipient?.fullName || 'Draft',
      recipientRole: recipient?.role || 'teacher',
      subject,
      body,
      category: (cleanText(req.body?.category, 30) || 'message') as InboxCategory,
      isDraft,
      readByRecipient: false,
      fileIds,
      createdAt: nowIso(),
    };
    db.messages.unshift(msg);
    saveDb();
    res.status(201).json({ message: msg });
  });

  router.patch('/api/messages/:id', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = loadDb();
    const msg = db.messages.find(
      (m) =>
        m.id === req.params.id &&
        m.tenantId === user.tenantId &&
        (m.recipientId === user.id || m.senderId === user.id),
    );
    if (!msg) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    if (req.body?.markRead && msg.recipientId === user.id) {
      msg.readByRecipient = true;
    }
    if (typeof req.body?.archive === 'boolean') {
      if (msg.recipientId === user.id) msg.archivedByRecipient = req.body.archive;
      if (msg.senderId === user.id) msg.archivedBySender = req.body.archive;
    }
    saveDb();
    res.json({ message: msg });
  });

  // ---------------------------------------------------------------------------
  // 9. ATTENDANCE CORRECTION REQUESTS (students never edit official attendance)
  // ---------------------------------------------------------------------------
  router.get('/api/attendance-corrections', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = loadDb();
    let list = db.attendanceCorrections.filter((c) => c.tenantId === user.tenantId);
    if (user.role === 'student') list = list.filter((c) => c.studentId === user.id);
    res.json({ requests: list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
  });

  router.post('/api/attendance-corrections', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'student') {
      res.status(403).json({ error: 'Only students submit attendance correction requests here.' });
      return;
    }
    const date = cleanText(req.body?.date, 30);
    const reason = cleanText(req.body?.reason, 800);
    const requestedStatus = cleanText(req.body?.requestedStatus, 20) as 'Present' | 'Late' | 'Excused';
    if (!date || !reason || !['Present', 'Late', 'Excused'].includes(requestedStatus)) {
      res.status(400).json({ error: 'Date, requested status, and explanation are required.' });
      return;
    }
    const db = loadDb();
    const request = {
      id: uid('acr'),
      tenantId: user.tenantId,
      studentId: user.id,
      studentName: user.fullName,
      attendanceRecordId: cleanText(req.body?.attendanceRecordId, 80) || undefined,
      date,
      requestedStatus,
      reason,
      status: 'Pending' as const,
      createdAt: nowIso(),
    };
    db.attendanceCorrections.unshift(request);
    logAudit(user.tenantId, user, 'ATTENDANCE_CORRECTION_REQUESTED', 'attendance_correction', request.id, `${date} -> ${requestedStatus}`);
    saveDb();
    res.status(201).json({ request });
  });

  router.patch('/api/attendance-corrections/:id', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher' && !isExecutiveAdmin(user)) {
      res.status(403).json({ error: 'Only authorized staff may approve or reject attendance corrections.' });
      return;
    }
    const db = loadDb();
    const item = db.attendanceCorrections.find((c) => c.id === req.params.id && c.tenantId === user.tenantId);
    if (!item) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const status = cleanText(req.body?.status, 20) as 'Approved' | 'Rejected';
    if (status !== 'Approved' && status !== 'Rejected') {
      res.status(400).json({ error: 'Invalid status decision.' });
      return;
    }
    item.status = status;
    item.reviewerNote = cleanText(req.body?.reviewerNote, 500) || undefined;
    item.reviewedBy = user.id;
    item.reviewedAt = nowIso();
    if (status === 'Approved' && item.attendanceRecordId) {
      const rec = db.attendance.find((a) => a.id === item.attendanceRecordId && a.tenantId === user.tenantId);
      if (rec) rec.status = item.requestedStatus;
    }
    logAudit(user.tenantId, user, 'ATTENDANCE_CORRECTION_REVIEWED', 'attendance_correction', item.id, status);
    saveDb();
    res.json({ request: item });
  });

  // ---------------------------------------------------------------------------
  // 10. CONFIDENTIAL HELP & SAFEGUARDING ROUTE
  // ---------------------------------------------------------------------------
  router.post('/api/safeguarding/student-report', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const category = cleanText(req.body?.category, 30) as 'Safety' | 'Wellbeing' | 'Bullying' | 'Privacy' | 'Other';
    const urgency = req.body?.urgency === 'Urgent' ? 'Urgent' : 'Normal';
    const message = cleanText(req.body?.message, 2500);
    if (!message || !['Safety', 'Wellbeing', 'Bullying', 'Privacy', 'Other'].includes(category)) {
      res.status(400).json({ error: 'Category and message are required.' });
      return;
    }
    const db = loadDb();
    const report = {
      id: uid('sfr'),
      tenantId: user.tenantId,
      studentId: user.id,
      category,
      urgency: urgency as 'Normal' | 'Urgent',
      message,
      status: 'Received' as const,
      createdAt: nowIso(),
    };
    db.safeguardingReports.unshift(report);
    // Log anonymized summary only (never raw confidential details in general audit log)
    db.safeguarding.unshift({
      id: uid('sfg'),
      tenantId: user.tenantId,
      category,
      severity: urgency === 'Urgent' ? 'High' : 'Low',
      status: 'Open',
      summary: 'A confidential student help & safeguarding message was received for designated review.',
      restrictedReference: report.id,
      reportedBy: 'Designated Safeguarding Route',
      createdAt: report.createdAt,
    });
    saveDb();
    res.status(201).json({
      ok: true,
      reference: report.id,
      message: 'Your confidential message has been securely routed to designated safeguarding personnel.',
    });
  });

  router.get('/api/safeguarding/student-reports', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'admin' || (user.adminPosition !== 'Head Teacher' && user.adminPosition !== 'Deputy Head Teacher')) {
      res.status(403).json({ error: 'Confidential safeguarding messages are restricted to designated safeguarding officers.' });
      return;
    }
    const db = loadDb();
    res.json({ reports: db.safeguardingReports.filter((r) => r.tenantId === user.tenantId) });
  });

  // ---------------------------------------------------------------------------
  // 11. GUIDED AI TUTOR (Server-side Gemini Interactions API — gemini-helium)
  // ---------------------------------------------------------------------------
  router.post('/api/student/tutor', requireAuth, requireActive, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'student') {
      res.status(403).json({ error: 'The guided AI tutor is available inside the Student Portal.' });
      return;
    }
    const db = loadDb();
    const inst = db.institutions.find((i) => i.id === user.tenantId);
    if (inst && inst.policies.aiTutorEnabled === false) {
      res.status(403).json({ error: 'Your institution has disabled the AI tutor. Please consult your assigned supervisor.' });
      return;
    }

    const question = cleanText(req.body?.question, 1500);
    const subjectName = cleanText(req.body?.subjectName, 120) || 'General Studies';
    const topic = cleanText(req.body?.topic, 140) || undefined;
    const assessmentMode = Boolean(req.body?.assessmentMode);
    const history: TutorTurn[] = Array.isArray(req.body?.history)
      ? req.body.history
          .filter((h: any) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.text === 'string')
          .slice(-6)
          .map((h: any) => ({ role: h.role, text: cleanText(h.text, 800) }))
      : [];

    if (!question) {
      res.status(400).json({ error: 'Please type a question or concept to explore.' });
      return;
    }

    try {
      const reply = await runGuidedTutor({
        studentName: user.bioData?.preferredName || user.fullName.split(' ')[0] || 'Student',
        subjectName,
        topic,
        question,
        assessmentMode,
        history,
      });
      res.json({ reply, model: 'gemini-helium', assessmentMode });
    } catch (err: any) {
      const rawMsg = err instanceof Error ? err.message : 'Unable to reach AI tutor.';
      if (rawMsg === 'GEMINI_API_KEY_MISSING') {
        res.status(503).json({
          error:
            'The guided AI tutor is not yet configured with an API key in Settings > Secrets. Please ask your assigned teacher or supervisor for assistance.',
        });
        return;
      }
      console.error('Guided tutor Gemini API error:', rawMsg);
      res.status(502).json({
        error: `The guided AI tutor could not respond right now (${rawMsg}). Please try again or consult your assigned supervisor.`,
      });
    }
  });

  return router;
}
