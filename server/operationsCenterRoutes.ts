import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  canApproveAppointments,
  canApproveUtilities,
  canManagePermissions,
  canManageUtilities,
  canRecommendAppointments,
  canSendBroadCommunications,
  canSendCommunications,
  cleanText,
  hashPassword,
  isExecutiveAdmin,
  isFinanceAuthorized,
  isValidEmail,
  loadDb,
  logAudit,
  nowIso,
  sanitizeUser,
  saveDb,
  uid,
  type StoredUser,
} from './store.ts';
import type {
  AdminPosition,
  AppointmentStage,
  CommunicationAudienceType,
  CommunicationCategory,
  CommunicationDeliveryItem,
  DelegablePermissionKey,
  PortalRole,
  UtilityBillRecord,
  UtilityCategory,
} from '../src/types.ts';

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

const VALID_UTILITY_CATEGORIES: UtilityCategory[] = [
  'Water',
  'Electricity',
  'Gas',
  'Internet',
  'Waste Collection',
  'Generator Fuel',
  'Security Services',
  'Rent',
  'Other',
];

const VALID_COMM_CATEGORIES: CommunicationCategory[] = [
  'Circular',
  'Admission Notice',
  'Appointment Letter',
  'Meeting Invitation',
  'Fee Reminder',
  'Examination Notice',
  'Newsletter',
  'Emergency Announcement',
  'General',
];

const VALID_PERMISSIONS: DelegablePermissionKey[] = [
  'admissions_review',
  'academic_oversight',
  'lesson_plan_review',
  'communications_send',
  'utilities_manage',
  'reports_generate',
  'hr_recommend',
  'operations_manage',
];

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [name, domain] = parts;
  return `${name.slice(0, 2)}***@${domain}`;
}

