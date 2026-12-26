import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  cleanText,
  computeInvoiceBalance,
  generateInstitutionCode,
  getTeacherClassIds,
  getTeacherSubjectIdsForClass,
  hashPassword,
  isExecutiveAdmin,
  isFinanceAuthorized,
  isIdentityVerifier,
  isValidEmail,
  loadDb,
  logAudit,
  nowIso,
  readPrivateFile,
  sanitizeCsvCell,
  sanitizeFile,
  sanitizeUser,
  saveDb,
  signToken,
  uid,
  verifyPassword,
  verifyToken,
  writePrivateFile,
  type StoredUser,
} from './server/store.ts';
import { createStudentPortalRouter } from './server/studentRoutes.ts';
import { createGuardianPortalRouter } from './server/guardianRoutes.ts';
import { createExecutiveRouter } from './server/executiveRoutes.ts';
import { createOperationsCenterRouter } from './server/operationsCenterRoutes.ts';
import { createRequestGatewayRouter } from './server/requestGatewayRoutes.ts';
import type {
  AdminPosition,
  LessonPlanStatus,
  PortalRole,
  ThemeId,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'audio/mpeg',
  'audio/wav',
  'audio/mp4',
  'video/mp4',
  'video/webm',
  'text/plain',
  'text/csv',
]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_THEMES = new Set<ThemeId>(['burgundy', 'teal', 'blue', 'green']);
const ALLOWED_ROLES = new Set<PortalRole>(['student', 'admin', 'teacher', 'finance', 'guardian']);
const ALLOWED_ADMIN_POSITIONS = new Set<AdminPosition>([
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
]);

const LESSON_TRANSITIONS: Record<LessonPlanStatus, LessonPlanStatus[]> = {
  Draft: ['Submitted', 'Archived'],
  Submitted: ['Reviewed', 'Draft'],
  Reviewed: ['Approved', 'Draft'],
  Approved: ['Published', 'Draft'],
  Published: ['Archived'],
  Archived: ['Draft'],
};

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  const db = loadDb();
  const user = db.users.find((u) => u.id === payload.uid && u.tenantId === payload.tid);
  if (!user) {
    res.status(401).json({ error: 'Account not found for this institution.' });
    return;
  }
  if (user.status === 'suspended' || user.status === 'rejected') {
    res.status(403).json({ error: 'Your account access has been restricted by your institution.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireActive(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.authUser.status !== 'active') {
    res.status(403).json({
      error:
        'Your account is awaiting institutional verification. An authorized administrator must approve your access first.',
    });
    return;
  }
  next();
}

function requireExecutive(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || !isExecutiveAdmin(req.authUser)) {
    res.status(403).json({ error: 'Authorized leadership or registrar permissions required.' });
    return;
  }
  next();
}

function requireFinance(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || !isFinanceAuthorized(req.authUser)) {
    res.status(403).json({ error: 'Authorized finance officer permissions required.' });
    return;
  }
  next();
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '12mb' }));

// Baseline security headers (avoiding X-Frame-Options for AI Studio preview iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ---------------------------------------------------------------------------
// PUBLIC ENDPOINTS (Zero sensitive institutional data exposed)
// ---------------------------------------------------------------------------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'EduPACE API' });
});

function ensureSampleIventureWorkspace() {
  const db = loadDb();
  let inst = db.institutions.find((i) => i.code === 'IVENTURE');
  if (!inst) {
    inst = {
      id: 'inst_iventure_sample',
      code: 'IVENTURE',
      name: 'iVenture Academy',
      tagline: 'McKinnon Road, Nakasero',
      currency: 'UGX',
      curriculum: 'International & National Hybrid',
      theme: 'teal',
      primaryColor: '#0F766E',
      verificationStatus: 'self_attested_pending',
      contactEmail: 'clarisa.ananura@iventureacademy.edu',
      contactPhone: '+256 700 000 000',
      address: 'McKinnon Road, Nakasero, Kampala',
      enabledModules: {
        library: false,
        nurse: false,
        boarding: false,
        transport: false,
        catering: false,
        procurement: false,
        inventory: false,
        hr: false,
        maintenance: false,
      },
      academicPolicy: {
        passMarkPct: 50,
        masteryThresholdPct: 80,
        interventionThresholdPct: 50,
        minimumAssessmentsRequired: 1,
        aceCurriculumEnabled: false,
        examWeightPct: 60,
        courseworkWeightPct: 40,
        creditsRequiredForPromotion: 0,
        retakeMaxPct: 49,
        updatedAt: nowIso(),
      },
      policies: {
        attendanceThresholdPct: 85,
        lessonPlanApprovalRequired: true,
        allowGuardianPayments: true,
        academicPolicySummary: '',
        safeguardingPolicySummary: '',
      },
      createdAt: nowIso(),
    };
    db.institutions.push(inst);
    saveDb();
  } else if (inst.theme !== 'teal') {
    inst.theme = 'teal';
    inst.primaryColor = '#0F766E';
    saveDb();
  }
  return inst;
}

// Tester sign-in via Gmail / Work Email / Apple (scoped strictly to the iVenture Academy sandbox)
app.post('/api/auth/provider-login', (req, res) => {
  const email = cleanText(req.body?.email, 160).toLowerCase();
  const provider = cleanText(req.body?.provider, 30) || 'work';
  const role = (cleanText(req.body?.role, 20) as PortalRole) || 'admin';
  const fullName = cleanText(req.body?.fullName, 120) || 'Mrs. Clarisa Ananura';
  const adminPosition =
    role === 'admin'
      ? ((cleanText(req.body?.adminPosition, 60) as AdminPosition) || 'Rector / CEO')
      : undefined;

  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address to continue.' });
    return;
  }
  if (!ALLOWED_ROLES.has(role)) {
    res.status(400).json({ error: 'Invalid portal gateway selected.' });
    return;
  }
  if (role === 'admin' && adminPosition && !ALLOWED_ADMIN_POSITIONS.has(adminPosition)) {
    res.status(400).json({ error: 'Invalid administrator position.' });
    return;
  }

  const db = loadDb();
  const inst = ensureSampleIventureWorkspace();

  let user = db.users.find((u) => u.tenantId === inst.id && u.email === email);
  if (!user) {
    // Store an unguessable random hash for tester provider accounts (password sign-in unused unless explicitly registered)
    const { hash, salt } = hashPassword(uid('prov'));
    user = {
      id: uid('usr'),
      tenantId: inst.id,
      email,
      fullName,
      role,
      adminPosition,
      status: 'active',
      phone: inst.contactPhone,
      assignedClassIds: [],
      assignedSubjectIds: [],
      linkedStudentIds: [],
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: nowIso(),
      verifiedAt: nowIso(),
    };
    db.users.push(user);
    logAudit(
      inst.id,
      user,
      'TESTER_PROVIDER_SIGNIN',
      'user',
      user.id,
      `Tester sign-in via ${provider} into ${inst.name} (${role})`,
    );
    saveDb();
  } else {
    user.fullName = fullName || user.fullName;
    user.role = role;
    user.adminPosition = role === 'admin' ? adminPosition : undefined;
    user.status = 'active';
    saveDb();
  }

  const token = signToken(user);
  res.json({ token, user: sanitizeUser(user), institution: inst });
});

// Strict Portal Isolation: authenticated sessions cannot switch roles directly.
app.post('/api/auth/sandbox-switch', requireAuth, (_req, res) => {
  res.status(403).json({
    error: 'Portal isolation is enforced. Please sign out and authenticate independently into another role.',
  });
});

app.get('/api/public/institutions', (_req, res) => {
  const db = loadDb();
  const list = db.institutions.map((inst) => ({
    id: inst.id,
    code: inst.code,
    name: inst.name,
    tagline: inst.tagline,
    theme: inst.theme,
    curriculum: inst.curriculum,
    publishedPages: db.cmsPages
      .filter((p) => p.tenantId === inst.id && p.status === 'Published')
      .map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        section: p.section,
        content: p.content,
        publishedAt: p.publishedAt,
      })),
  }));
  res.json({ institutions: list });
});

app.get('/api/public/institution/:code/classes', (req, res) => {
  const db = loadDb();
  const code = cleanText(req.params.code, 40).toUpperCase();
  const inst = db.institutions.find((i) => i.code.toUpperCase() === code);
  if (!inst) {
    res.status(404).json({ error: 'Institution code not found.' });
    return;
  }
  const classes = db.classes
    .filter((c) => c.tenantId === inst.id && !c.archived)
    .map((c) => ({ id: c.id, name: c.name, stream: c.stream, level: c.level }));
  res.json({
    institution: { id: inst.id, code: inst.code, name: inst.name, theme: inst.theme },
    classes,
  });
});

app.post('/api/public/pilot-inquiry', (req, res) => {
  const institutionName = cleanText(req.body?.institutionName, 160);
  const contactName = cleanText(req.body?.contactName, 120);
  const email = cleanText(req.body?.email, 160).toLowerCase();
  const phone = cleanText(req.body?.phone, 60);
  const studentCount = cleanText(req.body?.studentCount, 60);
  const message = cleanText(req.body?.message, 1500);

  if (!institutionName || !contactName || !isValidEmail(email)) {
    res.status(400).json({ error: 'Institution name, contact name, and a valid email are required.' });
    return;
  }

  const db = loadDb();
  const inquiry = {
    id: uid('pil'),
    institutionName,
    contactName,
    email,
    phone,
    studentCount,
    message,
    createdAt: nowIso(),
  };
  db.pilotInquiries.unshift(inquiry);
  saveDb();
  res.status(201).json({ inquiry });
});

// ---------------------------------------------------------------------------
// INSTITUTION ONBOARDING & AUTHENTICATION
// ---------------------------------------------------------------------------

