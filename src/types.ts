export type ThemeId = 'burgundy' | 'teal' | 'blue' | 'green';

export type PortalRole = 'student' | 'admin' | 'teacher' | 'finance' | 'guardian';

export type AdminPosition =
  | 'Rector / CEO'
  | 'Head Teacher'
  | 'Deputy Head Teacher'
  | 'Academic Administrator'
  | 'Registrar'
  | 'Finance Officer'
  | 'Nurse / Health Officer'
  | 'Librarian'
  | 'Operations Manager'
  | 'Human Resources Officer';

export type AccountStatus = 'active' | 'pending' | 'suspended' | 'rejected';

export type LessonPlanStatus =
  | 'Draft'
  | 'Submitted'
  | 'Reviewed'
  | 'Approved'
  | 'Published'
  | 'Archived';

export type PaymentStatus = 'pending' | 'verified' | 'rejected' | 'reversed';

export type CmsStatus = 'Draft' | 'In Review' | 'Published' | 'Archived';

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  primary: string;
  complementary: string;
  label: string;
}

export type StudentEmailType = 'personal' | 'school' | 'guardian';

export interface GuardianBioEntry {
  id: string;
  fullName: string;
  relationship: string;
  phone?: string;
  email?: string;
  residentialAddress?: string;
  occupation?: string;
  emergencyContact?: string;
  isPrimary: boolean;
  authorizedPickup: boolean;
}

export interface StudentBioData {
  firstName?: string;
  middleName?: string;
  surname?: string;
  preferredName?: string;
  gender?: string;
  nationality?: string;
  residentialAddress?: string;
  emailType?: StudentEmailType;
  previousCurriculum?: string;
  requestedAcademicYear?: string;
  guardians?: GuardianBioEntry[];
  draftSavedAt?: string;
  correctionRequestedNote?: string;
  correctionRequestedAt?: string;
}

