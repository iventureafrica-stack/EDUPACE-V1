import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CalendarCheck2,
  ClipboardList,
  CreditCard,
  FileCheck2,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  UserCheck,
  UserCircle,
  Users,
} from 'lucide-react';
import { PortalShell, type NavItem } from './PortalShell';
import { InlineAlert, SkeletonRows } from './UiPrimitives';
import { GuardianAcademicsTab } from './guardian/GuardianAcademicsTab';
import { GuardianAppointmentsTab } from './guardian/GuardianAppointmentsTab';
import { GuardianAttendanceCalendarTab } from './guardian/GuardianAttendanceCalendarTab';
import { GuardianChildrenTab } from './guardian/GuardianChildrenTab';
import { GuardianFeesTab } from './guardian/GuardianFeesTab';
import { GuardianFormsTab } from './guardian/GuardianFormsTab';
import { GuardianInboxTab } from './guardian/GuardianInboxTab';
import { GuardianLearningTab } from './guardian/GuardianLearningTab';
import { GuardianOverviewTab } from './guardian/GuardianOverviewTab';
import { GuardianProfileTab } from './guardian/GuardianProfileTab';
import { GuardianSupportTab } from './guardian/GuardianSupportTab';
import type { GuardianChildOverview, GuardianChildrenPayload } from './guardian/types';
import { apiRequest } from '../lib/api';
import type { Institution, ThemeId, UserProfile } from '../types';

interface GuardianPortalProps {
  institution: Institution;
  user: UserProfile;
  theme: ThemeId;
  onThemeChange: (t: ThemeId) => void;
  onLogout: () => void;
}

