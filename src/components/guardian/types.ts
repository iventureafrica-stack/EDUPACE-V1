import type {
  AttendanceRecord,
  ChildLinkRequest,
  FeeInstalmentPlan,
  FileRecord,
  GuardianAttendanceExplanation,
  InvoiceWithBalance,
  Notice,
  SchoolCalendarEvent,
} from '../../types';

export interface GuardianChildSummary {
  id: string;
  fullName: string;
  preferredName?: string;
  studentNumber?: string;
  classNames: string[];
  attendanceRatePct: number | null;
  outstandingMinor: number;
  pendingMinor: number;
}

export interface GuardianChildrenPayload {
  children: GuardianChildSummary[];
  linkRequests: ChildLinkRequest[];
  unreadMessagesCount: number;
  notices: Notice[];
}

export interface GuardianSubjectUnit {
  id: string;
  title: string;
  paceRef?: string;
  level?: string;
  summary: string;
}

export interface GuardianSubjectPaceGoal {
  id: string;
  title: string;
  paceNumber?: string;
  targetDate?: string;
  progressPct?: number;
  status: string;
  supervisorVerified?: boolean;
  supervisorNote?: string;
}

export interface GuardianSubjectOverview {
  id: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  category: string;
  academicLevel: string;
  isAceAligned: boolean;
  className: string;
  teacherId: string;
  teacherName: string;
  units: GuardianSubjectUnit[];
  goals: GuardianSubjectPaceGoal[];
  results: {
    id: string;
    title: string;
    termName: string;
    score: number;
    maxScore: number;
    gradeLabel?: string;
    feedback?: string;
    createdAt?: string;
  }[];
  lessonPlans: {
    id: string;
    title: string;
    weekLabel: string;
    termName: string;
    learningObjectives: string[];
  }[];
  materials: {
    id: string;
    title: string;
    materialType: string;
    learningObjective?: string;
    description?: string;
    externalUrl?: string;
    notesContent?: string;
    files: FileRecord[];
  }[];
}

export interface GuardianAssignmentItem {
  id: string;
  subjectId: string;
  subjectName: string;
  teacherName: string;
  title: string;
  instructions: string;
  dueDate: string;
  maxScore: number;
  childSubmission: {
    id: string;
    status: string;
    submittedAt: string;
    score?: number;
    feedback?: string;
    gradedAt?: string;
  } | null;
}

export interface GuardianPaymentRecord {
  id: string;
  invoiceId: string;
  receiptNumber?: string;
  reference: string;
  amountMinor: number;
  method: string;
  status: 'pending' | 'verified' | 'rejected' | 'reversed';
  verifiedAt?: string;
  createdAt: string;
}

export interface GuardianChildOverview {
  child: {
    id: string;
    fullName: string;
    studentNumber?: string;
    classNames: string[];
  };
  subjects: GuardianSubjectOverview[];
  assignments: GuardianAssignmentItem[];
  results: {
    id: string;
    subjectId: string;
    subjectName: string;
    title: string;
    termName: string;
    score: number;
    maxScore: number;
    gradeLabel?: string;
    feedback?: string;
    createdAt?: string;
  }[];
  attendance: AttendanceRecord[];
  attendanceSummary: {
    total: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    ratePct: number | null;
  };
  attendanceExplanations: GuardianAttendanceExplanation[];
  timetable: {
    id: string;
    dayOfWeek: string;
    startTime: string;
    endTime: string;
    room?: string;
    subjectName: string;
    teacherName: string;
  }[];
  calendarEvents: SchoolCalendarEvent[];
  invoices: InvoiceWithBalance[];
  payments: GuardianPaymentRecord[];
  instalments: FeeInstalmentPlan[];
  feeSummary: {
    totalChargedMinor: number;
    totalDiscountsMinor: number;
    netDueMinor: number;
    verifiedPaidMinor: number;
    pendingMinor: number;
    outstandingMinor: number;
  };
  teachers: { id: string; fullName: string; subjectName: string }[];
}
