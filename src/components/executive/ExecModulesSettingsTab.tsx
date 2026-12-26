import React, { useCallback, useEffect, useState } from 'react';
import { Lock, Settings } from 'lucide-react';
import {
  FieldLabel,
  InlineAlert,
  SectionHeader,
  SkeletonRows,
  inputClassName,
  inputStyle,
} from '../UiPrimitives';
import { apiRequest } from '../../lib/api';
import type { Institution, ModuleKey, ThemeId } from '../../types';

const MODULE_META: { key: ModuleKey; label: string; desc: string }[] = [
  { key: 'nurse', label: 'Nurse’s Office & Student Health', desc: 'Aggregate visit monitoring, supply alerts, and restricted clinical records.' },
  { key: 'library', label: 'Library & Resource Management', desc: 'Catalogue holdings, lending circulation, overdue alerts, and acquisitions.' },
  { key: 'hr', label: 'Human Resources & Staff Oversight', desc: 'Staff directory, leave requests, and teaching workload monitoring.' },
  { key: 'boarding', label: 'Boarding Management', desc: 'Dormitories, occupancy, and pastoral checks.' },
  { key: 'transport', label: 'Transport & Routes', desc: 'School routes, vehicles, schedules, and safety tracking.' },
  { key: 'catering', label: 'Catering & Dining', desc: 'Meal schedules, dietary plans, and kitchen stock.' },
  { key: 'maintenance', label: 'Maintenance & Facilities', desc: 'Work orders, repairs, and preventive inspections.' },
  { key: 'procurement', label: 'Procurement', desc: 'Vendor requests, quotes, and purchase tracking.' },
  { key: 'inventory', label: 'Asset & General Inventory', desc: 'Institutional equipment, furniture, and stock counts.' },
];

interface ExecModulesSettingsTabProps {
  institution: Institution;
  theme: ThemeId;
  onInstitutionUpdate: (inst: Institution) => void;
}

export const ExecModulesSettingsTab: React.FC<ExecModulesSettingsTabProps> = ({
  institution,
  theme,
  onInstitutionUpdate,
}) => {
  const [modules, setModules] = useState<Partial<Record<ModuleKey, boolean>>>(institution.enabledModules || {});
  const [canManageModules, setCanManageModules] = useState(false);
  const [loadingModules, setLoadingModules] = useState(true);
  const [savingModules, setSavingModules] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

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

  const loadModules = useCallback(async () => {
    setLoadingModules(true);
    try {
      const res = await apiRequest<{ enabledModules: Partial<Record<ModuleKey, boolean>>; canManage: boolean }>('/api/exec/modules');
      setModules(res.enabledModules || {});
      setCanManageModules(res.canManage);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load modules.' });
    } finally {
      setLoadingModules(false);
    }
  }, []);

  useEffect(() => {
    void loadModules();
  }, [loadModules]);

  const handleSaveModules = async () => {
    setSavingModules(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ institution: Institution; enabledModules: Partial<Record<ModuleKey, boolean>> }>(
        '/api/exec/modules',
        { method: 'PUT', body: JSON.stringify({ enabledModules: modules }) },
      );
      setModules(res.enabledModules);
      onInstitutionUpdate(res.institution);
      setFeedback({ type: 'success', text: 'Optional institutional modules updated. Historical records remain preserved.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to save module settings.' });
    } finally {
      setSavingModules(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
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

  return (
    <div className="space-y-[34px]">
      {feedback && <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />}

      {/* Settings -> Modules */}
      <div
        className="p-5 sm:p-[34px] rounded-2xl border space-y-5"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <SectionHeader
            title="Settings → Modules"
            subtitle="Enable only the optional departments your institution uses. Disabling a module preserves all historical records safely."
          />
          {!canManageModules && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--brand-text-muted)' }}>
              <Lock className="w-3.5 h-3.5" /> CEO / Head Teacher only
            </span>
          )}
        </div>

        {loadingModules ? (
          <SkeletonRows rows={3} />
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {MODULE_META.map((m) => {
                const active = Boolean(modules[m.key]);
                return (
                  <label
                    key={m.key}
                    className={`p-4 rounded-xl border flex items-start gap-3 transition-colors ${
                      canManageModules ? 'cursor-pointer' : 'opacity-75 cursor-not-allowed'
                    }`}
                    style={{
                      backgroundColor: active ? 'var(--brand-primary-light)' : 'var(--brand-surface-alt)',
                      borderColor: active ? 'var(--brand-primary)' : 'var(--brand-border)',
                    }}
                  >
                    <input
                      type="checkbox"
                      disabled={!canManageModules}
                      checked={active}
                      onChange={(e) => setModules((prev) => ({ ...prev, [m.key]: e.target.checked }))}
                      className="mt-1"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold leading-snug">{m.label}</div>
                      <div className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>{m.desc}</div>
                    </div>
                  </label>
                );
              })}
            </div>
            {canManageModules && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingModules}
                  onClick={() => void handleSaveModules()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  <Settings className="w-4 h-4" />
                  {savingModules ? 'Saving...' : 'Save module configuration'}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Institutional Identity & Policies (Theme stays locked!) */}
      <form
        onSubmit={handleSaveSettings}
        className="p-5 sm:p-[34px] rounded-2xl border space-y-5 max-w-3xl"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
      >
        <SectionHeader
          title="Institutional identity & policies"
          subtitle="Configure branding details, curriculum, currency, and governance policy summaries."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel required>Institution name</FieldLabel>
            <input required className={inputClassName} style={inputStyle} value={settingsForm.name} onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })} />
          </div>
          <div>
            <FieldLabel>Curriculum</FieldLabel>
            <input className={inputClassName} style={inputStyle} value={settingsForm.curriculum} onChange={(e) => setSettingsForm({ ...settingsForm, curriculum: e.target.value })} />
          </div>
          <div>
            <FieldLabel>Default currency</FieldLabel>
            <input className={inputClassName} style={inputStyle} value={settingsForm.currency} onChange={(e) => setSettingsForm({ ...settingsForm, currency: e.target.value.toUpperCase() })} />
          </div>
          <div>
            <FieldLabel>Attendance threshold (%)</FieldLabel>
            <input type="number" min={0} max={100} className={inputClassName} style={inputStyle} value={settingsForm.attendanceThresholdPct} onChange={(e) => setSettingsForm({ ...settingsForm, attendanceThresholdPct: Number(e.target.value) })} />
          </div>
        </div>
        <div>
          <FieldLabel>Academic policy summary</FieldLabel>
          <textarea rows={3} className={inputClassName} style={inputStyle} value={settingsForm.academicPolicySummary} onChange={(e) => setSettingsForm({ ...settingsForm, academicPolicySummary: e.target.value })} />
        </div>
        <div>
          <FieldLabel>Safeguarding policy summary</FieldLabel>
          <textarea rows={3} className={inputClassName} style={inputStyle} value={settingsForm.safeguardingPolicySummary} onChange={(e) => setSettingsForm({ ...settingsForm, safeguardingPolicySummary: e.target.value })} />
        </div>
        <button type="submit" className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
          Save institutional settings
        </button>
      </form>
    </div>
  );
};
