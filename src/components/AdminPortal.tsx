import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  Bell,
  BookMarked,
  BookOpen,
  Briefcase,
  Building2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  HeartPulse,
  Landmark,
  LayoutDashboard,
  Mail,
  Megaphone,
  Plus,
  Printer,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  UserCheck,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import { PortalShell, type NavItem } from './PortalShell';
import { ExecCommandDashboard } from './executive/ExecCommandDashboard';
import { ExecStudentsAdmissionsTab } from './executive/ExecStudentsAdmissionsTab';
import { ExecAcademicIntelligenceTab } from './executive/ExecAcademicIntelligenceTab';
import { ExecDataQualityTab } from './executive/ExecDataQualityTab';
import { ExecFinanceOversightTab } from './executive/ExecFinanceOversightTab';
import { ExecNurseModuleTab } from './executive/ExecNurseModuleTab';
import { ExecLibraryModuleTab } from './executive/ExecLibraryModuleTab';
import { ExecHrModuleTab } from './executive/ExecHrModuleTab';
import { ExecOperationsModuleTab } from './executive/ExecOperationsModuleTab';
import { ExecAlertsTab } from './executive/ExecAlertsTab';
import { ExecReportsTab } from './executive/ExecReportsTab';
import { ExecModulesSettingsTab } from './executive/ExecModulesSettingsTab';
import { ExecAppointmentsTab } from './executive/ExecAppointmentsTab';
import { ExecCommunicationsTab } from './executive/ExecCommunicationsTab';
import { ExecUtilitiesTab } from './executive/ExecUtilitiesTab';
import { ExecRequestGatewayTab } from './executive/ExecRequestGatewayTab';
import {
  EmptyState,
  FieldLabel,
  InlineAlert,
  MetricTile,
  ModalDialog,
  SectionHeader,
  SkeletonRows,
  inputClassName,
  inputStyle,
} from './UiPrimitives';
import { apiRequest, downloadAuthorizedFile } from '../lib/api';
import { downloadCsv, downloadExcelXml, formatDate, formatMoney } from '../lib/format';
import type {
  AcademicYear,
  AuditEntry,
  Campus,
  ChildLinkRequest,
  CmsPage,
  FileRecord,
  Institution,
  LessonPlan,
  LessonPlanStatus,
  Notice,
  PortalRole,
  SafeguardingSummary,
  SchoolClass,
  Subject,
  ThemeId,
  UserProfile,
} from '../types';

interface AdminPortalProps {
  institution: Institution;
  user: UserProfile;
  theme: ThemeId;
  onThemeChange: (t: ThemeId) => void;
  onInstitutionUpdate: (inst: Institution) => void;
  onLogout: () => void;
  onOpenArchitecture: () => void;
  onSwitchSandboxPortal?: (role: PortalRole) => void;
}

