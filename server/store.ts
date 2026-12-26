import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AcademicYear,
  AdminPosition,
  AssessmentResult,
  Assignment,
  AttendanceCorrectionRequest,
  AttendanceRecord,
  AuditEntry,
  AuthTokenRecord,
  BudgetAllocation,
  Campus,
  ChildLinkRequest,
  ClassSubjectAllocation,
  ClinicSupplyItem,
  ClinicVisitRecord,
  CmsPage,
  CourseMaterial,
  DataQualityFlag,
  EmailTemplateRecord,
  ExecutiveAlertRecord,
  ExpenseRecord,
  FeeInstalmentPlan,
  FeeStructure,
  FileRecord,
  FinancialPayment,
  FormSubmissionRecord,
  GuardianAppointment,
  GuardianAttendanceExplanation,
  GuardianSupportRequest,
  InboxMessage,
  Institution,
  InvoiceWithBalance,
  LeaveRequestRecord,
  LessonPlan,
  LibraryAcquisitionRecord,
  LibraryBookRecord,
  LibraryLoanRecord,
  Notice,
  OperationsRecord,
  PaceGoalCard,
  PilotInquiry,
  PortalRole,
  SafeguardingReport,
  SafeguardingSummary,
  SchoolCalendarEvent,
  SchoolClass,
  SchoolCommunication,
  SchoolFormTemplate,
  StaffAppointmentRecord,
  StaffHrRecord,
  StaffVacancy,
  StudentInvoice,
  StudentMovementRecord,
  StudentNotebookItem,
  Subject,
  Submission,
  TimetableSlot,
  UserProfile,
  UtilityBillRecord,
} from '../src/types.ts';

export interface StoredUser extends UserProfile {
  passwordHash: string;
  passwordSalt: string;
}

export interface DatabaseState {
  institutions: Institution[];
  users: StoredUser[];
  campuses: Campus[];
  academicYears: AcademicYear[];
  classes: SchoolClass[];
  subjects: Subject[];
  allocations: ClassSubjectAllocation[];
  files: (FileRecord & { storageName: string })[];
  lessonPlans: LessonPlan[];
  assignments: Assignment[];
  submissions: Submission[];
  attendance: AttendanceRecord[];
  results: AssessmentResult[];
  feeStructures: FeeStructure[];
  invoices: StudentInvoice[];
  payments: FinancialPayment[];
  timetable: TimetableSlot[];
  notices: Notice[];
  cmsPages: CmsPage[];
  safeguarding: SafeguardingSummary[];
  safeguardingReports: SafeguardingReport[];
  courseMaterials: CourseMaterial[];
  paceGoals: PaceGoalCard[];
  notebookItems: StudentNotebookItem[];
  messages: InboxMessage[];
  attendanceCorrections: AttendanceCorrectionRequest[];
  childLinkRequests: ChildLinkRequest[];
  guardianAppointments: GuardianAppointment[];
  schoolForms: SchoolFormTemplate[];
  formSubmissions: FormSubmissionRecord[];
  guardianSupportRequests: GuardianSupportRequest[];
  guardianAttendanceExplanations: GuardianAttendanceExplanation[];
  calendarEvents: SchoolCalendarEvent[];
  feeInstalments: FeeInstalmentPlan[];
  expenses: ExpenseRecord[];
  budgets: BudgetAllocation[];
  clinicVisits: ClinicVisitRecord[];
  clinicSupplies: ClinicSupplyItem[];
  libraryBooks: LibraryBookRecord[];
  libraryLoans: LibraryLoanRecord[];
  libraryAcquisitions: LibraryAcquisitionRecord[];
  staffRecords: StaffHrRecord[];
  leaveRequests: LeaveRequestRecord[];
  operationsRecords: OperationsRecord[];
  dataQualityFlags: DataQualityFlag[];
  executiveAlerts: ExecutiveAlertRecord[];
  studentMovements: StudentMovementRecord[];
  staffVacancies: StaffVacancy[];
  staffAppointments: StaffAppointmentRecord[];
  emailTemplates: EmailTemplateRecord[];
  communications: SchoolCommunication[];
  utilityBills: UtilityBillRecord[];
  authTokens: AuthTokenRecord[];
  auditLogs: AuditEntry[];
  pilotInquiries: PilotInquiry[];
}