app.post('/api/institutions/register', (req, res) => {
  const institutionName = cleanText(req.body?.institutionName, 160);
  const tagline = cleanText(req.body?.tagline, 200);
  const curriculum = cleanText(req.body?.curriculum, 160) || 'Custom Curriculum';
  const currency = cleanText(req.body?.currency, 10).toUpperCase() || 'USD';
  const theme: ThemeId = 'burgundy';
  const address = cleanText(req.body?.address, 240);
  const contactPhone = cleanText(req.body?.contactPhone, 60);

  const fullName = cleanText(req.body?.fullName, 120);
  const email = cleanText(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const adminPosition = (cleanText(req.body?.adminPosition, 60) as AdminPosition) || 'Rector / CEO';

  if (!institutionName || institutionName.length < 2) {
    res.status(400).json({ error: 'Please provide your institution name.' });
    return;
  }
  if (!fullName || !isValidEmail(email)) {
    res.status(400).json({ error: 'Full name and a valid administrator email are required.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }
  if (!ALLOWED_THEMES.has(theme)) {
    res.status(400).json({ error: 'Invalid theme selection.' });
    return;
  }
  if (!ALLOWED_ADMIN_POSITIONS.has(adminPosition)) {
    res.status(400).json({ error: 'Invalid administrator position.' });
    return;
  }

  const db = loadDb();
  const themeColors: Record<ThemeId, string> = {
    burgundy: '#7A2540',
    teal: '#0F766E',
    blue: '#2563EB',
    green: '#28734A',
  };

  let code = generateInstitutionCode(institutionName);
  while (db.institutions.some((i) => i.code === code)) {
    code = generateInstitutionCode(institutionName);
  }

  const institutionId = uid('inst');
  const institution = {
    id: institutionId,
    code,
    name: institutionName,
    tagline,
    currency,
    curriculum,
    theme,
    primaryColor: themeColors[theme],
    verificationStatus: 'self_attested_pending' as const,
    contactEmail: email,
    contactPhone,
    address,
    policies: {
      attendanceThresholdPct: 85,
      lessonPlanApprovalRequired: true,
      allowGuardianPayments: true,
      academicPolicySummary: '',
      safeguardingPolicySummary: '',
    },
    createdAt: nowIso(),
  };

  const { hash, salt } = hashPassword(password);
  const founder: StoredUser = {
    id: uid('usr'),
    tenantId: institutionId,
    email,
    fullName,
    role: 'admin',
    adminPosition,
    status: 'active', // Founder initializes their own empty institution workspace
    phone: contactPhone,
    assignedClassIds: [],
    assignedSubjectIds: [],
    linkedStudentIds: [],
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: nowIso(),
    verifiedAt: nowIso(),
  };

  db.institutions.push(institution);
  db.users.push(founder);
  logAudit(
    institutionId,
    founder,
    'INSTITUTION_CREATED',
    'institution',
    institutionId,
    `Created empty workspace for ${institutionName} (${code})`,
  );
  saveDb();

  const token = signToken(founder);
  res.status(201).json({ token, user: sanitizeUser(founder), institution });
});

app.post('/api/auth/register', (req, res) => {
  const institutionCode = cleanText(req.body?.institutionCode, 40).toUpperCase();
  const role = cleanText(req.body?.role, 20) as PortalRole;
  const fullName = cleanText(req.body?.fullName, 120);
  const email = cleanText(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const phone = cleanText(req.body?.phone, 60);
  const adminPosition = cleanText(req.body?.adminPosition, 60) as AdminPosition;

  if (!ALLOWED_ROLES.has(role)) {
    res.status(400).json({ error: 'Invalid portal role selected.' });
    return;
  }
  if (!institutionCode) {
    res.status(400).json({ error: 'Please provide your institution code.' });
    return;
  }
  if (!fullName || !isValidEmail(email)) {
    res.status(400).json({ error: 'Full name and a valid email address are required.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }
  if (role === 'admin' && !ALLOWED_ADMIN_POSITIONS.has(adminPosition)) {
    res.status(400).json({ error: 'Please select a valid institutional administrator position.' });
    return;
  }

  const db = loadDb();
  const inst = db.institutions.find((i) => i.code.toUpperCase() === institutionCode);
  if (!inst) {
    res.status(404).json({ error: 'Institution code not found. Check the code provided by your school.' });
    return;
  }
  const existing = db.users.find((u) => u.tenantId === inst.id && u.email === email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists in this institution.' });
    return;
  }

  const requestedClassId = cleanText(req.body?.requestedClassId, 100);
  if (requestedClassId && !db.classes.some((c) => c.id === requestedClassId && c.tenantId === inst.id)) {
    res.status(400).json({ error: 'Selected class does not belong to this institution.' });
    return;
  }

  const { hash, salt } = hashPassword(password);
  const incomingBio = req.body?.bioData && typeof req.body.bioData === 'object' ? req.body.bioData : undefined;
  const incomingGuardianBio =
    role === 'guardian' && req.body?.guardianBio && typeof req.body.guardianBio === 'object'
      ? req.body.guardianBio
      : undefined;
  const user: StoredUser = {
    id: uid('usr'),
    tenantId: inst.id,
    email,
    fullName,
    role,
    adminPosition: role === 'admin' ? adminPosition : undefined,
    // Selecting a role NEVER automatically grants active permissions
    status: 'pending',
    emailVerified: false,
    phone,
    dateOfBirth: cleanText(req.body?.dateOfBirth, 40) || undefined,
    nationalIdRef: cleanText(req.body?.nationalIdRef, 80) || undefined,
    guardianName: cleanText(req.body?.guardianName, 120) || undefined,
    guardianPhone: cleanText(req.body?.guardianPhone, 60) || undefined,
    guardianEmail: cleanText(req.body?.guardianEmail, 160).toLowerCase() || undefined,
    previousSchool: cleanText(req.body?.previousSchool, 160) || undefined,
    requestedClassId: requestedClassId || undefined,
    bioData: incomingBio
      ? {
          firstName: cleanText(incomingBio.firstName, 80) || undefined,
          middleName: cleanText(incomingBio.middleName, 80) || undefined,
          surname: cleanText(incomingBio.surname, 80) || undefined,
          preferredName: cleanText(incomingBio.preferredName, 80) || undefined,
          gender: cleanText(incomingBio.gender, 40) || undefined,
          nationality: cleanText(incomingBio.nationality, 80) || undefined,
          residentialAddress: cleanText(incomingBio.residentialAddress, 240) || undefined,
          emailType: ['personal', 'school', 'guardian'].includes(incomingBio.emailType)
            ? incomingBio.emailType
            : 'personal',
          previousCurriculum: cleanText(incomingBio.previousCurriculum, 120) || undefined,
          requestedAcademicYear: cleanText(incomingBio.requestedAcademicYear, 60) || undefined,
          guardians: Array.isArray(incomingBio.guardians)
            ? incomingBio.guardians.slice(0, 6).map((g: any) => ({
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
              })).filter((g: any) => g.fullName.length > 0)
            : [],
        }
      : undefined,
    guardianBio: incomingGuardianBio
      ? {
          preferredName: cleanText(incomingGuardianBio.preferredName, 80) || undefined,
          relationship: cleanText(incomingGuardianBio.relationship, 80) || 'Parent / Guardian',
          residentialAddress: cleanText(incomingGuardianBio.residentialAddress, 240) || undefined,
          emergencyContact: cleanText(incomingGuardianBio.emergencyContact, 120) || undefined,
          occupation: cleanText(incomingGuardianBio.occupation, 100) || undefined,
          emailType: incomingGuardianBio.emailType === 'work' ? 'work' : 'personal',
          communicationPrefs: {
            inApp: incomingGuardianBio.communicationPrefs?.inApp !== false,
            academicAlerts: incomingGuardianBio.communicationPrefs?.academicAlerts !== false,
            attendanceAlerts: incomingGuardianBio.communicationPrefs?.attendanceAlerts !== false,
            feeReminders: incomingGuardianBio.communicationPrefs?.feeReminders !== false,
            preferredChannel: ['in_app', 'phone', 'email'].includes(
              incomingGuardianBio.communicationPrefs?.preferredChannel,
            )
              ? incomingGuardianBio.communicationPrefs.preferredChannel
              : 'in_app',
          },
          draftSavedAt: nowIso(),
        }
      : undefined,
    assignedClassIds: [],
    assignedSubjectIds: [],
    linkedStudentIds: [],
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: nowIso(),
  };

  db.users.push(user);
  logAudit(
    inst.id,
    user,
    'APPLICATION_SUBMITTED',
    'user',
    user.id,
    `New ${role}${user.adminPosition ? ` (${user.adminPosition})` : ''} registration awaiting verification`,
  );
  saveDb();

  const token = signToken(user);
  res.status(201).json({ token, user: sanitizeUser(user), institution: inst });
});

app.post('/api/auth/login', (req, res) => {
  const institutionCode = cleanText(req.body?.institutionCode, 40).toUpperCase();
  const email = cleanText(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const requestedRole = cleanText(req.body?.role, 20) as PortalRole;

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const db = loadDb();
  let user: StoredUser | undefined;
  let inst = institutionCode
    ? db.institutions.find((i) => i.code.toUpperCase() === institutionCode)
    : undefined;

  if (institutionCode) {
    if (!inst) {
      res.status(401).json({ error: 'Invalid institution code or credentials.' });
      return;
    }
    user = db.users.find((u) => u.tenantId === inst!.id && u.email === email);
  } else {
    const matches = db.users.filter((u) => u.email === email);
    if (matches.length > 1) {
      res.status(400).json({ error: 'Multiple institutions match this email. Please enter your institution code.' });
      return;
    }
    user = matches[0];
    if (user) {
      inst = db.institutions.find((i) => i.id === user!.tenantId);
    }
  }

  if (!user || !inst || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
    res.status(401).json({ error: 'Invalid credentials. Please check your details and try again.' });
    return;
  }

  if (user.status === 'suspended' || user.status === 'rejected') {
    res.status(403).json({ error: 'This account is suspended or was not approved by the institution.' });
    return;
  }

  // Enforce gateway role consistency (cannot log into Admin portal using Student credentials)
  if (requestedRole && ALLOWED_ROLES.has(requestedRole)) {
    const isFinanceMatch =
      requestedRole === 'finance' && (user.role === 'finance' || user.adminPosition === 'Finance Officer');
    if (user.role !== requestedRole && !isFinanceMatch) {
      res.status(403).json({
        error: `This account is registered for the ${user.role} portal, not the ${requestedRole} gateway.`,
      });
      return;
    }
  }

  const token = signToken(user);
  res.json({ token, user: sanitizeUser(user), institution: inst });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.authUser!;
  const institution = db.institutions.find((i) => i.id === user.tenantId);
  if (!institution) {
    res.status(404).json({ error: 'Institution not found.' });
    return;
  }
  const uploadedFiles = db.files
    .filter((f) => f.tenantId === user.tenantId && f.ownerUserId === user.id)
    .map(sanitizeFile);
  res.json({ user: sanitizeUser(user), institution, myFiles: uploadedFiles });
});

// ---------------------------------------------------------------------------
// PRIVATE FILE STORAGE (RBAC & Tenant Isolated)
// ---------------------------------------------------------------------------

app.post('/api/files/upload', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const category = cleanText(req.body?.category, 40);
  const originalName = cleanText(req.body?.originalName, 180).replace(/[/\\:*?"<>|]/g, '_');
  const mimeType = cleanText(req.body?.mimeType, 120).toLowerCase();
  const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
  const relatedEntityId = cleanText(req.body?.relatedEntityId, 100) || undefined;

  const allowedCategories = new Set([
    'student_photo',
    'academic_document',
    'identity_document',
    'lesson_attachment',
    'assignment_submission',
    'course_material',
    'message_attachment',
    'notebook_attachment',
    'payment_evidence',
    'form_attachment',
    'cms_media',
  ]);
  if (!allowedCategories.has(category)) {
    res.status(400).json({ error: 'Invalid file category.' });
    return;
  }
  if (!originalName || !ALLOWED_MIME_TYPES.has(mimeType)) {
    res.status(400).json({
      error: 'Unsupported file type. Allowed: JPEG, PNG, WebP, PDF, DOC, DOCX, TXT, CSV.',
    });
    return;
  }
  // Pending users can only upload their own registration photo/documents
  if (
    user.status !== 'active' &&
    !['student_photo', 'academic_document', 'identity_document'].includes(category)
  ) {
    res.status(403).json({ error: 'Account verification required to upload this file type.' });
    return;
  }

  const stripped = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  if (!stripped) {
    res.status(400).json({ error: 'Missing file content.' });
    return;
  }
  const buffer = Buffer.from(stripped, 'base64');
  if (!buffer.length || buffer.length > MAX_UPLOAD_BYTES) {
    res.status(400).json({ error: 'File size must be between 1 byte and 5 MB.' });
    return;
  }

  const db = loadDb();
  const fileId = uid('fil');
  const storageName = `${fileId}.bin`;
  try {
    writePrivateFile(user.tenantId, storageName, buffer);
  } catch (err) {
    console.error('File write failed:', err);
    res.status(500).json({ error: 'Failed to store uploaded file securely.' });
    return;
  }

  const isPrivateSensitive = category === 'identity_document';
  const record = {
    id: fileId,
    tenantId: user.tenantId,
    ownerUserId: user.id,
    category: category as
      | 'student_photo'
      | 'academic_document'
      | 'identity_document'
      | 'lesson_attachment'
      | 'assignment_submission'
      | 'cms_media',
    originalName,
    mimeType,
    sizeBytes: buffer.length,
    isPrivateSensitive,
    relatedEntityId,
    storageName,
    createdAt: nowIso(),
  };
  db.files.push(record);
  if (category === 'student_photo') {
    user.photoFileId = fileId;
  }
  logAudit(
    user.tenantId,
    user,
    'FILE_UPLOADED',
    'file',
    fileId,
    `Uploaded ${category}${isPrivateSensitive ? ' (sensitive, private)' : ''}: ${originalName}`,
  );
  saveDb();

  res.status(201).json({ file: sanitizeFile(record) });
});

app.get('/api/files/:id', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const file = db.files.find((f) => f.id === req.params.id && f.tenantId === user.tenantId);
  if (!file) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }

  const isOwner = file.ownerUserId === user.id;
  let allowed = isOwner;

  if (!allowed && user.status === 'active') {
    if (file.isPrivateSensitive || file.category === 'identity_document') {
      // Strictly restricted to authorized verification personnel (Registrar / Head Teacher)
      // NEVER exposed to Finance, Teachers, Students, Guardians, or general leadership without verification scope
      allowed = isIdentityVerifier(user);
    } else if (file.category === 'academic_document' || file.category === 'student_photo') {
      allowed = isExecutiveAdmin(user) || (user.role === 'teacher' && getTeacherClassIds(db, user).length > 0);
    } else if (file.category === 'lesson_attachment' || file.category === 'cms_media') {
      allowed = true;
    } else if (file.category === 'course_material') {
      const mat = db.courseMaterials.find(
        (m) => m.tenantId === user.tenantId && m.fileIds.includes(file.id),
      );
      if (mat) {
        if (user.role === 'student') {
          allowed =
            mat.status === 'Published' &&
            (mat.audience === 'all' || mat.audience === 'students') &&
            (!mat.classId || user.assignedClassIds.includes(mat.classId));
        } else if (user.role === 'guardian') {
          const childClasses = new Set(
            db.users
              .filter((u) => u.tenantId === user.tenantId && user.linkedStudentIds.includes(u.id))
              .flatMap((u) => u.assignedClassIds),
          );
          allowed =
            mat.status === 'Published' &&
            (mat.audience === 'all' || mat.audience === 'students') &&
            (!mat.classId || childClasses.has(mat.classId));
        } else {
          allowed = isExecutiveAdmin(user) || user.role === 'teacher';
        }
      }
    } else if (file.category === 'message_attachment') {
      const msg = db.messages.find(
        (m) =>
          m.tenantId === user.tenantId &&
          m.fileIds.includes(file.id) &&
          (m.senderId === user.id || m.recipientId === user.id),
      );
      allowed = Boolean(msg);
    } else if (file.category === 'payment_evidence') {
      allowed = isFinanceAuthorized(user) || isExecutiveAdmin(user);
    } else if (file.category === 'form_attachment') {
      allowed = isExecutiveAdmin(user);
    } else if (file.category === 'assignment_submission') {
      const sub = db.submissions.find(
        (s) => s.tenantId === user.tenantId && s.fileIds.includes(file.id),
      );
      if (sub) {
        allowed =
          sub.studentId === user.id ||
          sub.teacherId === user.id ||
          isExecutiveAdmin(user) ||
          (user.role === 'guardian' && user.linkedStudentIds.includes(sub.studentId));
      }
    }
  }

  if (!allowed) {
    res.status(403).json({ error: 'You are not authorized to access this private file.' });
    return;
  }

  const buffer = readPrivateFile(file.tenantId, file.storageName);
  if (!buffer) {
    res.status(404).json({ error: 'Stored file object unavailable.' });
    return;
  }

  const isSafeImage = ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimeType);
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader(
    'Content-Disposition',
    `${isSafeImage ? 'inline' : 'attachment'}; filename="${file.originalName.replace(/"/g, '')}"`,
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(buffer);
});

// ---------------------------------------------------------------------------
// INSTITUTION SETTINGS, CAMPUSES & ACADEMIC STRUCTURE
// ---------------------------------------------------------------------------

app.get('/api/institution', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const db = loadDb();
  const inst = db.institutions.find((i) => i.id === req.authUser!.tenantId);
  if (!inst) {
    res.status(404).json({ error: 'Institution not found.' });
    return;
  }
  res.json({ institution: inst });
});

app.patch('/api/institution', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.authUser!;
  const inst = db.institutions.find((i) => i.id === user.tenantId);
  if (!inst) {
    res.status(404).json({ error: 'Institution not found.' });
    return;
  }

  if (typeof req.body?.name === 'string' && req.body.name.trim()) {
    inst.name = cleanText(req.body.name, 160);
  }
  if (typeof req.body?.tagline === 'string') inst.tagline = cleanText(req.body.tagline, 200);
  if (typeof req.body?.curriculum === 'string') inst.curriculum = cleanText(req.body.curriculum, 160);
  if (typeof req.body?.currency === 'string' && req.body.currency.trim()) {
    inst.currency = cleanText(req.body.currency, 10).toUpperCase();
  }
  if (typeof req.body?.contactEmail === 'string' && isValidEmail(req.body.contactEmail)) {
    inst.contactEmail = cleanText(req.body.contactEmail, 160).toLowerCase();
  }
  if (typeof req.body?.contactPhone === 'string') inst.contactPhone = cleanText(req.body.contactPhone, 60);
  if (typeof req.body?.address === 'string') inst.address = cleanText(req.body.address, 240);

  if (typeof req.body?.theme === 'string' && ALLOWED_THEMES.has(req.body.theme as ThemeId)) {
    inst.theme = req.body.theme as ThemeId;
    const themeColors: Record<ThemeId, string> = {
      burgundy: '#7A2540',
      teal: '#0F766E',
      blue: '#2563EB',
      green: '#28734A',
    };
    inst.primaryColor = themeColors[inst.theme];
  }

  if (req.body?.policies && typeof req.body.policies === 'object') {
    const p = req.body.policies;
    if (typeof p.attendanceThresholdPct === 'number') {
      inst.policies.attendanceThresholdPct = Math.max(0, Math.min(100, Math.round(p.attendanceThresholdPct)));
    }
    if (typeof p.lessonPlanApprovalRequired === 'boolean') {
      inst.policies.lessonPlanApprovalRequired = p.lessonPlanApprovalRequired;
    }
    if (typeof p.allowGuardianPayments === 'boolean') {
      inst.policies.allowGuardianPayments = p.allowGuardianPayments;
    }
    if (typeof p.academicPolicySummary === 'string') {
      inst.policies.academicPolicySummary = cleanText(p.academicPolicySummary, 2000);
    }
    if (typeof p.safeguardingPolicySummary === 'string') {
      inst.policies.safeguardingPolicySummary = cleanText(p.safeguardingPolicySummary, 2000);
    }
  }

  logAudit(user.tenantId, user, 'INSTITUTION_UPDATED', 'institution', inst.id, 'Updated institutional profile/policies');
  saveDb();
  res.json({ institution: inst });
});

app.get('/api/campuses', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const db = loadDb();
  const campuses = db.campuses.filter((c) => c.tenantId === req.authUser!.tenantId);
  res.json({ campuses });
});

app.post('/api/campuses', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const name = cleanText(req.body?.name, 120);
  const code = cleanText(req.body?.code, 20).toUpperCase() || name.slice(0, 3).toUpperCase();
  const location = cleanText(req.body?.location, 200);
  if (!name) {
    res.status(400).json({ error: 'Campus name is required.' });
    return;
  }
  const db = loadDb();
  const campus = { id: uid('cmp'), tenantId: user.tenantId, name, code, location, createdAt: nowIso() };
  db.campuses.push(campus);
  logAudit(user.tenantId, user, 'CAMPUS_CREATED', 'campus', campus.id, `Created campus ${name}`);
  saveDb();
  res.status(201).json({ campus });
});

app.delete('/api/campuses/:id', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const idx = db.campuses.findIndex((c) => c.id === req.params.id && c.tenantId === user.tenantId);
  if (idx === -1) {
    res.status(404).json({ error: 'Campus not found.' });
    return;
  }
  const [removed] = db.campuses.splice(idx, 1);
  logAudit(user.tenantId, user, 'CAMPUS_REMOVED', 'campus', removed.id, `Removed campus ${removed.name}`);
  saveDb();
  res.json({ ok: true });
});

app.get('/api/academic-years', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const db = loadDb();
  const academicYears = db.academicYears.filter((y) => y.tenantId === req.authUser!.tenantId);
  res.json({ academicYears });
});

app.post('/api/academic-years', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const name = cleanText(req.body?.name, 80);
  const startDate = cleanText(req.body?.startDate, 30);
  const endDate = cleanText(req.body?.endDate, 30);
  const rawTerms = Array.isArray(req.body?.terms) ? req.body.terms : [];
  if (!name || !startDate || !endDate) {
    res.status(400).json({ error: 'Academic year name, start date, and end date are required.' });
    return;
  }
  const terms = rawTerms
    .map((t: { name?: string; startDate?: string; endDate?: string }) => ({
      id: uid('trm'),
      name: cleanText(t?.name, 60),
      startDate: cleanText(t?.startDate, 30),
      endDate: cleanText(t?.endDate, 30),
    }))
    .filter((t: { name: string }) => t.name);

  const db = loadDb();
  const isCurrent = Boolean(req.body?.isCurrent) || !db.academicYears.some((y) => y.tenantId === user.tenantId);
  if (isCurrent) {
    db.academicYears
      .filter((y) => y.tenantId === user.tenantId)
      .forEach((y) => {
        y.isCurrent = false;
      });
  }
  const year = {
    id: uid('yr'),
    tenantId: user.tenantId,
    name,
    startDate,
    endDate,
    terms,
    isCurrent,
    createdAt: nowIso(),
  };
  db.academicYears.push(year);
  logAudit(user.tenantId, user, 'ACADEMIC_YEAR_CREATED', 'academic_year', year.id, `Created ${name}`);
  saveDb();
  res.status(201).json({ academicYear: year });
});

// ---------------------------------------------------------------------------
// CLASSES, SUBJECTS & ALLOCATIONS
// ---------------------------------------------------------------------------

app.get('/api/classes', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  let classes = db.classes.filter((c) => c.tenantId === user.tenantId);

  if (user.role === 'teacher') {
    const allowed = new Set(getTeacherClassIds(db, user));
    classes = classes.filter((c) => allowed.has(c.id));
  } else if (user.role === 'student') {
    const allowed = new Set(user.assignedClassIds);
    classes = classes.filter((c) => allowed.has(c.id));
  } else if (user.role === 'guardian') {
    const childClasses = new Set(
      db.users
        .filter((u) => u.tenantId === user.tenantId && user.linkedStudentIds.includes(u.id))
        .flatMap((u) => u.assignedClassIds),
    );
    classes = classes.filter((c) => childClasses.has(c.id));
  }

  const enriched = classes.map((c) => ({
    ...c,
    studentCount: db.users.filter(
      (u) => u.tenantId === user.tenantId && u.role === 'student' && u.assignedClassIds.includes(c.id),
    ).length,
    subjectCount: db.allocations.filter((a) => a.tenantId === user.tenantId && a.classId === c.id).length,
  }));
  res.json({ classes: enriched });
});