interface ExecOverview {
  metrics: {
    activeStudentsCount: number;
    pendingAdmissionsCount: number;
    staffCount: number;
    teachersCount: number;
    classesCount: number;
    subjectsCount: number;
    campusesCount: number;
    pendingApprovalsCount: number;
    attendanceRatePct: number | null;
    avgAcademicPct: number | null;
    lessonPlansTotal: number;
    lessonCoveragePct: number | null;
    totalInvoicedMinor: number;
    totalCollectedMinor: number;
    totalPendingMinor: number;
    totalOutstandingMinor: number;
    openSafeguardingCount: number;
  };
  campusComparison: {
    id: string;
    name: string;
    code: string;
    classesCount: number;
    studentsCount: number;
    attendanceRatePct: number | null;
    collectedMinor: number;
    outstandingMinor: number;
  }[];
  teacherPerformance: {
    id: string;
    name: string;
    allocationsCount: number;
    lessonPlansCount: number;
    publishedPlansCount: number;
    submissionsGraded: number;
    submissionsTotal: number;
  }[];
  safeguardingSummaries: SafeguardingSummary[];
  pendingApplicants: {
    id: string;
    fullName: string;
    email: string;
    role: string;
    adminPosition?: string;
    requestedClassId?: string;
    createdAt: string;
  }[];
  lessonPlanPipeline: { status: LessonPlanStatus; count: number }[];
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  institution,
  user,
  theme,
  onThemeChange,
  onInstitutionUpdate,
  onLogout,
  onOpenArchitecture,
  onSwitchSandboxPortal,
}) => {
  const [tab, setTab] = useState('overview');
  const [draftNoticePrefill, setDraftNoticePrefill] = useState<{ subject?: string; body?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [campusFilter, setCampusFilter] = useState('');

  const [overview, setOverview] = useState<ExecOverview | null>(null);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<(SchoolClass & { studentCount?: number; subjectCount?: number })[]>([]);
  const [correctionModalUser, setCorrectionModalUser] = useState<{ id: string; fullName: string } | null>(null);
  const [correctionNote, setCorrectionNote] = useState('');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [usersList, setUsersList] = useState<(UserProfile & { files?: FileRecord[] })[]>([]);
  const [lessonPlans, setLessonPlans] = useState<LessonPlan[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [cmsPages, setCmsPages] = useState<CmsPage[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [childLinkRequests, setChildLinkRequests] = useState<ChildLinkRequest[]>([]);
  const [linkSelectMap, setLinkSelectMap] = useState<Record<string, string>>({});

  // Class Workspace state
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [classWorkspace, setClassWorkspace] = useState<{
    schoolClass: SchoolClass;
    members: UserProfile[];
    allocations: { id: string; subject?: Subject; teacher?: UserProfile | null; termName?: string }[];
    lessonPlans: LessonPlan[];
    attendance: { id: string; status: string; date: string; studentId: string }[];
    results: { id: string; title: string; score: number; maxScore: number; published: boolean }[];
    feeStructures: { id: string; name: string; amountMinor: number; termName: string; dueDate: string }[];
    outstandingMinor: number;
  } | null>(null);

  // Forms / Modals
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [classForm, setClassForm] = useState({ name: '', stream: '', level: '', campusId: '', capacity: '' });
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [subjectForm, setSubjectForm] = useState({ name: '', code: '', description: '' });
  const [allocModalOpen, setAllocModalOpen] = useState(false);
  const [allocForm, setAllocForm] = useState({ classId: '', subjectId: '', teacherId: '', termName: 'Term 1' });
  const [campusForm, setCampusForm] = useState({ name: '', code: '', location: '' });
  const [yearForm, setYearForm] = useState({ name: '', startDate: '', endDate: '', term1: 'Term 1', term2: 'Term 2', term3: 'Term 3' });
  const [noticeForm, setNoticeForm] = useState({ title: '', body: '', audience: 'all' });
  const [cmsForm, setCmsForm] = useState({ title: '', slug: '', section: 'home', content: '' });
  const [safeguardForm, setSafeguardForm] = useState({ category: '', severity: 'Low', summary: '' });
  const [assignModalUser, setAssignModalUser] = useState<UserProfile | null>(null);
  const [assignClasses, setAssignClasses] = useState<string[]>([]);
  const [assignStudents, setAssignStudents] = useState<string[]>([]);
  const [settingsForm, setSettingsForm] = useState({
    name: institution.name,
    tagline: institution.tagline,
    curriculum: institution.curriculum,
    currency: institution.currency,
    address: institution.address,
    contactPhone: institution.contactPhone,
    attendanceThresholdPct: institution.policies.attendanceThresholdPct,
    academicPolicySummary: institution.policies.academicPolicySummary,
    safeguardingPolicySummary: institution.policies.safeguardingPolicySummary,
  });

  const canVerifyIdentity = user.adminPosition === 'Registrar' || user.adminPosition === 'Head Teacher';

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, cmp, yr, cls, sbj, usr, lp, ntc, cms, aud, clr] = await Promise.all([
        apiRequest<ExecOverview>(
          `/api/executive/overview${campusFilter ? `?campusId=${encodeURIComponent(campusFilter)}` : ''}`,
        ),
        apiRequest<{ campuses: Campus[] }>('/api/campuses'),
        apiRequest<{ academicYears: AcademicYear[] }>('/api/academic-years'),
        apiRequest<{ classes: (SchoolClass & { studentCount?: number; subjectCount?: number })[] }>('/api/classes'),
        apiRequest<{ subjects: Subject[] }>('/api/subjects'),
        apiRequest<{ users: (UserProfile & { files?: FileRecord[] })[] }>('/api/users'),
        apiRequest<{ lessonPlans: LessonPlan[] }>('/api/lesson-plans'),
        apiRequest<{ notices: Notice[] }>('/api/notices'),
        apiRequest<{ pages: CmsPage[] }>('/api/cms'),
        apiRequest<{ logs: AuditEntry[] }>('/api/audit-logs'),
        apiRequest<{ requests: ChildLinkRequest[] }>('/api/admin/child-link-requests').catch(() => ({ requests: [] })),
      ]);
      setOverview(ov);
      setCampuses(cmp.campuses);
      setYears(yr.academicYears);
      setClasses(cls.classes);
      setSubjects(sbj.subjects);
      setUsersList(usr.users);
      setLessonPlans(lp.lessonPlans);
      setNotices(ntc.notices);
      setCmsPages(cms.pages);
      setAuditLogs(aud.logs);
      setChildLinkRequests(clr.requests);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load dashboard data.' });
    } finally {
      setLoading(false);
    }
  }, [campusFilter]);

  const handleReviewChildLink = async (
    requestId: string,
    status: 'Approved' | 'Rejected' | 'Revoked',
  ) => {
    try {
      await apiRequest(`/api/guardian/link-requests/${encodeURIComponent(requestId)}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          studentId: status === 'Approved' ? linkSelectMap[requestId] || undefined : undefined,
        }),
      });
      setFeedback({ type: 'success', text: `Guardian child-link request marked as ${status}.` });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to review link request.' });
    }
  };

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openClassWorkspace = async (classId: string) => {
    setSelectedClassId(classId);
    try {
      const data = await apiRequest<typeof classWorkspace>(`/api/classes/${encodeURIComponent(classId)}/workspace`);
      setClassWorkspace(data);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to open class workspace.' });
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/classes', {
        method: 'POST',
        body: JSON.stringify({
          ...classForm,
          capacity: classForm.capacity ? Number(classForm.capacity) : undefined,
        }),
      });
      setClassModalOpen(false);
      setClassForm({ name: '', stream: '', level: '', campusId: '', capacity: '' });
      setFeedback({ type: 'success', text: 'Class created successfully.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Could not create class.' });
    }
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/subjects', { method: 'POST', body: JSON.stringify(subjectForm) });
      setSubjectModalOpen(false);
      setSubjectForm({ name: '', code: '', description: '' });
      setFeedback({ type: 'success', text: 'Subject created and ready for class assignment.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Could not create subject.' });
    }
  };

  const handleAllocateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/allocations', { method: 'POST', body: JSON.stringify(allocForm) });
      setAllocModalOpen(false);
      setFeedback({ type: 'success', text: 'Subject allocated to class.' });
      await loadAll();
      if (selectedClassId) await openClassWorkspace(selectedClassId);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Could not allocate subject.' });
    }
  };

  const handleVerifyUser = async (userId: string, status: 'active' | 'rejected' | 'suspended') => {
    try {
      await apiRequest(`/api/users/${encodeURIComponent(userId)}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setFeedback({ type: 'success', text: `Applicant status updated to ${status}.` });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update status.' });
    }
  };

  const handleImportAceTemplate = async () => {
    try {
      const res = await apiRequest<{ added: number }>('/api/subjects/import-ace', { method: 'POST' });
      setFeedback({
        type: 'success',
        text: `Imported ${res.added} editable A.C.E.-aligned subjects into your institution catalogue.`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to import catalogue.' });
    }
  };

  const handleRequestCorrection = (target: { id: string; fullName: string }) => {
    setCorrectionNote('');
    setCorrectionModalUser(target);
  };

  const submitCorrectionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctionModalUser || !correctionNote.trim()) return;
    try {
      await apiRequest(`/api/users/${encodeURIComponent(correctionModalUser.id)}/request-correction`, {
        method: 'POST',
        body: JSON.stringify({ note: correctionNote.trim() }),
      });
      setCorrectionModalUser(null);
      setCorrectionNote('');
      setFeedback({ type: 'success', text: 'Correction request recorded on the applicant’s bio-data.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Could not record correction request.' });
    }
  };

  const handleSaveAssignment = async () => {
    if (!assignModalUser) return;
    try {
      await apiRequest(`/api/users/${encodeURIComponent(assignModalUser.id)}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({
          assignedClassIds: assignClasses,
          linkedStudentIds: assignStudents,
        }),
      });
      setAssignModalUser(null);
      setFeedback({ type: 'success', text: 'Access scope updated.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update scope.' });
    }
  };

  const handleLessonTransition = async (planId: string, status: LessonPlanStatus) => {
    try {
      await apiRequest(`/api/lesson-plans/${encodeURIComponent(planId)}/transition`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setFeedback({ type: 'success', text: `Lesson plan moved to ${status}.` });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Transition failed.' });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ institution: Institution }>('/api/institution', {
        method: 'PATCH',
        body: JSON.stringify({
          name: settingsForm.name,
          tagline: settingsForm.tagline,
          curriculum: settingsForm.curriculum,
          currency: settingsForm.currency,
          theme,
          address: settingsForm.address,
          contactPhone: settingsForm.contactPhone,
          policies: {
            attendanceThresholdPct: Number(settingsForm.attendanceThresholdPct),
            academicPolicySummary: settingsForm.academicPolicySummary,
            safeguardingPolicySummary: settingsForm.safeguardingPolicySummary,
          },
        }),
      });
      onInstitutionUpdate(res.institution);
      setFeedback({ type: 'success', text: 'Institutional settings and policies saved.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save settings.' });
    }
  };

  const exportOverviewCsv = () => {
    if (!overview) return;
    downloadCsv(
      `${institution.code}-executive-summary.csv`,
      ['Metric', 'Value'],
      [
        ['Institution', institution.name],
        ['Active Students', overview.metrics.activeStudentsCount],
        ['Pending Admissions', overview.metrics.pendingAdmissionsCount],
        ['Active Staff', overview.metrics.staffCount],
        ['Classes', overview.metrics.classesCount],
        ['Subjects', overview.metrics.subjectsCount],
        ['Attendance Rate (%)', overview.metrics.attendanceRatePct ?? 'No records'],
        ['Academic Average (%)', overview.metrics.avgAcademicPct ?? 'No records'],
        ['Collected Fees', overview.metrics.totalCollectedMinor / 100],
        ['Outstanding Fees', overview.metrics.totalOutstandingMinor / 100],
      ],
    );
  };

  const exportOverviewExcel = () => {
    if (!overview) return;
    downloadExcelXml(
      `${institution.code}-executive-summary.xls`,
      'Executive Summary',
      ['Campus', 'Code', 'Classes', 'Students', 'Collected', 'Outstanding'],
      overview.campusComparison.map((c) => [
        c.name,
        c.code,
        c.classesCount,
        c.studentsCount,
        c.collectedMinor / 100,
        c.outstandingMinor / 100,
      ]),
    );
  };

  const teachers = usersList.filter((u) => u.role === 'teacher' && u.status === 'active');
  const students = usersList.filter((u) => u.role === 'student' && u.status === 'active');

  const enabledModules = institution.enabledModules || {};
  const anyOpsEnabled = Boolean(
    enabledModules.boarding ||
      enabledModules.transport ||
      enabledModules.catering ||
      enabledModules.maintenance ||
      enabledModules.procurement ||
      enabledModules.inventory,
  );
  const navigateExec = (target: string) => {
    setSelectedClassId(null);
    if (target === 'structure' || target === 'academics') {
      setTab('classes');
      return;
    }
    if (target === 'welfare') {
      setTab('governance');
      return;
    }
    setTab(target);
  };

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Command Centre', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'gateway', label: 'Request Gateway', icon: <Search className="w-4 h-4" /> },
    { id: 'alerts', label: 'Alerts & Decisions', icon: <Bell className="w-4 h-4" /> },
    { id: 'appointments', label: 'Staff Appointments', icon: <Briefcase className="w-4 h-4" /> },
    { id: 'communications', label: 'Communications', icon: <Mail className="w-4 h-4" /> },
    { id: 'utilities', label: 'Utilities & Bills', icon: <Zap className="w-4 h-4" /> },
    { id: 'students', label: 'Students & Admissions', icon: <GraduationCap className="w-4 h-4" />, badge: overview?.metrics.pendingAdmissionsCount || undefined },
    { id: 'classes', label: 'Classes & Subjects', icon: <BookOpen className="w-4 h-4" />, badge: classes.length || undefined },
    { id: 'intelligence', label: 'Academic Intelligence', icon: <Award className="w-4 h-4" /> },
    { id: 'data-quality', label: 'Data Quality Centre', icon: <ShieldAlert className="w-4 h-4" /> },
    { id: 'finance', label: 'Finance Oversight', icon: <Landmark className="w-4 h-4" /> },
    { id: 'people', label: 'Verification & Staff', icon: <Users className="w-4 h-4" />, badge: overview?.metrics.pendingApprovalsCount || undefined },
    { id: 'lessons', label: 'Lesson Plan Review', icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: 'campuses', label: 'Campuses & Years', icon: <Building2 className="w-4 h-4" /> },
    { id: 'reports', label: 'Reports Centre', icon: <FileSpreadsheet className="w-4 h-4" /> },
    ...(enabledModules.nurse || user.adminPosition === 'Nurse / Health Officer'
      ? [{ id: 'nurse', label: 'Nurse’s Office', icon: <HeartPulse className="w-4 h-4" /> }]
      : []),
    ...(enabledModules.library || user.adminPosition === 'Librarian'
      ? [{ id: 'library', label: 'Library', icon: <BookMarked className="w-4 h-4" /> }]
      : []),
    ...(enabledModules.hr || user.adminPosition === 'Human Resources Officer'
      ? [{ id: 'hr', label: 'Human Resources', icon: <UserCheck className="w-4 h-4" /> }]
      : []),
    ...(anyOpsEnabled || user.adminPosition === 'Operations Manager'
      ? [{ id: 'operations', label: 'Campus Operations', icon: <Wrench className="w-4 h-4" /> }]
      : []),
    { id: 'notices', label: 'Notices', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'cms', label: 'Website CMS', icon: <Globe className="w-4 h-4" /> },
    { id: 'governance', label: 'Governance & Audit', icon: <Shield className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings & Modules', icon: <Settings className="w-4 h-4" /> },
  ];

  const portalTitle =
    user.adminPosition === 'Rector / CEO'
      ? 'Executive Command Centre'
      : user.adminPosition === 'Head Teacher'
        ? 'Headmaster Portal'
        : `${user.adminPosition || 'Administrator'} Portal`;
  const bannerSubtitle =
    user.adminPosition === 'Rector / CEO'
      ? 'Final executive oversight across campuses, appointments, communications, utilities, and governance.'
      : user.adminPosition === 'Head Teacher'
        ? 'Daily academic and campus operations with delegated recommendation authority and protected executive boundaries.'
        : 'Institution-wide command centre with strict role-verified data boundaries.';

  return (
    <PortalShell
      institution={institution}
      user={user}
      portalTitle={portalTitle}
      bannerSubtitle={bannerSubtitle}
      navItems={navItems}
      activeTab={tab}
      onTabChange={(t) => {
        setTab(t);
        setSelectedClassId(null);
      }}
      theme={theme}
      onThemeChange={onThemeChange}
      onLogout={onLogout}
      onSwitchSandboxPortal={onSwitchSandboxPortal}
      bannerActions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportOverviewCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={exportOverviewExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" /> Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white text-slate-900 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> PDF
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {feedback && (
          <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />
        )}

        {/* EXECUTIVE COMMAND CENTRE (Calm 4-KPI Golden Ratio Dashboard) */}
        {tab === 'overview' && (
          <ExecCommandDashboard
            currency={institution.currency}
            campuses={campuses}
            classes={classes}
            onNavigate={navigateExec}
          />
        )}

        {/* CENTRAL INTELLIGENT REQUEST GATEWAY (Deterministic DB engine, Gemini disabled) */}
        {tab === 'gateway' && (
          <ExecRequestGatewayTab
            onNavigate={navigateExec}
            onDraftNotice={(draft) => {
              setDraftNoticePrefill(draft);
              setTab('communications');
            }}
          />
        )}

        {/* STAFF APPOINTMENTS, CONTRACTS & SEPARATE PERMISSIONS */}
        {tab === 'appointments' && (
          <ExecAppointmentsTab
            campuses={campuses}
            onChanged={loadAll}
          />
        )}

        {/* INSTITUTIONAL COMMUNICATIONS CENTRE */}
        {tab === 'communications' && (
          <ExecCommunicationsTab
            campuses={campuses}
            classes={classes}
            usersList={usersList}
            prefill={draftNoticePrefill}
            onClearPrefill={() => setDraftNoticePrefill(null)}
          />
        )}

        {/* UTILITIES & CAMPUS OPERATIONS */}
        {tab === 'utilities' && (
          <ExecUtilitiesTab
            currency={institution.currency}
            campuses={campuses}
          />
        )}

        {/* EXECUTIVE ALERTS & DECISION CENTRE */}
        {tab === 'alerts' && <ExecAlertsTab onNavigate={navigateExec} />}

        {/* STUDENTS & ADMISSIONS */}
        {tab === 'students' && (
          <ExecStudentsAdmissionsTab
            classes={classes}
            onChanged={loadAll}
          />
        )}

        {/* ACADEMIC INTELLIGENCE */}
        {tab === 'intelligence' && <ExecAcademicIntelligenceTab />}

        {/* DATA QUALITY CENTRE */}
        {tab === 'data-quality' && <ExecDataQualityTab />}

        {/* EXECUTIVE FINANCIAL OVERSIGHT */}
        {tab === 'finance' && <ExecFinanceOversightTab currency={institution.currency} />}

        {/* OPTIONAL MODULE: NURSE'S OFFICE */}
        {tab === 'nurse' && (
          <ExecNurseModuleTab
            students={students}
            onNavigateSettings={() => setTab('settings')}
          />
        )}

        {/* OPTIONAL MODULE: LIBRARY */}
        {tab === 'library' && (
          <ExecLibraryModuleTab
            currency={institution.currency}
            usersList={usersList}
            onNavigateSettings={() => setTab('settings')}
          />
        )}

        {/* OPTIONAL MODULE: HUMAN RESOURCES */}
        {tab === 'hr' && (
          <ExecHrModuleTab
            currency={institution.currency}
            onNavigateSettings={() => setTab('settings')}
          />
        )}

        {/* OPTIONAL MODULE: CAMPUS OPERATIONS */}
        {tab === 'operations' && (
          <ExecOperationsModuleTab
            currency={institution.currency}
            onNavigateSettings={() => setTab('settings')}
          />
        )}

        {/* EXECUTIVE REPORTS CENTRE */}
        {tab === 'reports' && <ExecReportsTab />}

        {/* ALL CLASSES & DEDICATED WORKSPACE */}
        {tab === 'classes' && !selectedClassId && (
          <div className="space-y-8">
            <SectionHeader
              title="All classes & subjects"
              subtitle="Create unlimited classes and subjects, then assign them independently."
              action={
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSubjectModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
                    style={{ borderColor: 'var(--brand-border)', backgroundColor: 'var(--brand-surface)', color: 'var(--brand-text)' }}
                  >
                    <Plus className="w-3.5 h-3.5" /> New subject
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllocModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
                    style={{ borderColor: 'var(--brand-border)', backgroundColor: 'var(--brand-surface)', color: 'var(--brand-text)' }}
                  >
                    Assign subject
                  </button>
                  <button
                    type="button"
                    onClick={() => setClassModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    <Plus className="w-3.5 h-3.5" /> New class
                  </button>
                </div>
              }
            />

            {classes.length === 0 ? (
              <EmptyState
                title="No classes created yet"
                description="Create your institution's classes, streams, and year groups to unlock class workspaces, lesson plans, attendance, and fee structures."
                action={
                  <button
                    type="button"
                    onClick={() => setClassModalOpen(true)}
                    className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    Create first class
                  </button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {classes.map((cls) => (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => openClassWorkspace(cls.id)}
                    className="text-left p-5 rounded-xl transition-transform hover:-translate-y-0.5 cursor-pointer"
                    style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
                  >
                    <div className="text-xs mb-1" style={{ color: 'var(--brand-text-muted)' }}>
                      {cls.level || 'Class'}{cls.stream ? ` · ${cls.stream}` : ''}
                    </div>
                    <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
                      {cls.name}
                    </h3>
                    <div className="mt-4 pt-3 border-t flex items-center justify-between text-xs tabular-nums" style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text-muted)' }}>
                      <span>{cls.studentCount || 0} students</span>
                      <span>{cls.subjectCount || 0} subjects</span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
                  Institution subject catalogue ({subjects.length})
                </h3>
                <button
                  type="button"
                  onClick={() => void handleImportAceTemplate()}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                  style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
                >
                  Import editable A.C.E. template
                </button>
              </div>
              {subjects.length === 0 ? (
                <p className="text-sm" style={{ color: 'var(--brand-text-muted)' }}>
                  No subjects added yet. Define school-specific subjects and allocate them independently to classes.
                </p>
              ) : (
                <div className="overflow-hidden rounded-xl border" style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}>
                  <div className="hidden sm:block">
                    <table className="w-full table-fixed text-sm">
                      <thead>
                        <tr className="text-xs border-b" style={{ color: 'var(--brand-text-muted)', borderColor: 'var(--brand-border)' }}>
                          <th className="px-4 py-3 text-left font-medium w-[18%]">Code</th>
                          <th className="px-4 py-3 text-left font-medium w-[30%]">Subject</th>
                          <th className="px-4 py-3 text-left font-medium w-[52%]">Description</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                        {subjects.map((s) => (
                          <tr key={s.id}>
                            <td className="px-4 py-3 font-mono text-xs font-semibold break-words">{s.code}</td>
                            <td className="px-4 py-3 font-medium break-words">{s.name}</td>
                            <td className="px-4 py-3 text-xs break-words" style={{ color: 'var(--brand-text-muted)' }}>{s.description || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="sm:hidden divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                    {subjects.map((s) => (
                      <div key={s.id} className="p-4 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm break-words">{s.name}</span>
                          <span className="font-mono text-xs shrink-0" style={{ color: 'var(--brand-text-muted)' }}>{s.code}</span>
                        </div>
                        {s.description && (
                          <p className="text-xs break-words" style={{ color: 'var(--brand-text-muted)' }}>{s.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* DEDICATED CLASS WORKSPACE */}
        {tab === 'classes' && selectedClassId && classWorkspace && (
          <div className="space-y-6">
            <SectionHeader
              title={classWorkspace.schoolClass.name}
              subtitle={`${classWorkspace.members.length} members · ${classWorkspace.allocations.length} subject allocations · Outstanding: ${formatMoney(classWorkspace.outstandingMinor, institution.currency)}`}
              action={
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAllocForm({ ...allocForm, classId: classWorkspace.schoolClass.id });
                      setAllocModalOpen(true);
                    }}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    Assign subject
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClassId(null);
                      setClassWorkspace(null);
                    }}
                    className="px-3.5 py-2 rounded-lg text-xs font-medium border cursor-pointer"
                    style={{ borderColor: 'var(--brand-border)' }}
                  >
                    All classes
                  </button>
                </div>
              }
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-5 rounded-xl space-y-3" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                <h3 className="text-sm font-bold">Subjects &amp; teacher allocations</h3>
                {classWorkspace.allocations.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>No subjects allocated yet.</p>
                ) : (
                  <ul className="divide-y text-sm" style={{ borderColor: 'var(--brand-border)' }}>
                    {classWorkspace.allocations.map((a) => (
                      <li key={a.id} className="py-2.5 flex justify-between gap-3">
                        <span className="font-medium">{a.subject?.name || 'Subject'}</span>
                        <span className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                          {a.teacher?.fullName || 'Teacher unassigned'} · {a.termName || 'All terms'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-5 rounded-xl space-y-3" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                <h3 className="text-sm font-bold">Enrolled members</h3>
                {classWorkspace.members.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>No verified students assigned to this class yet.</p>
                ) : (
                  <ul className="divide-y text-sm" style={{ borderColor: 'var(--brand-border)' }}>
                    {classWorkspace.members.map((m) => (
                      <li key={m.id} className="py-2.5 flex justify-between gap-3">
                        <span className="font-medium">{m.fullName}</span>
                        <span className="text-xs font-mono" style={{ color: 'var(--brand-text-muted)' }}>
                          {m.studentNumber || 'Verified'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-5 rounded-xl space-y-3" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                <h3 className="text-sm font-bold">Lesson plans ({classWorkspace.lessonPlans.length})</h3>
                {classWorkspace.lessonPlans.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>No lesson plans created for this class.</p>
                ) : (
                  <ul className="divide-y text-sm" style={{ borderColor: 'var(--brand-border)' }}>
                    {classWorkspace.lessonPlans.map((lp) => (
                      <li key={lp.id} className="py-2.5 flex justify-between gap-3">
                        <span className="truncate font-medium">{lp.title}</span>
                        <span className="text-xs shrink-0" style={{ color: 'var(--brand-primary)' }}>{lp.status}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-5 rounded-xl space-y-3" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                <h3 className="text-sm font-bold">Fee structure &amp; balances (read-only)</h3>
                <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                  Financial mutations are restricted strictly to the Finance Portal.
                </p>
                <div className="text-lg font-bold tabular-nums">
                  {formatMoney(classWorkspace.outstandingMinor, institution.currency)} outstanding
                </div>
                {classWorkspace.feeStructures.map((f) => (
                  <div key={f.id} className="text-xs flex justify-between border-t pt-2" style={{ borderColor: 'var(--brand-border)' }}>
                    <span>{f.name} · {f.termName}</span>
                    <span className="tabular-nums font-semibold">{formatMoney(f.amountMinor, institution.currency)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* PEOPLE & VERIFICATION */}
        {tab === 'people' && (
          <div className="space-y-6">
            <SectionHeader
              title="Appointments & verification"
              subtitle="Approve or reject pending accounts and assign classes, subjects, or linked students."
            />
            {usersList.length === 0 ? (
              <EmptyState title="No accounts yet" description="Share your institution code so staff, students, and guardians can apply." />
            ) : (
              <div className="overflow-hidden rounded-xl border" style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}>
                <div className="hidden md:block">
                  <table className="w-full table-fixed text-sm">
                    <thead>
                      <tr className="text-xs border-b" style={{ color: 'var(--brand-text-muted)', borderColor: 'var(--brand-border)' }}>
                        <th className="px-4 py-3 text-left font-medium w-[28%]">Name</th>
                        <th className="px-4 py-3 text-left font-medium w-[18%]">Role / Position</th>
                        <th className="px-4 py-3 text-left font-medium w-[12%]">Status</th>
                        <th className="px-4 py-3 text-left font-medium w-[20%]">Files</th>
                        <th className="px-4 py-3 text-right font-medium w-[22%]">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                      {usersList.map((u) => (
                        <tr key={u.id}>
                          <td className="px-4 py-3 min-w-0">
                            <div className="font-semibold break-words">{u.fullName}</div>
                            <div className="text-xs break-all" style={{ color: 'var(--brand-text-muted)' }}>{u.email}</div>
                          </td>
                          <td className="px-4 py-3 text-xs capitalize break-words">
                            {u.adminPosition || u.role}
                            {u.studentNumber ? ` · ${u.studentNumber}` : ''}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold capitalize">{u.status}</td>
                          <td className="px-4 py-3 text-xs min-w-0">
                            {(u.files || []).length === 0 ? (
                              <span style={{ color: 'var(--brand-text-muted)' }}>—</span>
                            ) : (
                              <div className="flex flex-col gap-1">
                                {(u.files || []).map((f) => (
                                  <button
                                    key={f.id}
                                    type="button"
                                    onClick={() => downloadAuthorizedFile(f.id, f.originalName)}
                                    className="text-left underline cursor-pointer break-all"
                                    style={{ color: 'var(--brand-primary)' }}
                                  >
                                    {f.originalName}{f.isPrivateSensitive && canVerifyIdentity ? ' (Private ID)' : ''}
                                  </button>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              {u.status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleVerifyUser(u.id, 'active')}
                                    className="px-2.5 py-1 rounded text-xs font-semibold text-white cursor-pointer"
                                    style={{ backgroundColor: 'var(--brand-primary)' }}
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRequestCorrection({ id: u.id, fullName: u.fullName })}
                                    className="px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer"
                                    style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
                                  >
                                    Request fix
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleVerifyUser(u.id, 'rejected')}
                                    className="px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer"
                                    style={{ borderColor: 'var(--brand-border)' }}
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              {u.status === 'active' && u.role !== 'admin' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAssignModalUser(u);
                                    setAssignClasses(u.assignedClassIds || []);
                                    setAssignStudents(u.linkedStudentIds || []);
                                  }}
                                  className="px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer"
                                  style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
                                >
                                  Assign scope
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="md:hidden divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                  {usersList.map((u) => (
                    <div key={u.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm break-words">{u.fullName}</div>
                          <div className="text-xs break-all" style={{ color: 'var(--brand-text-muted)' }}>{u.email}</div>
                        </div>
                        <span className="text-xs font-semibold capitalize shrink-0">{u.status}</span>
                      </div>
                      <div className="text-xs capitalize" style={{ color: 'var(--brand-text-muted)' }}>
                        {u.adminPosition || u.role}{u.studentNumber ? ` · ${u.studentNumber}` : ''}
                      </div>
                      {(u.files || []).length > 0 && (
                        <div className="flex flex-col gap-1 text-xs">
                          {(u.files || []).map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => downloadAuthorizedFile(f.id, f.originalName)}
                              className="text-left underline cursor-pointer break-all"
                              style={{ color: 'var(--brand-primary)' }}
                            >
                              {f.originalName}{f.isPrivateSensitive && canVerifyIdentity ? ' (Private ID)' : ''}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {u.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleVerifyUser(u.id, 'active')}
                              className="px-3 py-1.5 rounded text-xs font-semibold text-white cursor-pointer"
                              style={{ backgroundColor: 'var(--brand-primary)' }}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleVerifyUser(u.id, 'rejected')}
                              className="px-3 py-1.5 rounded text-xs font-semibold border cursor-pointer"
                              style={{ borderColor: 'var(--brand-border)' }}
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {u.status === 'active' && u.role !== 'admin' && (
                          <button
                            type="button"
                            onClick={() => {
                              setAssignModalUser(u);
                              setAssignClasses(u.assignedClassIds || []);
                              setAssignStudents(u.linkedStudentIds || []);
                            }}
                            className="px-3 py-1.5 rounded text-xs font-semibold border cursor-pointer"
                            style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
                          >
                            Assign scope
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Guardian Verified Child-Link Requests */}
            <div className="pt-4 space-y-4">
              <SectionHeader
                title="Guardian child-link requests"
                subtitle="Verify guardianship before granting access, or revoke an existing link immediately."
              />
              {childLinkRequests.length === 0 ? (
                <EmptyState
                  title="No pending child-link requests"
                  description="When guardians request access using an invitation code or student reference, review them here."
                />
              ) : (
                <div className="space-y-3">
                  {childLinkRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-4 sm:p-5 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="text-sm font-bold break-words">
                          {req.guardianName} ({req.relationship}) — {req.status}
                        </div>
                        <div className="text-xs break-all" style={{ color: 'var(--brand-text-muted)' }}>
                          {req.guardianEmail} · Ref: {req.studentReference || req.invitationCode || '—'} · {formatDate(req.createdAt)}
                        </div>
                        {req.notes && (
                          <div className="text-xs break-words" style={{ color: 'var(--brand-text-muted)' }}>
                            {req.notes}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {req.status === 'Pending' && (
                          <>
                            <select
                              aria-label={`Select student for ${req.guardianName}`}
                              className="px-3 py-2 text-xs rounded-lg border bg-white"
                              style={{ borderColor: 'var(--brand-border)' }}
                              value={linkSelectMap[req.id] || ''}
                              onChange={(e) => setLinkSelectMap((m) => ({ ...m, [req.id]: e.target.value }))}
                            >
                              <option value="">Select enrolled learner…</option>
                              {usersList
                                .filter((u) => u.role === 'student' && u.status === 'active')
                                .map((st) => (
                                  <option key={st.id} value={st.id}>
                                    {st.fullName}{st.studentNumber ? ` (${st.studentNumber})` : ''}
                                  </option>
                                ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => void handleReviewChildLink(req.id, 'Approved')}
                              className="px-3 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                              style={{ backgroundColor: 'var(--brand-primary)' }}
                            >
                              Approve link
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReviewChildLink(req.id, 'Rejected')}
                              className="px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
                              style={{ borderColor: 'var(--brand-border)' }}
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {req.status === 'Approved' && (
                          <button
                            type="button"
                            onClick={() => void handleReviewChildLink(req.id, 'Revoked')}
                            className="px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
                            style={{ borderColor: '#FECACA', color: '#991B1B' }}
                          >
                            Revoke link
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* LESSON PLAN REVIEW */}
        {tab === 'lessons' && (
          <div className="space-y-6">
            <SectionHeader
              title="Lesson plan approval queue"
              subtitle="Draft → Submitted → Reviewed → Approved → Published → Archived."
            />
            {lessonPlans.length === 0 ? (
              <EmptyState title="No lesson plans submitted yet" description="Teachers create lesson plans inside the Teacher Portal and submit them here for review and publication." />
            ) : (
              <div className="space-y-3">
                {lessonPlans.map((lp) => (
                  <div
                    key={lp.id}
                    className="p-5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
                  >
                    <div>
                      <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                        {lp.termName} · {lp.weekLabel} · <strong>{lp.status}</strong>
                      </div>
                      <h3 className="text-base font-bold mt-0.5">{lp.title}</h3>
                      <p className="text-xs mt-1" style={{ color: 'var(--brand-text-muted)' }}>
                        {lp.learningObjectives.join(' · ') || 'No learning objectives listed.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      {lp.status === 'Submitted' && (
                        <button
                          type="button"
                          onClick={() => handleLessonTransition(lp.id, 'Reviewed')}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                          style={{ backgroundColor: 'var(--brand-primary)' }}
                        >
                          Mark Reviewed
                        </button>
                      )}
                      {lp.status === 'Reviewed' && (
                        <button
                          type="button"
                          onClick={() => handleLessonTransition(lp.id, 'Approved')}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                          style={{ backgroundColor: 'var(--brand-primary)' }}
                        >
                          Approve
                        </button>
                      )}
                      {lp.status === 'Approved' && (
                        <button
                          type="button"
                          onClick={() => handleLessonTransition(lp.id, 'Published')}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                          style={{ backgroundColor: 'var(--brand-primary)' }}
                        >
                          Publish
                        </button>
                      )}
                      {lp.status === 'Published' && (
                        <button
                          type="button"
                          onClick={() => handleLessonTransition(lp.id, 'Archived')}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                          style={{ borderColor: 'var(--brand-border)' }}
                        >
                          Archive
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* CAMPUSES & ACADEMIC YEARS */}
        {tab === 'campuses' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-4">
              <SectionHeader title="Campuses" subtitle="Add physical or virtual campuses for comparison reporting." />
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiRequest('/api/campuses', { method: 'POST', body: JSON.stringify(campusForm) });
                    setCampusForm({ name: '', code: '', location: '' });
                    setFeedback({ type: 'success', text: 'Campus created.' });
                    await loadAll();
                  } catch (err) {
                    setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create campus.' });
                  }
                }}
                className="p-5 rounded-xl space-y-3"
                style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <FieldLabel required>Campus name</FieldLabel>
                    <input required className={inputClassName} style={inputStyle} value={campusForm.name} onChange={(e) => setCampusForm({ ...campusForm, name: e.target.value })} />
                  </div>
                  <div>
                    <FieldLabel>Code</FieldLabel>
                    <input className={inputClassName} style={inputStyle} value={campusForm.code} onChange={(e) => setCampusForm({ ...campusForm, code: e.target.value.toUpperCase() })} />
                  </div>
                </div>
                <div>
                  <FieldLabel>Location</FieldLabel>
                  <input className={inputClassName} style={inputStyle} value={campusForm.location} onChange={(e) => setCampusForm({ ...campusForm, location: e.target.value })} />
                </div>
                <button type="submit" className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                  Add campus
                </button>
              </form>
              <div className="space-y-2">
                {campuses.map((c) => (
                  <div key={c.id} className="p-4 rounded-xl flex justify-between items-center text-sm" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                    <div>
                      <div className="font-semibold">{c.name}</div>
                      <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>{c.code} · {c.location || 'Location unset'}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <SectionHeader title="Academic years & terms" subtitle="Configure your institution's academic calendar." />
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiRequest('/api/academic-years', {
                      method: 'POST',
                      body: JSON.stringify({
                        name: yearForm.name,
                        startDate: yearForm.startDate,
                        endDate: yearForm.endDate,
                        isCurrent: true,
                        terms: [yearForm.term1, yearForm.term2, yearForm.term3]
                          .filter(Boolean)
                          .map((n) => ({ name: n, startDate: yearForm.startDate, endDate: yearForm.endDate })),
                      }),
                    });
                    setYearForm({ name: '', startDate: '', endDate: '', term1: 'Term 1', term2: 'Term 2', term3: 'Term 3' });
                    setFeedback({ type: 'success', text: 'Academic year configured.' });
                    await loadAll();
                  } catch (err) {
                    setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create academic year.' });
                  }
                }}
                className="p-5 rounded-xl space-y-3"
                style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
              >
                <div>
                  <FieldLabel required>Academic year name</FieldLabel>
                  <input required className={inputClassName} style={inputStyle} value={yearForm.name} onChange={(e) => setYearForm({ ...yearForm, name: e.target.value })} placeholder="e.g. 2026–2027" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <FieldLabel required>Start date</FieldLabel>
                    <input required type="date" className={inputClassName} style={inputStyle} value={yearForm.startDate} onChange={(e) => setYearForm({ ...yearForm, startDate: e.target.value })} />
                  </div>
                  <div>
                    <FieldLabel required>End date</FieldLabel>
                    <input required type="date" className={inputClassName} style={inputStyle} value={yearForm.endDate} onChange={(e) => setYearForm({ ...yearForm, endDate: e.target.value })} />
                  </div>
                </div>
                <button type="submit" className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                  Save academic year
                </button>
              </form>
              {years.map((y) => (
                <div key={y.id} className="p-4 rounded-xl text-sm" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                  <div className="font-semibold">{y.name} {y.isCurrent ? '· Current' : ''}</div>
                  <div className="text-xs mt-1" style={{ color: 'var(--brand-text-muted)' }}>
                    {formatDate(y.startDate)} – {formatDate(y.endDate)} · {y.terms.map((t) => t.name).join(', ')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* NOTICES */}
        {tab === 'notices' && (
          <div className="space-y-6">
            <SectionHeader title="Institutional notices" subtitle="Publish role-targeted communications." />
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiRequest('/api/notices', {
                    method: 'POST',
                    body: JSON.stringify({ title: noticeForm.title, body: noticeForm.body, audience: [noticeForm.audience], published: true }),
                  });
                  setNoticeForm({ title: '', body: '', audience: 'all' });
                  setFeedback({ type: 'success', text: 'Notice published.' });
                  await loadAll();
                } catch (err) {
                  setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to publish notice.' });
                }
              }}
              className="p-5 rounded-xl space-y-4"
              style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-4">
                <div>
                  <FieldLabel required>Title</FieldLabel>
                  <input required className={inputClassName} style={inputStyle} value={noticeForm.title} onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })} />
                </div>
                <div>
                  <FieldLabel>Audience</FieldLabel>
                  <select className={inputClassName} style={inputStyle} value={noticeForm.audience} onChange={(e) => setNoticeForm({ ...noticeForm, audience: e.target.value })}>
                    <option value="all">All portals</option>
                    <option value="student">Students</option>
                    <option value="guardian">Guardians</option>
                    <option value="teacher">Teachers</option>
                    <option value="finance">Finance</option>
                  </select>
                </div>
              </div>
              <div>
                <FieldLabel required>Message</FieldLabel>
                <textarea required rows={3} className={inputClassName} style={inputStyle} value={noticeForm.body} onChange={(e) => setNoticeForm({ ...noticeForm, body: e.target.value })} />
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                Publish notice
              </button>
            </form>
            <div className="space-y-3">
              {notices.map((n) => (
                <div key={n.id} className="p-5 rounded-xl" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                  <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                    {formatDate(n.createdAt)} · Audience: {n.audience.join(', ')}
                  </div>
                  <h4 className="font-bold mt-1">{n.title}</h4>
                  <p className="text-sm mt-1 leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>{n.body}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CMS */}
        {tab === 'cms' && (
          <div className="space-y-6">
            <SectionHeader
              title="Content management system"
              subtitle="Draft, version, review, and independently publish public website pages without affecting protected academic or financial records."
            />
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiRequest('/api/cms', { method: 'POST', body: JSON.stringify(cmsForm) });
                  setCmsForm({ title: '', slug: '', section: 'home', content: '' });
                  setFeedback({ type: 'success', text: 'CMS draft saved with version history.' });
                  await loadAll();
                } catch (err) {
                  setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create page.' });
                }
              }}
              className="p-5 rounded-xl space-y-4"
              style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <FieldLabel required>Page title</FieldLabel>
                  <input required className={inputClassName} style={inputStyle} value={cmsForm.title} onChange={(e) => setCmsForm({ ...cmsForm, title: e.target.value })} />
                </div>
                <div>
                  <FieldLabel>Slug</FieldLabel>
                  <input className={inputClassName} style={inputStyle} value={cmsForm.slug} onChange={(e) => setCmsForm({ ...cmsForm, slug: e.target.value })} placeholder="about-us" />
                </div>
                <div>
                  <FieldLabel>Section</FieldLabel>
                  <select className={inputClassName} style={inputStyle} value={cmsForm.section} onChange={(e) => setCmsForm({ ...cmsForm, section: e.target.value })}>
                    <option value="home">Home</option>
                    <option value="about">About</option>
                    <option value="calendar">Calendar</option>
                    <option value="resource">Resource</option>
                  </select>
                </div>
              </div>
              <div>
                <FieldLabel required>Content</FieldLabel>
                <textarea required rows={3} className={inputClassName} style={inputStyle} value={cmsForm.content} onChange={(e) => setCmsForm({ ...cmsForm, content: e.target.value })} />
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                Create CMS draft
              </button>
            </form>
            <div className="space-y-3">
              {cmsPages.map((p) => (
                <div key={p.id} className="p-5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                  <div>
                    <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                      /{p.slug} · v{p.version} · {p.status}
                    </div>
                    <h4 className="font-bold mt-0.5">{p.title}</h4>
                    <p className="text-xs mt-1 line-clamp-2" style={{ color: 'var(--brand-text-muted)' }}>{p.content}</p>
                  </div>
                  {p.status !== 'Published' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/cms/${encodeURIComponent(p.id)}/approve`, { method: 'POST' });
                        setFeedback({ type: 'success', text: `Approved & published ${p.title}.` });
                        await loadAll();
                      }}
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer shrink-0"
                      style={{ backgroundColor: 'var(--brand-primary)' }}
                    >
                      Approve &amp; publish
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* GOVERNANCE, SAFEGUARDING & AUDIT */}
        {tab === 'governance' && (
          <div className="space-y-6">
            <SectionHeader
              title="Governance, safeguarding summaries & audit trail"
              subtitle="Confidential identity documents and private case files remain isolated from general leadership summaries."
              action={
                <button
                  type="button"
                  onClick={onOpenArchitecture}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
                  style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
                >
                  Architecture &amp; Readiness
                </button>
              }
            />
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiRequest('/api/safeguarding', { method: 'POST', body: JSON.stringify(safeguardForm) });
                setSafeguardForm({ category: '', severity: 'Low', summary: '' });
                setFeedback({ type: 'success', text: 'Anonymized safeguarding summary logged.' });
                await loadAll();
              }}
              className="p-5 rounded-xl space-y-3"
              style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
            >
              <h3 className="text-sm font-bold">Log anonymized safeguarding summary</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required placeholder="Category (e.g. Pastoral, Attendance)" className={inputClassName} style={inputStyle} value={safeguardForm.category} onChange={(e) => setSafeguardForm({ ...safeguardForm, category: e.target.value })} />
                <select className={inputClassName} style={inputStyle} value={safeguardForm.severity} onChange={(e) => setSafeguardForm({ ...safeguardForm, severity: e.target.value })}>
                  <option value="Low">Low severity</option>
                  <option value="Moderate">Moderate severity</option>
                  <option value="High">High severity</option>
                </select>
              </div>
              <textarea required rows={2} placeholder="Anonymized executive summary (no private identity data)..." className={inputClassName} style={inputStyle} value={safeguardForm.summary} onChange={(e) => setSafeguardForm({ ...safeguardForm, summary: e.target.value })} />
              <button type="submit" className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                Record summary
              </button>
            </form>

            <div className="overflow-hidden rounded-xl border" style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}>
              <div className="hidden md:block">
                <table className="w-full table-fixed text-xs">
                  <thead>
                    <tr className="border-b" style={{ color: 'var(--brand-text-muted)', borderColor: 'var(--brand-border)' }}>
                      <th className="px-4 py-2.5 text-left font-medium w-[15%]">Time</th>
                      <th className="px-4 py-2.5 text-left font-medium w-[20%]">Actor</th>
                      <th className="px-4 py-2.5 text-left font-medium w-[22%]">Action</th>
                      <th className="px-4 py-2.5 text-left font-medium w-[43%]">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                    {auditLogs.slice(0, 40).map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-2.5 tabular-nums break-words">{formatDate(log.createdAt)}</td>
                        <td className="px-4 py-2.5 font-medium break-words">{log.actorName}</td>
                        <td className="px-4 py-2.5 font-mono break-all">{log.action}</td>
                        <td className="px-4 py-2.5 break-words">{log.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="md:hidden divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                {auditLogs.slice(0, 40).map((log) => (
                  <div key={log.id} className="p-4 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold break-words">{log.actorName}</span>
                      <span className="tabular-nums shrink-0" style={{ color: 'var(--brand-text-muted)' }}>{formatDate(log.createdAt)}</span>
                    </div>
                    <div className="font-mono break-all" style={{ color: 'var(--brand-primary)' }}>{log.action}</div>
                    <p className="break-words" style={{ color: 'var(--brand-text-muted)' }}>{log.details}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SETTINGS -> MODULES & INSTITUTIONAL IDENTITY */}
        {tab === 'settings' && (
          <ExecModulesSettingsTab
            institution={institution}
            theme={theme}
            onInstitutionUpdate={onInstitutionUpdate}
          />
        )}
      </div>

      {/* Modals */}
      <ModalDialog open={classModalOpen} onClose={() => setClassModalOpen(false)} title="Create new class">
        <form onSubmit={handleCreateClass} className="space-y-4">
          <div>
            <FieldLabel required>Class name</FieldLabel>
            <input required className={inputClassName} style={inputStyle} value={classForm.name} onChange={(e) => setClassForm({ ...classForm, name: e.target.value })} placeholder="e.g. Grade 8 North" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>Stream</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={classForm.stream} onChange={(e) => setClassForm({ ...classForm, stream: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Level</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={classForm.level} onChange={(e) => setClassForm({ ...classForm, level: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>Campus</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={classForm.campusId} onChange={(e) => setClassForm({ ...classForm, campusId: e.target.value })}>
                <option value="">Unassigned</option>
                {campuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel>Capacity</FieldLabel>
              <input type="number" min={1} className={inputClassName} style={inputStyle} value={classForm.capacity} onChange={(e) => setClassForm({ ...classForm, capacity: e.target.value })} />
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Create class
          </button>
        </form>
      </ModalDialog>

      <ModalDialog open={subjectModalOpen} onClose={() => setSubjectModalOpen(false)} title="Create new subject">
        <form onSubmit={handleCreateSubject} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel required>Subject name</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={subjectForm.name} onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })} />
            </div>
            <div>
              <FieldLabel required>Subject code</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={subjectForm.code} onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value.toUpperCase() })} />
            </div>
          </div>
          <div>
            <FieldLabel>Description</FieldLabel>
            <textarea rows={2} className={inputClassName} style={inputStyle} value={subjectForm.description} onChange={(e) => setSubjectForm({ ...subjectForm, description: e.target.value })} />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Create subject
          </button>
        </form>
      </ModalDialog>

      <ModalDialog open={allocModalOpen} onClose={() => setAllocModalOpen(false)} title="Assign subject to class">
        <form onSubmit={handleAllocateSubject} className="space-y-4">
          <div>
            <FieldLabel required>Class</FieldLabel>
            <select required className={inputClassName} style={inputStyle} value={allocForm.classId} onChange={(e) => setAllocForm({ ...allocForm, classId: e.target.value })}>
              <option value="">Select class</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <FieldLabel required>Subject</FieldLabel>
            <select required className={inputClassName} style={inputStyle} value={allocForm.subjectId} onChange={(e) => setAllocForm({ ...allocForm, subjectId: e.target.value })}>
              <option value="">Select subject</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
            </select>
          </div>
          <div>
            <FieldLabel>Teacher</FieldLabel>
            <select className={inputClassName} style={inputStyle} value={allocForm.teacherId} onChange={(e) => setAllocForm({ ...allocForm, teacherId: e.target.value })}>
              <option value="">Unassigned</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
            </select>
          </div>
          <div>
            <FieldLabel>Term</FieldLabel>
            <input className={inputClassName} style={inputStyle} value={allocForm.termName} onChange={(e) => setAllocForm({ ...allocForm, termName: e.target.value })} />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Save allocation
          </button>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(assignModalUser)}
        onClose={() => setAssignModalUser(null)}
        title={`Assign scope: ${assignModalUser?.fullName || ''}`}
      >
        {assignModalUser && (
          <div className="space-y-4">
            {(assignModalUser.role === 'teacher' || assignModalUser.role === 'student') && (
              <div className="space-y-2">
                <FieldLabel>Assigned classes</FieldLabel>
                {classes.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assignClasses.includes(c.id)}
                      onChange={(e) =>
                        setAssignClasses(
                          e.target.checked ? [...assignClasses, c.id] : assignClasses.filter((id) => id !== c.id),
                        )
                      }
                    />
                    <span>{c.name}</span>
                  </label>
                ))}
              </div>
            )}
            {assignModalUser.role === 'guardian' && (
              <div className="space-y-2">
                <FieldLabel>Linked children (strictly verified)</FieldLabel>
                {students.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assignStudents.includes(s.id)}
                      onChange={(e) =>
                        setAssignStudents(
                          e.target.checked ? [...assignStudents, s.id] : assignStudents.filter((id) => id !== s.id),
                        )
                      }
                    />
                    <span>{s.fullName} ({s.studentNumber || s.email})</span>
                  </label>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={handleSaveAssignment}
              className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              Save access scope
            </button>
          </div>
        )}
      </ModalDialog>

      <ModalDialog
        open={Boolean(correctionModalUser)}
        onClose={() => setCorrectionModalUser(null)}
        title={`Request correction: ${correctionModalUser?.fullName || ''}`}
        subtitle="The note will appear inside the student’s bio-data profile."
      >
        <form onSubmit={submitCorrectionRequest} className="space-y-4">
          <div>
            <FieldLabel required>Correction instructions</FieldLabel>
            <textarea
              required
              rows={3}
              className={inputClassName}
              style={inputStyle}
              placeholder="Explain which fields or documents should be updated."
              value={correctionNote}
              onChange={(e) => setCorrectionNote(e.target.value)}
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            Send correction request
          </button>
        </form>
      </ModalDialog>
    </PortalShell>
  );
};
