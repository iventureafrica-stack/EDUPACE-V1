import type {
  Assignment,
  AttendanceRecord,
  CourseMaterial,
  FileRecord,
  InvoiceWithBalance,
  Notice,
  PaceGoalCard,
  Submission,
} from '../../types';

export interface StudentSubjectAllocation {
  id: string;
  classId: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  category: string;
  academicLevel: string;
  isEarlyLearning: boolean;
  isElective: boolean;
  className: string;
  teacherName: string;
  teacherId: string;
  goalsCount: number;
  publishedMaterialsCount: number;
  unitsCount: number;
}

export interface StudentTodayObjective {
  id: string;
  title: string;
  weekLabel: string;
  termName: string;
  subjectId: string;
  subjectName: string;
  objectives: string[];
  resources: string;
}

export interface StudentAssignmentItem extends Assignment {
  subjectName: string;
  teacherName: string;
  mySubmission: Submission | null;
}

export interface StudentResultItem {
  id: string;
  subjectId: string;
  subjectName: string;
  termName: string;
  title: string;
  score: number;
  maxScore: number;
  gradeLabel: string;
  createdAt: string;
}

export interface StudentPaceGoalItem extends PaceGoalCard {
  subjectName: string;
}

export interface StudentReceiptItem {
  id: string;
  receiptNumber?: string;
  reference: string;
  amountMinor: number;
  method: string;
  verifiedAt?: string;
  invoiceId: string;
}

export interface StudentTimetableItem {
  id: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  room?: string;
  subjectId: string;
  subjectName: string;
  teacherName: string;
}

export interface StudentDashboardData {
  subjects: StudentSubjectAllocation[];
  todayObjectives: StudentTodayObjective[];
  paceGoals: StudentPaceGoalItem[];
  assignments: StudentAssignmentItem[];
  results: StudentResultItem[];
  attendance: AttendanceRecord[];
  attendanceSummary: {
    total: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    ratePct: number | null;
  };
  feeSummary: {
    netDueMinor: number;
    totalChargedMinor: number;
    totalDiscountsMinor: number;
    verifiedPaidMinor: number;
    pendingMinor: number;
    outstandingMinor: number;
  };
  invoices: InvoiceWithBalance[];
  receipts: StudentReceiptItem[];
  timetable: StudentTimetableItem[];
  notices: Notice[];
  unreadMessagesCount: number;
  supervisors: { id: string; fullName: string; subjectName: string }[];
  progressSummary: {
    verifiedGoals: number;
    totalGoals: number;
    completedAssignments: number;
    outstandingAssignments: number;
    avgScorePct: number | null;
  };
  aiTutorEnabled: boolean;
}

export interface AuthorizedMaterial extends CourseMaterial {
  files: FileRecord[];
}
