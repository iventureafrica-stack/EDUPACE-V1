import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookMarked,
  BookOpen,
  Calendar,
  Inbox,
  LayoutDashboard,
  ShieldAlert,
  Sparkles,
  Target,
  User,
  Wallet,
} from 'lucide-react';
import { PortalShell, type NavItem } from './PortalShell';
import { InlineAlert, SkeletonRows } from './UiPrimitives';
import { StudentDashboardTab } from './student/StudentDashboardTab';
import { StudentSubjectsTab } from './student/StudentSubjectsTab';
import { StudentPaceGoalsTab } from './student/StudentPaceGoalsTab';
import { StudentNotebookTab } from './student/StudentNotebookTab';
import { StudentTutorTab } from './student/StudentTutorTab';
import { StudentInboxTab } from './student/StudentInboxTab';
import { StudentCalendarAttendanceTab } from './student/StudentCalendarAttendanceTab';
import { StudentFeesTab, StudentRecordsTab } from './student/StudentRecordsAndFeesTab';
import { StudentSafeguardingTab } from './student/StudentSafeguardingTab';
import { StudentProfileBioDataTab } from './student/StudentProfileBioDataTab';
import { apiRequest } from '../lib/api';
import type { Institution, PortalRole, ThemeId, UserProfile } from '../types';
import type { StudentDashboardData } from './student/types';

interface StudentPortalProps {
  institution: Institution;
  user: UserProfile;
  theme: ThemeId;
  onThemeChange: (t: ThemeId) => void;
  onLogout: () => void;
  onSwitchSandboxPortal?: (role: PortalRole) => void;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({
  institution,
  user: initialUser,
  theme,
  onThemeChange,
  onLogout,
  onSwitchSandboxPortal,
}) => {
  const [user, setUser] = useState<UserProfile>(initialUser);
  const [tab, setTab] = useState('dashboard');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [inboxDraftRecipient, setInboxDraftRecipient] = useState<{ id: string; subject?: string } | null>(null);

  useEffect(() => {
    setUser(initialUser);
  }, [initialUser]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<StudentDashboardData>('/api/student/dashboard');
      setData(res);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load student workspace.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleOpenSubject = (subjectId: string) => {
    setSelectedSubjectId(subjectId);
    setTab('subjects');
  };

  const handleAskTeacher = (teacherId: string, subjectName?: string) => {
    setInboxDraftRecipient({ id: teacherId, subject: subjectName });
    setTab('inbox');
  };

  const navItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'subjects', label: 'My subjects', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'pace-goals', label: 'PACE goal cards', icon: <Target className="w-4 h-4" /> },
    { id: 'notebook', label: 'Study notebook', icon: <BookMarked className="w-4 h-4" /> },
    { id: 'tutor', label: 'Guided AI tutor', icon: <Sparkles className="w-4 h-4" /> },
    {
      id: 'inbox',
      label: 'School inbox',
      icon: <Inbox className="w-4 h-4" />,
      badge: data?.unreadMessagesCount || undefined,
    },
    { id: 'calendar', label: 'Timetable & attendance', icon: <Calendar className="w-4 h-4" /> },
    { id: 'records', label: 'Records & certificates', icon: <Award className="w-4 h-4" /> },
    { id: 'fees', label: 'Fee statement', icon: <Wallet className="w-4 h-4" /> },
    { id: 'safeguarding', label: 'Help & safeguarding', icon: <ShieldAlert className="w-4 h-4" /> },
    { id: 'profile', label: 'My bio-data & profile', icon: <User className="w-4 h-4" /> },
  ];

  return (
    <PortalShell
      institution={institution}
      user={user}
      portalTitle="Student Portal"
      bannerSubtitle={
        user.studentNumber
          ? `Student ID: ${user.studentNumber} · ${institution.name}`
          : `${institution.name} · Personal learning workspace`
      }
      navItems={navItems}
      activeTab={tab}
      onTabChange={(nextTab) => {
        setTab(nextTab);
        if (nextTab !== 'subjects') setSelectedSubjectId(null);
      }}
      theme={theme}
      onThemeChange={onThemeChange}
      onLogout={onLogout}
      onSwitchSandboxPortal={onSwitchSandboxPortal}
    >
      <div className="space-y-6 min-w-0">
        {feedback && (
          <InlineAlert
            type={feedback.type}
            message={feedback.text}
            onDismiss={() => setFeedback(null)}
          />
        )}

        {loading || !data ? (
          <SkeletonRows rows={5} />
        ) : (
          <>
            {tab === 'dashboard' && (
              <StudentDashboardTab
                institution={institution}
                user={user}
                data={data}
                onNavigate={setTab}
                onOpenSubject={handleOpenSubject}
                onAskTeacher={handleAskTeacher}
              />
            )}

            {tab === 'subjects' && (
              <StudentSubjectsTab
                subjects={data.subjects}
                selectedSubjectId={selectedSubjectId}
                onSelectSubject={setSelectedSubjectId}
                onAskTeacher={handleAskTeacher}
                onRefreshDashboard={loadDashboard}
                onFeedback={setFeedback}
              />
            )}

            {tab === 'pace-goals' && (
              <StudentPaceGoalsTab
                goals={data.paceGoals}
                subjects={data.subjects}
                onRefresh={loadDashboard}
                onFeedback={setFeedback}
              />
            )}

            {tab === 'notebook' && (
              <StudentNotebookTab
                subjects={data.subjects}
                supervisors={data.supervisors}
                onFeedback={setFeedback}
              />
            )}

            {tab === 'tutor' && (
              <StudentTutorTab
                subjects={data.subjects}
                aiTutorEnabled={data.aiTutorEnabled}
              />
            )}

            {tab === 'inbox' && (
              <StudentInboxTab
                user={user}
                initialRecipientId={inboxDraftRecipient?.id}
                initialSubject={inboxDraftRecipient?.subject}
                onClearInitialCompose={() => setInboxDraftRecipient(null)}
                onUnreadChange={loadDashboard}
                onFeedback={setFeedback}
              />
            )}

            {tab === 'calendar' && (
              <StudentCalendarAttendanceTab
                timetable={data.timetable}
                assignments={data.assignments}
                attendance={data.attendance}
                attendanceSummary={data.attendanceSummary}
                onFeedback={setFeedback}
              />
            )}

            {tab === 'records' && (
              <StudentRecordsTab
                institution={institution}
                user={user}
                results={data.results}
                paceGoals={data.paceGoals}
              />
            )}

            {tab === 'fees' && (
              <StudentFeesTab
                institution={institution}
                feeSummary={data.feeSummary}
                invoices={data.invoices}
                receipts={data.receipts}
              />
            )}

            {tab === 'safeguarding' && (
              <StudentSafeguardingTab institutionName={institution.name} />
            )}

            {tab === 'profile' && (
              <StudentProfileBioDataTab
                institution={institution}
                user={user}
                onUserUpdated={setUser}
                onFeedback={setFeedback}
              />
            )}
          </>
        )}
      </div>
    </PortalShell>
  );
};