app.post('/api/classes', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const name = cleanText(req.body?.name, 100);
  const stream = cleanText(req.body?.stream, 60) || undefined;
  const level = cleanText(req.body?.level, 60) || undefined;
  const campusId = cleanText(req.body?.campusId, 80) || undefined;
  const academicYearId = cleanText(req.body?.academicYearId, 80) || undefined;
  const capacity = Number(req.body?.capacity) || undefined;
  if (!name) {
    res.status(400).json({ error: 'Class name is required.' });
    return;
  }
  const db = loadDb();
  const schoolClass = {
    id: uid('cls'),
    tenantId: user.tenantId,
    campusId,
    academicYearId,
    name,
    stream,
    level,
    capacity,
    archived: false,
    createdAt: nowIso(),
  };
  db.classes.push(schoolClass);
  logAudit(user.tenantId, user, 'CLASS_CREATED', 'class', schoolClass.id, `Created class ${name}`);
  saveDb();
  res.status(201).json({ schoolClass });
});

app.patch('/api/classes/:id', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const cls = db.classes.find((c) => c.id === req.params.id && c.tenantId === user.tenantId);
  if (!cls) {
    res.status(404).json({ error: 'Class not found.' });
    return;
  }
  if (typeof req.body?.name === 'string' && req.body.name.trim()) cls.name = cleanText(req.body.name, 100);
  if (typeof req.body?.stream === 'string') cls.stream = cleanText(req.body.stream, 60) || undefined;
  if (typeof req.body?.level === 'string') cls.level = cleanText(req.body.level, 60) || undefined;
  if (typeof req.body?.archived === 'boolean') cls.archived = req.body.archived;
  if (typeof req.body?.capacity === 'number') cls.capacity = Math.max(1, Math.round(req.body.capacity));
  logAudit(user.tenantId, user, 'CLASS_UPDATED', 'class', cls.id, `Updated class ${cls.name}`);
  saveDb();
  res.json({ schoolClass: cls });
});