const DATA_DIR = path.resolve(process.cwd(), '.edupace-data');
const STORAGE_DIR = path.resolve(process.cwd(), '.edupace-storage');
const DB_FILE = path.join(DATA_DIR, 'store.json');

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function emptyDatabase(): DatabaseState {
  return {
    institutions: [],
    users: [],
    campuses: [],
    academicYears: [],
    classes: [],
    subjects: [],
    allocations: [],
    files: [],
    lessonPlans: [],
    assignments: [],
    submissions: [],
    attendance: [],
    results: [],
    feeStructures: [],
    invoices: [],
    payments: [],
    timetable: [],
    notices: [],
    cmsPages: [],
    safeguarding: [],
    safeguardingReports: [],
    courseMaterials: [],
    paceGoals: [],
    notebookItems: [],
    messages: [],
    attendanceCorrections: [],
    childLinkRequests: [],
    guardianAppointments: [],
    schoolForms: [],
    formSubmissions: [],
    guardianSupportRequests: [],
    guardianAttendanceExplanations: [],
    calendarEvents: [],
    feeInstalments: [],
    expenses: [],
    budgets: [],
    clinicVisits: [],
    clinicSupplies: [],
    libraryBooks: [],
    libraryLoans: [],
    libraryAcquisitions: [],
    staffRecords: [],
    leaveRequests: [],
    operationsRecords: [],
    dataQualityFlags: [],
    executiveAlerts: [],
    studentMovements: [],
    staffVacancies: [],
    staffAppointments: [],
    emailTemplates: [],
    communications: [],
    utilityBills: [],
    authTokens: [],
    auditLogs: [],
    pilotInquiries: [],
  };
}

let dbState: DatabaseState | null = null;

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
}

export function loadDb(): DatabaseState {
  if (dbState) return dbState;
  ensureDirs();
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      dbState = { ...emptyDatabase(), ...parsed };
      return dbState;
    }
  } catch (err) {
    console.error('Failed to read existing store file, initializing clean state:', err);
  }
  dbState = emptyDatabase();
  return dbState;
}