export const GuardianPortal: React.FC<GuardianPortalProps> = ({
  institution,
  user: initialUser,
  theme,
  onThemeChange,
  onLogout,
}) => {
  const [user, setUser] = useState<UserProfile>(initialUser);
  const [tab, setTab] = useState('overview');
  const [summary, setSummary] = useState<GuardianChildrenPayload | null>(null);
  const [activeChildId, setActiveChildId] = useState<string>('');
  const [activeChild, setActiveChild] = useState<GuardianChildOverview | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingChild, setLoadingChild] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadChildrenSummary = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const res = await apiRequest<GuardianChildrenPayload>('/api/guardian/children');
      setSummary(res);
      setActiveChildId((prev) => {
        if (prev && res.children.some((c) => c.id === prev)) return prev;
        return res.children[0]?.id || '';
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Guardian Portal.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadActiveChild = useCallback(async (childId: string) => {
    if (!childId) {
      setActiveChild(null);
      return;
    }
    setLoadingChild(true);
    setError(null);
    try {
      const res = await apiRequest<GuardianChildOverview>(
        `/api/guardian/children/${encodeURIComponent(childId)}/overview`,
      );
      setActiveChild(res);
    } catch (err) {
      setActiveChild(null);
      setError(err instanceof Error ? err.message : 'Unable to load selected child records.');
    } finally {
      setLoadingChild(false);
    }
  }, []);

  useEffect(() => {
    void loadChildrenSummary();
  }, [loadChildrenSummary]);

  useEffect(() => {
    if (activeChildId) {
      void loadActiveChild(activeChildId);
    } else {
      setActiveChild(null);
    }
  }, [activeChildId, loadActiveChild]);

  const refreshAll = useCallback(async () => {
    await loadChildrenSummary();
    if (activeChildId) {
      await loadActiveChild(activeChildId);
    }
  }, [loadChildrenSummary, loadActiveChild, activeChildId]);

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'children', label: 'My Children', icon: <Users className="w-4 h-4" /> },
    { id: 'academics', label: 'Academic Progress', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'learning', label: 'Assignments and Learning', icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'attendance', label: 'Attendance', icon: <UserCheck className="w-4 h-4" /> },
    { id: 'calendar', label: 'Timetable and Calendar', icon: <Calendar className="w-4 h-4" /> },
    { id: 'fees', label: 'Fees and Receipts', icon: <CreditCard className="w-4 h-4" /> },
    {
      id: 'inbox',
      label: 'School Inbox',
      icon: <Mail className="w-4 h-4" />,
      badge: summary?.unreadMessagesCount || 0,
    },
    { id: 'appointments', label: 'Appointments', icon: <CalendarCheck2 className="w-4 h-4" /> },
    { id: 'forms', label: 'Forms and Consents', icon: <FileCheck2 className="w-4 h-4" /> },
    { id: 'support', label: 'Requests and Support', icon: <LifeBuoy className="w-4 h-4" /> },
    { id: 'profile', label: 'My Profile', icon: <UserCircle className="w-4 h-4" /> },
  ];

  const childrenList = summary?.children || [];

  const childSelector =
    childrenList.length > 0 ? (
      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 min-w-0 max-w-full">
        <label htmlFor="guardian-child-switcher" className="text-[11px] font-semibold text-white/80 shrink-0">
          Viewing learner
        </label>
        <select
          id="guardian-child-switcher"
          value={activeChildId}
          onChange={(e) => setActiveChildId(e.target.value)}
          className="px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold text-[#134E4A] bg-white border border-white/40 cursor-pointer min-h-[40px] max-w-full"
        >
          {childrenList.map((c) => (
            <option key={c.id} value={c.id}>
              {c.fullName} ({c.classNames[0] || c.studentNumber || 'Verified'})
            </option>
          ))}
        </select>
      </div>
    ) : null;

  return (
    <PortalShell
      institution={institution}
      user={user}
      portalTitle="Guardian Portal"
      bannerSubtitle="Dedicated family workspace for your verified children’s progress, attendance, fees, and school communication."
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
      theme={theme}
      onThemeChange={onThemeChange}
      onLogout={onLogout}
      bannerActions={childSelector}
    >
      <div className="space-y-[21px] min-w-0">
        {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}

        {loadingList || !summary ? (
          <SkeletonRows rows={5} />
        ) : (
          <>
            {tab === 'overview' &&
              (loadingChild && activeChildId && !activeChild ? (
                <SkeletonRows rows={5} />
              ) : (
                <GuardianOverviewTab
                  currency={institution.currency}
                  childrenList={childrenList}
                  activeChild={activeChild}
                  unreadMessagesCount={summary.unreadMessagesCount}
                  notices={summary.notices}
                  onNavigate={setTab}
                />
              ))}

            {tab === 'children' && (
              <GuardianChildrenTab
                currency={institution.currency}
                childrenList={childrenList}
                activeChildId={activeChildId}
                linkRequests={summary.linkRequests}
                onSelectChild={(id) => {
                  setActiveChildId(id);
                  setTab('overview');
                }}
                onRefresh={refreshAll}
              />
            )}

            {tab === 'academics' &&
              (loadingChild ? (
                <SkeletonRows rows={4} />
              ) : (
                <GuardianAcademicsTab activeChild={activeChild} />
              ))}

            {tab === 'learning' &&
              (loadingChild ? (
                <SkeletonRows rows={4} />
              ) : (
                <GuardianLearningTab activeChild={activeChild} />
              ))}

            {tab === 'attendance' &&
              (loadingChild ? (
                <SkeletonRows rows={4} />
              ) : (
                <GuardianAttendanceCalendarTab
                  mode="attendance"
                  activeChild={activeChild}
                  onRefresh={refreshAll}
                />
              ))}

            {tab === 'calendar' &&
              (loadingChild ? (
                <SkeletonRows rows={4} />
              ) : (
                <GuardianAttendanceCalendarTab
                  mode="calendar"
                  activeChild={activeChild}
                  onRefresh={refreshAll}
                />
              ))}

            {tab === 'fees' &&
              (loadingChild ? (
                <SkeletonRows rows={4} />
              ) : (
                <GuardianFeesTab
                  currency={institution.currency}
                  activeChild={activeChild}
                  onRefresh={refreshAll}
                />
              ))}

            {tab === 'inbox' && (
              <GuardianInboxTab
                userId={user.id}
                onUnreadChange={loadChildrenSummary}
              />
            )}

            {tab === 'appointments' &&
              (loadingChild ? (
                <SkeletonRows rows={4} />
              ) : (
                <GuardianAppointmentsTab activeChild={activeChild} />
              ))}

            {tab === 'forms' &&
              (loadingChild ? (
                <SkeletonRows rows={4} />
              ) : (
                <GuardianFormsTab activeChild={activeChild} />
              ))}

            {tab === 'support' && (
              <GuardianSupportTab
                childrenList={childrenList}
                activeChildId={activeChildId}
              />
            )}

            {tab === 'profile' && (
              <GuardianProfileTab
                user={user}
                onUserUpdated={setUser}
                onNavigate={setTab}
              />
            )}
          </>
        )}
      </div>
    </PortalShell>
  );
};
