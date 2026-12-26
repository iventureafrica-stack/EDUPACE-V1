import React, { useCallback, useEffect, useState } from 'react';
import { BookMarked, Plus } from 'lucide-react';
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
} from '../UiPrimitives';
import { apiRequest } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import type { LibraryAcquisitionRecord, LibraryBookRecord, LibraryLoanRecord, UserProfile } from '../../types';

interface LibraryPayload {
  enabled: boolean;
  canManage: boolean;
  books: LibraryBookRecord[];
  loans: LibraryLoanRecord[];
  acquisitions: LibraryAcquisitionRecord[];
  summary: {
    totalTitles: number;
    totalCopies: number;
    availableCopies: number;
    issuedCount: number;
    overdueCount: number;
  };
}

interface ExecLibraryModuleTabProps {
  currency: string;
  usersList: UserProfile[];
  onNavigateSettings: () => void;
}

export const ExecLibraryModuleTab: React.FC<ExecLibraryModuleTabProps> = ({
  currency,
  usersList,
  onNavigateSettings,
}) => {
  const [data, setData] = useState<LibraryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [acqModalOpen, setAcqModalOpen] = useState(false);

  const [bookForm, setBookForm] = useState({
    title: '',
    author: '',
    category: 'General',
    isbn: '',
    shelfLocation: '',
    totalCopies: '1',
  });
  const [loanForm, setLoanForm] = useState({
    bookId: '',
    borrowerId: '',
    dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  });
  const [acqForm, setAcqForm] = useState({
    title: '',
    author: '',
    quantity: '1',
    estimatedCost: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<LibraryPayload>('/api/exec/library');
      setData(res);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load Library.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/exec/library/books', {
        method: 'POST',
        body: JSON.stringify({ ...bookForm, totalCopies: Number(bookForm.totalCopies) }),
      });
      setBookModalOpen(false);
      setBookForm({ title: '', author: '', category: 'General', isbn: '', shelfLocation: '', totalCopies: '1' });
      setFeedback({ type: 'success', text: 'Book added to institutional catalogue.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to add book.' });
    }
  };

  const handleIssueLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/exec/library/loans', { method: 'POST', body: JSON.stringify(loanForm) });
      setLoanModalOpen(false);
      setLoanForm({ bookId: '', borrowerId: '', dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10) });
      setFeedback({ type: 'success', text: 'Book loan issued.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to issue loan.' });
    }
  };

  const handleLoanAction = async (loanId: string, action: 'return' | 'renew' | 'lost' | 'damaged') => {
    try {
      await apiRequest(`/api/exec/library/loans/${encodeURIComponent(loanId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      setFeedback({ type: 'success', text: `Loan updated (${action}).` });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update loan.' });
    }
  };

  const handleAddAcquisition = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/exec/library/acquisitions', {
        method: 'POST',
        body: JSON.stringify({
          title: acqForm.title,
          author: acqForm.author,
          quantity: Number(acqForm.quantity),
          estimatedCostMinor: acqForm.estimatedCost ? Math.round(Number(acqForm.estimatedCost) * 100) : undefined,
        }),
      });
      setAcqModalOpen(false);
      setAcqForm({ title: '', author: '', quantity: '1', estimatedCost: '' });
      setFeedback({ type: 'success', text: 'Acquisition request logged.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to submit acquisition.' });
    }
  };

  if (loading) return <SkeletonRows rows={4} />;

  if (!data?.enabled) {
    return (
      <div className="space-y-6">
        <SectionHeader
          title="Library & Resource Management"
          subtitle="Optional module for book catalogue, circulation, overdue tracking, and acquisitions."
        />
        <EmptyState
          title="Library module is currently disabled"
          description="Enable the Library module inside Settings → Modules to manage holdings, issue loans, track overdue titles, and review acquisitions."
          action={
            <button
              type="button"
              onClick={onNavigateSettings}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              Open Settings &amp; Modules
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="Library & Resource Management"
        subtitle="Catalogue holdings, lending circulation, overdue alerts, and acquisition requests."
        action={
          data.canManage ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setAcqModalOpen(true)}
                className="px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--brand-border)' }}
              >
                Request acquisition
              </button>
              <button
                type="button"
                onClick={() => setLoanModalOpen(true)}
                className="px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
              >
                Issue loan
              </button>
              <button
                type="button"
                onClick={() => setBookModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                <Plus className="w-3.5 h-3.5" /> Add book
              </button>
            </div>
          ) : undefined
        }
      />

      {feedback && <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[21px]">
        <MetricTile label="Catalogue titles" value={data.summary.totalTitles} detail={`${data.summary.totalCopies} total copies`} />
        <MetricTile label="Available copies" value={data.summary.availableCopies} detail="Ready to lend" />
        <MetricTile label="Active loans" value={data.summary.issuedCount} detail="Issued to learners & staff" />
        <MetricTile label="Overdue returns" value={data.summary.overdueCount} detail="Follow-up recommended" />
      </div>

      {/* Books Catalogue */}
      <div
        className="p-5 sm:p-[28px] rounded-2xl border space-y-4"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
      >
        <h3 className="text-base font-bold flex items-center gap-2">
          <BookMarked className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
          Catalogue ({data.books.length})
        </h3>
        {data.books.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--brand-text-muted)' }}>No books catalogued yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.books.map((b) => (
              <div key={b.id} className="p-4 rounded-xl border space-y-1" style={{ backgroundColor: 'var(--brand-surface-alt)', borderColor: 'var(--brand-border)' }}>
                <div className="text-sm font-bold break-words">{b.title}</div>
                <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>{b.author} · {b.category}</div>
                <div className="text-xs tabular-nums pt-2 flex justify-between">
                  <span>{b.shelfLocation || 'Unassigned shelf'}</span>
                  <span className="font-semibold">{b.availableCopies}/{b.totalCopies} available</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Loans */}
      <div
        className="p-5 sm:p-[28px] rounded-2xl border space-y-4"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
      >
        <h3 className="text-base font-bold">Circulation &amp; loans ({data.loans.length})</h3>
        {data.loans.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--brand-text-muted)' }}>No books currently issued.</p>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
            {data.loans.map((l) => (
              <div key={l.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <div className="font-semibold break-words">{l.bookTitle}</div>
                  <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                    {l.borrowerName} ({l.borrowerRole}) · Due {formatDate(l.dueDate)} ·{' '}
                    <span className={l.status === 'Overdue' ? 'text-red-700 font-semibold' : ''}>{l.status}</span>
                  </div>
                </div>
                {data.canManage && (l.status === 'Issued' || l.status === 'Overdue') && (
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button type="button" onClick={() => void handleLoanAction(l.id, 'return')} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                      Return
                    </button>
                    <button type="button" onClick={() => void handleLoanAction(l.id, 'renew')} className="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer" style={{ borderColor: 'var(--brand-border)' }}>
                      Renew
                    </button>
                    <button type="button" onClick={() => void handleLoanAction(l.id, 'damaged')} className="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer text-amber-800" style={{ borderColor: 'var(--brand-border)' }}>
                      Damaged
                    </button>
                    <button type="button" onClick={() => void handleLoanAction(l.id, 'lost')} className="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer text-red-700" style={{ borderColor: 'var(--brand-border)' }}>
                      Lost
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Acquisitions */}
      <div
        className="p-5 sm:p-[28px] rounded-2xl border space-y-3"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
      >
        <h3 className="text-base font-bold">Acquisition requests ({data.acquisitions.length})</h3>
        {data.acquisitions.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--brand-text-muted)' }}>No pending acquisition requests.</p>
        ) : (
          <div className="divide-y text-sm" style={{ borderColor: 'var(--brand-border)' }}>
            {data.acquisitions.map((a) => (
              <div key={a.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-semibold">{a.title}</span>{' '}
                  <span className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>by {a.author} · Qty {a.quantity}</span>
                </div>
                <span className="text-xs tabular-nums" style={{ color: 'var(--brand-text-muted)' }}>
                  {a.estimatedCostMinor ? formatMoney(a.estimatedCostMinor, currency) : 'Cost TBD'} · {a.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Book Modal */}
      <ModalDialog open={bookModalOpen} onClose={() => setBookModalOpen(false)} title="Add book to catalogue">
        <form onSubmit={handleAddBook} className="space-y-4">
          <div>
            <FieldLabel required>Title</FieldLabel>
            <input required className={inputClassName} style={inputStyle} value={bookForm.title} onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel required>Author</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={bookForm.author} onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Category</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={bookForm.category} onChange={(e) => setBookForm({ ...bookForm, category: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <FieldLabel>ISBN</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={bookForm.isbn} onChange={(e) => setBookForm({ ...bookForm, isbn: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Shelf</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={bookForm.shelfLocation} onChange={(e) => setBookForm({ ...bookForm, shelfLocation: e.target.value })} />
            </div>
            <div>
              <FieldLabel required>Copies</FieldLabel>
              <input type="number" min={1} required className={inputClassName} style={inputStyle} value={bookForm.totalCopies} onChange={(e) => setBookForm({ ...bookForm, totalCopies: e.target.value })} />
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Add book
          </button>
        </form>
      </ModalDialog>

      {/* Issue Loan Modal */}
      <ModalDialog open={loanModalOpen} onClose={() => setLoanModalOpen(false)} title="Issue book loan">
        <form onSubmit={handleIssueLoan} className="space-y-4">
          <div>
            <FieldLabel required>Book</FieldLabel>
            <select required className={inputClassName} style={inputStyle} value={loanForm.bookId} onChange={(e) => setLoanForm({ ...loanForm, bookId: e.target.value })}>
              <option value="">Select available title</option>
              {data.books.filter((b) => b.availableCopies > 0).map((b) => (
                <option key={b.id} value={b.id}>{b.title} ({b.availableCopies} available)</option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel required>Borrower</FieldLabel>
            <select required className={inputClassName} style={inputStyle} value={loanForm.borrowerId} onChange={(e) => setLoanForm({ ...loanForm, borrowerId: e.target.value })}>
              <option value="">Select student or staff member</option>
              {usersList.filter((u) => u.status === 'active').map((u) => (
                <option key={u.id} value={u.id}>{u.fullName} ({u.role})</option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel required>Due date</FieldLabel>
            <input type="date" required className={inputClassName} style={inputStyle} value={loanForm.dueDate} onChange={(e) => setLoanForm({ ...loanForm, dueDate: e.target.value })} />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Issue loan
          </button>
        </form>
      </ModalDialog>

      {/* Acquisition Modal */}
      <ModalDialog open={acqModalOpen} onClose={() => setAcqModalOpen(false)} title="Request library acquisition">
        <form onSubmit={handleAddAcquisition} className="space-y-4">
          <div>
            <FieldLabel required>Title</FieldLabel>
            <input required className={inputClassName} style={inputStyle} value={acqForm.title} onChange={(e) => setAcqForm({ ...acqForm, title: e.target.value })} />
          </div>
          <div>
            <FieldLabel>Author</FieldLabel>
            <input className={inputClassName} style={inputStyle} value={acqForm.author} onChange={(e) => setAcqForm({ ...acqForm, author: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel required>Quantity</FieldLabel>
              <input type="number" min={1} required className={inputClassName} style={inputStyle} value={acqForm.quantity} onChange={(e) => setAcqForm({ ...acqForm, quantity: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Est. cost ({currency})</FieldLabel>
              <input type="number" min={0} step="0.01" className={inputClassName} style={inputStyle} value={acqForm.estimatedCost} onChange={(e) => setAcqForm({ ...acqForm, estimatedCost: e.target.value })} />
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Submit acquisition request
          </button>
        </form>
      </ModalDialog>
    </div>
  );
};