app.get('/api/classes/:id/workspace', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const cls = db.classes.find((c) => c.id === req.params.id && c.tenantId === user.tenantId);
  if (!cls) {
    res.status(404).json({ error: 'Class not found.' });
    return;
  }
  const canViewAll = isExecutiveAdmin(user) || isFinanceAuthorized(user);
  const teacherAllowed = user.role === 'teacher' && getTeacherClassIds(db, user).includes(cls.id);
  if (!canViewAll && !teacherAllowed) {
    res.status(403).json({ error: 'You are not authorized to access this class workspace.' });
    return;
  }

  const members = db.users
    .filter(
      (u) =>
        u.tenantId === user.tenantId &&
        u.role === 'student' &&
        u.assignedClassIds.includes(cls.id),
    )
    .map(sanitizeUser);
  const allocations = db.allocations
    .filter((a) => a.tenantId === user.tenantId && a.classId === cls.id)
    .map((a) => ({
      ...a,
      subject: db.subjects.find((s) => s.id === a.subjectId),
      teacher: db.users.find((u) => u.id === a.teacherId)
        ? sanitizeUser(db.users.find((u) => u.id === a.teacherId)!)
        : null,
    }));
  const lessonPlans = db.lessonPlans.filter(
    (lp) =>
      lp.tenantId === user.tenantId &&
      lp.classId === cls.id &&
      (user.role !== 'teacher' || lp.teacherId === user.id || lp.status === 'Published'),
  );
  const attendance = db.attendance.filter((a) => a.tenantId === user.tenantId && a.classId === cls.id);
  const results = db.results.filter((r) => r.tenantId === user.tenantId && r.classId === cls.id);

  // Strict privacy: teachers NEVER see financial fee structures or balances
  const feeStructures =
    canViewAll ? db.feeStructures.filter((f) => f.tenantId === user.tenantId && f.classId === cls.id) : [];
  const invoices = canViewAll
    ? db.invoices
        .filter((i) => i.tenantId === user.tenantId && i.classId === cls.id)
        .map((i) => computeInvoiceBalance(i, db.payments))
    : [];
  const outstandingMinor = invoices.reduce((acc, i) => acc + i.outstandingMinor, 0);

  res.json({
    schoolClass: cls,
    members: user.role === 'finance' ? [] : members,
    allocations,
    lessonPlans: user.role === 'finance' ? [] : lessonPlans,
    attendance: user.role === 'finance' ? [] : attendance,
    results: user.role === 'finance' ? [] : results,
    feeStructures,
    invoices,
    outstandingMinor,
  });
});

app.get('/api/subjects', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const db = loadDb();
  const subjects = db.subjects.filter((s) => s.tenantId === req.authUser!.tenantId);
  res.json({ subjects });
});

app.post('/api/subjects', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const name = cleanText(req.body?.name, 100);
  const code = cleanText(req.body?.code, 30).toUpperCase() || name.slice(0, 4).toUpperCase();
  const description = cleanText(req.body?.description, 400);
  if (!name) {
    res.status(400).json({ error: 'Subject name is required.' });
    return;
  }
  const db = loadDb();
  const subject = {
    id: uid('sbj'),
    tenantId: user.tenantId,
    name,
    code,
    description,
    archived: false,
    createdAt: nowIso(),
  };
  db.subjects.push(subject);
  logAudit(user.tenantId, user, 'SUBJECT_CREATED', 'subject', subject.id, `Created subject ${name} (${code})`);
  saveDb();
  res.status(201).json({ subject });
});

app.patch('/api/subjects/:id', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const subject = db.subjects.find((s) => s.id === req.params.id && s.tenantId === user.tenantId);
  if (!subject) {
    res.status(404).json({ error: 'Subject not found.' });
    return;
  }
  if (typeof req.body?.name === 'string' && req.body.name.trim()) subject.name = cleanText(req.body.name, 100);
  if (typeof req.body?.code === 'string' && req.body.code.trim()) {
    subject.code = cleanText(req.body.code, 30).toUpperCase();
  }
  if (typeof req.body?.description === 'string') subject.description = cleanText(req.body.description, 400);
  if (typeof req.body?.archived === 'boolean') subject.archived = req.body.archived;
  logAudit(user.tenantId, user, 'SUBJECT_UPDATED', 'subject', subject.id, `Updated subject ${subject.name}`);
  saveDb();
  res.json({ subject });
});

app.get('/api/allocations', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  let allocations = db.allocations.filter((a) => a.tenantId === user.tenantId);
  if (user.role === 'teacher') {
    allocations = allocations.filter((a) => a.teacherId === user.id);
  } else if (user.role === 'student') {
    allocations = allocations.filter((a) => user.assignedClassIds.includes(a.classId));
  }
  res.json({ allocations });
});

app.post('/api/allocations', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const classId = cleanText(req.body?.classId, 80);
  const subjectId = cleanText(req.body?.subjectId, 80);
  const teacherId = cleanText(req.body?.teacherId, 80) || undefined;
  const termName = cleanText(req.body?.termName, 60) || undefined;
  const academicYearId = cleanText(req.body?.academicYearId, 80) || undefined;
  const db = loadDb();
  const cls = db.classes.find((c) => c.id === classId && c.tenantId === user.tenantId);
  const subj = db.subjects.find((s) => s.id === subjectId && s.tenantId === user.tenantId);
  if (!cls || !subj) {
    res.status(400).json({ error: 'Valid class and subject are required.' });
    return;
  }
  if (teacherId) {
    const teacher = db.users.find(
      (u) => u.id === teacherId && u.tenantId === user.tenantId && u.role === 'teacher',
    );
    if (!teacher) {
      res.status(400).json({ error: 'Selected teacher was not found in this institution.' });
      return;
    }
    if (!teacher.assignedClassIds.includes(classId)) teacher.assignedClassIds.push(classId);
    if (!teacher.assignedSubjectIds.includes(subjectId)) teacher.assignedSubjectIds.push(subjectId);
  }
  const existing = db.allocations.find(
    (a) =>
      a.tenantId === user.tenantId &&
      a.classId === classId &&
      a.subjectId === subjectId &&
      (a.termName || '') === (termName || ''),
  );
  if (existing) {
    existing.teacherId = teacherId;
    logAudit(
      user.tenantId,
      user,
      'ALLOCATION_UPDATED',
      'allocation',
      existing.id,
      `Updated ${subj.name} teacher assignment in ${cls.name}`,
    );
    saveDb();
    res.json({ allocation: existing });
    return;
  }
  const allocation = {
    id: uid('alc'),
    tenantId: user.tenantId,
    classId,
    subjectId,
    teacherId,
    termName,
    academicYearId,
    createdAt: nowIso(),
  };
  db.allocations.push(allocation);
  logAudit(
    user.tenantId,
    user,
    'ALLOCATION_CREATED',
    'allocation',
    allocation.id,
    `Assigned ${subj.name} to ${cls.name}`,
  );
  saveDb();
  res.status(201).json({ allocation });
});

app.delete('/api/allocations/:id', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const idx = db.allocations.findIndex((a) => a.id === req.params.id && a.tenantId === user.tenantId);
  if (idx === -1) {
    res.status(404).json({ error: 'Allocation not found.' });
    return;
  }
  db.allocations.splice(idx, 1);
  saveDb();
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// USERS, VERIFICATION APPROVALS & SCOPE ASSIGNMENT
// ---------------------------------------------------------------------------

app.get('/api/users', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  if (!isExecutiveAdmin(user) && !isFinanceAuthorized(user)) {
    res.status(403).json({ error: 'Authorized personnel permissions required.' });
    return;
  }
  const roleFilter = cleanText(req.query.role, 20);
  const statusFilter = cleanText(req.query.status, 20);
  let users = db.users.filter((u) => u.tenantId === user.tenantId);
  if (roleFilter) users = users.filter((u) => u.role === roleFilter);
  if (statusFilter) users = users.filter((u) => u.status === statusFilter);

  // Finance personnel never see confidential academic identity document references
  const safeList = users.map((u) => {
    const pub = sanitizeUser(u);
    if (user.role === 'finance' || user.adminPosition === 'Finance Officer') {
      delete pub.nationalIdRef;
      delete pub.previousSchool;
      delete pub.dateOfBirth;
    }
    const files = isIdentityVerifier(user)
      ? db.files.filter((f) => f.tenantId === user.tenantId && f.ownerUserId === u.id).map(sanitizeFile)
      : db.files
          .filter(
            (f) => f.tenantId === user.tenantId && f.ownerUserId === u.id && !f.isPrivateSensitive,
          )
          .map(sanitizeFile);
    return { ...pub, files };
  });
  res.json({ users: safeList });
});

app.patch('/api/users/:id/verify', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const db = loadDb();
  const target = db.users.find((u) => u.id === req.params.id && u.tenantId === actor.tenantId);
  if (!target) {
    res.status(404).json({ error: 'User record not found.' });
    return;
  }
  const decision = cleanText(req.body?.status, 20);
  if (!['active', 'rejected', 'suspended', 'pending'].includes(decision)) {
    res.status(400).json({ error: 'Invalid verification decision.' });
    return;
  }
  target.status = decision as StoredUser['status'];
  if (decision === 'active') {
    target.verifiedAt = nowIso();
    target.verifiedBy = actor.id;
    if (target.role === 'student' && !target.studentNumber) {
      const count = db.users.filter((u) => u.tenantId === actor.tenantId && u.studentNumber).length + 1;
      target.studentNumber = `STU-${new Date().getFullYear()}-${String(count).padStart(4, '0')}`;
    }
    if (target.role === 'student' && target.requestedClassId && !target.assignedClassIds.length) {
      target.assignedClassIds = [target.requestedClassId];
    }
  }
  logAudit(
    actor.tenantId,
    actor,
    'USER_VERIFICATION_UPDATED',
    'user',
    target.id,
    `Set ${target.fullName} (${target.role}) status to ${decision}`,
  );
  saveDb();
  res.json({ user: sanitizeUser(target) });
});

app.patch('/api/users/:id/assign', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const db = loadDb();
  const target = db.users.find((u) => u.id === req.params.id && u.tenantId === actor.tenantId);
  if (!target) {
    res.status(404).json({ error: 'User record not found.' });
    return;
  }
  if (Array.isArray(req.body?.assignedClassIds)) {
    target.assignedClassIds = req.body.assignedClassIds.filter((id: string) =>
      db.classes.some((c) => c.id === id && c.tenantId === actor.tenantId),
    );
  }
  if (Array.isArray(req.body?.linkedStudentIds) && target.role === 'guardian') {
    target.linkedStudentIds = req.body.linkedStudentIds.filter((id: string) =>
      db.users.some((u) => u.id === id && u.tenantId === actor.tenantId && u.role === 'student'),
    );
  }
  if (typeof req.body?.campusId === 'string') {
    target.campusId = req.body.campusId || undefined;
  }
  logAudit(
    actor.tenantId,
    actor,
    'USER_SCOPE_UPDATED',
    'user',
    target.id,
    `Updated class/student scope for ${target.fullName}`,
  );
  saveDb();
  res.json({ user: sanitizeUser(target) });
});

// ---------------------------------------------------------------------------
// EXECUTIVE CEO OVERVIEW, SAFEGUARDING & AUDIT
// ---------------------------------------------------------------------------