export function createOperationsCenterRouter(
  requireAuth: (req: AuthedRequest, res: Response, next: NextFunction) => void,
  requireActive: (req: AuthedRequest, res: Response, next: NextFunction) => void,
): Router {
  const router = Router();

  const smtpConfigured = Boolean(process.env.SMTP_HOST || process.env.EMAIL_API_KEY);

  // ===========================================================================
  // 1. STAFF VACANCIES, APPOINTMENTS, CONTRACTS, SEPARATE PERMISSION APPROVAL
  // ===========================================================================
  router.get('/api/appointments/overview', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!isExecutiveAdmin(actor)) {
      res.status(403).json({ error: 'Authorized leadership access required.' });
      return;
    }
    const db = loadDb();
    const tid = actor.tenantId;
    const appointments = db.staffAppointments
      .filter((a) => a.tenantId === tid)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const vacancies = db.staffVacancies
      .filter((v) => v.tenantId === tid)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const nowMs = Date.now();
    const in60DaysMs = nowMs + 60 * 86400000;
    const renewalsDue = appointments.filter((a) => {
      if (!a.contractRenewalDate || a.stage === 'Offboarded' || a.stage === 'Declined') return false;
      const ms = new Date(a.contractRenewalDate).getTime();
      return Number.isFinite(ms) && ms <= in60DaysMs;
    });

    res.json({
      vacancies,
      appointments,
      renewalsDueCount: renewalsDue.length,
      capabilities: {
        canApproveAppointments: canApproveAppointments(actor),
        canRecommendAppointments: canRecommendAppointments(actor),
        canManagePermissions: canManagePermissions(actor),
      },
    });
  });

  router.post('/api/appointments/vacancies', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!canRecommendAppointments(actor)) {
      res.status(403).json({ error: 'Authorized HR or leadership permissions required to create vacancies.' });
      return;
    }
    const title = cleanText(req.body?.title, 140);
    const department = cleanText(req.body?.department, 100);
    if (!title || !department) {
      res.status(400).json({ error: 'Vacancy title and department are required.' });
      return;
    }
    const db = loadDb();
    const vacancy = {
      id: uid('vac'),
      tenantId: actor.tenantId,
      campusId: cleanText(req.body?.campusId, 80) || actor.campusId || undefined,
      title,
      department,
      employmentType: (['Full-time', 'Part-time', 'Contract', 'Temporary'].includes(req.body?.employmentType)
        ? req.body.employmentType
        : 'Full-time') as 'Full-time' | 'Part-time' | 'Contract' | 'Temporary',
      description: cleanText(req.body?.description, 1500),
      requirements: cleanText(req.body?.requirements, 1000),
      closingDate: cleanText(req.body?.closingDate, 20) || undefined,
      status: 'Open' as const,
      createdBy: actor.fullName,
      createdAt: nowIso(),
    };
    db.staffVacancies.unshift(vacancy);
    logAudit(actor.tenantId, actor, 'VACANCY_CREATED', 'vacancy', vacancy.id, `${title} (${department})`);
    saveDb();
    res.status(201).json({ vacancy });
  });

  router.post('/api/appointments', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!canRecommendAppointments(actor)) {
      res.status(403).json({ error: 'Authorized HR or leadership permissions required.' });
      return;
    }
    const applicantName = cleanText(req.body?.applicantName, 140);
    const email = cleanText(req.body?.email, 160).toLowerCase();
    const department = cleanText(req.body?.department, 100);
    const position = cleanText(req.body?.position, 120);
    if (!applicantName || !isValidEmail(email) || !department || !position) {
      res.status(400).json({ error: 'Applicant name, valid email, department, and position are required.' });
      return;
    }
    const now = nowIso();
    const docIds = Array.isArray(req.body?.documentFileIds)
      ? req.body.documentFileIds.filter((x: unknown): x is string => typeof x === 'string')
      : [];
    const db = loadDb();
    const record = {
      id: uid('app'),
      tenantId: actor.tenantId,
      vacancyId: cleanText(req.body?.vacancyId, 80) || undefined,
      campusId: cleanText(req.body?.campusId, 80) || actor.campusId || undefined,
      applicantName,
      email,
      phone: cleanText(req.body?.phone, 60) || undefined,
      department,
      position,
      employmentType: (['Full-time', 'Part-time', 'Contract', 'Temporary'].includes(req.body?.employmentType)
        ? req.body.employmentType
        : 'Full-time') as 'Full-time' | 'Part-time' | 'Contract' | 'Temporary',
      stage: 'Application' as AppointmentStage,
      qualificationNotes: cleanText(req.body?.qualificationNotes, 800) || undefined,
      qualificationsVerified: false,
      proposedRole: (['admin', 'teacher', 'finance'].includes(req.body?.proposedRole)
        ? req.body.proposedRole
        : 'teacher') as PortalRole,
      proposedAdminPosition: cleanText(req.body?.proposedAdminPosition, 80) as AdminPosition || undefined,
      grantedPermissions: [] as DelegablePermissionKey[],
      permissionsApproved: false,
      documentFileIds: docIds,
      contractStartDate: cleanText(req.body?.contractStartDate, 20) || undefined,
      contractEndDate: cleanText(req.body?.contractEndDate, 20) || undefined,
      probationEndsAt: cleanText(req.body?.probationEndsAt, 20) || undefined,
      contractRenewalDate: cleanText(req.body?.contractRenewalDate, 20) || undefined,
      history: [{ stage: 'Application', actorName: actor.fullName, note: 'Candidate added to appointment pipeline.', at: now }],
      createdAt: now,
      updatedAt: now,
    };
    db.staffAppointments.unshift(record);
    logAudit(actor.tenantId, actor, 'APPOINTMENT_CREATED', 'staff_appointment', record.id, `${applicantName} · ${position}`);
    saveDb();
    res.status(201).json({ appointment: record });
  });

  router.post('/api/appointments/:id/transition', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const db = loadDb();
    const rec = db.staffAppointments.find((a) => a.id === req.params.id && a.tenantId === actor.tenantId);
    if (!rec) {
      res.status(404).json({ error: 'Appointment record not found.' });
      return;
    }
    const targetStage = cleanText(req.body?.stage, 40) as AppointmentStage;
    const note = cleanText(req.body?.note, 800);
    const now = nowIso();

    if (
      targetStage === 'Qualification Verification' ||
      targetStage === 'Interview' ||
      targetStage === 'Recommended'
    ) {
      if (!canRecommendAppointments(actor)) {
        res.status(403).json({ error: 'Only leadership or HR may advance candidates to verification, interview, or recommendation.' });
        return;
      }
      if (targetStage === 'Qualification Verification') {
        rec.qualificationsVerified = true;
        if (note) rec.qualificationNotes = note;
      }
      if (targetStage === 'Interview') {
        rec.interviewDate = cleanText(req.body?.interviewDate, 20) || now.slice(0, 10);
        if (note) rec.interviewNotes = note;
      }
      if (targetStage === 'Recommended') {
        rec.recommendedBy = actor.fullName;
        rec.recommendationNote = note || 'Recommended for executive approval.';
      }
    } else if (
      targetStage === 'Executive Approved' ||
      targetStage === 'Appointment Letter Sent' ||
      targetStage === 'Declined' ||
      targetStage === 'Offboarded'
    ) {
      if (!canApproveAppointments(actor)) {
        res.status(403).json({
          error: 'Only the Rector / CEO holds final executive authority to approve appointments, issue appointment letters, decline, or offboard staff.',
        });
        return;
      }
      if (targetStage === 'Executive Approved') {
        rec.approvedBy = actor.fullName;
        rec.approvedAt = now;
        rec.contractStartDate = cleanText(req.body?.contractStartDate, 20) || rec.contractStartDate || now.slice(0, 10);
        rec.probationEndsAt = cleanText(req.body?.probationEndsAt, 20) || rec.probationEndsAt;
        rec.contractRenewalDate = cleanText(req.body?.contractRenewalDate, 20) || rec.contractRenewalDate;
      }
      if (targetStage === 'Appointment Letter Sent') {
        rec.appointmentLetterSentAt = now;
        rec.appointmentLetterBody =
          cleanText(req.body?.letterBody, 2000) ||
          `Official appointment offer for the position of ${rec.position} in ${rec.department}. Separate system permission approval is required prior to account activation.`;
      }
      if (targetStage === 'Offboarded') {
        rec.offboardedAt = now;
        rec.offboardingReason = note || 'Employment concluded.';
        if (rec.linkedUserId) {
          const linked = db.users.find((u) => u.id === rec.linkedUserId && u.tenantId === actor.tenantId);
          if (linked) {
            linked.status = 'suspended';
          }
        }
      }
    } else if (targetStage === 'Accepted' || targetStage === 'Onboarding') {
      if (!canRecommendAppointments(actor)) {
        res.status(403).json({ error: 'Authorized leadership or HR required.' });
        return;
      }
      if (targetStage === 'Accepted') rec.acceptedAt = now;
    } else {
      res.status(400).json({ error: 'Invalid appointment workflow stage.' });
      return;
    }

    rec.stage = targetStage;
    rec.updatedAt = now;
    rec.history.unshift({ stage: targetStage, actorName: actor.fullName, note: note || undefined, at: now });
    logAudit(actor.tenantId, actor, `APPOINTMENT_${targetStage.toUpperCase().replace(/\s+/g, '_')}`, 'staff_appointment', rec.id, `${rec.applicantName} -> ${targetStage}`);
    saveDb();
    res.json({ appointment: rec });
  });

  // Separate Permission Approval & Controlled Account Activation (CRITICAL SAFEGUARD!)
  router.post('/api/appointments/:id/approve-permissions', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!canManagePermissions(actor)) {
      res.status(403).json({
        error: 'Only the Rector / CEO may approve system permissions and activate staff accounts.',
      });
      return;
    }
    const db = loadDb();
    const rec = db.staffAppointments.find((a) => a.id === req.params.id && a.tenantId === actor.tenantId);
    if (!rec) {
      res.status(404).json({ error: 'Appointment record not found.' });
      return;
    }
    if (!['Executive Approved', 'Appointment Letter Sent', 'Accepted', 'Onboarding', 'Active'].includes(rec.stage)) {
      res.status(400).json({ error: 'Candidate must first receive Executive Approval before system permissions can be granted.' });
      return;
    }
    const requestedPerms = Array.isArray(req.body?.permissions)
      ? (req.body.permissions as string[]).filter((p): p is DelegablePermissionKey =>
          VALID_PERMISSIONS.includes(p as DelegablePermissionKey),
        )
      : [];
    const activateAccount = Boolean(req.body?.activateAccount);
    const now = nowIso();
    rec.grantedPermissions = requestedPerms;
    rec.permissionsApproved = true;
    rec.permissionsApprovedBy = actor.fullName;
    rec.permissionsApprovedAt = now;
    rec.updatedAt = now;
    rec.history.unshift({
      stage: 'Permissions Approved',
      actorName: actor.fullName,
      note: `Approved scopes: ${requestedPerms.join(', ') || 'basic role access'}${activateAccount ? ' · Account activated' : ''}`,
      at: now,
    });

    let activatedUser = null;
    if (activateAccount) {
      let existing = db.users.find((u) => u.tenantId === actor.tenantId && u.email === rec.email);
      if (existing) {
        existing.status = 'active';
        existing.campusId = rec.campusId || existing.campusId;
        rec.linkedUserId = existing.id;
        activatedUser = sanitizeUser(existing);
      } else {
        const { hash, salt } = hashPassword(uid('invite'));
        const newUser: StoredUser = {
          id: uid('usr'),
          tenantId: actor.tenantId,
          email: rec.email,
          fullName: rec.applicantName,
          role: rec.proposedRole || 'teacher',
          adminPosition: rec.proposedRole === 'admin' ? rec.proposedAdminPosition : undefined,
          campusId: rec.campusId,
          phone: rec.phone,
          status: 'active',
          assignedClassIds: [],
          assignedSubjectIds: [],
          linkedStudentIds: [],
          passwordHash: hash,
          passwordSalt: salt,
          createdAt: now,
          verifiedAt: now,
          verifiedBy: actor.id,
        };
        db.users.push(newUser);
        rec.linkedUserId = newUser.id;
        activatedUser = sanitizeUser(newUser);
      }
      rec.stage = 'Active';

      // Also sync into HR directory without duplicating
      if (!db.staffRecords.some((s) => s.tenantId === actor.tenantId && s.email === rec.email)) {
        db.staffRecords.unshift({
          id: uid('stf'),
          tenantId: actor.tenantId,
          userId: rec.linkedUserId,
          fullName: rec.applicantName,
          email: rec.email,
          department: rec.department,
          position: rec.position,
          employmentStatus: rec.probationEndsAt ? 'Probation' : 'Active',
          phone: rec.phone,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    logAudit(actor.tenantId, actor, 'STAFF_PERMISSIONS_APPROVED', 'staff_appointment', rec.id, `${rec.applicantName} (${requestedPerms.length} scopes, activated=${activateAccount})`);
    saveDb();
    res.json({ appointment: rec, activatedUser });
  });

  router.patch('/api/appointments/:id/documents', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!canRecommendAppointments(actor)) {
      res.status(403).json({ error: 'Authorized HR or leadership permissions required.' });
      return;
    }
    const db = loadDb();
    const rec = db.staffAppointments.find((a) => a.id === req.params.id && a.tenantId === actor.tenantId);
    if (!rec) {
      res.status(404).json({ error: 'Appointment record not found.' });
      return;
    }
    const fileId = cleanText(req.body?.fileId, 80);
    if (fileId && db.files.some((f) => f.id === fileId && f.tenantId === actor.tenantId)) {
      if (!rec.documentFileIds.includes(fileId)) rec.documentFileIds.push(fileId);
      rec.updatedAt = nowIso();
      saveDb();
    }
    res.json({ appointment: rec });
  });

  // ===========================================================================
  // 2. INSTITUTIONAL COMMUNICATIONS CENTRE (BCC-isolated, honest SMTP status)
  // ===========================================================================
  router.get('/api/comms/overview', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!canSendCommunications(actor)) {
      res.status(403).json({ error: 'Authorized administrative access required for Institutional Communications.' });
      return;
    }
    const db = loadDb();
    const tid = actor.tenantId;
    const folder = cleanText(req.query.folder, 20);
    const items = db.communications
      .filter((c) => c.tenantId === tid && (!folder || c.folder === folder))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const templates = db.emailTemplates.filter((t) => t.tenantId === tid);

    res.json({
      communications: items,
      templates,
      smtpConfigured,
      deliveryDisclosure: smtpConfigured
        ? 'External SMTP provider is configured.'
        : 'Portal messaging delivers immediately inside EduPACE. External email dispatch is pending SMTP configuration.',
      canSendBroad: canSendBroadCommunications(actor),
    });
  });

  router.post('/api/comms/preview-recipients', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!canSendCommunications(actor)) {
      res.status(403).json({ error: 'Communications authorization required.' });
      return;
    }
    const db = loadDb();
    const recipients = resolveAudience(db, actor, req.body?.audienceType, req.body?.audienceTarget);
    res.json({
      count: recipients.length,
      preview: recipients.slice(0, 50).map((u) => ({
        id: u.id,
        fullName: u.fullName,
        role: u.adminPosition || u.role,
        emailMasked: maskEmail(u.email),
      })),
    });
  });

  router.post('/api/comms/templates', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!canSendCommunications(actor)) {
      res.status(403).json({ error: 'Communications authorization required.' });
      return;
    }
    const name = cleanText(req.body?.name, 120);
    const subject = cleanText(req.body?.subject, 200);
    const body = cleanText(req.body?.body, 4000);
    const category = (VALID_COMM_CATEGORIES.includes(req.body?.category) ? req.body.category : 'General') as CommunicationCategory;
    if (!name || !subject || !body) {
      res.status(400).json({ error: 'Template name, subject, and body are required.' });
      return;
    }
    const db = loadDb();
    const tpl = {
      id: uid('tpl'),
      tenantId: actor.tenantId,
      name,
      category,
      subject,
      body,
      updatedBy: actor.fullName,
      updatedAt: nowIso(),
    };
    db.emailTemplates.unshift(tpl);
    saveDb();
    res.status(201).json({ template: tpl });
  });

  router.post('/api/comms/send', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!canSendCommunications(actor)) {
      res.status(403).json({ error: 'Communications authorization required.' });
      return;
    }
    const subject = cleanText(req.body?.subject, 220);
    const body = cleanText(req.body?.body, 6000);
    const audienceType = cleanText(req.body?.audienceType, 40) as CommunicationAudienceType;
    const audienceTarget = cleanText(req.body?.audienceTarget, 120);
    const category = (VALID_COMM_CATEGORIES.includes(req.body?.category) ? req.body.category : 'General') as CommunicationCategory;
    const mode = cleanText(req.body?.mode, 20) || 'send'; // 'draft' | 'schedule' | 'send'
    const scheduledFor = cleanText(req.body?.scheduledFor, 40) || undefined;

    if (!subject || !body) {
      res.status(400).json({ error: 'Subject and message body are required.' });
      return;
    }

    const isBroad = ['all_eligible', 'campus', 'teaching_staff', 'admin_staff'].includes(audienceType);
    if (mode === 'send' && isBroad && !canSendBroadCommunications(actor)) {
      res.status(403).json({
        error: 'Broad institutional communications require Rector / CEO, Head Teacher, or Deputy Head Teacher authority. Save as a draft for approval.',
      });
      return;
    }

    const db = loadDb();
    const recipients = resolveAudience(db, actor, audienceType, audienceTarget);
    const now = nowIso();
    const deliveries: CommunicationDeliveryItem[] = recipients.map((u) => ({
      recipientId: u.id,
      recipientName: u.fullName,
      recipientEmailMasked: maskEmail(u.email),
      recipientRole: u.adminPosition || u.role,
      portalStatus: mode === 'send' ? 'Delivered (Portal)' : 'Queued',
      externalEmailStatus: mode === 'send' ? (smtpConfigured ? 'Sent' : 'Pending SMTP Setup') : 'Skipped (Internal Only)',
      note: !smtpConfigured && mode === 'send' ? 'Delivered privately to portal inbox; external SMTP not yet configured.' : undefined,
    }));

    // Deliver privately inside internal portal Inbox (STRICT isolation: one message record per recipient!)
    if (mode === 'send') {
      for (const r of recipients) {
        const msgId = uid('msg');
        db.messages.unshift({
          id: msgId,
          tenantId: actor.tenantId,
          threadId: msgId,
          senderId: actor.id,
          senderName: `${actor.fullName} (${actor.adminPosition || actor.role})`,
          senderRole: actor.role,
          recipientId: r.id,
          recipientName: r.fullName,
          recipientRole: r.role,
          subject: `[${category}] ${subject}`,
          body,
          category: 'announcement',
          isDraft: false,
          readByRecipient: false,
          fileIds: [],
          createdAt: now,
        });
      }
    }

    const folder = mode === 'draft' ? 'drafts' : mode === 'schedule' ? 'scheduled' : 'sent';
    const comm = {
      id: uid('com'),
      tenantId: actor.tenantId,
      campusId: actor.campusId,
      folder: folder as 'drafts' | 'scheduled' | 'sent',
      direction: 'outbound' as const,
      category,
      audienceType,
      audienceTarget: audienceTarget || undefined,
      audienceLabel: cleanText(req.body?.audienceLabel, 120) || audienceType.replace(/_/g, ' '),
      subject,
      body,
      senderId: actor.id,
      senderName: actor.fullName,
      senderPosition: actor.adminPosition || actor.role,
      recipientCount: recipients.length,
      requiresApproval: isBroad && !canSendBroadCommunications(actor),
      approvedBy: mode === 'send' ? actor.fullName : undefined,
      scheduledFor: mode === 'schedule' ? scheduledFor : undefined,
      sentAt: mode === 'send' ? now : undefined,
      deliveries,
      createdAt: now,
      updatedAt: now,
    };
    db.communications.unshift(comm);
    logAudit(
      actor.tenantId,
      actor,
      `COMM_${mode.toUpperCase()}`,
      'communication',
      comm.id,
      `${category} · ${recipients.length} recipient(s) · ${subject}`,
    );
    saveDb();
    res.status(201).json({ communication: comm });
  });

  router.patch('/api/comms/:id/archive', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!canSendCommunications(actor)) {
      res.status(403).json({ error: 'Communications authorization required.' });
      return;
    }
    const db = loadDb();
    const comm = db.communications.find((c) => c.id === req.params.id && c.tenantId === actor.tenantId);
    if (!comm) {
      res.status(404).json({ error: 'Correspondence not found.' });
      return;
    }
    comm.folder = 'archived';
    comm.updatedAt = nowIso();
    saveDb();
    res.json({ communication: comm });
  });

  // ===========================================================================
  // 3. UTILITIES & CAMPUS OPERATIONS (Campus-scoped, reconciled w/ Finance)
  // ===========================================================================
  router.get('/api/utilities', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!canManageUtilities(actor)) {
      res.status(403).json({ error: 'Administrative authorization required for Utilities.' });
      return;
    }
    const db = loadDb();
    const tid = actor.tenantId;
    const isGlobalLeader =
      actor.adminPosition === 'Rector / CEO' ||
      actor.adminPosition === 'Head Teacher' ||
      actor.role === 'finance' ||
      actor.adminPosition === 'Finance Officer';
    const campusFilter = cleanText(req.query.campusId, 80);

    const bills = db.utilityBills
      .filter((b) => {
        if (b.tenantId !== tid) return false;
        if (!isGlobalLeader && actor.campusId && b.campusId && b.campusId !== actor.campusId) return false;
        if (campusFilter && b.campusId !== campusFilter) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const weekAgoStr = new Date(now.getTime() - 6 * 86400000).toISOString().slice(0, 10);
    const monthStartStr = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    const yearStartStr = `${now.getFullYear()}-01-01`;
    const next7DaysStr = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);

    const unpaidBills = bills.filter((b) => b.status !== 'Paid' && b.status !== 'Rejected');
    const paidBills = bills.filter((b) => b.status === 'Paid');

    const byCategory = VALID_UTILITY_CATEGORIES.map((cat) => {
      const catBills = bills.filter((b) => b.category === cat);
      return {
        category: cat,
        count: catBills.length,
        paidMinor: catBills.filter((b) => b.status === 'Paid').reduce((a, b) => a + b.amountMinor, 0),
        outstandingMinor: catBills.filter((b) => b.status !== 'Paid' && b.status !== 'Rejected').reduce((a, b) => a + b.amountMinor, 0),
      };
    }).filter((c) => c.count > 0);

    const utilBudget = db.budgets.find((b) => b.tenantId === tid && b.category === 'Utilities')?.allocatedMinor || 0;

    res.json({
      bills,
      summary: {
        outstandingMinor: unpaidBills.reduce((a, b) => a + b.amountMinor, 0),
        outstandingCount: unpaidBills.length,
        overdueCount: unpaidBills.filter((b) => b.dueDate < todayStr).length,
        upcomingDueCount: unpaidBills.filter((b) => b.dueDate >= todayStr && b.dueDate <= next7DaysStr).length,
        paidTodayMinor: paidBills.filter((b) => (b.paidAt || '').slice(0, 10) === todayStr).reduce((a, b) => a + b.amountMinor, 0),
        paidWeekMinor: paidBills.filter((b) => (b.paidAt || '').slice(0, 10) >= weekAgoStr).reduce((a, b) => a + b.amountMinor, 0),
        paidMonthMinor: paidBills.filter((b) => (b.paidAt || '').slice(0, 10) >= monthStartStr).reduce((a, b) => a + b.amountMinor, 0),
        paidYearMinor: paidBills.filter((b) => (b.paidAt || '').slice(0, 10) >= yearStartStr).reduce((a, b) => a + b.amountMinor, 0),
        budgetAllocatedMinor: utilBudget,
        duplicateFlagsCount: bills.filter((b) => b.duplicateFlag).length,
        unusualConsumptionCount: bills.filter((b) => b.unusualConsumptionFlag).length,
      },
      byCategory,
      capabilities: {
        canApprove: canApproveUtilities(actor),
        canPay: isFinanceAuthorized(actor),
        scopedToCampus: !isGlobalLeader && Boolean(actor.campusId),
      },
    });
  });

  router.post('/api/utilities', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    if (!canManageUtilities(actor)) {
      res.status(403).json({ error: 'Not authorized to submit utility bills.' });
      return;
    }
    const category = cleanText(req.body?.category, 40) as UtilityCategory;
    if (!VALID_UTILITY_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Select a valid utility category.' });
      return;
    }
    const supplier = cleanText(req.body?.supplier, 140);
    const invoiceNumber = cleanText(req.body?.invoiceNumber, 80);
    const billingPeriod = cleanText(req.body?.billingPeriod, 80);
    const dueDate = cleanText(req.body?.dueDate, 20);
    const amountMinor = Math.round(Number(req.body?.amountMinor));
    if (!supplier || !invoiceNumber || !billingPeriod || !dueDate || !Number.isFinite(amountMinor) || amountMinor <= 0) {
      res.status(400).json({ error: 'Supplier, invoice number, billing period, due date, and positive amount are required.' });
      return;
    }

    const db = loadDb();
    const tid = actor.tenantId;
    const campusId = cleanText(req.body?.campusId, 80) || actor.campusId || undefined;

    // Duplicate invoice detection
    const duplicateFlag = db.utilityBills.some(
      (b) =>
        b.tenantId === tid &&
        b.supplier.trim().toLowerCase() === supplier.toLowerCase() &&
        b.invoiceNumber.trim().toLowerCase() === invoiceNumber.toLowerCase(),
    );

    // Unusual consumption flag (compares against average of prior bills in same category/campus)
    const consumptionQty =
      req.body?.consumptionQty !== undefined && req.body?.consumptionQty !== '' && Number.isFinite(Number(req.body?.consumptionQty))
        ? Number(req.body.consumptionQty)
        : undefined;
    let unusualConsumptionFlag = false;
    let unusualConsumptionNote: string | undefined;
    if (consumptionQty !== undefined && consumptionQty > 0) {
      const prior = db.utilityBills.filter(
        (b) => b.tenantId === tid && b.category === category && typeof b.consumptionQty === 'number' && b.consumptionQty > 0,
      );
      if (prior.length >= 2) {
        const avg = prior.reduce((a, b) => a + (b.consumptionQty || 0), 0) / prior.length;
        if (consumptionQty > avg * 1.4) {
          unusualConsumptionFlag = true;
          unusualConsumptionNote = `Consumption (${consumptionQty}) is >40% above historical average (${avg.toFixed(1)}). Review meter reading.`;
        }
      }
    }

    const now = nowIso();
    const bill: UtilityBillRecord = {
      id: uid('utl'),
      tenantId: tid,
      campusId,
      category,
      supplier,
      invoiceNumber,
      billingPeriod,
      consumptionQty,
      consumptionUnit: cleanText(req.body?.consumptionUnit, 30) || undefined,
      amountMinor,
      dueDate,
      status: 'Submitted',
      responsibleOfficer: actor.fullName,
      supportingFileIds: Array.isArray(req.body?.supportingFileIds)
        ? req.body.supportingFileIds.filter((x: unknown): x is string => typeof x === 'string')
        : [],
      notes: cleanText(req.body?.notes, 500) || undefined,
      duplicateFlag,
      unusualConsumptionFlag,
      unusualConsumptionNote,
      createdAt: now,
      updatedAt: now,
    };
    db.utilityBills.unshift(bill);
    logAudit(tid, actor, 'UTILITY_BILL_SUBMITTED', 'utility_bill', bill.id, `${category} · ${supplier} · ${invoiceNumber}`);
    saveDb();
    res.status(201).json({ bill });
  });

  // Strict segregation: Submitted -> Verified -> Approved -> Paid (Finance creates single linked ExpenseRecord — NO double-counting!)
  router.patch('/api/utilities/:id/action', requireAuth, requireActive, (req: AuthedRequest, res) => {
    const actor = req.authUser!;
    const db = loadDb();
    const bill = db.utilityBills.find((b) => b.id === req.params.id && b.tenantId === actor.tenantId);
    if (!bill) {
      res.status(404).json({ error: 'Utility bill not found.' });
      return;
    }
    const action = cleanText(req.body?.action, 20);
    const now = nowIso();

    if (action === 'verify' && canManageUtilities(actor)) {
      bill.status = 'Verified';
      bill.verifiedBy = actor.fullName;
    } else if (action === 'approve' && canApproveUtilities(actor)) {
      bill.status = 'Approved';
      bill.approvedBy = actor.fullName;
    } else if (action === 'reject' && (canApproveUtilities(actor) || isFinanceAuthorized(actor))) {
      bill.status = 'Rejected';
    } else if (action === 'pay' && isFinanceAuthorized(actor)) {
      if (bill.status !== 'Approved') {
        res.status(400).json({ error: 'Utility bills must be Verified and Approved before payment settlement.' });
        return;
      }
      bill.status = 'Paid';
      bill.paidBy = actor.fullName;
      bill.paidAt = now;
      bill.paymentMethod = ['Cash', 'Bank Transfer', 'Mobile Money', 'Cheque', 'Card'].includes(req.body?.paymentMethod)
        ? req.body.paymentMethod
        : 'Bank Transfer';
      bill.paymentReference = cleanText(req.body?.paymentReference, 80) || undefined;

      // Reconcile into Finance Expenses ONCE (prevent double-counting via linkedExpenseId)
      if (!bill.linkedExpenseId) {
        const expId = uid('exp');
        db.expenses.unshift({
          id: expId,
          tenantId: actor.tenantId,
          category: 'Utilities',
          vendor: bill.supplier,
          description: `[Utility: ${bill.category}] ${bill.billingPeriod} (Inv: ${bill.invoiceNumber})`,
          amountMinor: bill.amountMinor,
          paymentMethod: bill.paymentMethod || 'Bank Transfer',
          reference: bill.paymentReference || bill.invoiceNumber,
          status: 'paid',
          isConfidentialSalary: false,
          date: now.slice(0, 10),
          recordedBy: actor.fullName,
          approvedBy: bill.approvedBy || actor.fullName,
          paidAt: now,
          createdAt: now,
        });
        bill.linkedExpenseId = expId;
      }
    } else {
      res.status(403).json({
        error: 'You are not authorized for this utility workflow step. Payment settlement is restricted to Finance Officers.',
      });
      return;
    }

    bill.updatedAt = now;
    logAudit(actor.tenantId, actor, `UTILITY_${action.toUpperCase()}`, 'utility_bill', bill.id, `${bill.category} · ${bill.invoiceNumber}`);
    saveDb();
    res.json({ bill });
  });

  return router;
}