export interface UserProfile {
  id: string;
  tenantId: string;
  email: string;
  fullName: string;
  role: PortalRole;
  adminPosition?: AdminPosition;
  status: AccountStatus;
  emailVerified?: boolean;
  campusId?: string;
  phone?: string;
  nationalIdRef?: string;
  dateOfBirth?: string;
  photoFileId?: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianEmail?: string;
  previousSchool?: string;
  requestedClassId?: string;
  bioData?: StudentBioData;
  guardianBio?: GuardianProfileBio;
  assignedClassIds: string[];
  assignedSubjectIds: string[];
  linkedStudentIds: string[];
  studentNumber?: string;
  createdAt: string;
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface GuardianProfileBio {
  preferredName?: string;
  relationship?: string;
  residentialAddress?: string;
  emergencyContact?: string;
  occupation?: string;
  emailType?: 'personal' | 'work';
  communicationPrefs?: {
    inApp: boolean;
    academicAlerts: boolean;
    attendanceAlerts: boolean;
    feeReminders: boolean;
    preferredChannel: 'in_app' | 'phone' | 'email';
  };
  draftSavedAt?: string;
}

export type ModuleKey =
  | 'library'
  | 'nurse'
  | 'boarding'
  | 'transport'
  | 'catering'
  | 'procurement'
  | 'inventory'
  | 'hr'
  | 'maintenance';

export interface AcademicPolicyConfig {
  passMarkPct: number;
  masteryThresholdPct: number;
  interventionThresholdPct: number;
  minimumAssessmentsRequired: number;
  aceCurriculumEnabled: boolean;
  examWeightPct: number;
  courseworkWeightPct: number;
  creditsRequiredForPromotion: number;
  retakeMaxPct: number;
  updatedAt?: string;
}

export interface Institution {
  id: string;
  code: string;
  name: string;
  tagline: string;
  currency: string;
  curriculum: string;
  theme: ThemeId;
  logoFileId?: string;
  primaryColor: string;
  verificationStatus: 'self_attested_pending' | 'verified';
  contactEmail: string;
  contactPhone: string;
  address: string;
  enabledModules?: Partial<Record<ModuleKey, boolean>>;
  academicPolicy?: AcademicPolicyConfig;
  policies: {
    attendanceThresholdPct: number;
    lessonPlanApprovalRequired: boolean;
    allowGuardianPayments: boolean;
    aiTutorEnabled?: boolean;
    academicPolicySummary: string;
    safeguardingPolicySummary: string;
  };
  createdAt: string;
}

export interface Campus {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  location: string;
  createdAt: string;
}

export interface AcademicYear {
  id: string;
  tenantId: string;
  name: string;
  startDate: string;
  endDate: string;
  terms: { id: string; name: string; startDate: string; endDate: string }[];
  isCurrent: boolean;
  createdAt: string;
}

export interface SchoolClass {
  id: string;
  tenantId: string;
  campusId?: string;
  academicYearId?: string;
  name: string;
  stream?: string;
  level?: string;
  capacity?: number;
  archived: boolean;
  createdAt: string;
}

export interface SubjectUnit {
  id: string;
  title: string;
  paceRef?: string;
  level?: string;
  summary: string;
}

export interface Subject {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  description?: string;
  category?: string;
  academicLevel?: string;
  credits?: number;
  progressionRules?: string;
  paceCategories?: string[];
  isElective?: boolean;
  isEarlyLearning?: boolean;
  isAceAligned?: boolean;
  units?: SubjectUnit[];
  archived: boolean;
  createdAt: string;
}

export interface ClassSubjectAllocation {
  id: string;
  tenantId: string;
  classId: string;
  subjectId: string;
  academicYearId?: string;
  termName?: string;
  teacherId?: string;
  studentLevel?: string;
  createdAt: string;
}

export interface FileRecord {
  id: string;
  tenantId: string;
  ownerUserId: string;
  category:
    | 'student_photo'
    | 'academic_document'
    | 'identity_document'
    | 'lesson_attachment'
    | 'assignment_submission'
    | 'course_material'
    | 'message_attachment'
    | 'notebook_attachment'
    | 'payment_evidence'
    | 'form_attachment'
    | 'cms_media';
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  isPrivateSensitive: boolean;
  relatedEntityId?: string;
  createdAt: string;
}

export interface LessonPlan {
  id: string;
  tenantId: string;
  classId: string;
  subjectId: string;
  teacherId: string;
  termName: string;
  weekLabel: string;
  title: string;
  learningObjectives: string[];
  activities: string;
  resources: string;
  attachmentFileIds: string[];
  status: LessonPlanStatus;
  reviewNotes?: string;
  reviewedBy?: string;
  history: { status: LessonPlanStatus; actorId: string; actorName: string; note?: string; at: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface Assignment {
  id: string;
  tenantId: string;
  classId: string;
  subjectId: string;
  teacherId: string;
  title: string;
  instructions: string;
  dueDate: string;
  maxScore: number;
  attachmentFileIds: string[];
  published: boolean;
  createdAt: string;
}

export type SubmissionStatus = 'draft' | 'submitted' | 'graded' | 'resubmit_requested';

export interface Submission {
  id: string;
  tenantId: string;
  assignmentId: string;
  classId: string;
  subjectId: string;
  studentId: string;
  teacherId: string;
  notes: string;
  fileIds: string[];
  status?: SubmissionStatus;
  attemptNumber?: number;
  idempotencyKey?: string;
  score?: number;
  feedback?: string;
  gradedAt?: string;
  submittedAt: string;
  updatedAt?: string;
  history?: { attemptNumber: number; notes: string; fileIds: string[]; at: string; status: SubmissionStatus }[];
}

export type CourseMaterialStatus = 'Draft' | 'Review' | 'Approved' | 'Published' | 'Archived';

export type CourseMaterialType =
  | 'pdf'
  | 'word'
  | 'presentation'
  | 'video'
  | 'audio'
  | 'image'
  | 'notes'
  | 'link'
  | 'worksheet'
  | 'practice';

export interface CourseMaterial {
  id: string;
  tenantId: string;
  subjectId: string;
  classId?: string;
  academicLevel?: string;
  unitOrPaceRef?: string;
  title: string;
  materialType: CourseMaterialType;
  learningObjective: string;
  description: string;
  audience: 'students' | 'teachers' | 'all';
  externalUrl?: string;
  notesContent?: string;
  fileIds: string[];
  status: CourseMaterialStatus;
  publishedAt?: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type PaceGoalStatus =
  | 'in_progress'
  | 'awaiting_review'
  | 'verified'
  | 'retake_required';

export interface PaceGoalCard {
  id: string;
  tenantId: string;
  studentId: string;
  subjectId: string;
  paceIdentifier: string;
  currentPageOrActivity: string;
  dailyTarget: string;
  startDate: string;
  expectedCompletionDate: string;
  studentNote?: string;
  supervisorId?: string;
  supervisorFeedback?: string;
  workMode: 'assisted' | 'independent';
  completionStatus: PaceGoalStatus;
  scriptureReflection?: string;
  createdAt: string;
  updatedAt: string;
  verifiedAt?: string;
}

export type NotebookItemKind =
  | 'note'
  | 'bookmark'
  | 'checklist'
  | 'study_goal'
  | 'flashcard'
  | 'practice'
  | 'saved_resource'
  | 'reminder'
  | 'portfolio'
  | 'offline_pack';

export interface StudentNotebookItem {
  id: string;
  tenantId: string;
  studentId: string;
  subjectId?: string;
  kind: NotebookItemKind;
  title: string;
  content: string;
  answerOrBack?: string;
  completed?: boolean;
  reminderDate?: string;
  offlineReady?: boolean;
  fileIds?: string[];
  sharedWithTeacherId?: string;
  createdAt: string;
  updatedAt: string;
}

export type InboxCategory =
  | 'message'
  | 'announcement'
  | 'feedback'
  | 'assessment'
  | 'confirmation';

export interface InboxMessage {
  id: string;
  tenantId: string;
  threadId: string;
  senderId: string;
  senderName: string;
  senderRole: PortalRole;
  recipientId: string;
  recipientName: string;
  recipientRole: PortalRole;
  subject: string;
  body: string;
  category: InboxCategory;
  isDraft: boolean;
  readByRecipient: boolean;
  archivedBySender?: boolean;
  archivedByRecipient?: boolean;
  fileIds: string[];
  createdAt: string;
}

export interface AttendanceCorrectionRequest {
  id: string;
  tenantId: string;
  studentId: string;
  studentName: string;
  attendanceRecordId?: string;
  date: string;
  requestedStatus: 'Present' | 'Late' | 'Excused';
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  reviewerNote?: string;
  reviewedBy?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface SafeguardingReport {
  id: string;
  tenantId: string;
  studentId: string;
  category: 'Safety' | 'Wellbeing' | 'Bullying' | 'Privacy' | 'Other';
  urgency: 'Normal' | 'Urgent';
  message: string;
  status: 'Received' | 'Under Review' | 'Resolved';
  designatedReviewerNote?: string;
  createdAt: string;
}

export interface AuthTokenRecord {
  id: string;
  userId: string;
  tenantId: string;
  email: string;
  tokenHash: string;
  purpose: 'verify_email' | 'reset_password';
  expiresAt: string;
  usedAt?: string;
  createdAt: string;
}

export interface AttendanceRecord {
  id: string;
  tenantId: string;
  classId: string;
  subjectId?: string;
  studentId: string;
  date: string;
  status: 'Present' | 'Absent' | 'Late' | 'Excused';
  note?: string;
  recordedBy: string;
  createdAt: string;
}

export interface AssessmentResult {
  id: string;
  tenantId: string;
  classId: string;
  subjectId: string;
  studentId: string;
  termName: string;
  title: string;
  score: number;
  maxScore: number;
  gradeLabel: string;
  published: boolean;
  recordedBy: string;
  createdAt: string;
}

export interface FeeStructure {
  id: string;
  tenantId: string;
  classId: string;
  termName: string;
  name: string;
  amountMinor: number;
  dueDate: string;
  createdAt: string;
}

export interface StudentInvoice {
  id: string;
  tenantId: string;
  studentId: string;
  classId: string;
  feeStructureId?: string;
  termName: string;
  description: string;
  invoiceNumber: string;
  amountMinor: number;
  discountMinor: number;
  discountReason?: string;
  dueDate: string;
  createdAt: string;
  createdBy: string;
}

export interface FinancialPayment {
  id: string;
  tenantId: string;
  invoiceId: string;
  studentId: string;
  receiptNumber?: string;
  reference: string;
  idempotencyKey: string;
  amountMinor: number;
  method: 'Bank Transfer' | 'Card' | 'Mobile Money' | 'Cash' | 'Cheque' | 'Adjustment' | 'Reversal';
  status: PaymentStatus;
  notes?: string;
  recordedBy: string;
  verifiedBy?: string;
  verifiedAt?: string;
  reversalOfPaymentId?: string;
  createdAt: string;
}

export interface TimetableSlot {
  id: string;
  tenantId: string;
  classId: string;
  subjectId: string;
  teacherId?: string;
  dayOfWeek: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';
  startTime: string;
  endTime: string;
  room?: string;
}

export interface Notice {
  id: string;
  tenantId: string;
  title: string;
  body: string;
  audience: ('all' | 'student' | 'teacher' | 'guardian' | 'admin' | 'finance')[];
  published: boolean;
  authorId: string;
  authorName: string;
  createdAt: string;
}

export interface CmsPage {
  id: string;
  tenantId: string;
  slug: string;
  title: string;
  section: 'home' | 'about' | 'calendar' | 'notice' | 'resource';
  content: string;
  status: CmsStatus;
  version: number;
  versions: { version: number; title: string; content: string; editedBy: string; at: string }[];
  approvedBy?: string;
  publishedAt?: string;
  updatedAt: string;
}

export interface SafeguardingSummary {
  id: string;
  tenantId: string;
  campusId?: string;
  category: string;
  severity: 'Low' | 'Moderate' | 'High';
  status: 'Open' | 'Under Review' | 'Resolved';
  summary: string;
  restrictedReference: string;
  reportedBy: string;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  tenantId: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface PilotInquiry {
  id: string;
  institutionName: string;
  contactName: string;
  email: string;
  phone?: string;
  studentCount?: string;
  message?: string;
  createdAt: string;
}

export interface SessionState {
  token: string;
  user: UserProfile;
  institution: Institution;
}

export interface InvoiceWithBalance extends StudentInvoice {
  verifiedPaidMinor: number;
  pendingMinor: number;
  netDueMinor: number;
  outstandingMinor: number;
  status: 'Paid' | 'Partially Paid' | 'Pending Verification' | 'Unpaid';
}

export interface ChildLinkRequest {
  id: string;
  tenantId: string;
  guardianId: string;
  guardianName: string;
  guardianEmail: string;
  studentReference: string;
  invitationCode?: string;
  relationship: string;
  notes?: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Revoked';
  resolvedStudentId?: string;
  reviewerNote?: string;
  reviewedBy?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface GuardianAppointment {
  id: string;
  tenantId: string;
  guardianId: string;
  guardianName: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  teacherName: string;
  subjectName?: string;
  date: string;
  timeSlot: string;
  reason: string;
  status: 'Requested' | 'Confirmed' | 'Cancelled' | 'Rescheduled' | 'Completed';
  teacherNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolFormTemplate {
  id: string;
  tenantId: string;
  title: string;
  category: 'Permission Slip' | 'Field Trip' | 'Activity Consent' | 'Medical & Emergency' | 'Authorized Pickup' | 'Record Amendment' | 'General';
  description: string;
  requiresAttachment: boolean;
  dueDate?: string;
  fields: { id: string; label: string; required: boolean }[];
  active: boolean;
  version: number;
  createdAt: string;
}

export interface FormSubmissionRecord {
  id: string;
  tenantId: string;
  formId: string;
  formTitle: string;
  formVersion: number;
  guardianId: string;
  guardianName: string;
  studentId: string;
  studentName: string;
  responses: Record<string, string>;
  fileIds: string[];
  consentConfirmed: boolean;
  status: 'Submitted' | 'Under Review' | 'Approved' | 'Rejected';
  reviewerNote?: string;
  submittedAt: string;
  updatedAt: string;
  history: { version: number; status: string; actorName: string; note?: string; at: string }[];
}

export type SupportRequestCategory =
  | 'Academic'
  | 'Attendance'
  | 'Finance'
  | 'Transport'
  | 'Boarding'
  | 'Record Correction'
  | 'Welfare'
  | 'Safeguarding';

export interface GuardianSupportRequest {
  id: string;
  tenantId: string;
  guardianId: string;
  guardianName: string;
  studentId?: string;
  studentName?: string;
  category: SupportRequestCategory;
  department: string;
  urgency: 'Normal' | 'Urgent';
  subject: string;
  message: string;
  status: 'Draft' | 'Submitted' | 'Under Review' | 'Resolved' | 'Declined';
  staffNote?: string;
  isRestrictedSafeguarding: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GuardianAttendanceExplanation {
  id: string;
  tenantId: string;
  guardianId: string;
  guardianName: string;
  studentId: string;
  studentName: string;
  attendanceRecordId?: string;
  date: string;
  type: 'Absence Explanation' | 'Correction Request';
  requestedStatus: 'Present' | 'Late' | 'Excused';
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  reviewerNote?: string;
  reviewedBy?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface SchoolCalendarEvent {
  id: string;
  tenantId: string;
  title: string;
  category: 'Holiday' | 'Assessment' | 'School Event' | 'Meeting';
  date: string;
  endDate?: string;
  description: string;
  audience: ('all' | 'guardian' | 'student' | 'teacher')[];
}

export interface FeeInstalmentPlan {
  id: string;
  tenantId: string;
  invoiceId: string;
  studentId: string;
  label: string;
  amountMinor: number;
  dueDate: string;
  status: 'Upcoming' | 'Paid' | 'Overdue';
}

export type ExpenseCategory =
  | 'Salaries & Staff Costs'
  | 'Utilities'
  | 'Academic Materials'
  | 'Feeding'
  | 'Transport'
  | 'Maintenance'
  | 'Procurement'
  | 'School Activities'
  | 'Other';

export interface ExpenseRecord {
  id: string;
  tenantId: string;
  category: ExpenseCategory;
  vendor: string;
  description: string;
  amountMinor: number;
  paymentMethod: 'Cash' | 'Bank Transfer' | 'Mobile Money' | 'Cheque' | 'Card';
  reference?: string;
  status: 'pending' | 'approved' | 'paid' | 'rejected';
  isConfidentialSalary: boolean;
  date: string;
  recordedBy: string;
  approvedBy?: string;
  paidAt?: string;
  createdAt: string;
}

export interface BudgetAllocation {
  id: string;
  tenantId: string;
  category: ExpenseCategory;
  periodLabel: string;
  allocatedMinor: number;
  updatedAt: string;
}

export interface ClinicVisitRecord {
  id: string;
  tenantId: string;
  studentId: string;
  studentName: string;
  visitDate: string;
  visitTime: string;
  symptoms: string;
  observations: string;
  injuryOrIncident?: string;
  authorizedCare?: string;
  referralStatus: 'None' | 'Pending Referral' | 'Referred to Clinic/Hospital';
  guardianContacted: boolean;
  guardianNotificationStatus: 'Not Needed' | 'Pending' | 'Contacted' | 'Reached';
  followUpRequired: boolean;
  followUpDate?: string;
  followUpCompleted?: boolean;
  emergencyEscalation: boolean;
  carePlanNote?: string;
  recordedBy: string;
  createdAt: string;
}

export interface ClinicSupplyItem {
  id: string;
  tenantId: string;
  name: string;
  quantity: number;
  reorderLevel: number;
  unit: string;
  updatedAt: string;
}

export interface LibraryBookRecord {
  id: string;
  tenantId: string;
  title: string;
  author: string;
  publisher?: string;
  isbn?: string;
  barcode?: string;
  category: string;
  shelfLocation?: string;
  totalCopies: number;
  availableCopies: number;
  createdAt: string;
}

export interface LibraryLoanRecord {
  id: string;
  tenantId: string;
  bookId: string;
  bookTitle: string;
  borrowerId: string;
  borrowerName: string;
  borrowerRole: 'student' | 'staff';
  issuedAt: string;
  dueDate: string;
  returnedAt?: string;
  renewedCount: number;
  status: 'Issued' | 'Reserved' | 'Returned' | 'Overdue' | 'Lost' | 'Damaged';
  fineAmountMinor?: number;
  fineInvoiceId?: string;
}

export interface LibraryAcquisitionRecord {
  id: string;
  tenantId: string;
  title: string;
  author: string;
  requestedBy: string;
  quantity: number;
  estimatedCostMinor?: number;
  status: 'Requested' | 'Approved' | 'Ordered' | 'Received' | 'Declined';
  createdAt: string;
}

export interface StaffHrRecord {
  id: string;
  tenantId: string;
  userId?: string;
  fullName: string;
  email: string;
  department: string;
  position: string;
  employmentStatus: 'Active' | 'Probation' | 'On Leave' | 'Inactive';
  phone?: string;
  attendanceSummaryNote?: string;
  professionalDevelopment?: string;
  performanceReviewSummary?: string;
  confidentialPayrollMinor?: number;
  payrollCurrency?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LeaveRequestRecord {
  id: string;
  tenantId: string;
  staffName: string;
  staffUserId?: string;
  department: string;
  leaveType: 'Annual' | 'Sick' | 'Compassionate' | 'Study' | 'Unpaid';
  startDate: string;
  endDate: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Declined';
  reviewedBy?: string;
  createdAt: string;
}

export interface OperationsRecord {
  id: string;
  tenantId: string;
  module: 'boarding' | 'transport' | 'catering' | 'maintenance' | 'procurement' | 'inventory';
  title: string;
  category: string;
  assignee?: string;
  locationOrRoute?: string;
  quantity?: number;
  estimatedCostMinor?: number;
  dueDate?: string;
  status: 'Active' | 'Pending' | 'In Progress' | 'Completed' | 'Overdue' | 'Low Stock';
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type DataQualityStatus =
  | 'New'
  | 'Assigned'
  | 'Under Review'
  | 'Confirmed Discrepancy'
  | 'False Positive'
  | 'Resolved';

export interface DataQualityFlag {
  id: string;
  tenantId: string;
  fingerprint: string;
  issueType: 'Invalid Information' | 'Missing Information' | 'Suspected Inconsistency';
  category: string;
  description: string;
  affectedEntity: string;
  affectedId?: string;
  supportingDetails: string;
  severity: 'Low' | 'Medium' | 'High';
  recommendedAction: string;
  assignedReviewer?: string;
  status: DataQualityStatus;
  resolutionNote?: string;
  detectedAt: string;
  updatedAt: string;
}

export interface ExecutiveAlertRecord {
  id: string;
  tenantId: string;
  category:
    | 'Admissions'
    | 'Capacity'
    | 'Attendance'
    | 'Academics'
    | 'Staffing'
    | 'Finance'
    | 'Welfare'
    | 'Maintenance'
    | 'Data Quality';
  severity: 'Low' | 'Medium' | 'High';
  title: string;
  details: string;
  department: string;
  dueDate?: string;
  recommendedAction: string;
  targetTab: string;
  status: 'Open' | 'Acknowledged' | 'Resolved';
  createdAt: string;
}

export interface StudentMovementRecord {
  id: string;
  tenantId: string;
  studentId: string;
  studentName: string;
  type: 'Admission' | 'Class Transfer' | 'Promotion' | 'Withdrawal' | 'Graduation';
  fromClass?: string;
  toClass?: string;
  effectiveDate: string;
  notes?: string;
  approvedBy: string;
  createdAt: string;
}

export type AppointmentStage =
  | 'Application'
  | 'Qualification Verification'
  | 'Interview'
  | 'Recommended'
  | 'Executive Approved'
  | 'Appointment Letter Sent'
  | 'Accepted'
  | 'Onboarding'
  | 'Active'
  | 'Declined'
  | 'Offboarded';

export type DelegablePermissionKey =
  | 'admissions_review'
  | 'academic_oversight'
  | 'lesson_plan_review'
  | 'communications_send'
  | 'utilities_manage'
  | 'reports_generate'
  | 'hr_recommend'
  | 'operations_manage';

export interface StaffVacancy {
  id: string;
  tenantId: string;
  campusId?: string;
  title: string;
  department: string;
  employmentType: 'Full-time' | 'Part-time' | 'Contract' | 'Temporary';
  description: string;
  requirements: string;
  closingDate?: string;
  status: 'Open' | 'Shortlisting' | 'Filled' | 'Closed';
  createdBy: string;
  createdAt: string;
}

export interface StaffAppointmentRecord {
  id: string;
  tenantId: string;
  vacancyId?: string;
  campusId?: string;
  applicantName: string;
  email: string;
  phone?: string;
  department: string;
  position: string;
  employmentType: 'Full-time' | 'Part-time' | 'Contract' | 'Temporary';
  stage: AppointmentStage;
  qualificationNotes?: string;
  qualificationsVerified: boolean;
  interviewDate?: string;
  interviewNotes?: string;
  recommendedBy?: string;
  recommendationNote?: string;
  approvedBy?: string;
  approvedAt?: string;
  appointmentLetterSentAt?: string;
  appointmentLetterBody?: string;
  acceptedAt?: string;
  contractStartDate?: string;
  contractEndDate?: string;
  probationEndsAt?: string;
  contractRenewalDate?: string;
  proposedRole?: PortalRole;
  proposedAdminPosition?: AdminPosition;
  grantedPermissions: DelegablePermissionKey[];
  permissionsApproved: boolean;
  permissionsApprovedBy?: string;
  permissionsApprovedAt?: string;
  linkedUserId?: string;
  documentFileIds: string[];
  offboardingReason?: string;
  offboardedAt?: string;
  history: { stage: string; actorName: string; note?: string; at: string }[];
  createdAt: string;
  updatedAt: string;
}

export type CommunicationFolder = 'inbox' | 'drafts' | 'sent' | 'scheduled' | 'archived';

export type CommunicationAudienceType =
  | 'student_individual'
  | 'guardians_selected'
  | 'class_parents'
  | 'employee_individual'
  | 'teaching_staff'
  | 'admin_staff'
  | 'department'
  | 'campus'
  | 'all_eligible';

export type CommunicationCategory =
  | 'Circular'
  | 'Admission Notice'
  | 'Appointment Letter'
  | 'Meeting Invitation'
  | 'Fee Reminder'
  | 'Examination Notice'
  | 'Newsletter'
  | 'Emergency Announcement'
  | 'General';

export interface EmailTemplateRecord {
  id: string;
  tenantId: string;
  name: string;
  category: CommunicationCategory;
  subject: string;
  body: string;
  updatedBy: string;
  updatedAt: string;
}

export interface CommunicationDeliveryItem {
  recipientId?: string;
  recipientName: string;
  recipientEmailMasked: string;
  recipientRole: string;
  portalStatus: 'Delivered (Portal)' | 'Queued' | 'Failed';
  externalEmailStatus: 'Pending SMTP Setup' | 'Sent' | 'Skipped (Internal Only)' | 'Failed';
  note?: string;
}

export interface SchoolCommunication {
  id: string;
  tenantId: string;
  campusId?: string;
  folder: CommunicationFolder;
  direction: 'outbound' | 'inbound';
  category: CommunicationCategory;
  audienceType: CommunicationAudienceType;
  audienceTarget?: string;
  audienceLabel: string;
  subject: string;
  body: string;
  senderId: string;
  senderName: string;
  senderPosition: string;
  recipientCount: number;
  requiresApproval: boolean;
  approvedBy?: string;
  scheduledFor?: string;
  sentAt?: string;
  deliveries: CommunicationDeliveryItem[];
  createdAt: string;
  updatedAt: string;
}

export type UtilityCategory =
  | 'Water'
  | 'Electricity'
  | 'Gas'
  | 'Internet'
  | 'Waste Collection'
  | 'Generator Fuel'
  | 'Security Services'
  | 'Rent'
  | 'Other';

export interface UtilityBillRecord {
  id: string;
  tenantId: string;
  campusId?: string;
  category: UtilityCategory;
  supplier: string;
  invoiceNumber: string;
  billingPeriod: string;
  consumptionQty?: number;
  consumptionUnit?: string;
  amountMinor: number;
  dueDate: string;
  status: 'Submitted' | 'Verified' | 'Approved' | 'Paid' | 'Rejected';
  responsibleOfficer: string;
  verifiedBy?: string;
  approvedBy?: string;
  paidBy?: string;
  paidAt?: string;
  paymentMethod?: 'Cash' | 'Bank Transfer' | 'Mobile Money' | 'Cheque' | 'Card';
  paymentReference?: string;
  linkedExpenseId?: string;
  supportingFileIds: string[];
  notes?: string;
  duplicateFlag?: boolean;
  unusualConsumptionFlag?: boolean;
  unusualConsumptionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GatewayQueryResult {
  id: string;
  query: string;
  intent: string;
  engine: 'deterministic-database';
  externalAiUsed: false;
  authorizedScope: string;
  timestamp: string;
  title: string;
  summary: string;
  metrics?: { label: string; value: string }[];
  rows?: { label: string; detail: string; status?: string }[];
  draftProposal?: {
    actionLabel: string;
    targetTab: string;
    subject?: string;
    body?: string;
    requiresHumanConfirmation: true;
  };
  disclaimer?: string;
}