app.get('/api/executive/overview', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const tid = user.tenantId;
  const campusFilter = cleanText(req.query.campusId, 80);

  const classes = db.classes.filter(
    (c) => c.tenantId === tid && !c.archived && (!campusFilter || c.campusId === campusFilter),
  );
  const classIds = new Set(classes.map((c) => c.id));
  const users = db.users.filter((u) => u.tenantId === tid);
  const students = users.filter(
    (u) => u.role === 'student' && (!campusFilter || u.campusId === campusFilter || u.assignedClassIds.some((id) => classIds.has(id))),
  );
  const activeStudents = students.filter((u) => u.status === 'active');
  const pendingStudents = students.filter((u) => u.status === 'pending');
  const staff = users.filter((u) => (u.role === 'teacher' || u.role === 'admin' || u.role === 'finance') && u.status === 'active');
  const teachers = users.filter((u) => u.role === 'teacher' && u.status === 'active');
  const pendingApprovals = users.filter((u) => u.status === 'pending');

  const attendance = db.attendance.filter((a) => a.tenantId === tid && (!campusFilter || classIds.has(a.classId)));
  const presentCount = attendance.filter((a) => a.status === 'Present' || a.status === 'Late').length;
  const attendanceRatePct = attendance.length ? Math.round((presentCount / attendance.length) * 1000) / 10 : null;

  const results = db.results.filter((r) => r.tenantId === tid && (!campusFilter || classIds.has(r.classId)));
  const avgAcademicPct = results.length
    ? Math.round((results.reduce((acc, r) => acc + (r.maxScore > 0 ? (r.score / r.maxScore) * 100 : 0), 0) / results.length) * 10) / 10
    : null;

  const lessonPlans = db.lessonPlans.filter((lp) => lp.tenantId === tid && (!campusFilter || classIds.has(lp.classId)));
  const approvedPlans = lessonPlans.filter((lp) => lp.status === 'Approved' || lp.status === 'Published').length;
  const lessonCoveragePct = lessonPlans.length ? Math.round((approvedPlans / lessonPlans.length) * 100) : null;

  const invoices = db.invoices
    .filter((i) => i.tenantId === tid && (!campusFilter || classIds.has(i.classId)))
    .map((i) => computeInvoiceBalance(i, db.payments));
  const totalInvoicedMinor = invoices.reduce((acc, i) => acc + i.netDueMinor, 0);
  const totalCollectedMinor = invoices.reduce((acc, i) => acc + i.verifiedPaidMinor, 0);
  const totalPendingMinor = invoices.reduce((acc, i) => acc + i.pendingMinor, 0);
  const totalOutstandingMinor = invoices.reduce((acc, i) => acc + i.outstandingMinor, 0);

  const campusComparison = db.campuses
    .filter((cmp) => cmp.tenantId === tid)
    .map((cmp) => {
      const cmpClasses = db.classes.filter((c) => c.tenantId === tid && c.campusId === cmp.id && !c.archived);
      const cmpClassIds = new Set(cmpClasses.map((c) => c.id));
      const cmpStudents = activeStudents.filter(
        (s) => s.campusId === cmp.id || s.assignedClassIds.some((id) => cmpClassIds.has(id)),
      ).length;
      const cmpInv = invoices.filter((i) => cmpClassIds.has(i.classId));
      const cmpAtt = attendance.filter((a) => cmpClassIds.has(a.classId));
      const cmpPresent = cmpAtt.filter((a) => a.status === 'Present' || a.status === 'Late').length;
      return {
        id: cmp.id,
        name: cmp.name,
        code: cmp.code,
        classesCount: cmpClasses.length,
        studentsCount: cmpStudents,
        attendanceRatePct: cmpAtt.length ? Math.round((cmpPresent / cmpAtt.length) * 100) : null,
        collectedMinor: cmpInv.reduce((a, i) => a + i.verifiedPaidMinor, 0),
        outstandingMinor: cmpInv.reduce((a, i) => a + i.outstandingMinor, 0),
      };
    });

  const teacherPerformance = teachers.map((t) => {
    const tPlans = lessonPlans.filter((lp) => lp.teacherId === t.id);
    const tAlloc = db.allocations.filter((a) => a.tenantId === tid && a.teacherId === t.id).length;
    const tSub = db.submissions.filter((s) => s.tenantId === tid && s.teacherId === t.id);
    const graded = tSub.filter((s) => typeof s.score === 'number').length;
    return {
      id: t.id,
      name: t.fullName,
      allocationsCount: tAlloc,
      lessonPlansCount: tPlans.length,
      publishedPlansCount: tPlans.filter((lp) => lp.status === 'Published' || lp.status === 'Approved').length,
      submissionsGraded: graded,
      submissionsTotal: tSub.length,
    };
  });

  const safeguarding = db.safeguarding.filter((s) => s.tenantId === tid);

  res.json({
    metrics: {
      activeStudentsCount: activeStudents.length,
      pendingAdmissionsCount: pendingStudents.length,
      staffCount: staff.length,
      teachersCount: teachers.length,
      classesCount: classes.length,
      subjectsCount: db.subjects.filter((s) => s.tenantId === tid && !s.archived).length,
      campusesCount: db.campuses.filter((c) => c.tenantId === tid).length,
      pendingApprovalsCount: pendingApprovals.length,
      attendanceRatePct,
      avgAcademicPct,
      lessonPlansTotal: lessonPlans.length,
      lessonCoveragePct,
      totalInvoicedMinor,
      totalCollectedMinor,
      totalPendingMinor,
      totalOutstandingMinor,
      openSafeguardingCount: safeguarding.filter((s) => s.status !== 'Resolved').length,
    },
    campusComparison,
    teacherPerformance,
    safeguardingSummaries: safeguarding,
    pendingApplicants: pendingApprovals.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      adminPosition: u.adminPosition,
      requestedClassId: u.requestedClassId,
      createdAt: u.createdAt,
    })),
    lessonPlanPipeline: (['Draft', 'Submitted', 'Reviewed', 'Approved', 'Published', 'Archived'] as LessonPlanStatus[]).map(
      (status) => ({ status, count: lessonPlans.filter((lp) => lp.status === status).length }),
    ),
  });
});

app.post('/api/safeguarding', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const category = cleanText(req.body?.category, 80);
  const severity = cleanText(req.body?.severity, 20) as 'Low' | 'Moderate' | 'High';
  const summary = cleanText(req.body?.summary, 1000);
  const campusId = cleanText(req.body?.campusId, 80) || undefined;
  const restrictedReference = cleanText(req.body?.restrictedReference, 80) || `SG-${Date.now().toString().slice(-6)}`;

  if (!category || !summary || !['Low', 'Moderate', 'High'].includes(severity)) {
    res.status(400).json({ error: 'Category, severity, and anonymized summary are required.' });
    return;
  }
  const db = loadDb();
  const item = {
    id: uid('sfg'),
    tenantId: user.tenantId,
    campusId,
    category,
    severity,
    status: 'Open' as const,
    summary,
    restrictedReference,
    reportedBy: user.id,
    createdAt: nowIso(),
  };
  db.safeguarding.unshift(item);
  logAudit(user.tenantId, user, 'SAFEGUARDING_SUMMARY_LOGGED', 'safeguarding', item.id, `Logged ${severity} summary ${restrictedReference}`);
  saveDb();
  res.status(201).json({ summary: item });
});

app.get('/api/audit-logs', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (!isExecutiveAdmin(user) && !isFinanceAuthorized(user)) {
    res.status(403).json({ error: 'Not authorized to inspect audit logs.' });
    return;
  }
  const db = loadDb();
  let logs = db.auditLogs.filter((l) => l.tenantId === user.tenantId);
  if (user.role === 'finance' || user.adminPosition === 'Finance Officer') {
    logs = logs.filter((l) =>
      ['invoice', 'payment', 'fee_structure'].includes(l.entityType),
    );
  }
  res.json({ logs: logs.slice(0, 200) });
});

// ---------------------------------------------------------------------------
// LESSON PLANS (Full Lifecycle: Draft → Submitted → Reviewed → Approved → Published → Archived)
// ---------------------------------------------------------------------------

app.get('/api/lesson-plans', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  let plans = db.lessonPlans.filter((lp) => lp.tenantId === user.tenantId);
  if (user.role === 'teacher') {
    const classIds = new Set(getTeacherClassIds(db, user));
    plans = plans.filter((lp) => lp.teacherId === user.id || (classIds.has(lp.classId) && lp.status === 'Published'));
  } else if (user.role === 'student') {
    plans = plans.filter(
      (lp) => user.assignedClassIds.includes(lp.classId) && lp.status === 'Published',
    );
  } else if (user.role === 'guardian') {
    const childClasses = new Set(
      db.users
        .filter((u) => u.tenantId === user.tenantId && user.linkedStudentIds.includes(u.id))
        .flatMap((u) => u.assignedClassIds),
    );
    plans = plans.filter((lp) => childClasses.has(lp.classId) && lp.status === 'Published');
  } else if (!isExecutiveAdmin(user)) {
    plans = [];
  }
  res.json({ lessonPlans: plans });
});

app.post('/api/lesson-plans', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (user.role !== 'teacher' && !isExecutiveAdmin(user)) {
    res.status(403).json({ error: 'Only teachers or authorized academic leads can create lesson plans.' });
    return;
  }
  const db = loadDb();
  const classId = cleanText(req.body?.classId, 80);
  const subjectId = cleanText(req.body?.subjectId, 80);
  const title = cleanText(req.body?.title, 180);
  const termName = cleanText(req.body?.termName, 60) || 'Term 1';
  const weekLabel = cleanText(req.body?.weekLabel, 40) || 'Week 1';
  const activities = cleanText(req.body?.activities, 3000);
  const resources = cleanText(req.body?.resources, 1500);
  const learningObjectives = Array.isArray(req.body?.learningObjectives)
    ? req.body.learningObjectives.map((o: unknown) => cleanText(o, 240)).filter(Boolean)
    : [];
  const attachmentFileIds = Array.isArray(req.body?.attachmentFileIds)
    ? req.body.attachmentFileIds.filter((id: string) =>
        db.files.some((f) => f.id === id && f.tenantId === user.tenantId),
      )
    : [];

  if (!classId || !subjectId || !title) {
    res.status(400).json({ error: 'Class, subject, and lesson title are required.' });
    return;
  }
  if (user.role === 'teacher') {
    const allowedClasses = getTeacherClassIds(db, user);
    if (!allowedClasses.includes(classId)) {
      res.status(403).json({ error: 'You are not assigned to this class.' });
      return;
    }
    const allowedSubjects = getTeacherSubjectIdsForClass(db, user, classId);
    if (allowedSubjects.length > 0 && !allowedSubjects.includes(subjectId)) {
      res.status(403).json({ error: 'You are not assigned to teach this subject in the selected class.' });
      return;
    }
  }

  const now = nowIso();
  const plan = {
    id: uid('lpn'),
    tenantId: user.tenantId,
    classId,
    subjectId,
    teacherId: user.id,
    termName,
    weekLabel,
    title,
    learningObjectives,
    activities,
    resources,
    attachmentFileIds,
    status: 'Draft' as LessonPlanStatus,
    history: [{ status: 'Draft' as LessonPlanStatus, actorId: user.id, actorName: user.fullName, at: now }],
    createdAt: now,
    updatedAt: now,
  };
  db.lessonPlans.unshift(plan);
  logAudit(user.tenantId, user, 'LESSON_PLAN_CREATED', 'lesson_plan', plan.id, `Created Draft lesson plan: ${title}`);
  saveDb();
  res.status(201).json({ lessonPlan: plan });
});

app.post('/api/lesson-plans/:id/transition', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const plan = db.lessonPlans.find((lp) => lp.id === req.params.id && lp.tenantId === user.tenantId);
  if (!plan) {
    res.status(404).json({ error: 'Lesson plan not found.' });
    return;
  }
  const nextStatus = cleanText(req.body?.status, 30) as LessonPlanStatus;
  const note = cleanText(req.body?.note, 600);
  if (!LESSON_TRANSITIONS[plan.status]?.includes(nextStatus)) {
    res.status(400).json({ error: `Cannot transition lesson plan from ${plan.status} to ${nextStatus}.` });
    return;
  }
  const isOwnerTeacher = user.role === 'teacher' && plan.teacherId === user.id;
  if (nextStatus === 'Submitted' || nextStatus === 'Archived') {
    if (!isOwnerTeacher && !isExecutiveAdmin(user)) {
      res.status(403).json({ error: 'Not authorized to transition this lesson plan.' });
      return;
    }
  } else if (['Reviewed', 'Approved', 'Published'].includes(nextStatus)) {
    if (!isExecutiveAdmin(user)) {
      res.status(403).json({ error: 'Academic leadership approval is required for review, approval, or publication.' });
      return;
    }
  } else if (nextStatus === 'Draft' && !isOwnerTeacher && !isExecutiveAdmin(user)) {
    res.status(403).json({ error: 'Not authorized to return this lesson plan to Draft.' });
    return;
  }

  plan.status = nextStatus;
  plan.updatedAt = nowIso();
  if (note) plan.reviewNotes = note;
  if (['Reviewed', 'Approved', 'Published'].includes(nextStatus)) plan.reviewedBy = user.id;
  plan.history.push({ status: nextStatus, actorId: user.id, actorName: user.fullName, note, at: plan.updatedAt });
  logAudit(
    user.tenantId,
    user,
    'LESSON_PLAN_TRANSITIONED',
    'lesson_plan',
    plan.id,
    `Moved "${plan.title}" to ${nextStatus}`,
  );
  saveDb();
  res.json({ lessonPlan: plan });
});

// ---------------------------------------------------------------------------
// ASSIGNMENTS, SUBMISSIONS, ATTENDANCE, RESULTS & TIMETABLE
// ---------------------------------------------------------------------------

