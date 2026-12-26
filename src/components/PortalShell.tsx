import React, { useState } from 'react';
import { Copy, Check, LogOut, Menu, X } from 'lucide-react';
import { EduLogo } from './EduLogo';
import type { Institution, PortalRole, ThemeId, UserProfile } from '../types';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

interface PortalShellProps {
  institution: Institution;
  user: UserProfile;
  portalTitle: string;
  bannerSubtitle: string;
  navItems: NavItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  theme: ThemeId;
  onThemeChange: (t: ThemeId) => void;
  onLogout: () => void;
  bannerActions?: React.ReactNode;
  onSwitchSandboxPortal?: (role: PortalRole) => void;
  children: React.ReactNode;
}

export const PortalShell: React.FC<PortalShellProps> = ({
  institution,
  user,
  portalTitle,
  bannerSubtitle,
  navItems,
  activeTab,
  onTabChange,
  onLogout,
  bannerActions,
  children,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(institution.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard error
    }
  };

  const SidebarContent = (
    <div className="flex flex-col h-full min-w-0">
      <div
        className="px-4 h-16 flex items-center justify-between gap-2 border-b shrink-0"
        style={{ borderColor: 'var(--brand-border)' }}
      >
        <EduLogo variant="dark" size="sm" />
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 py-4 border-b shrink-0" style={{ borderColor: 'var(--brand-border)' }}>
        <div className="text-xs font-semibold truncate" style={{ color: 'var(--brand-text)' }}>
          {institution.name}
        </div>
        <div className="flex items-center justify-between gap-2 mt-1.5">
          <span className="text-xs font-mono font-semibold truncate" style={{ color: 'var(--brand-text-muted)' }}>
            {institution.code}
          </span>
          <button
            type="button"
            onClick={copyCode}
            className="inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer shrink-0"
            style={{ color: 'var(--brand-primary)' }}
          >
            {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            {copiedCode ? 'Copied' : 'Copy code'}
          </button>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 space-y-1" aria-label="Portal navigation">
        {navItems.map((item) => {
          const active = item.id === activeTab;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onTabChange(item.id);
                setDrawerOpen(false);
              }}
              className="w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer text-left min-w-0"
              style={{
                backgroundColor: active ? 'var(--brand-primary-soft)' : 'transparent',
                color: active ? 'var(--brand-primary)' : 'var(--brand-text)',
                fontWeight: active ? 600 : 500,
              }}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="shrink-0">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span
                  className="text-xs font-bold tabular-nums shrink-0"
                  style={{ color: 'var(--brand-primary)' }}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t space-y-3 shrink-0" style={{ borderColor: 'var(--brand-border)' }}>
        <div className="text-xs min-w-0">
          <div className="font-semibold truncate" style={{ color: 'var(--brand-text)' }}>
            {user.fullName}
          </div>
          <div className="truncate mt-0.5" style={{ color: 'var(--brand-text-muted)' }}>
            {user.adminPosition || user.role}
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border hover:bg-black/5 transition-colors cursor-pointer"
          style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen w-full max-w-full flex overflow-x-clip"
      style={{ backgroundColor: 'var(--brand-canvas)' }}
    >
      {/* Desktop Sidebar */}
      <aside
        className="hidden lg:flex lg:flex-col lg:w-60 xl:w-64 shrink-0 border-r no-print sticky top-0 h-screen"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
      >
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/45" onClick={() => setDrawerOpen(false)} />
          <aside
            className="relative z-10 w-72 max-w-[85vw] h-full animate-drawer-in overflow-x-hidden"
            style={{ backgroundColor: 'var(--brand-surface)' }}
          >
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area — strictly constrained with min-w-0 and overflow-x-clip */}
      <div className="flex-1 min-w-0 w-full max-w-full flex flex-col overflow-x-clip">
        {/* Functional Colored Theme Header Banner */}
        <header
          className="no-print text-white px-4 sm:px-6 md:px-8 py-5 w-full max-w-full overflow-x-clip"
          style={{
            background:
              'linear-gradient(115deg, var(--brand-banner-bg) 0%, var(--brand-hero-mid) 70%, var(--brand-hero-start) 100%)',
          }}
        >
          <div className="w-full max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden p-2 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer shrink-0"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-white/80 break-words">
                  {institution.name} · {institution.curriculum}
                </div>
                <h1 className="text-xl md:text-2xl font-bold tracking-tight break-words">
                  {portalTitle}
                </h1>
                <p className="text-xs text-white/80 mt-0.5 break-words">{bannerSubtitle}</p>
              </div>
            </div>
            {bannerActions && (
              <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
                {bannerActions}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl min-w-0 mx-auto px-4 sm:px-6 md:px-8 py-6 sm:py-7 print-container animate-page-enter overflow-x-clip">
          {children}
        </main>
      </div>
    </div>
  );
};
