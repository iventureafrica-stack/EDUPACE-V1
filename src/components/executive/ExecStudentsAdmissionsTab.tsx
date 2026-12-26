import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, Plus, Search } from 'lucide-react';
import {
  EmptyState,
  FieldLabel,
  InlineAlert,
  ModalDialog,
  SectionHeader,
  inputClassName,
  inputStyle,
} from '../UiPrimitives';
import { apiRequest } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { SchoolClass, StudentMovementRecord, UserProfile } from '../../types';

interface ExecStudentsAdmissionsTabProps {
  classes: SchoolClass[];
  onChanged: () => Promise<void>;
}

export const ExecStudentsAdmissionsTab: React.FC<ExecStudentsAdmissionsTabProps> = ({
  classes,
  onChanged,
}) => {
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [movements, setMovements] = useState<StudentMovementRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [addOpen, setAddOpen] = useState(false);
  const [moveStudent, setMoveStudent] = useState<UserProfile | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    dateOfBirth: '',
    classId: '',
    studentNumber: '',
    guardianName: '',
    guardianPhone: '',
    guardianEmail: '',
  });
  const [moveForm, setMoveForm] = useState({
    type: 'Promotion' as 'Class Transfer' | 'Promotion' | 'Withdrawal' | 'Graduation',
    toClassId: '',
    effectiveDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ students: UserProfile[]; movements: StudentMovementRecord[] }>(
        '/api/exec/students',
      );
      setStudents(res.students);
      setMovements(res.movements);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load students.' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/api/exec/students', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setAddOpen(false);
      setForm({
        fullName: '',
        email: '',
        phone: '',
        dateOfBirth: '',
        classId: '',
        studentNumber: '',
        guardianName: '',
        guardianPhone: '',
        guardianEmail: '',
      });
      setFeedback({ type: 'success', text: 'Student enrolled and admission number generated.' });
      await load();
      await onChanged();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to enrol student.' });
    }
  };

  const handleMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveStudent) return;
    try {
      await apiRequest(`/api/exec/students/${encodeURIComponent(moveStudent.id)}/movement`, {
        method: 'POST',
        body: JSON.stringify(moveForm),
      });
      setMoveStudent(null);
      setFeedback({ type: 'success', text: `${moveForm.type} recorded for ${moveStudent.fullName}.` });
      await load();
      await onChanged();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to record movement.' });
    }
  };

  const handleApprove = async (id: string, status: 'active' | 'rejected') => {
    try {
      await apiRequest(`/api/users/${encodeURIComponent(id)}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setFeedback({ type: 'success', text: `Application marked as ${status}.` });
      await load();
      await onChanged();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Verification failed.' });
    }
  };

  const filtered = students.filter((s) => {
    if (statusFilter !== 'all' && s.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.studentNumber || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="Student Information & Admissions"
        subtitle="Manage online applications, enrolment, admission numbers, class placements, transfers, promotions, and graduations."
        action={
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white cursor-pointer min-h-[40px]"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <Plus className="w-4 h-4" />
            Add student
          </button>
        }
      />

      {feedback && <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--brand-text-muted)' }} />
          <input
            aria-label="Search students"
            className={`${inputClassName} pl-9`}
            style={inputStyle}
            placeholder="Search name, email, or admission no…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {['all', 'active', 'pending', 'suspended'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className="px-3.5 py-2 rounded-xl border text-xs font-semibold capitalize cursor-pointer min-h-[40px]"
              style={{
                backgroundColor: statusFilter === st ? 'var(--brand-primary)' : 'var(--brand-surface)',
                borderColor: statusFilter === st ? 'var(--brand-primary)' : 'var(--brand-border)',
                color: statusFilter === st ? '#FFFFFF' : 'var(--brand-text)',
              }}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No student records yet"
          description="Add your first learner directly or share your institution code so students can submit online applications."
        />
      ) : (
        <div className="rounded-2xl border overflow-hidden" style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}>
          <div className="hidden md:block">
            <table className="w-full table-fixed text-sm">
              <thead>
                <tr className="text-xs border-b" style={{ color: 'var(--brand-text-muted)', borderColor: 'var(--brand-border)' }}>
                  <th className="px-4 py-3 text-left font-semibold w-[28%]">Student</th>
                  <th className="px-4 py-3 text-left font-semibold w-[16%]">Admission No.</th>
                  <th className="px-4 py-3 text-left font-semibold w-[18%]">Class</th>
                  <th className="px-4 py-3 text-left font-semibold w-[12%]">Status</th>
                  <th className="px-4 py-3 text-right font-semibold w-[26%]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                {filtered.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold break-words">{s.fullName}</div>
                      <div className="text-xs break-all" style={{ color: 'var(--brand-text-muted)' }}>{s.email}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono tabular-nums">{s.studentNumber || '—'}</td>
                    <td className="px-4 py-3 text-xs">
                      {s.assignedClassIds.map((cid) => classes.find((c) => c.id === cid)?.name).filter(Boolean).join(', ') || 'Unassigned'}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold capitalize">{s.status}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        {s.status === 'pending' && (
                          <>
                            <button type="button" onClick={() => void handleApprove(s.id, 'active')} className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                              Approve
                            </button>
                            <button type="button" onClick={() => void handleApprove(s.id, 'rejected')} className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer" style={{ borderColor: 'var(--brand-border)' }}>
                              Decline
                            </button>
                          </>
                        )}
                        {s.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => {
                              setMoveStudent(s);
                              setMoveForm({ type: 'Promotion', toClassId: '', effectiveDate: new Date().toISOString().slice(0, 10), notes: '' });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                            style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                            Movement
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
            {filtered.map((s) => (
              <div key={s.id} className="p-4 space-y-2">
                <div className="flex justify-between gap-2">
                  <div className="font-semibold text-sm">{s.fullName}</div>
                  <span className="text-xs font-semibold capitalize">{s.status}</span>
                </div>
                <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                  {s.studentNumber || 'No adm. no'} · {s.email}
                </div>
                <div className="flex flex-wrap gap-2">
                  {s.status === 'pending' && (
                    <button type="button" onClick={() => void handleApprove(s.id, 'active')} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                      Approve
                    </button>
                  )}
                  {s.status === 'active' && (
                    <button type="button" onClick={() => setMoveStudent(s)} className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer" style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}>
                      Record movement
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {movements.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-base font-bold">Student movement history</h3>
          <div className="rounded-2xl border divide-y" style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}>
            {movements.slice(0, 15).map((m) => (
              <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold">{m.studentName}</span> — {m.type}
                  {m.fromClass || m.toClass ? ` (${m.fromClass || '—'} → ${m.toClass || '—'})` : ''}
                </div>
                <div style={{ color: 'var(--brand-text-muted)' }}>
                  {formatDate(m.effectiveDate)} · Approved by {m.approvedBy}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <ModalDialog open={addOpen} onClose={() => setAddOpen(false)} title="Enrol new student" subtitle="Admission number is auto-generated if left blank.">
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><FieldLabel required>Full legal name</FieldLabel><input required className={inputClassName} style={inputStyle} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
            <div><FieldLabel required>Email address</FieldLabel><input required type="email" className={inputClassName} style={inputStyle} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><FieldLabel>Date of birth</FieldLabel><input type="date" className={inputClassName} style={inputStyle} value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} /></div>
            <div><FieldLabel>Admission number (optional)</FieldLabel><input className={inputClassName} style={inputStyle} value={form.studentNumber} onChange={(e) => setForm({ ...form, studentNumber: e.target.value })} placeholder="Auto-generated" /></div>
            <div>
              <FieldLabel>Assign class</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })}>
                <option value="">Unassigned</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div><FieldLabel>Primary guardian name</FieldLabel><input className={inputClassName} style={inputStyle} value={form.guardianName} onChange={(e) => setForm({ ...form, guardianName: e.target.value })} /></div>
            <div><FieldLabel>Guardian phone</FieldLabel><input className={inputClassName} style={inputStyle} value={form.guardianPhone} onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })} /></div>
            <div><FieldLabel>Guardian email</FieldLabel><input type="email" className={inputClassName} style={inputStyle} value={form.guardianEmail} onChange={(e) => setForm({ ...form, guardianEmail: e.target.value })} /></div>
          </div>
          <button type="submit" className="w-full py-3 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Enrol student
          </button>
        </form>
      </ModalDialog>

      <ModalDialog open={Boolean(moveStudent)} onClose={() => setMoveStudent(null)} title={`Record movement — ${moveStudent?.fullName || ''}`}>
        <form onSubmit={handleMove} className="space-y-4">
          <div>
            <FieldLabel required>Movement type</FieldLabel>
            <select className={inputClassName} style={inputStyle} value={moveForm.type} onChange={(e) => setMoveForm({ ...moveForm, type: e.target.value as any })}>
              <option>Promotion</option>
              <option>Class Transfer</option>
              <option>Withdrawal</option>
              <option>Graduation</option>
            </select>
          </div>
          {(moveForm.type === 'Promotion' || moveForm.type === 'Class Transfer') && (
            <div>
              <FieldLabel required>Target class</FieldLabel>
              <select required className={inputClassName} style={inputStyle} value={moveForm.toClassId} onChange={(e) => setMoveForm({ ...moveForm, toClassId: e.target.value })}>
                <option value="">Select class…</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}
          <div><FieldLabel>Effective date</FieldLabel><input type="date" className={inputClassName} style={inputStyle} value={moveForm.effectiveDate} onChange={(e) => setMoveForm({ ...moveForm, effectiveDate: e.target.value })} /></div>
          <div><FieldLabel>Notes</FieldLabel><textarea rows={2} className={inputClassName} style={inputStyle} value={moveForm.notes} onChange={(e) => setMoveForm({ ...moveForm, notes: e.target.value })} /></div>
          <button type="submit" className="w-full py-3 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Confirm movement
          </button>
        </form>
      </ModalDialog>
    </div>
  );
};