app.get('/api/assignments', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  let list = db.assignments.filter((a) => a.tenantId === user.tenantId);
  if (user.role === 'teacher') {
    const allowed = new Set(getTeacherClassIds(db, user));
    list = list.filter((a) => a.teacherId === user.id || allowed.has(a.classId));
  } else if (user.role === 'student') {
    list = list.filter((a) => user.assignedClassIds.includes(a.classId) && a.published);
  } else if (user.role === 'guardian') {
    const childClasses = new Set(
      db.users
        .filter((u) => u.tenantId === user.tenantId && user.linkedStudentIds.includes(u.id))
        .flatMap((u) => u.assignedClassIds),
    );
    list = list.filter((a) => childClasses.has(a.classId) && a.published);
  } else if (!isExecutiveAdmin(user)) {
    list = [];
  }
  res.json({ assignments: list });
});

app.post('/api/assignments', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (user.role !== 'teacher' && !isExecutiveAdmin(user)) {
    res.status(403).json({ error: 'Only teachers or academic leads can create assignments.' });
    return;
  }
  const db = loadDb();
  const classId = cleanText(req.body?.classId, 80);
  const subjectId = cleanText(req.body?.subjectId, 80);
  const title = cleanText(req.body?.title, 180);
  const instructions = cleanText(req.body?.instructions, 3000);
  const dueDate = cleanText(req.body?.dueDate, 40);
  const maxScore = Math.max(1, Math.min(1000, Number(req.body?.maxScore) || 100));
  const published = req.body?.published !== false;
  if (!classId || !subjectId || !title || !dueDate) {
    res.status(400).json({ error: 'Class, subject, title, and due date are required.' });
    return;
  }
  if (user.role === 'teacher' && !getTeacherClassIds(db, user).includes(classId)) {
    res.status(403).json({ error: 'You are not assigned to this class.' });
    return;
  }
  const attachmentFileIds = Array.isArray(req.body?.attachmentFileIds)
    ? req.body.attachmentFileIds.filter((id: string) =>
        db.files.some((f) => f.id === id && f.tenantId === user.tenantId),
      )
    : [];
  const assignment = {
    id: uid('asn'),
    tenantId: user.tenantId,
    classId,
    subjectId,
    teacherId: user.id,
    title,
    instructions,
    dueDate,
    maxScore,
    attachmentFileIds,
    published,
    createdAt: nowIso(),
  };
  db.assignments.unshift(assignment);
  logAudit(user.tenantId, user, 'ASSIGNMENT_CREATED', 'assignment', assignment.id, `Created assignment ${title}`);
  saveDb();
  res.status(201).json({ assignment });
});

app.get('/api/submissions', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  let list = db.submissions.filter((s) => s.tenantId === user.tenantId);
  if (user.role === 'student') {
    list = list.filter((s) => s.studentId === user.id);
  } else if (user.role === 'teacher') {
    list = list.filter((s) => s.teacherId === user.id);
  } else if (user.role === 'guardian') {
    list = list.filter((s) => user.linkedStudentIds.includes(s.studentId));
  } else if (!isExecutiveAdmin(user)) {
    list = [];
  }
  const enriched = list.map((s) => ({
    ...s,
    studentName: db.users.find((u) => u.id === s.studentId)?.fullName || 'Student',
    files: s.fileIds
      .map((fid) => db.files.find((f) => f.id === fid && f.tenantId === user.tenantId))
      .filter((f): f is NonNullable<typeof f> => Boolean(f))
      .map(sanitizeFile),
  }));
  res.json({ submissions: enriched });
});

app.post('/api/submissions', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (user.role !== 'student') {
    res.status(403).json({ error: 'Only enrolled students can submit coursework.' });
    return;
  }
  const db = loadDb();
  const assignmentId = cleanText(req.body?.assignmentId, 80);
  const notes = cleanText(req.body?.notes, 2000);
  const assignment = db.assignments.find(
    (a) => a.id === assignmentId && a.tenantId === user.tenantId && a.published,
  );
  if (!assignment) {
    res.status(404).json({ error: 'Assignment not found.' });
    return;
  }
  // Enforce student belongs to class & recipient is strictly the assigned teacher
  if (!user.assignedClassIds.includes(assignment.classId)) {
    res.status(403).json({ error: 'You cannot submit work for a class you are not enrolled in.' });
    return;
  }
  const allocation = db.allocations.find(
    (al) =>
      al.tenantId === user.tenantId &&
      al.classId === assignment.classId &&
      al.subjectId === assignment.subjectId &&
      al.teacherId,
  );
  const teacherId = allocation?.teacherId || assignment.teacherId;

  const isDraft = req.body?.status === 'draft';
  const idempotencyKey = cleanText(req.body?.idempotencyKey, 120) || undefined;
  if (idempotencyKey) {
    const dup = db.submissions.find(
      (s) => s.tenantId === user.tenantId && s.studentId === user.id && s.idempotencyKey === idempotencyKey,
    );
    if (dup) {
      res.json({ submission: dup, duplicatePrevented: true });
      return;
    }
  }

  const fileIds = Array.isArray(req.body?.fileIds)
    ? req.body.fileIds.filter((id: string) =>
        db.files.some((f) => f.id === id && f.tenantId === user.tenantId && f.ownerUserId === user.id),
      )
    : [];

  const existing = db.submissions.find(
    (s) => s.tenantId === user.tenantId && s.assignmentId === assignment.id && s.studentId === user.id,
  );
  const now = nowIso();
  const nextStatus = isDraft ? 'draft' : 'submitted';

  if (existing) {
    const attemptNumber = (existing.attemptNumber || 1) + (isDraft ? 0 : 1);
    existing.history = existing.history || [
      {
        attemptNumber: existing.attemptNumber || 1,
        notes: existing.notes,
        fileIds: existing.fileIds,
        at: existing.submittedAt,
        status: existing.status || 'submitted',
      },
    ];
    existing.notes = notes;
    existing.fileIds = fileIds;
    existing.status = nextStatus;
    existing.attemptNumber = attemptNumber;
    existing.updatedAt = now;
    existing.idempotencyKey = idempotencyKey || existing.idempotencyKey;
    if (!isDraft) {
      existing.submittedAt = now;
      existing.history.push({ attemptNumber, notes, fileIds, at: now, status: nextStatus });
      // Send internal confirmation message
      db.messages.unshift({
        id: uid('msg'),
        tenantId: user.tenantId,
        threadId: uid('thr'),
        senderId: teacherId,
        senderName: db.users.find((u) => u.id === teacherId)?.fullName || 'Assigned Teacher',
        senderRole: 'teacher',
        recipientId: user.id,
        recipientName: user.fullName,
        recipientRole: 'student',
        subject: `Submission received: ${assignment.title}`,
        body: `Your work (attempt #${attemptNumber}) for "${assignment.title}" was submitted to your assigned teacher on ${new Date(now).toLocaleDateString()}.`,
        category: 'confirmation',
        isDraft: false,
        readByRecipient: false,
        fileIds: [],
        createdAt: now,
      });
    }
    saveDb();
    res.json({ submission: existing });
    return;
  }

  const submission = {
    id: uid('sub'),
    tenantId: user.tenantId,
    assignmentId: assignment.id,
    classId: assignment.classId,
    subjectId: assignment.subjectId,
    studentId: user.id,
    teacherId,
    notes,
    fileIds,
    status: nextStatus as 'draft' | 'submitted',
    attemptNumber: 1,
    idempotencyKey,
    submittedAt: now,
    updatedAt: now,
    history: isDraft ? [] : [{ attemptNumber: 1, notes, fileIds, at: now, status: 'submitted' as const }],
  };
  db.submissions.unshift(submission);
  if (!isDraft) {
    db.messages.unshift({
      id: uid('msg'),
      tenantId: user.tenantId,
      threadId: uid('thr'),
      senderId: teacherId,
      senderName: db.users.find((u) => u.id === teacherId)?.fullName || 'Assigned Teacher',
      senderRole: 'teacher',
      recipientId: user.id,
      recipientName: user.fullName,
      recipientRole: 'student',
      subject: `Submission received: ${assignment.title}`,
      body: `Your work for "${assignment.title}" was submitted directly to your assigned teacher.`,
      category: 'confirmation',
      isDraft: false,
      readByRecipient: false,
      fileIds: [],
      createdAt: now,
    });
    logAudit(
      user.tenantId,
      user,
      'SUBMISSION_UPLOADED',
      'submission',
      submission.id,
      `Submitted work for ${assignment.title}`,
    );
  }
  saveDb();
  res.status(201).json({ submission });
});

app.patch('/api/submissions/:id/grade', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const sub = db.submissions.find((s) => s.id === req.params.id && s.tenantId === user.tenantId);
  if (!sub) {
    res.status(404).json({ error: 'Submission not found.' });
    return;
  }
  if (user.role !== 'teacher' || sub.teacherId !== user.id) {
    if (!isExecutiveAdmin(user)) {
      res.status(403).json({ error: 'Only the assigned teacher can grade this submission.' });
      return;
    }
  }
  const score = Number(req.body?.score);
  const assignment = db.assignments.find((a) => a.id === sub.assignmentId);
  const maxScore = assignment?.maxScore || 100;
  if (!Number.isFinite(score) || score < 0 || score > maxScore) {
    res.status(400).json({ error: `Score must be between 0 and ${maxScore}.` });
    return;
  }
  sub.score = Math.round(score * 100) / 100;
  sub.feedback = cleanText(req.body?.feedback, 2000);
  sub.gradedAt = nowIso();
  logAudit(user.tenantId, user, 'SUBMISSION_GRADED', 'submission', sub.id, `Graded submission ${sub.score}/${maxScore}`);
  saveDb();
  res.json({ submission: sub });
});

app.get('/api/attendance', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  let rows = db.attendance.filter((a) => a.tenantId === user.tenantId);
  if (user.role === 'student') {
    rows = rows.filter((a) => a.studentId === user.id);
  } else if (user.role === 'guardian') {
    rows = rows.filter((a) => user.linkedStudentIds.includes(a.studentId));
  } else if (user.role === 'teacher') {
    const allowed = new Set(getTeacherClassIds(db, user));
    rows = rows.filter((a) => allowed.has(a.classId));
  } else if (!isExecutiveAdmin(user)) {
    rows = [];
  }
  res.json({ attendance: rows });
});

app.post('/api/attendance', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (user.role !== 'teacher' && !isExecutiveAdmin(user)) {
    res.status(403).json({ error: 'Only authorized teachers or admins can record attendance.' });
    return;
  }
  const db = loadDb();
  const classId = cleanText(req.body?.classId, 80);
  const date = cleanText(req.body?.date, 20);
  const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
  if (!classId || !date || !entries.length) {
    res.status(400).json({ error: 'Class, date, and at least one student entry are required.' });
    return;
  }
  if (user.role === 'teacher' && !getTeacherClassIds(db, user).includes(classId)) {
    res.status(403).json({ error: 'You are not assigned to record attendance for this class.' });
    return;
  }
  const validStatuses = new Set(['Present', 'Absent', 'Late', 'Excused']);
  const created = [];
  for (const e of entries) {
    const studentId = cleanText(e?.studentId, 80);
    const status = cleanText(e?.status, 20) as 'Present' | 'Absent' | 'Late' | 'Excused';
    if (!studentId || !validStatuses.has(status)) continue;
    const existing = db.attendance.find(
      (a) => a.tenantId === user.tenantId && a.classId === classId && a.studentId === studentId && a.date === date,
    );
    if (existing) {
      existing.status = status;
      existing.note = cleanText(e?.note, 300);
      created.push(existing);
    } else {
      const rec = {
        id: uid('att'),
        tenantId: user.tenantId,
        classId,
        studentId,
        date,
        status,
        note: cleanText(e?.note, 300),
        recordedBy: user.id,
        createdAt: nowIso(),
      };
      db.attendance.unshift(rec);
      created.push(rec);
    }
  }
  saveDb();
  res.status(201).json({ records: created });
});

app.get('/api/results', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  let rows = db.results.filter((r) => r.tenantId === user.tenantId);
  if (user.role === 'student') {
    rows = rows.filter((r) => r.studentId === user.id && r.published);
  } else if (user.role === 'guardian') {
    // Guardians NEVER access unpublished academic records
    rows = rows.filter((r) => user.linkedStudentIds.includes(r.studentId) && r.published);
  } else if (user.role === 'teacher') {
    const allowed = new Set(getTeacherClassIds(db, user));
    rows = rows.filter((r) => allowed.has(r.classId));
  } else if (!isExecutiveAdmin(user)) {
    rows = [];
  }
  res.json({ results: rows });
});

