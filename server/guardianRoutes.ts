import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  cleanText,
  computeInvoiceBalance,
  isExecutiveAdmin,
  isFinanceAuthorized,
  loadDb,
  logAudit,
  nowIso,
  sanitizeFile,
  sanitizeUser,
  saveDb,
  uid,
  type DatabaseState,
  type StoredUser,
} from './store.ts';
import type { SupportRequestCategory } from '../src/types.ts';

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

const APPROVED_TIME_SLOTS = [
  '08:30 - 08:50',
  '09:00 - 09:20',
  '09:30 - 09:50',
  '11:00 - 11:20',
  '14:00 - 14:20',
  '14:30 - 14:50',
  '15:00 - 15:20',
  '15:30 - 15:50',
];

const SUPPORT_DEPARTMENT_MAP: Record<SupportRequestCategory, string> = {
  Academic: 'Academic Office & Supervisor Team',
  Attendance: 'Student Registry & Attendance Office',
  Finance: 'Finance & Accounts Department',
  Transport: 'Campus Operations & Transport',
  Boarding: 'Boarding & Pastoral Care',
  'Record Correction': 'Office of the Registrar',
  Welfare: 'Student Welfare & Pastoral Support',
  Safeguarding: 'Designated Safeguarding Officers (Restricted)',
};

function assertVerifiedLinkedChild(
  db: DatabaseState,
  guardian: StoredUser,
  childId: string,
): StoredUser | null {
  if (guardian.role !== 'guardian' || guardian.status !== 'active') return null;
  if (!guardian.linkedStudentIds.includes(childId)) return null;
  const child = db.users.find(
    (u) =>
      u.id === childId &&
      u.tenantId === guardian.tenantId &&
      u.role === 'student' &&
      u.status === 'active',
  );
  return child || null;
}

function getAllowedGuardianRecipients(db: DatabaseState, guardian: StoredUser) {
  const tid = guardian.tenantId;
  const verifiedChildren = db.users.filter(
    (u) =>
      u.tenantId === tid &&
      u.role === 'student' &&
      u.status === 'active' &&
      guardian.linkedStudentIds.includes(u.id),
  );
  const childClassIds = new Set(verifiedChildren.flatMap((c) => c.assignedClassIds));
  const assignedTeacherIds = new Set(
    db.allocations
      .filter((a) => a.tenantId === tid && childClassIds.has(a.classId) && a.teacherId)
      .map((a) => a.teacherId!),
  );
  return db.users
    .filter(
      (u) =>
        u.tenantId === tid &&
        u.status === 'active' &&
        (assignedTeacherIds.has(u.id) ||
          u.role === 'finance' ||
          u.role === 'admin'),
    )
    .map((u) => ({
      id: u.id,
      fullName: u.fullName,
      role: u.role,
      label:
        u.adminPosition ||
        (u.role === 'finance' ? 'Finance Enquiry Officer' : 'Assigned Teacher / Supervisor'),
    }));
}