export function saveDb(): void {
  if (!dbState) return;
  ensureDirs();
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(dbState, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function uid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function generateInstitutionCode(name: string): string {
  const letters = name
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(3, 'X');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${letters}-${suffix}`;
}

export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(hash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

export interface TokenPayload {
  uid: string;
  tid: string;
  role: PortalRole;
  adminPosition?: AdminPosition;
  iat: number;
  exp: number;
}

export function signToken(user: StoredUser): string {
  const payload: TokenPayload = {
    uid: user.id,
    tid: user.tenantId,
    role: user.role,
    adminPosition: user.adminPosition,
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(providedSig, 'utf-8');
  const b = Buffer.from(expectedSig, 'utf-8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as TokenPayload;
    if (!payload.uid || !payload.tid || !payload.exp || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function sanitizeUser(user: StoredUser): UserProfile {
  const { passwordHash: _h, passwordSalt: _s, ...profile } = user;
  return profile;
}

export function sanitizeFile(file: FileRecord & { storageName: string }): FileRecord {
  const { storageName: _sn, ...pub } = file;
  return pub;
}

export function safeStoragePath(tenantId: string, storageName: string): string {
  const cleanTenant = tenantId.replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanName = path.basename(storageName).replace(/[^a-zA-Z0-9._-]/g, '');
  const tenantDir = path.resolve(STORAGE_DIR, cleanTenant);
  fs.mkdirSync(tenantDir, { recursive: true });
  const resolved = path.resolve(tenantDir, cleanName);
  if (!resolved.startsWith(tenantDir + path.sep)) {
    throw new Error('Invalid storage path');
  }
  return resolved;
}

export function writePrivateFile(tenantId: string, storageName: string, buffer: Buffer): void {
  const fullPath = safeStoragePath(tenantId, storageName);
  fs.writeFileSync(fullPath, buffer);
}

export function readPrivateFile(tenantId: string, storageName: string): Buffer | null {
  const fullPath = safeStoragePath(tenantId, storageName);
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}

export function logAudit(
  tenantId: string,
  actor: Pick<UserProfile, 'id' | 'fullName' | 'role'>,
  action: string,
  entityType: string,
  entityId: string,
  details: string,
): AuditEntry {
  const db = loadDb();
  const entry: AuditEntry = {
    id: uid('aud'),
    tenantId,
    actorId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action,
    entityType,
    entityId,
    details,
    createdAt: nowIso(),
  };
  db.auditLogs.unshift(entry);
  if (db.auditLogs.length > 5000) {
    db.auditLogs.length = 5000;
  }
  return entry;
}

export function computeInvoiceBalance(
  invoice: StudentInvoice,
  payments: FinancialPayment[],
): InvoiceWithBalance {
  const related = payments.filter((p) => p.invoiceId === invoice.id && p.tenantId === invoice.tenantId);
  const verifiedPaidMinor = related
    .filter((p) => p.status === 'verified')
    .reduce((acc, p) => acc + p.amountMinor, 0);
  const pendingMinor = related
    .filter((p) => p.status === 'pending')
    .reduce((acc, p) => acc + Math.max(0, p.amountMinor), 0);
  const netDueMinor = Math.max(0, invoice.amountMinor - invoice.discountMinor);
  const outstandingMinor = Math.max(0, netDueMinor - verifiedPaidMinor);
  let status: InvoiceWithBalance['status'] = 'Unpaid';
  if (netDueMinor === 0 || outstandingMinor === 0) {
    status = 'Paid';
  } else if (verifiedPaidMinor > 0) {
    status = 'Partially Paid';
  } else if (pendingMinor > 0) {
    status = 'Pending Verification';
  }
  return {
    ...invoice,
    verifiedPaidMinor,
    pendingMinor,
    netDueMinor,
    outstandingMinor,
    status,
  };
}

export function isFinanceAuthorized(user: UserProfile): boolean {
  return (
    user.status === 'active' &&
    (user.role === 'finance' || (user.role === 'admin' && user.adminPosition === 'Finance Officer'))
  );
}

export function isExecutiveAdmin(user: UserProfile): boolean {
  return (
    user.status === 'active' &&
    user.role === 'admin' &&
    (user.adminPosition === 'Rector / CEO' ||
      user.adminPosition === 'Head Teacher' ||
      user.adminPosition === 'Deputy Head Teacher' ||
      user.adminPosition === 'Academic Administrator' ||
      user.adminPosition === 'Registrar' ||
      user.adminPosition === 'Operations Manager' ||
      user.adminPosition === 'Human Resources Officer' ||
      user.adminPosition === 'Nurse / Health Officer' ||
      user.adminPosition === 'Librarian')
  );
}

export function isAcademicAdmin(user: UserProfile): boolean {
  return (
    user.status === 'active' &&
    user.role === 'admin' &&
    (user.adminPosition === 'Rector / CEO' ||
      user.adminPosition === 'Head Teacher' ||
      user.adminPosition === 'Deputy Head Teacher' ||
      user.adminPosition === 'Academic Administrator' ||
      user.adminPosition === 'Registrar')
  );
}

export function isIdentityVerifier(user: UserProfile): boolean {
  return (
    user.status === 'active' &&
    user.role === 'admin' &&
    (user.adminPosition === 'Registrar' || user.adminPosition === 'Head Teacher')
  );
}

export function isNurseAuthorized(user: UserProfile): boolean {
  return (
    user.status === 'active' &&
    user.role === 'admin' &&
    user.adminPosition === 'Nurse / Health Officer'
  );
}

export function isLibrarianAuthorized(user: UserProfile): boolean {
  return (
    user.status === 'active' &&
    user.role === 'admin' &&
    (user.adminPosition === 'Librarian' ||
      user.adminPosition === 'Head Teacher' ||
      user.adminPosition === 'Academic Administrator')
  );
}

export function isOperationsAuthorized(user: UserProfile): boolean {
  return (
    user.status === 'active' &&
    user.role === 'admin' &&
    (user.adminPosition === 'Operations Manager' ||
      user.adminPosition === 'Rector / CEO' ||
      user.adminPosition === 'Head Teacher' ||
      user.adminPosition === 'Deputy Head Teacher')
  );
}

export function isHrAuthorized(user: UserProfile): boolean {
  return (
    user.status === 'active' &&
    user.role === 'admin' &&
    (user.adminPosition === 'Human Resources Officer' ||
      user.adminPosition === 'Head Teacher' ||
      user.adminPosition === 'Rector / CEO')
  );
}

export function isPayrollAuthorized(user: UserProfile): boolean {
  return (
    user.status === 'active' &&
    ((user.role === 'admin' && user.adminPosition === 'Human Resources Officer') ||
      (user.role === 'admin' && user.adminPosition === 'Finance Officer') ||
      user.role === 'finance')
  );
}

export function isSafeguardingOfficer(user: UserProfile): boolean {
  return (
    user.status === 'active' &&
    user.role === 'admin' &&
    (user.adminPosition === 'Head Teacher' || user.adminPosition === 'Deputy Head Teacher')
  );
}

export function canToggleModules(user: UserProfile): boolean {
  return (
    user.status === 'active' &&
    user.role === 'admin' &&
    (user.adminPosition === 'Rector / CEO' || user.adminPosition === 'Head Teacher')
  );
}

export function isRectorCeo(user: UserProfile): boolean {
  return user.status === 'active' && user.role === 'admin' && user.adminPosition === 'Rector / CEO';
}

export function isHeadmaster(user: UserProfile): boolean {
  return user.status === 'active' && user.role === 'admin' && user.adminPosition === 'Head Teacher';
}

export function isDeputyHeadmaster(user: UserProfile): boolean {
  return user.status === 'active' && user.role === 'admin' && user.adminPosition === 'Deputy Head Teacher';
}

export function canApproveAppointments(user: UserProfile): boolean {
  return isRectorCeo(user);
}

export function canRecommendAppointments(user: UserProfile): boolean {
  return (
    user.status === 'active' &&
    user.role === 'admin' &&
    (user.adminPosition === 'Rector / CEO' ||
      user.adminPosition === 'Head Teacher' ||
      user.adminPosition === 'Deputy Head Teacher' ||
      user.adminPosition === 'Human Resources Officer')
  );
}

export function canApproveBudgets(user: UserProfile): boolean {
  return isRectorCeo(user);
}

export function canManagePermissions(user: UserProfile): boolean {
  return isRectorCeo(user);
}

export function canManageUtilities(user: UserProfile): boolean {
  return isExecutiveAdmin(user) || isFinanceAuthorized(user);
}

export function canApproveUtilities(user: UserProfile): boolean {
  return (
    user.status === 'active' &&
    user.role === 'admin' &&
    (user.adminPosition === 'Rector / CEO' ||
      user.adminPosition === 'Head Teacher' ||
      user.adminPosition === 'Deputy Head Teacher' ||
      user.adminPosition === 'Operations Manager')
  );
}

export function canSendCommunications(user: UserProfile): boolean {
  return isExecutiveAdmin(user);
}

export function canSendBroadCommunications(user: UserProfile): boolean {
  return (
    user.status === 'active' &&
    user.role === 'admin' &&
    (user.adminPosition === 'Rector / CEO' ||
      user.adminPosition === 'Head Teacher' ||
      user.adminPosition === 'Deputy Head Teacher')
  );
}

export function getTeacherClassIds(db: DatabaseState, user: UserProfile): string[] {
  const fromAlloc = db.allocations
    .filter((a) => a.tenantId === user.tenantId && a.teacherId === user.id)
    .map((a) => a.classId);
  return Array.from(new Set([...(user.assignedClassIds || []), ...fromAlloc]));
}

export function getTeacherSubjectIdsForClass(
  db: DatabaseState,
  user: UserProfile,
  classId: string,
): string[] {
  const fromAlloc = db.allocations
    .filter((a) => a.tenantId === user.tenantId && a.teacherId === user.id && a.classId === classId)
    .map((a) => a.subjectId);
  return Array.from(new Set(fromAlloc));
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function cleanText(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}
