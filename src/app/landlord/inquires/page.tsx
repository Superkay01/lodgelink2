'use client';
import LandlordLayout from '@/components/LandlordLayout';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection, doc, onSnapshot, orderBy, query, where,
  updateDoc, serverTimestamp, limit as fsLimit
} from 'firebase/firestore';
import { auth, db } from '@/app/lib/firebase';
import { Loader2, MessageSquare, CheckCircle, XCircle, Search, RefreshCw } from 'lucide-react';

type Inquiry = {
  id: string;
  listingId: string;
  listingTitle: string;
  locationArea: string;
  pricePerYear: string;
  studentId: string;
  studentEmail: string;
  landlordId: string;
  landlordEmail: string;
  status: 'open' | 'accepted' | 'rejected' | 'resolved';
  createdAt?: any;
};

const TABS: Array<{ key: 'all' | Inquiry['status']; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'resolved', label: 'Resolved' },
];

function Badge({ status }: { status: Inquiry['status'] }) {
  const map: Record<Inquiry['status'], string> = {
    open: 'bg-amber-100 text-amber-800',
    accepted: 'bg-emerald-100 text-emerald-800',
    rejected: 'bg-rose-100 text-rose-800',
    resolved: 'bg-gray-100 text-gray-700',
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${map[status]}`}>
      {status[0].toUpperCase() + status.slice(1)}
    </span>
  );
}

export default function LandlordInquiriesPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Inquiry[]>([]);
  const [tab, setTab] = useState<'all' | Inquiry['status']>('open');
  const [qText, setQText] = useState('');
  const unsubRef = useRef<() => void>();

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUid(u?.uid ?? null));
    return () => unsub();
  }, []);

   // live queries
useEffect(() => {
  if (!uid) return;
  setLoading(true);

  unsubRef.current?.();

  // no orderBy → no composite index needed
  const q = query(
    collection(db, 'inquiries'),
    where('landlordId', '==', uid),
    fsLimit(200)
  );

  const unsub = onSnapshot(
    q,
    (snap) => {
      const list: Inquiry[] = snap.docs.map((d) => {
        const data = d.data() as any;
        return {
          id: d.id,
          listingId: data.listingId || '',
          listingTitle: data.listingTitle || '',
          locationArea: data.locationArea || '',
          pricePerYear: String(data.pricePerYear ?? ''),
          studentId: data.studentId || '',
          studentEmail: data.studentEmail || '',
          landlordId: data.landlordId || '',
          landlordEmail: data.landlordEmail || '',
          status: (data.status || 'open') as Inquiry['status'],
          createdAt: data.createdAt,
        };
      });

      // client-side sort by createdAt desc
      list.sort((a, b) => {
        const am =
          typeof a.createdAt?.toMillis === 'function'
            ? a.createdAt.toMillis()
            : typeof a.createdAt?.seconds === 'number'
            ? a.createdAt.seconds * 1000
            : 0;
        const bm =
          typeof b.createdAt?.toMillis === 'function'
            ? b.createdAt.toMillis()
            : typeof b.createdAt?.seconds === 'number'
            ? b.createdAt.seconds * 1000
            : 0;
        return bm - am;
      });

      setRows(list);
      setLoading(false);
    },
    (err) => {
      console.error('onSnapshot(inquiries) error:', err);
      setLoading(false);
    }
  );

  unsubRef.current = unsub;
  return () => unsub();
}, [uid]);



  const filtered = useMemo(() => {
    const q = qText.trim().toLowerCase();
    return rows.filter((r) => {
      const byTab = tab === 'all' ? true : r.status === tab;
      const byText =
        !q ||
        r.listingTitle?.toLowerCase().includes(q) ||
        r.locationArea?.toLowerCase().includes(q) ||
        r.studentEmail?.toLowerCase().includes(q) ||
        r.pricePerYear?.toLowerCase?.().includes(q);
      return byTab && byText;
    });
  }, [rows, tab, qText]);

  async function setStatus(id: string, next: Inquiry['status']) {
    const ref = doc(db, 'inquiries', id);
    await updateDoc(ref, { status: next, updatedAt: serverTimestamp() } as any).catch((e) =>
      alert(e?.message || 'Failed to update status.')
    );
  }

  return (
    <LandlordLayout>
      <div className="min-h-[100dvh] bg-[var(--color-light-blue)] px-4 py-6">
        <div className="max-w-6xl mx-auto">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[var(--color-royal-blue)]">Landlord Chat</h1>
              <p className="text-sm text-[var(--color-medium-gray)]">
                Review and respond to student inquiries. Open a thread to chat or schedule a viewing.
              </p>
            </div>
            <button
              onClick={() => setTab((t) => t)}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white text-[var(--color-steel-blue)] hover:bg-[var(--color-hover-blue)]/20"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" /> Refresh
            </button>
          </div>

          <div className="bg-white rounded-xl shadow p-2 mb-4 flex flex-wrap gap-2">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-3 py-1.5 rounded-lg text-sm ${
                  tab === t.key
                    ? 'bg-[var(--color-steel-blue)] text-white'
                    : 'text-[var(--color-steel-blue)] hover:bg-[var(--color-hover-blue)]/20'
                }`}
              >
                {t.label}
                {t.key === 'open' && (
                  <span className="ml-2 rounded-full bg-white/20 px-2 py-[2px] text-xs">
                    {rows.filter((r) => r.status === 'open').length}
                  </span>
                )}
              </button>
            ))}

            <div className="ml-auto relative">
              <Search className="w-4 h-4 absolute left-2 top-1/2 -translate-y-1/2 text-[var(--color-medium-gray)]" />
              <input
                value={qText}
                onChange={(e) => setQText(e.target.value)}
                placeholder="Search title, area, student email…"
                className="pl-8 pr-3 py-2 border rounded-lg text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4">
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-28 bg-white rounded-xl shadow animate-pulse" />
              ))
            ) : filtered.length === 0 ? (
              <div className="text-sm text-[var(--color-medium-gray)]">No inquiries found.</div>
            ) : (
              filtered.map((r) => (
                <div key={r.id} className="bg-white rounded-xl shadow p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-[var(--color-dark-gray)] truncate">
                          {r.listingTitle || 'Untitled'}
                        </h3>
                        <Badge status={r.status} />
                      </div>
                      <p className="text-xs text-[var(--color-medium-gray)] mt-0.5 truncate">
                        {r.locationArea} · ₦{Number(r.pricePerYear || '0').toLocaleString()}
                      </p>
                      <p className="text-xs text-[var(--color-medium-gray)] truncate">
                        Student: {r.studentEmail || r.studentId}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {r.status === 'open' && (
                        <>
                          <button
                            onClick={() => setStatus(r.id, 'accepted')}
                            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--color-bright-green)] text-white hover:opacity-90"
                            title="Accept inquiry"
                          >
                            <CheckCircle className="w-4 h-4" /> Accept
                          </button>
                          <button
                            onClick={() => setStatus(r.id, 'rejected')}
                            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-600 text-white hover:opacity-90"
                            title="Reject inquiry"
                          >
                            <XCircle className="w-4 h-4" /> Reject
                          </button>
                        </>
                      )}

                      {/* ✅ link FIX: landlord route */}
                      <Link
                        href={`/landlord/messages?inquiryId=${encodeURIComponent(r.id)}`}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--color-steel-blue)] text-white hover:bg-[var(--color-medium-blue)]"
                        title="Open chat"
                      >
                        <MessageSquare className="w-4 h-4" /> View Chat
                      </Link>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="mt-6 text-[11px] text-[var(--color-medium-gray)]">
            <p>
              Tip: You can only change status from <b>Open → Accepted/Rejected</b>. Students can mark as{' '}
              <b>Resolved</b> after you accept (per security rules).
            </p>
          </div>
        </div>
      </div>
    </LandlordLayout>
  );
}