export function createGuardianPortalRouter(
  requireAuth: (req: AuthedRequest, res: Response, next: NextFunction) => void,
  requireActive: (req: AuthedRequest, res: Response, next: NextFunction) => void,
  requireExecutive: (req: AuthedRequest, res: Response, next: NextFunction) => void,
): Router {
  const router = Router();

  const requireGuardian = (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser || req.authUser.role !== 'guardian') {
      res.status(403).json({ error: 'Guardian portal access only.' });
      return;
    }
    next();
  };

  // ---------------------------------------------------------------------------
  // 1. VERIFIED CHILDREN LIST & LINK REQUESTS
  // ---------------------------------------------------------------------------
  router.get('/api/guardian/children', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    const guardian = req.authUser!;
    const db = loadDb();
    const tid = guardian.tenantId;
    const children = db.users
      .filter(
        (u) =>
          u.tenantId === tid &&
          u.role === 'student' &&
          u.status === 'active' &&
          guardian.linkedStudentIds.includes(u.id),
      )
      .map((child) => {
        const classNames = child.assignedClassIds
          .map((cid) => db.classes.find((c) => c.id === cid)?.name)
          .filter(Boolean) as string[];
        const invoices = db.invoices
          .filter((i) => i.tenantId === tid && i.studentId === child.id)
          .map((i) => computeInvoiceBalance(i, db.payments));
        const att = db.attendance.filter((a) => a.tenantId === tid && a.studentId === child.id);
        const attendanceRatePct =
          att.length > 0
            ? Math.round(
                (att.filter((a) => a.status === 'Present' || a.status === 'Late').length / att.length) *
                  100,
              )
            : null;
        return {
          id: child.id,
          fullName: child.fullName,
          preferredName: child.bioData?.preferredName,
          studentNumber: child.studentNumber,
          classNames,
          attendanceRatePct,
          outstandingMinor: invoices.reduce((acc, i) => acc + i.outstandingMinor, 0),
          pendingMinor: invoices.reduce((acc, i) => acc + i.pendingMinor, 0),
        };
      });

    const linkRequests = db.childLinkRequests
      .filter((r) => r.tenantId === tid && r.guardianId === guardian.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const unreadMessagesCount = db.messages.filter(
      (m) => m.tenantId === tid && m.recipientId === guardian.id && !m.isDraft && !m.readByRecipient,
    ).length;

    const notices = db.notices
      .filter(
        (n) =>
          n.tenantId === tid &&
          n.published &&
          (n.audience.includes('all') || n.audience.includes('guardian')),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ children, linkRequests, unreadMessagesCount, notices });
  });

  router.post('/api/guardian/link-requests', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    const guardian = req.authUser!;
    const studentReference = cleanText(req.body?.studentReference, 120);
    const invitationCode = cleanText(req.body?.invitationCode, 80);
    const relationship = cleanText(req.body?.relationship, 80) || 'Parent / Guardian';
    const notes = cleanText(req.body?.notes, 600);
    if (!studentReference && !invitationCode) {
      res.status(400).json({ error: 'Provide either a school-issued invitation code or your child’s admission reference.' });
      return;
    }
    const db = loadDb();
    // NEVER auto-link merely from entering a student name or number! Always require registrar review.
    const request = {
      id: uid('clr'),
      tenantId: guardian.tenantId,
      guardianId: guardian.id,
      guardianName: guardian.fullName,
      guardianEmail: guardian.email,
      studentReference,
      invitationCode: invitationCode || undefined,
      relationship,
      notes: notes || undefined,
      status: 'Pending' as const,
      createdAt: nowIso(),
    };
    db.childLinkRequests.unshift(request);
    logAudit(
      guardian.tenantId,
      guardian,
      'CHILD_LINK_REQUESTED',
      'child_link_request',
      request.id,
      `Requested registrar verification for child link (${relationship})`,
    );
    saveDb();
    res.status(201).json({ request });
  });

  // Admin/Registrar review — Approve or Revoke verified link
  router.get('/api/admin/child-link-requests', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
    const db = loadDb();
    res.json({
      requests: db.childLinkRequests.filter((r) => r.tenantId === req.authUser!.tenantId),
    });
  });

  router.patch('/api/guardian/link-requests/:id/review', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const db = loadDb();
    const request = db.childLinkRequests.find(
      (r) => r.id === req.params.id && r.tenantId === actor.tenantId,
    );
    if (!request) {
      res.status(404).json({ error: 'Link request not found.' });
      return;
    }
    const status = cleanText(req.body?.status, 20) as 'Approved' | 'Rejected' | 'Revoked';
    if (!['Approved', 'Rejected', 'Revoked'].includes(status)) {
      res.status(400).json({ error: 'Invalid review decision.' });
      return;
    }
    const guardian = db.users.find((u) => u.id === request.guardianId && u.tenantId === actor.tenantId);
    if (!guardian) {
      res.status(404).json({ error: 'Guardian account not found.' });
      return;
    }
    request.status = status;
    request.reviewerNote = cleanText(req.body?.reviewerNote, 500) || undefined;
    request.reviewedBy = actor.id;
    request.reviewedAt = nowIso();

    if (status === 'Approved') {
      const targetStudentId = cleanText(req.body?.studentId, 80);
      const student = db.users.find(
        (u) => u.id === targetStudentId && u.tenantId === actor.tenantId && u.role === 'student',
      );
      if (!student) {
        res.status(400).json({ error: 'Select a valid enrolled student to approve this link.' });
        return;
      }
      request.resolvedStudentId = student.id;
      if (!guardian.linkedStudentIds.includes(student.id)) {
        guardian.linkedStudentIds.push(student.id);
      }
    } else if ((status === 'Revoked' || status === 'Rejected') && request.resolvedStudentId) {
      guardian.linkedStudentIds = guardian.linkedStudentIds.filter(
        (id) => id !== request.resolvedStudentId,
      );
    }

    logAudit(actor.tenantId, actor, `CHILD_LINK_${status.toUpperCase()}`, 'child_link_request', request.id, status);
    saveDb();
    res.json({ request });
  });

  // ---------------------------------------------------------------------------
  // 2. SINGLE AUTHORIZED CHILD OVERVIEW (strictly enforces verified link)
  // ---------------------------------------------------------------------------
  router.get('/api/guardian/children/:childId/overview', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    const guardian = req.authUser!;
    const db = loadDb();
    const child = assertVerifiedLinkedChild(db, guardian, req.params.childId);
    if (!child) {
      res.status(403).json({
        error: 'Access denied. This child is not verified and linked to your guardian account.',
      });
      return;
    }

    const tid = guardian.tenantId;
    const classIds = new Set(child.assignedClassIds);

    const subjects = db.allocations
      .filter((a) => a.tenantId === tid && classIds.has(a.classId))
      .map((a) => {
        const sbj = db.subjects.find((s) => s.id === a.subjectId);
        const teacher = db.users.find((u) => u.id === a.teacherId);
        const goals = db.paceGoals.filter(
          (g) => g.tenantId === tid && g.studentId === child.id && g.subjectId === a.subjectId,
        );
        const results = db.results.filter(
          (r) => r.tenantId === tid && r.studentId === child.id && r.subjectId === a.subjectId && r.published,
        );
        const lessonPlans = db.lessonPlans.filter(
          (lp) => lp.tenantId === tid && lp.subjectId === a.subjectId && classIds.has(lp.classId) && lp.status === 'Published',
        );
        const materials = db.courseMaterials
          .filter(
            (m) =>
              m.tenantId === tid &&
              m.subjectId === a.subjectId &&
              m.status === 'Published' &&
              (m.audience === 'all' || m.audience === 'students') &&
              (!m.classId || classIds.has(m.classId)),
          )
          .map((m) => ({
            id: m.id,
            title: m.title,
            materialType: m.materialType,
            learningObjective: m.learningObjective,
            description: m.description,
            externalUrl: m.externalUrl,
            notesContent: m.notesContent,
            files: m.fileIds
              .map((fid) => db.files.find((f) => f.id === fid && f.tenantId === tid))
              .filter(Boolean)
              .map((f) => sanitizeFile(f!)),
          }));
        return {
          id: a.id,
          subjectId: a.subjectId,
          subjectName: sbj?.name || 'Subject',
          subjectCode: sbj?.code || '',
          category: sbj?.category || 'Core',
          academicLevel: a.studentLevel || sbj?.academicLevel || 'Standard',
          isAceAligned: Boolean(sbj?.isAceAligned),
          className: db.classes.find((c) => c.id === a.classId)?.name || 'Class',
          teacherId: teacher?.id || '',
          teacherName: teacher?.fullName || 'Unassigned',
          units: sbj?.units || [],
          goals,
          results,
          lessonPlans: lessonPlans.map((lp) => ({
            id: lp.id,
            title: lp.title,
            weekLabel: lp.weekLabel,
            termName: lp.termName,
            learningObjectives: lp.learningObjectives,
          })),
          materials,
        };
      });

    const assignments = db.assignments
      .filter((a) => a.tenantId === tid && classIds.has(a.classId) && a.published)
      .map((a) => {
        const sub = db.submissions.find((s) => s.assignmentId === a.id && s.studentId === child.id) || null;
        return {
          ...a,
          subjectName: db.subjects.find((s) => s.id === a.subjectId)?.name || 'Subject',
          teacherName: db.users.find((u) => u.id === a.teacherId)?.fullName || 'Teacher',
          childSubmission: sub
            ? {
                id: sub.id,
                status: sub.status || 'submitted',
                submittedAt: sub.submittedAt,
                score: sub.score,
                feedback: sub.feedback,
                gradedAt: sub.gradedAt,
              }
            : null,
        };
      });

    const results = db.results
      .filter((r) => r.tenantId === tid && r.studentId === child.id && r.published)
      .map((r) => ({ ...r, subjectName: db.subjects.find((s) => s.id === r.subjectId)?.name || 'Subject' }));

    const attendance = db.attendance
      .filter((a) => a.tenantId === tid && a.studentId === child.id)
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

    const timetable = db.timetable
      .filter((t) => t.tenantId === tid && classIds.has(t.classId))
      .map((t) => ({
        ...t,
        subjectName: db.subjects.find((s) => s.id === t.subjectId)?.name || 'Subject',
        teacherName: db.users.find((u) => u.id === t.teacherId)?.fullName || '',
      }));

    const calendarEvents = db.calendarEvents
      .filter(
        (e) =>
          e.tenantId === tid &&
          (e.audience.includes('all') || e.audience.includes('guardian')),
      )
      .sort((a, b) => a.date.localeCompare(b.date));

    const invoices = db.invoices
      .filter((i) => i.tenantId === tid && i.studentId === child.id)
      .map((i) => computeInvoiceBalance(i, db.payments));

    const payments = db.payments
      .filter((p) => p.tenantId === tid && p.studentId === child.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((p) => ({
        id: p.id,
        invoiceId: p.invoiceId,
        receiptNumber: p.receiptNumber,
        reference: p.reference,
        amountMinor: p.amountMinor,
        method: p.method,
        status: p.status,
        verifiedAt: p.verifiedAt,
        createdAt: p.createdAt,
      }));

    const instalments = db.feeInstalments
      .filter((instPlan) => instPlan.tenantId === tid && instPlan.studentId === child.id)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    const feeSummary = {
      totalChargedMinor: invoices.reduce((a, i) => a + i.amountMinor, 0),
      totalDiscountsMinor: invoices.reduce((a, i) => a + i.discountMinor, 0),
      netDueMinor: invoices.reduce((a, i) => a + i.netDueMinor, 0),
      verifiedPaidMinor: invoices.reduce((a, i) => a + i.verifiedPaidMinor, 0),
      pendingMinor: invoices.reduce((a, i) => a + i.pendingMinor, 0),
      outstandingMinor: invoices.reduce((a, i) => a + i.outstandingMinor, 0),
    };

    const teachers = Array.from(
      new Map(
        subjects
          .filter((s) => s.teacherId)
          .map((s) => [s.teacherId, { id: s.teacherId, fullName: s.teacherName, subjectName: s.subjectName }]),
      ).values(),
    );

    const explanations = db.guardianAttendanceExplanations
      .filter((e) => e.tenantId === tid && e.guardianId === guardian.id && e.studentId === child.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({
      child: {
        id: child.id,
        fullName: child.fullName,
        studentNumber: child.studentNumber,
        classNames: child.assignedClassIds
          .map((cid) => db.classes.find((c) => c.id === cid)?.name)
          .filter(Boolean),
      },
      subjects,
      assignments,
      results,
      attendance,
      attendanceSummary,
      attendanceExplanations: explanations,
      timetable,
      calendarEvents,
      invoices,
      payments,
      instalments,
      feeSummary,
      teachers,
    });
  });

  // ---------------------------------------------------------------------------
  // 3. GUARDIAN PROFILE (Never editable role, status, or linkedStudentIds!)
  // ---------------------------------------------------------------------------
  router.get('/api/guardian/profile', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    res.json({ user: sanitizeUser(req.authUser!) });
  });

  router.put('/api/guardian/profile', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    const guardian = req.authUser!;
    const body = req.body || {};
    if (body.phone !== undefined) guardian.phone = cleanText(body.phone, 60);
    if (body.fullName !== undefined) {
      const cleaned = cleanText(body.fullName, 120);
      if (cleaned) guardian.fullName = cleaned;
    }
    const incoming = body.guardianBio || {};
    guardian.guardianBio = {
      ...guardian.guardianBio,
      preferredName: cleanText(incoming.preferredName, 80) || undefined,
      relationship: cleanText(incoming.relationship, 80) || guardian.guardianBio?.relationship,
      residentialAddress: cleanText(incoming.residentialAddress, 240) || undefined,
      emergencyContact: cleanText(incoming.emergencyContact, 120) || undefined,
      occupation: cleanText(incoming.occupation, 100) || undefined,
      emailType: incoming.emailType === 'work' ? 'work' : 'personal',
      communicationPrefs: {
        inApp: incoming.communicationPrefs?.inApp !== false,
        academicAlerts: incoming.communicationPrefs?.academicAlerts !== false,
        attendanceAlerts: incoming.communicationPrefs?.attendanceAlerts !== false,
        feeReminders: incoming.communicationPrefs?.feeReminders !== false,
        preferredChannel: ['in_app', 'phone', 'email'].includes(
          incoming.communicationPrefs?.preferredChannel,
        )
          ? incoming.communicationPrefs.preferredChannel
          : 'in_app',
      },
      draftSavedAt: nowIso(),
    };
    logAudit(guardian.tenantId, guardian, 'GUARDIAN_PROFILE_UPDATED', 'user', guardian.id, 'Updated contact and communication preferences');
    saveDb();
    res.json({ user: sanitizeUser(guardian) });
  });

  // ---------------------------------------------------------------------------
  // 4. ATTENDANCE EXPLANATIONS & CORRECTION REQUESTS
  // ---------------------------------------------------------------------------
  router.post('/api/guardian/attendance-explanations', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    const guardian = req.authUser!;
    const db = loadDb();
    const childId = cleanText(req.body?.studentId, 80);
    const child = assertVerifiedLinkedChild(db, guardian, childId);
    if (!child) {
      res.status(403).json({ error: 'You may only submit explanations for your verified linked children.' });
      return;
    }
    const date = cleanText(req.body?.date, 30);
    const reason = cleanText(req.body?.reason, 1000);
    const type =
      req.body?.type === 'Correction Request' ? 'Correction Request' : 'Absence Explanation';
    const requestedStatus = ['Present', 'Late', 'Excused'].includes(req.body?.requestedStatus)
      ? (req.body.requestedStatus as 'Present' | 'Late' | 'Excused')
      : 'Excused';
    if (!date || !reason) {
      res.status(400).json({ error: 'Date and explanation are required.' });
      return;
    }
    const item = {
      id: uid('gae'),
      tenantId: guardian.tenantId,
      guardianId: guardian.id,
      guardianName: guardian.fullName,
      studentId: child.id,
      studentName: child.fullName,
      attendanceRecordId: cleanText(req.body?.attendanceRecordId, 80) || undefined,
      date,
      type: type as 'Absence Explanation' | 'Correction Request',
      requestedStatus,
      reason,
      status: 'Pending' as const,
      createdAt: nowIso(),
    };
    db.guardianAttendanceExplanations.unshift(item);
    logAudit(guardian.tenantId, guardian, 'GUARDIAN_ATTENDANCE_EXPLANATION', 'attendance_explanation', item.id, `${child.fullName} · ${date}`);
    saveDb();
    res.status(201).json({ explanation: item });
  });

  // ---------------------------------------------------------------------------
  // 5. PAYMENT EVIDENCE SUBMISSION (PENDING ONLY — NEVER SELF-VERIFIED!)
  // ---------------------------------------------------------------------------
  router.post('/api/guardian/payments/evidence', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    const guardian = req.authUser!;
    const db = loadDb();
    const invoiceId = cleanText(req.body?.invoiceId, 80);
    const reference = cleanText(req.body?.reference, 120);
    const amountMinor = Number(req.body?.amountMinor);
    const method = ['Bank Transfer', 'Mobile Money', 'Card', 'Cheque'].includes(req.body?.method)
      ? req.body.method
      : 'Bank Transfer';
    if (!invoiceId || !reference || !Number.isFinite(amountMinor) || amountMinor <= 0) {
      res.status(400).json({ error: 'Valid invoice, transaction reference, and positive amount are required.' });
      return;
    }
    const invoice = db.invoices.find((i) => i.id === invoiceId && i.tenantId === guardian.tenantId);
    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    if (!assertVerifiedLinkedChild(db, guardian, invoice.studentId)) {
      res.status(403).json({ error: 'You may only submit payment evidence for your verified linked children.' });
      return;
    }
    const idempotencyKey = `grd-${invoice.id}-${reference}`;
    if (db.payments.some((p) => p.tenantId === guardian.tenantId && p.idempotencyKey === idempotencyKey)) {
      res.status(409).json({ error: 'This payment reference has already been submitted for verification.' });
      return;
    }
    const evidenceFileId = cleanText(req.body?.evidenceFileId, 80);
    const notesParts = [cleanText(req.body?.notes, 500)];
    if (evidenceFileId && db.files.some((f) => f.id === evidenceFileId && f.ownerUserId === guardian.id)) {
      notesParts.push(`Attached evidence file ID: ${evidenceFileId}`);
    }
    const payment = {
      id: uid('pay'),
      tenantId: guardian.tenantId,
      invoiceId: invoice.id,
      studentId: invoice.studentId,
      reference,
      idempotencyKey,
      amountMinor: Math.round(amountMinor),
      method,
      status: 'pending' as const,
      notes: notesParts.filter(Boolean).join(' · ') || 'Submitted by guardian for Finance verification',
      recordedBy: guardian.id,
      createdAt: nowIso(),
    };
    db.payments.unshift(payment);
    logAudit(guardian.tenantId, guardian, 'GUARDIAN_PAYMENT_EVIDENCE_SUBMITTED', 'payment', payment.id, `${invoice.invoiceNumber} · ${reference} (Pending)`);
    saveDb();
    res.status(201).json({ payment });
  });

  // ---------------------------------------------------------------------------
  // 6. GUARDIAN INBOX RECIPIENTS ALLOWLIST (No student-to-guardian or peer guardian)
  // ---------------------------------------------------------------------------
  router.get('/api/guardian/messages/contacts', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    const db = loadDb();
    res.json({ contacts: getAllowedGuardianRecipients(db, req.authUser!) });
  });

  // ---------------------------------------------------------------------------
  // 7. PARENT-TEACHER APPOINTMENTS (Prevents duplicate bookings & conflicts)
  // ---------------------------------------------------------------------------
  router.get('/api/guardian/appointments/slots', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    const guardian = req.authUser!;
    const teacherId = cleanText(req.query.teacherId, 80);
    const date = cleanText(req.query.date, 20);
    if (!teacherId || !date) {
      res.status(400).json({ error: 'Teacher and date are required.' });
      return;
    }
    const db = loadDb();
    const booked = new Set(
      db.guardianAppointments
        .filter(
          (a) =>
            a.tenantId === guardian.tenantId &&
            a.teacherId === teacherId &&
            a.date === date &&
            a.status !== 'Cancelled',
        )
        .map((a) => a.timeSlot),
    );
    res.json({
      slots: APPROVED_TIME_SLOTS.map((slot) => ({
        slot,
        available: !booked.has(slot),
      })),
    });
  });

  router.get('/api/guardian/appointments', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    const db = loadDb();
    const childId = cleanText(req.query.studentId, 80);
    let list = db.guardianAppointments.filter(
      (a) => a.tenantId === req.authUser!.tenantId && a.guardianId === req.authUser!.id,
    );
    if (childId) {
      if (!assertVerifiedLinkedChild(db, req.authUser!, childId)) {
        res.status(403).json({ error: 'Unverified child access blocked.' });
        return;
      }
      list = list.filter((a) => a.studentId === childId);
    }
    res.json({ appointments: list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
  });

  router.post('/api/guardian/appointments', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    const guardian = req.authUser!;
    const db = loadDb();
    const studentId = cleanText(req.body?.studentId, 80);
    const teacherId = cleanText(req.body?.teacherId, 80);
    const date = cleanText(req.body?.date, 20);
    const timeSlot = cleanText(req.body?.timeSlot, 40);
    const reason = cleanText(req.body?.reason, 800);
    const child = assertVerifiedLinkedChild(db, guardian, studentId);
    if (!child) {
      res.status(403).json({ error: 'Select one of your verified linked children.' });
      return;
    }
    const allowedTeacher = getAllowedGuardianRecipients(db, guardian).find(
      (c) => c.id === teacherId && c.role === 'teacher',
    );
    if (!allowedTeacher) {
      res.status(403).json({ error: 'You may only request appointments with teachers assigned to your child.' });
      return;
    }
    if (!date || !APPROVED_TIME_SLOTS.includes(timeSlot) || !reason) {
      res.status(400).json({ error: 'Choose an approved date, time slot, and reason for the meeting.' });
      return;
    }
    // Duplicate / scheduling conflict check
    const conflict = db.guardianAppointments.find(
      (a) =>
        a.tenantId === guardian.tenantId &&
        a.teacherId === teacherId &&
        a.date === date &&
        a.timeSlot === timeSlot &&
        a.status !== 'Cancelled',
    );
    if (conflict) {
      res.status(409).json({ error: 'That time slot is already booked. Please select another available slot.' });
      return;
    }
    const now = nowIso();
    const appt = {
      id: uid('apt'),
      tenantId: guardian.tenantId,
      guardianId: guardian.id,
      guardianName: guardian.fullName,
      studentId: child.id,
      studentName: child.fullName,
      teacherId: allowedTeacher.id,
      teacherName: allowedTeacher.fullName,
      subjectName: cleanText(req.body?.subjectName, 120) || undefined,
      date,
      timeSlot,
      reason,
      status: 'Requested' as const,
      createdAt: now,
      updatedAt: now,
    };
    db.guardianAppointments.unshift(appt);
    logAudit(guardian.tenantId, guardian, 'APPOINTMENT_REQUESTED', 'appointment', appt.id, `${child.fullName} · ${date} ${timeSlot}`);
    saveDb();
    res.status(201).json({ appointment: appt });
  });

  router.patch('/api/guardian/appointments/:id', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    const guardian = req.authUser!;
    const db = loadDb();
    const appt = db.guardianAppointments.find(
      (a) => a.id === req.params.id && a.tenantId === guardian.tenantId && a.guardianId === guardian.id,
    );
    if (!appt) {
      res.status(404).json({ error: 'Appointment not found.' });
      return;
    }
    if (req.body?.action === 'cancel') {
      appt.status = 'Cancelled';
      appt.updatedAt = nowIso();
      saveDb();
      res.json({ appointment: appt });
      return;
    }
    if (req.body?.action === 'reschedule') {
      const nextDate = cleanText(req.body?.date, 20);
      const nextSlot = cleanText(req.body?.timeSlot, 40);
      if (!nextDate || !APPROVED_TIME_SLOTS.includes(nextSlot)) {
        res.status(400).json({ error: 'Valid replacement date and approved slot are required.' });
        return;
      }
      const conflict = db.guardianAppointments.find(
        (a) =>
          a.id !== appt.id &&
          a.tenantId === guardian.tenantId &&
          a.teacherId === appt.teacherId &&
          a.date === nextDate &&
          a.timeSlot === nextSlot &&
          a.status !== 'Cancelled',
      );
      if (conflict) {
        res.status(409).json({ error: 'That replacement slot is already reserved.' });
        return;
      }
      appt.date = nextDate;
      appt.timeSlot = nextSlot;
      appt.status = 'Rescheduled';
      appt.updatedAt = nowIso();
      saveDb();
      res.json({ appointment: appt });
      return;
    }
    res.status(400).json({ error: 'Unsupported appointment action.' });
  });

  // ---------------------------------------------------------------------------
  // 8. DIGITAL FORMS & PARENTAL CONSENTS (Version History & Timestamps)
  // ---------------------------------------------------------------------------
  router.get('/api/guardian/forms', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    const guardian = req.authUser!;
    const db = loadDb();
    const forms = db.schoolForms.filter((f) => f.tenantId === guardian.tenantId && f.active);
    const submissions = db.formSubmissions
      .filter((s) => s.tenantId === guardian.tenantId && s.guardianId === guardian.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ forms, submissions });
  });

  router.post('/api/guardian/forms/:formId/submit', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    const guardian = req.authUser!;
    const db = loadDb();
    const form = db.schoolForms.find(
      (f) => f.id === req.params.formId && f.tenantId === guardian.tenantId && f.active,
    );
    if (!form) {
      res.status(404).json({ error: 'Form template not found.' });
      return;
    }
    const studentId = cleanText(req.body?.studentId, 80);
    const child = assertVerifiedLinkedChild(db, guardian, studentId);
    if (!child) {
      res.status(403).json({ error: 'You may only submit forms for your verified linked children.' });
      return;
    }
    const consentConfirmed = Boolean(req.body?.consentConfirmed);
    if (!consentConfirmed) {
      res.status(400).json({ error: 'Please confirm your parental consent checkbox before submitting.' });
      return;
    }
    const responses: Record<string, string> = {};
    for (const f of form.fields) {
      const val = cleanText(req.body?.responses?.[f.id], 1000);
      if (f.required && !val) {
        res.status(400).json({ error: `Required field missing: ${f.label}` });
        return;
      }
      responses[f.id] = val;
    }
    const fileIds = Array.isArray(req.body?.fileIds)
      ? req.body.fileIds.filter((id: string) =>
          db.files.some((f) => f.id === id && f.tenantId === guardian.tenantId && f.ownerUserId === guardian.id),
        )
      : [];

    const now = nowIso();
    const existing = db.formSubmissions.find(
      (s) => s.tenantId === guardian.tenantId && s.formId === form.id && s.guardianId === guardian.id && s.studentId === child.id,
    );
    if (existing) {
      existing.formVersion = form.version;
      existing.responses = responses;
      existing.fileIds = Array.from(new Set([...existing.fileIds, ...fileIds]));
      existing.consentConfirmed = true;
      existing.status = 'Submitted';
      existing.updatedAt = now;
      existing.history.push({
        version: existing.history.length + 1,
        status: 'Submitted',
        actorName: guardian.fullName,
        note: 'Updated submission by guardian',
        at: now,
      });
      saveDb();
      res.json({ submission: existing });
      return;
    }

    const submission = {
      id: uid('fsub'),
      tenantId: guardian.tenantId,
      formId: form.id,
      formTitle: form.title,
      formVersion: form.version,
      guardianId: guardian.id,
      guardianName: guardian.fullName,
      studentId: child.id,
      studentName: child.fullName,
      responses,
      fileIds,
      consentConfirmed: true,
      status: 'Submitted' as const,
      submittedAt: now,
      updatedAt: now,
      history: [{ version: 1, status: 'Submitted', actorName: guardian.fullName, at: now }],
    };
    db.formSubmissions.unshift(submission);
    logAudit(guardian.tenantId, guardian, 'FORM_SUBMITTED', 'form_submission', submission.id, `${form.title} (${child.fullName})`);
    saveDb();
    res.status(201).json({ submission });
  });

  // ---------------------------------------------------------------------------
  // 9. REQUESTS, WELFARE & CONFIDENTIAL SAFEGUARDING
  // ---------------------------------------------------------------------------
  router.get('/api/guardian/support-requests', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    const db = loadDb();
    const requests = db.guardianSupportRequests
      .filter((r) => r.tenantId === req.authUser!.tenantId && r.guardianId === req.authUser!.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ requests });
  });

  router.post('/api/guardian/support-requests', requireAuth, requireActive, requireGuardian, (req: AuthedRequest, res) => {
    const guardian = req.authUser!;
    const db = loadDb();
    const category = cleanText(req.body?.category, 40) as SupportRequestCategory;
    const validCategories = Object.keys(SUPPORT_DEPARTMENT_MAP);
    if (!validCategories.includes(category)) {
      res.status(400).json({ error: 'Select a valid request category.' });
      return;
    }
    const studentId = cleanText(req.body?.studentId, 80) || undefined;
    let studentName: string | undefined;
    if (studentId) {
      const child = assertVerifiedLinkedChild(db, guardian, studentId);
      if (!child) {
        res.status(403).json({ error: 'Selected child is not linked to your account.' });
        return;
      }
      studentName = child.fullName;
    }
    const subject = cleanText(req.body?.subject, 180);
    const message = cleanText(req.body?.message, 2500);
    if (!subject || !message) {
      res.status(400).json({ error: 'Subject and details are required.' });
      return;
    }
    const isDraft = Boolean(req.body?.isDraft);
    const urgency = req.body?.urgency === 'Urgent' ? 'Urgent' : 'Normal';
    const isRestrictedSafeguarding = category === 'Safeguarding';
    const now = nowIso();

    const record = {
      id: uid('gsr'),
      tenantId: guardian.tenantId,
      guardianId: guardian.id,
      guardianName: guardian.fullName,
      studentId,
      studentName,
      category,
      department: SUPPORT_DEPARTMENT_MAP[category],
      urgency: urgency as 'Normal' | 'Urgent',
      subject,
      message,
      status: (isDraft ? 'Draft' : 'Submitted') as 'Draft' | 'Submitted',
      isRestrictedSafeguarding,
      createdAt: now,
      updatedAt: now,
    };
    db.guardianSupportRequests.unshift(record);

    // Anonymized executive summary ONLY for Safeguarding (never leaks raw content)
    if (isRestrictedSafeguarding && !isDraft) {
      db.safeguarding.unshift({
        id: uid('sfg'),
        tenantId: guardian.tenantId,
        category: 'Guardian Safeguarding Concern',
        severity: urgency === 'Urgent' ? 'High' : 'Moderate',
        status: 'Open',
        summary: 'A confidential safeguarding report was submitted through the Guardian Portal for designated officer review.',
        restrictedReference: record.id,
        reportedBy: 'Guardian Safeguarding Route',
        createdAt: now,
      });
    } else if (!isDraft) {
      logAudit(guardian.tenantId, guardian, 'GUARDIAN_SUPPORT_SUBMITTED', 'support_request', record.id, `${category} -> ${record.department}`);
    }
    saveDb();
    res.status(201).json({ request: record });
  });

  // Department-restricted review endpoint (Safeguarding strictly Head/Deputy only!)
  router.get('/api/staff/guardian-requests', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (actor.role !== 'admin' && actor.role !== 'finance' && actor.role !== 'teacher') {
      res.status(403).json({ error: 'Staff access only.' });
      return;
    }
    const db = loadDb();
    const isSafeguardingOfficer =
      actor.role === 'admin' &&
      (actor.adminPosition === 'Head Teacher' || actor.adminPosition === 'Deputy Head Teacher');
    const items = db.guardianSupportRequests.filter((r) => {
      if (r.tenantId !== actor.tenantId || r.status === 'Draft') return false;
      if (r.isRestrictedSafeguarding) return isSafeguardingOfficer;
      if (actor.role === 'finance' || isFinanceAuthorized(actor)) return r.category === 'Finance';
      return isExecutiveAdmin(actor);
    });
    res.json({ requests: items });
  });

  return router;
}
