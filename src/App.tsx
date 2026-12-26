import { useCallback, useEffect, useState } from 'react';
import { LandingPage } from './components/LandingPage';
import { AuthGateways } from './components/AuthGateways';
import { PendingVerificationView } from './components/PendingVerificationView';
import { AdminPortal } from './components/AdminPortal';
import { TeacherPortal } from './components/TeacherPortal';
import { StudentPortal } from './components/StudentPortal';
import { GuardianPortal } from './components/GuardianPortal';
import { FinancePortal } from './components/FinancePortal';
import { ArchitectureView } from './components/ArchitectureView';
import { apiRequest, setAuthToken } from './lib/api';
import { applyTheme } from './lib/themes';
import type { Institution, PortalRole, SessionState, ThemeId, UserProfile } from './types';

type Screen =
  | { view: 'landing' }
  | { view: 'architecture' }
  | { view: 'auth'; role: PortalRole; mode: 'login' | 'register' | 'new-institution' }
  | { view: 'portal' };

const FIXED_THEME: ThemeId = 'teal';

export default function App() {
  const [screen, setScreen] = useState<Screen>({ view: 'landing' });
  const [session, setSession] = useState<SessionState | null>(null);

  useEffect(() => {
    applyTheme(FIXED_THEME);
  }, []);

  const noopTheme = useCallback((_t: ThemeId) => {
    applyTheme(FIXED_THEME);
  }, []);

  const handleAuthenticated = useCallback((nextSession: SessionState) => {
    setSession(nextSession);
    setAuthToken(nextSession.token);
    applyTheme(FIXED_THEME);
    setScreen({ view: 'portal' });
  }, []);

  const handleLogout = useCallback(() => {
    setAuthToken(null);
    setSession(null);
    setScreen({ view: 'landing' });
  }, []);

  const refreshSession = useCallback(async () => {
    if (!session) return;
    try {
      const data = await apiRequest<{ user: UserProfile; institution: Institution }>('/api/auth/me');
      setSession({ ...session, user: data.user, institution: data.institution });
    } catch {
      handleLogout();
    }
  }, [session, handleLogout]);

  if (screen.view === 'architecture') {
    return (
      <ArchitectureView
        onBack={() => setScreen(session ? { view: 'portal' } : { view: 'landing' })}
      />
    );
  }

  if (screen.view === 'auth') {
    return (
      <AuthGateways
        role={screen.role}
        initialMode={screen.mode}
        onBack={() => setScreen({ view: 'landing' })}
        onRoleSwitch={(nextRole) => setScreen({ view: 'auth', role: nextRole, mode: 'login' })}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (screen.view === 'portal' && session) {
    if (session.user.status !== 'active') {
      return (
        <PendingVerificationView
          user={session.user}
          institution={session.institution}
          onLogout={handleLogout}
          onRefresh={refreshSession}
        />
      );
    }

    const isFinanceUser =
      session.user.role === 'finance' ||
      (session.user.role === 'admin' && session.user.adminPosition === 'Finance Officer');

    if (isFinanceUser) {
      return (
        <FinancePortal
          institution={session.institution}
          user={session.user}
          theme={FIXED_THEME}
          onThemeChange={noopTheme}
          onLogout={handleLogout}
        />
      );
    }

    if (session.user.role === 'admin') {
      return (
        <AdminPortal
          institution={session.institution}
          user={session.user}
          theme={FIXED_THEME}
          onThemeChange={noopTheme}
          onInstitutionUpdate={(inst) => setSession({ ...session, institution: inst })}
          onLogout={handleLogout}
          onOpenArchitecture={() => setScreen({ view: 'architecture' })}
        />
      );
    }

    if (session.user.role === 'teacher') {
      return (
        <TeacherPortal
          institution={session.institution}
          user={session.user}
          theme={FIXED_THEME}
          onThemeChange={noopTheme}
          onLogout={handleLogout}
        />
      );
    }

    if (session.user.role === 'guardian') {
      return (
        <GuardianPortal
          institution={session.institution}
          user={session.user}
          theme={FIXED_THEME}
          onThemeChange={noopTheme}
          onLogout={handleLogout}
        />
      );
    }

    return (
      <StudentPortal
        institution={session.institution}
        user={session.user}
        theme={FIXED_THEME}
        onThemeChange={noopTheme}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <LandingPage
      onOpenGateway={(role, mode) => setScreen({ view: 'auth', role, mode })}
      onRegisterSchool={() => setScreen({ view: 'auth', role: 'admin', mode: 'new-institution' })}
      onOpenArchitecture={() => setScreen({ view: 'architecture' })}
    />
  );
}
