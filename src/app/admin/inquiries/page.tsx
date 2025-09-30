
'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  updateDoc,
  serverTimestamp,
  limit as fsLimit,
} from 'firebase/firestore';
import { auth, db } from '@/app/lib/firebase';
import {
  Search,
  RefreshCw,
  MessageSquare,
  CheckCircle,
  XCircle,
  RotateCcw,
  CheckCheck,
  Filter,
} from 'lucide-react';

/* ================= Types ================= */

type Inquiry = {
  id: string;
  listingId: string;
  listingTitle: string;
  locationArea: string;
  pricePerYear: string | number;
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

/* ================= Page ================= */

export default function AdminInquiriesPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [rows, setRows] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<'all' | Inquiry['status']>('all');
  const [qText, setQText] = useState('');
  const [onlyActive, setOnlyActive] = useState(false); // quick filter: show only open/accepted

  const unsubRef = useRef<() => void>();

  // You can gatekeep admin here if you have custom claims:
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUid(u?.uid ?? null);
    });
    return () => unsub();
  }, []);

  // Live pull of all inquiries (admin-view). No composite index needed → sort client-side.
  useEffect(() => {
    if (!uid) return;
    setLoading(true);
    unsubRef.current?.();

    // If you want to restrict by tenant/company in multi-tenant setups,
    // add a .where('tenantId' ...) clause here.
    const q = query(collection(db, 'inquiries'), fsLimit(500));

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
            pricePerYear: data.pricePerYear ?? '',
            studentId: data.studentId || '',
            studentEmail: data.studentEmail || '',
            landlordId: data.landlordId || '',
            landlordEmail: data.landlordEmail || '',
            status: (data.status || 'open') as Inquiry['status'],
            createdAt: data.createdAt,
          };
        });

        // Sort newest first client-side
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
      const byActive = !onlyActive ? true : r.status === 'open' || r.status === 'accepted';
      const byText =
        !q ||
        r.listingTitle?.toLowerCase().includes(q) ||
        r.locationArea?.toLowerCase().includes(q) ||
        String(r.pricePerYear ?? '').toLowerCase().includes(q) ||
        r.studentEmail?.toLowerCase().includes(q) ||
        r.landlordEmail?.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q);

      return byTab && byActive && byText;
    });
  }, [rows, tab, qText, onlyActive]);

  async function setStatus(id: string, next: Inquiry['status']) {
    const ref = doc(db, 'inquiries', id);
    await updateDoc(ref, { status: next, updatedAt: serverTimestamp() } as any).catch((e) =>
      alert(e?.message || 'Failed to update status.')
    );
  }

  return (

      <div className="min-h-[100dvh] bg-[var(--color-light-blue)] px-4 py-6">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[var(--color-royal-blue)]">Admin Inquiries</h1>
              <p className="text-sm text-[var(--color-medium-gray)]">
                Monitor and manage all student–landlord inquiries. Use the status chips to filter and open any chat.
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

          {/* Controls */}
          <div className="bg-white rounded-xl shadow p-2 mb-4 flex flex-wrap items-center gap-2">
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

            <div className="ml-auto flex items-center gap-2">
              <label className="inline-flex items-center gap-2 text-sm text-[var(--color-dark-gray)] px-2 py-1 rounded-lg hover:bg-[var(--color-hover-blue)]/15 cursor-pointer">
                <input
                  type="checkbox"
                  className="accent-[var(--color-steel-blue)]"
                  checked={onlyActive}
                  onChange={(e) => setOnlyActive(e.target.checked)}
                />
                <Filter className="w-4 h-4" />
                Only active (Open/Accepted)
              </label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-2 top-1/2 -translate-y-1/2 text-[var(--color-medium-gray)]" />
                <input
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  placeholder="Search title, area, emails, price, or ID…"
                  className="pl-8 pr-3 py-2 border rounded-lg text-sm"
                />
              </div>
            </div>
          </div>

          {/* Table / Cards */}
          <div className="grid gap-4">
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-28 bg-white rounded-xl shadow animate-pulse" />
              ))
            ) : filtered.length === 0 ? (
              <div className="text-sm text-[var(--color-medium-gray)]">No inquiries matched.</div>
            ) : (
              filtered.map((r) => (
                <div key={r.id} className="bg-white rounded-xl shadow p-4">
                  <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                    {/* Main */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-[var(--color-dark-gray)] truncate">
                          {r.listingTitle || 'Untitled'}
                        </h3>
                        <Badge status={r.status} />
                        <span className="text-[10px] text-[var(--color-medium-gray)]">#{r.id.slice(0, 6)}</span>
                      </div>

                      <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-x-4 text-xs text-[var(--color-medium-gray)]">
                        <div className="truncate">
                          <span className="font-medium text-[var(--color-dark-gray)]">Area:</span>{' '}
                          {r.locationArea || '—'}
                        </div>
                        <div className="truncate">
                          <span className="font-medium text-[var(--color-dark-gray)]">Price:</span>{' '}
                          ₦{Number(r.pricePerYear || 0).toLocaleString()}
                        </div>
                        <div className="truncate">
                          <span className="font-medium text-[var(--color-dark-gray)]">Student:</span>{' '}
                          {r.studentEmail || r.studentId}
                        </div>
                        <div className="truncate">
                          <span className="font-medium text-[var(--color-dark-gray)]">Landlord:</span>{' '}
                          {r.landlordEmail || r.landlordId}
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Admin override: set status freely */}
                      <button
                        onClick={() => setStatus(r.id, 'open')}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-100 text-amber-800 hover:opacity-90"
                        title="Set to Open"
                      >
                        <RotateCcw className="w-4 h-4" /> Open
                      </button>
                      <button
                        onClick={() => setStatus(r.id, 'accepted')}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--color-bright-green)] text-white hover:opacity-90"
                        title="Set to Accepted"
                      >
                        <CheckCircle className="w-4 h-4" /> Accept
                      </button>
                      <button
                        onClick={() => setStatus(r.id, 'rejected')}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-600 text-white hover:opacity-90"
                        title="Set to Rejected"
                      >
                        <XCircle className="w-4 h-4" /> Reject
                      </button>
                      <button
                        onClick={() => setStatus(r.id, 'resolved')}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-700 text-white hover:opacity-90"
                        title="Set to Resolved"
                      >
                        <CheckCheck className="w-4 h-4" /> Resolve
                      </button>

                      {/* Open chat — point to your admin chat (or reuse landlord page if you prefer) */}
                      <Link
                        href={`/admin/messages?inquiryId=${encodeURIComponent(r.id)}`}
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

          {/* Footnote */}
          <div className="mt-6 text-[11px] text-[var(--color-medium-gray)]">
            <p>
              Admin override is enabled: you can change status at any time (Open ↔ Accepted/Rejected/Resolved). Make sure
              your Firestore rules allow <b>admin</b> role to update <code>inquiries/*</code>.
            </p>
          </div>
        </div>
      </div>
    
  );
}