app.post('/api/results', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (user.role !== 'teacher' && !isExecutiveAdmin(user)) {
    res.status(403).json({ error: 'Only teachers or authorized admins can record assessments.' });
    return;
  }
  const db = loadDb();
  const classId = cleanText(req.body?.classId, 80);
  const subjectId = cleanText(req.body?.subjectId, 80);
  const studentId = cleanText(req.body?.studentId, 80);
  const termName = cleanText(req.body?.termName, 60) || 'Term 1';
  const title = cleanText(req.body?.title, 120);
  const score = Number(req.body?.score);
  const maxScore = Math.max(1, Number(req.body?.maxScore) || 100);
  const gradeLabel = cleanText(req.body?.gradeLabel, 20) || `${Math.round((score / maxScore) * 100)}%`;
  const published = Boolean(req.body?.published);

  if (!classId || !subjectId || !studentId || !title || !Number.isFinite(score) || score < 0 || score > maxScore) {
    res.status(400).json({ error: 'Valid class, subject, student, title, and score are required.' });
    return;
  }
  if (user.role === 'teacher' && !getTeacherClassIds(db, user).includes(classId)) {
    res.status(403).json({ error: 'You are not assigned to this class.' });
    return;
  }
  const rec = {
    id: uid('res'),
    tenantId: user.tenantId,
    classId,
    subjectId,
    studentId,
    termName,
    title,
    score: Math.round(score * 100) / 100,
    maxScore,
    gradeLabel,
    published,
    recordedBy: user.id,
    createdAt: nowIso(),
  };
  db.results.unshift(rec);
  logAudit(user.tenantId, user, 'RESULT_RECORDED', 'result', rec.id, `Recorded ${title}: ${score}/${maxScore}`);
  saveDb();
  res.status(201).json({ result: rec });
});

app.patch('/api/results/:id/publish', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (!isExecutiveAdmin(user) && user.role !== 'teacher') {
    res.status(403).json({ error: 'Not authorized to publish assessment results.' });
    return;
  }
  const db = loadDb();
  const rec = db.results.find((r) => r.id === req.params.id && r.tenantId === user.tenantId);
  if (!rec) {
    res.status(404).json({ error: 'Result not found.' });
    return;
  }
  rec.published = req.body?.published !== false;
  saveDb();
  res.json({ result: rec });
});

app.get('/api/timetable', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  let slots = db.timetable.filter((t) => t.tenantId === user.tenantId);
  if (user.role === 'student') {
    slots = slots.filter((t) => user.assignedClassIds.includes(t.classId));
  } else if (user.role === 'teacher') {
    slots = slots.filter((t) => t.teacherId === user.id);
  }
  res.json({ timetable: slots });
});

app.post('/api/timetable', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const classId = cleanText(req.body?.classId, 80);
  const subjectId = cleanText(req.body?.subjectId, 80);
  const teacherId = cleanText(req.body?.teacherId, 80) || undefined;
  const dayOfWeek = cleanText(req.body?.dayOfWeek, 20) as 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';
  const startTime = cleanText(req.body?.startTime, 10);
  const endTime = cleanText(req.body?.endTime, 10);
  const room = cleanText(req.body?.room, 40) || undefined;
  if (!classId || !subjectId || !dayOfWeek || !startTime || !endTime) {
    res.status(400).json({ error: 'Class, subject, day, start time, and end time are required.' });
    return;
  }
  const db = loadDb();
  const slot = { id: uid('tt'), tenantId: user.tenantId, classId, subjectId, teacherId, dayOfWeek, startTime, endTime, room };
  db.timetable.push(slot);
  saveDb();
  res.status(201).json({ slot });
});

// ---------------------------------------------------------------------------
// FINANCE PORTAL (Reconciled Double-Entry Ledger)
// ---------------------------------------------------------------------------

app.get('/api/finance/overview', requireAuth, requireActive, requireFinance, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const tid = user.tenantId;
  const feeStructures = db.feeStructures.filter((f) => f.tenantId === tid);
  const invoices = db.invoices
    .filter((i) => i.tenantId === tid)
    .map((i) => {
      const bal = computeInvoiceBalance(i, db.payments);
      const student = db.users.find((u) => u.id === i.studentId);
      const cls = db.classes.find((c) => c.id === i.classId);
      return {
        ...bal,
        studentName: student?.fullName || 'Student',
        studentNumber: student?.studentNumber || '',
        className: cls?.name || 'Class',
      };
    });
  const payments = db.payments
    .filter((p) => p.tenantId === tid)
    .map((p) => ({
      ...p,
      studentName: db.users.find((u) => u.id === p.studentId)?.fullName || 'Student',
      invoiceNumber: db.invoices.find((i) => i.id === p.invoiceId)?.invoiceNumber || '',
    }));

  const classSummaries = db.classes
    .filter((c) => c.tenantId === tid && !c.archived)
    .map((c) => {
      const clsInv = invoices.filter((i) => i.classId === c.id);
      return {
        classId: c.id,
        className: c.name,
        invoicesCount: clsInv.length,
        invoicedMinor: clsInv.reduce((a, i) => a + i.netDueMinor, 0),
        collectedMinor: clsInv.reduce((a, i) => a + i.verifiedPaidMinor, 0),
        pendingMinor: clsInv.reduce((a, i) => a + i.pendingMinor, 0),
        outstandingMinor: clsInv.reduce((a, i) => a + i.outstandingMinor, 0),
      };
    });

  res.json({
    totals: {
      invoicedMinor: invoices.reduce((a, i) => a + i.netDueMinor, 0),
      discountsMinor: invoices.reduce((a, i) => a + i.discountMinor, 0),
      verifiedCollectedMinor: invoices.reduce((a, i) => a + i.verifiedPaidMinor, 0),
      pendingVerificationMinor: invoices.reduce((a, i) => a + i.pendingMinor, 0),
      outstandingMinor: invoices.reduce((a, i) => a + i.outstandingMinor, 0),
    },
    feeStructures,
    invoices,
    payments,
    classSummaries,
  });
});

app.post('/api/finance/fee-structures', requireAuth, requireActive, requireFinance, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const classId = cleanText(req.body?.classId, 80);
  const termName = cleanText(req.body?.termName, 60) || 'Term 1';
  const name = cleanText(req.body?.name, 120);
  const amountMinor = Math.round(Number(req.body?.amountMinor));
  const dueDate = cleanText(req.body?.dueDate, 30);
  if (!classId || !name || !Number.isFinite(amountMinor) || amountMinor <= 0 || !dueDate) {
    res.status(400).json({ error: 'Class, fee name, positive amount, and due date are required.' });
    return;
  }
  const db = loadDb();
  const structure = {
    id: uid('fee'),
    tenantId: user.tenantId,
    classId,
    termName,
    name,
    amountMinor,
    dueDate,
    createdAt: nowIso(),
  };
  db.feeStructures.unshift(structure);
  logAudit(user.tenantId, user, 'FEE_STRUCTURE_CREATED', 'fee_structure', structure.id, `Created ${name}`);
  saveDb();
  res.status(201).json({ feeStructure: structure });
});

app.post('/api/finance/invoices', requireAuth, requireActive, requireFinance, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const studentId = cleanText(req.body?.studentId, 80);
  const classId = cleanText(req.body?.classId, 80);
  const termName = cleanText(req.body?.termName, 60) || 'Term 1';
  const description = cleanText(req.body?.description, 200);
  const amountMinor = Math.round(Number(req.body?.amountMinor));
  const discountMinor = Math.max(0, Math.round(Number(req.body?.discountMinor) || 0));
  const discountReason = cleanText(req.body?.discountReason, 200) || undefined;
  const dueDate = cleanText(req.body?.dueDate, 30);

  const student = db.users.find(
    (u) => u.id === studentId && u.tenantId === user.tenantId && u.role === 'student',
  );
  if (!student || !classId || !description || !Number.isFinite(amountMinor) || amountMinor <= 0 || !dueDate) {
    res.status(400).json({ error: 'Valid student, class, description, positive amount, and due date are required.' });
    return;
  }
  if (discountMinor > amountMinor) {
    res.status(400).json({ error: 'Discount cannot exceed the invoice amount.' });
    return;
  }
  const count = db.invoices.filter((i) => i.tenantId === user.tenantId).length + 1;
  const invoice = {
    id: uid('inv'),
    tenantId: user.tenantId,
    studentId,
    classId,
    termName,
    description,
    invoiceNumber: `INV-${new Date().getFullYear()}-${String(count).padStart(5, '0')}`,
    amountMinor,
    discountMinor,
    discountReason,
    dueDate,
    createdAt: nowIso(),
    createdBy: user.id,
  };
  db.invoices.unshift(invoice);
  logAudit(user.tenantId, user, 'INVOICE_ISSUED', 'invoice', invoice.id, `Issued ${invoice.invoiceNumber} for ${student.fullName}`);
  saveDb();
  res.status(201).json({ invoice: computeInvoiceBalance(invoice, db.payments) });
});

app.patch('/api/finance/invoices/:id/discount', requireAuth, requireActive, requireFinance, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const inv = db.invoices.find((i) => i.id === req.params.id && i.tenantId === user.tenantId);
  if (!inv) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }
  const discountMinor = Math.max(0, Math.round(Number(req.body?.discountMinor) || 0));
  const reason = cleanText(req.body?.reason, 200);
  if (discountMinor > inv.amountMinor) {
    res.status(400).json({ error: 'Discount cannot exceed invoice amount.' });
    return;
  }
  inv.discountMinor = discountMinor;
  inv.discountReason = reason || undefined;
  logAudit(user.tenantId, user, 'INVOICE_DISCOUNT_APPLIED', 'invoice', inv.id, `Applied discount on ${inv.invoiceNumber}: ${reason}`);
  saveDb();
  res.json({ invoice: computeInvoiceBalance(inv, db.payments) });
});

app.post('/api/finance/payments', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const isFinance = isFinanceAuthorized(user);
  const isGuardian = user.role === 'guardian';
  if (!isFinance && !isGuardian) {
    res.status(403).json({ error: 'Not authorized to record payments.' });
    return;
  }
  const db = loadDb();
  const invoiceId = cleanText(req.body?.invoiceId, 80);
  const reference = cleanText(req.body?.reference, 100);
  const idempotencyKey = cleanText(req.body?.idempotencyKey, 120) || `${invoiceId}:${reference}`;
  const amountMinor = Math.round(Number(req.body?.amountMinor));
  const method = cleanText(req.body?.method, 30) as
    | 'Bank Transfer'
    | 'Card'
    | 'Mobile Money'
    | 'Cash'
    | 'Cheque';
  const notes = cleanText(req.body?.notes, 400);

  const invoice = db.invoices.find((i) => i.id === invoiceId && i.tenantId === user.tenantId);
  if (!invoice) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }
  if (isGuardian && !user.linkedStudentIds.includes(invoice.studentId)) {
    res.status(403).json({ error: 'You may only submit payments for linked children.' });
    return;
  }
  if (!reference || !Number.isFinite(amountMinor) || amountMinor <= 0) {
    res.status(400).json({ error: 'Payment reference and positive amount are required.' });
    return;
  }
  // Duplicate processing protection
  const duplicate = db.payments.find(
    (p) =>
      p.tenantId === user.tenantId &&
      (p.idempotencyKey === idempotencyKey || p.reference.toLowerCase() === reference.toLowerCase()),
  );
  if (duplicate) {
    res.status(409).json({ error: 'Duplicate payment reference detected. This transaction has already been logged.' });
    return;
  }

  // Always start as pending so balances are NEVER reduced prior to explicit Finance verification
  const payment = {
    id: uid('pay'),
    tenantId: user.tenantId,
    invoiceId: invoice.id,
    studentId: invoice.studentId,
    reference,
    idempotencyKey,
    amountMinor,
    method: method || 'Bank Transfer',
    status: 'pending' as const,
    notes,
    recordedBy: user.id,
    createdAt: nowIso(),
  };
  db.payments.unshift(payment);
  logAudit(
    user.tenantId,
    user,
    'PAYMENT_RECORDED_PENDING',
    'payment',
    payment.id,
    `Recorded pending payment ref ${reference} for ${invoice.invoiceNumber} (does not reduce balance until verified)`,
  );
  saveDb();
  res.status(201).json({ payment, invoice: computeInvoiceBalance(invoice, db.payments) });
});