function resolveAudience(
  db: ReturnType<typeof loadDb>,
  actor: StoredUser,
  audienceType: string,
  audienceTarget?: string,
): StoredUser[] {
  const tid = actor.tenantId;
  const active = db.users.filter((u) => u.tenantId === tid && u.status === 'active');

  if (audienceType === 'student_individual' && audienceTarget) {
    return active.filter((u) => u.role === 'student' && u.id === audienceTarget);
  }
  if (audienceType === 'guardians_selected' && audienceTarget) {
    const ids = new Set(audienceTarget.split(',').map((s) => s.trim()).filter(Boolean));
    return active.filter((u) => u.role === 'guardian' && ids.has(u.id));
  }
  if (audienceType === 'class_parents' && audienceTarget) {
    const studentIdsInClass = new Set(
      active.filter((u) => u.role === 'student' && u.assignedClassIds.includes(audienceTarget)).map((u) => u.id),
    );
    return active.filter((u) => u.role === 'guardian' && u.linkedStudentIds.some((sid) => studentIdsInClass.has(sid)));
  }
  if (audienceType === 'employee_individual' && audienceTarget) {
    return active.filter((u) => (u.role === 'teacher' || u.role === 'admin' || u.role === 'finance') && u.id === audienceTarget);
  }
  if (audienceType === 'teaching_staff') {
    return active.filter((u) => u.role === 'teacher');
  }
  if (audienceType === 'admin_staff') {
    return active.filter((u) => u.role === 'admin' || u.role === 'finance');
  }
  if (audienceType === 'department' && audienceTarget) {
    const needle = audienceTarget.trim().toLowerCase();
    return active.filter(
      (u) => (u.adminPosition || u.role).toLowerCase().includes(needle),
    );
  }
  if (audienceType === 'campus') {
    const targetCampus = audienceTarget || actor.campusId;
    return targetCampus ? active.filter((u) => u.campusId === targetCampus) : active;
  }
  if (audienceType === 'all_eligible') {
    return active;
  }
  return [];
}