app.post('/api/finance/payments/:id/verify', requireAuth, requireActive, requireFinance, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const payment = db.payments.find((p) => p.id === req.params.id && p.tenantId === user.tenantId);
  if (!payment) {
    res.status(404).json({ error: 'Payment not found.' });
    return;
  }
  if (payment.status !== 'pending') {
    res.status(400).json({ error: `Only pending payments can be verified (current status: ${payment.status}).` });
    return;
  }
  const receiptCount = db.payments.filter((p) => p.tenantId === user.tenantId && p.receiptNumber).length + 1;
  payment.status = 'verified';
  payment.receiptNumber = `RCT-${new Date().getFullYear()}-${String(receiptCount).padStart(5, '0')}`;
  payment.verifiedBy = user.id;
  payment.verifiedAt = nowIso();

  const invoice = db.invoices.find((i) => i.id === payment.invoiceId);
  logAudit(
    user.tenantId,
    user,
    'PAYMENT_VERIFIED',
    'payment',
    payment.id,
    `Verified payment ${payment.reference} and issued receipt ${payment.receiptNumber}`,
  );
  saveDb();
  res.json({ payment, invoice: invoice ? computeInvoiceBalance(invoice, db.payments) : null });
});

app.post('/api/finance/payments/:id/reject', requireAuth, requireActive, requireFinance, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const payment = db.payments.find((p) => p.id === req.params.id && p.tenantId === user.tenantId);
  if (!payment || payment.status !== 'pending') {
    res.status(400).json({ error: 'Only pending payments can be rejected.' });
    return;
  }
  payment.status = 'rejected';
  payment.notes = `${payment.notes ? `${payment.notes} | ` : ''}Rejected: ${cleanText(req.body?.reason, 200)}`;
  logAudit(user.tenantId, user, 'PAYMENT_REJECTED', 'payment', payment.id, `Rejected pending payment ${payment.reference}`);
  saveDb();
  res.json({ payment });
});

app.post('/api/finance/payments/:id/reverse', requireAuth, requireActive, requireFinance, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const original = db.payments.find((p) => p.id === req.params.id && p.tenantId === user.tenantId);
  if (!original || original.status !== 'verified' || original.amountMinor <= 0) {
    res.status(400).json({ error: 'Only verified positive payments can be reversed.' });
    return;
  }
  const alreadyReversed = db.payments.some((p) => p.reversalOfPaymentId === original.id);
  if (alreadyReversed) {
    res.status(409).json({ error: 'This payment has already been reversed.' });
    return;
  }
  const reason = cleanText(req.body?.reason, 240);
  if (!reason) {
    res.status(400).json({ error: 'A reversal reason is required for the audit trail.' });
    return;
  }
  // Immutable ledger: original transaction stays intact; append reversing entry
  const reversal = {
    id: uid('rev'),
    tenantId: user.tenantId,
    invoiceId: original.invoiceId,
    studentId: original.studentId,
    reference: `REV-${original.reference}`,
    idempotencyKey: `REV-${original.id}`,
    amountMinor: -original.amountMinor,
    method: 'Reversal' as const,
    status: 'verified' as const,
    notes: `Reversal of ${original.receiptNumber || original.reference}: ${reason}`,
    recordedBy: user.id,
    verifiedBy: user.id,
    verifiedAt: nowIso(),
    reversalOfPaymentId: original.id,
    createdAt: nowIso(),
  };
  db.payments.unshift(reversal);
  const invoice = db.invoices.find((i) => i.id === original.invoiceId);
  logAudit(
    user.tenantId,
    user,
    'PAYMENT_REVERSED',
    'payment',
    reversal.id,
    `Created auditable reversal for ${original.receiptNumber || original.reference}: ${reason}`,
  );
  saveDb();
  res.status(201).json({ reversal, invoice: invoice ? computeInvoiceBalance(invoice, db.payments) : null });
});

app.get('/api/finance/export.csv', requireAuth, requireActive, requireFinance, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const headers = ['Receipt/Ref', 'Invoice', 'Student', 'Method', 'Status', 'AmountMinor', 'RecordedAt'];
  const rows = db.payments
    .filter((p) => p.tenantId === user.tenantId)
    .map((p) => [
      p.receiptNumber || p.reference,
      db.invoices.find((i) => i.id === p.invoiceId)?.invoiceNumber || '',
      db.users.find((u) => u.id === p.studentId)?.fullName || '',
      p.method,
      p.status,
      p.amountMinor,
      p.createdAt,
    ]);
  const csv = [headers.map(sanitizeCsvCell).join(','), ...rows.map((r) => r.map(sanitizeCsvCell).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv;charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="edupace-transactions.csv"');
  res.send(csv);
});

// ---------------------------------------------------------------------------
// STUDENT & GUARDIAN SCOPED OVERVIEWS
// ---------------------------------------------------------------------------

app.get('/api/student/overview', requireAuth, requireActive, (req: AuthedRequest, res) => {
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
    .map((a) => ({
      ...a,
      subjectName: db.subjects.find((s) => s.id === a.subjectId)?.name || 'Subject',
      subjectCode: db.subjects.find((s) => s.id === a.subjectId)?.code || '',
      className: db.classes.find((c) => c.id === a.classId)?.name || 'Class',
      teacherName: db.users.find((u) => u.id === a.teacherId)?.fullName || 'Unassigned',
    }));

  const learningObjectives = db.lessonPlans
    .filter((lp) => lp.tenantId === tid && myClassIds.has(lp.classId) && lp.status === 'Published')
    .map((lp) => ({
      id: lp.id,
      title: lp.title,
      weekLabel: lp.weekLabel,
      termName: lp.termName,
      subjectName: db.subjects.find((s) => s.id === lp.subjectId)?.name || 'Subject',
      objectives: lp.learningObjectives,
      resources: lp.resources,
      attachmentFileIds: lp.attachmentFileIds,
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

  const attendance = db.attendance.filter((a) => a.tenantId === tid && a.studentId === user.id);

  // Student sees ONLY their own verified fee balance (never institutional finance dashboard)
  const invoices = db.invoices
    .filter((i) => i.tenantId === tid && i.studentId === user.id)
    .map((i) => computeInvoiceBalance(i, db.payments));
  const feeSummary = {
    netDueMinor: invoices.reduce((a, i) => a + i.netDueMinor, 0),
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

  const notices = db.notices.filter(
    (n) =>
      n.tenantId === tid &&
      n.published &&
      (n.audience.includes('all') || n.audience.includes('student')),
  );

  res.json({
    subjects: allocations,
    learningObjectives,
    assignments,
    results,
    attendance,
    feeSummary,
    invoices,
    timetable,
    notices,
  });
});

app.get('/api/guardian/overview', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (user.role !== 'guardian') {
    res.status(403).json({ error: 'Guardian portal access only.' });
    return;
  }
  const db = loadDb();
  const tid = user.tenantId;
  const children = db.users
    .filter((u) => u.tenantId === tid && u.role === 'student' && user.linkedStudentIds.includes(u.id))
    .map((child) => {
      const childResults = db.results
        .filter((r) => r.tenantId === tid && r.studentId === child.id && r.published)
        .map((r) => ({ ...r, subjectName: db.subjects.find((s) => s.id === r.subjectId)?.name || 'Subject' }));
      const childAtt = db.attendance.filter((a) => a.tenantId === tid && a.studentId === child.id);
      const childInvoices = db.invoices
        .filter((i) => i.tenantId === tid && i.studentId === child.id)
        .map((i) => computeInvoiceBalance(i, db.payments));
      const classNames = child.assignedClassIds
        .map((cid) => db.classes.find((c) => c.id === cid)?.name)
        .filter(Boolean);
      return {
        id: child.id,
        fullName: child.fullName,
        studentNumber: child.studentNumber,
        classNames,
        results: childResults,
        attendance: childAtt,
        invoices: childInvoices,
        outstandingMinor: childInvoices.reduce((a, i) => a + i.outstandingMinor, 0),
        pendingMinor: childInvoices.reduce((a, i) => a + i.pendingMinor, 0),
      };
    });

  const notices = db.notices.filter(
    (n) =>
      n.tenantId === tid &&
      n.published &&
      (n.audience.includes('all') || n.audience.includes('guardian')),
  );

  res.json({ children, notices });
});

// ---------------------------------------------------------------------------
// NOTICES & CMS (Version History & Independent Approval)
// ---------------------------------------------------------------------------

app.get('/api/notices', requireAuth, requireActive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  let rows = db.notices.filter((n) => n.tenantId === user.tenantId);
  if (!isExecutiveAdmin(user)) {
    rows = rows.filter((n) => n.published && (n.audience.includes('all') || n.audience.includes(user.role)));
  }
  res.json({ notices: rows });
});

app.post('/api/notices', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const title = cleanText(req.body?.title, 180);
  const body = cleanText(req.body?.body, 3000);
  const audience = Array.isArray(req.body?.audience) && req.body.audience.length
    ? req.body.audience
    : ['all'];
  const published = req.body?.published !== false;
  if (!title || !body) {
    res.status(400).json({ error: 'Notice title and message are required.' });
    return;
  }
  const db = loadDb();
  const notice = {
    id: uid('ntc'),
    tenantId: user.tenantId,
    title,
    body,
    audience,
    published,
    authorId: user.id,
    authorName: user.fullName,
    createdAt: nowIso(),
  };
  db.notices.unshift(notice);
  saveDb();
  res.status(201).json({ notice });
});

app.get('/api/cms', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const db = loadDb();
  const pages = db.cmsPages.filter((p) => p.tenantId === req.authUser!.tenantId);
  res.json({ pages });
});

app.post('/api/cms', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const title = cleanText(req.body?.title, 180);
  const slug = cleanText(req.body?.slug, 80).toLowerCase().replace(/[^a-z0-9-]/g, '-') || `page-${Date.now()}`;
  const section = (cleanText(req.body?.section, 20) || 'home') as 'home' | 'about' | 'calendar' | 'notice' | 'resource';
  const content = cleanText(req.body?.content, 8000);
  if (!title || !content) {
    res.status(400).json({ error: 'Title and content are required.' });
    return;
  }
  const db = loadDb();
  const now = nowIso();
  const page = {
    id: uid('cms'),
    tenantId: user.tenantId,
    slug,
    title,
    section,
    content,
    status: 'Draft' as const,
    version: 1,
    versions: [{ version: 1, title, content, editedBy: user.fullName, at: now }],
    updatedAt: now,
  };
  db.cmsPages.unshift(page);
  logAudit(user.tenantId, user, 'CMS_PAGE_CREATED', 'cms', page.id, `Created CMS draft: ${title}`);
  saveDb();
  res.status(201).json({ page });
});

app.patch('/api/cms/:id', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const page = db.cmsPages.find((p) => p.id === req.params.id && p.tenantId === user.tenantId);
  if (!page) {
    res.status(404).json({ error: 'CMS page not found.' });
    return;
  }
  const title = typeof req.body?.title === 'string' && req.body.title.trim() ? cleanText(req.body.title, 180) : page.title;
  const content = typeof req.body?.content === 'string' && req.body.content.trim() ? cleanText(req.body.content, 8000) : page.content;
  page.version += 1;
  page.title = title;
  page.content = content;
  page.status = 'In Review';
  page.updatedAt = nowIso();
  page.versions.unshift({ version: page.version, title, content, editedBy: user.fullName, at: page.updatedAt });
  saveDb();
  res.json({ page });
});

app.post('/api/cms/:id/approve', requireAuth, requireActive, requireExecutive, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const db = loadDb();
  const page = db.cmsPages.find((p) => p.id === req.params.id && p.tenantId === user.tenantId);
  if (!page) {
    res.status(404).json({ error: 'CMS page not found.' });
    return;
  }
  page.status = 'Published';
  page.approvedBy = user.fullName;
  page.publishedAt = nowIso();
  page.updatedAt = page.publishedAt;
  logAudit(user.tenantId, user, 'CMS_PAGE_PUBLISHED', 'cms', page.id, `Approved & published v${page.version}: ${page.title}`);
  saveDb();
  res.json({ page });
});

// Mount comprehensive Student & Guardian Portal routers
app.use(createStudentPortalRouter(requireAuth, requireActive, requireExecutive));
app.use(createGuardianPortalRouter(requireAuth, requireActive, requireExecutive));
app.use(createExecutiveRouter(requireAuth, requireActive));
app.use(createOperationsCenterRouter(requireAuth, requireActive));
app.use(createRequestGatewayRouter(requireAuth, requireActive));

// Unknown API routes return clean JSON 404
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EduPACE server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EduPACE server:', err);
  process.exit(1);
});
