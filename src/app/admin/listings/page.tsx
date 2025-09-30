// app/admin/listings/page.tsx
'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getFirestore,
  collection,
  query as fsQuery,
  orderBy,
  onSnapshot,
  updateDoc,
  doc,
  addDoc,
  serverTimestamp,
  getDoc,
} from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { app } from '@/app/lib/firebase';

import FiltersBar from '@/components/admin/listings/FiltersBar';
import BulkBar from '@/components/admin/listings/BulkBar';
import Table from '@/components/admin/listings/Table';
import SideDrawer from '@/components/admin/listings/SideDrawer';
import { ConfirmDialog, ToastViewport, useToasts } from '@/components/admin/listings/ui';
import type { LandlordContact, Listing, ListingStatus } from '@/components/admin/listings/types';

export default function AdminListingsPage() {
  const db = useMemo(() => getFirestore(app), []);
  const auth = getAuth(app);

  const [rows, setRows] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);

  // search / filters
  const [searchRaw, setSearchRaw] = useState('');
  const [q, setQ] = useState(''); // debounced
  const [status, setStatusFilter] = useState<ListingStatus | 'all'>('all');
  const [verFilter, setVerFilter] = useState<'all' | 'yes' | 'no'>('all');

  // sort & paging
  const [sortKey, setSortKey] = useState<'createdAt' | 'price' | 'title'>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(1);

  // selection
  const [sel, setSel] = useState<Record<string, boolean>>({});

  // drawer & confirm
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selected, setSelected] = useState<Listing | null>(null);
  const [confirm, setConfirm] = useState<{
    open: boolean;
    title: string;
    message: React.ReactNode;
    onConfirm: () => void;
  }>({ open: false, title: '', message: '', onConfirm: () => {} });

  const { toasts, push, remove } = useToasts();

  // landlord contact cache
  const landlordCache = useRef<Map<string, LandlordContact>>(new Map());

  // Live query
  useEffect(() => {
    setLoading(true);
    const ref = collection(db, 'listings');
    const qry = fsQuery(ref, orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      qry,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Listing[];
        setRows(list);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, [db]);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => setQ(searchRaw), 250);
    return () => clearTimeout(t);
  }, [searchRaw]);

  // Client-side filter + sort
  const filtered = useMemo(() => {
    let arr = rows.slice();

    // filter
    arr = arr.filter((l) => {
      if (status !== 'all' && l.status !== status) return false;
      if (verFilter === 'yes' && !l.isVerified) return false;
      if (verFilter === 'no' && l.isVerified) return false;
      if (q) {
        const s = q.toLowerCase();
        const hay = [l.title, l.landlordId, l.campus, l.locationArea, l.state, l.roomType, l.id]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(s)) return false;
      }
      return true;
    });

    // sort
    arr.sort((a, b) => {
      if (sortKey === 'createdAt') {
        const am =
          typeof (a as any)?.createdAt?.toMillis === 'function'
            ? (a as any).createdAt.toMillis()
            : typeof (a as any)?.createdAt?.seconds === 'number'
            ? (a as any).createdAt.seconds * 1000
            : 0;
        const bm =
          typeof (b as any)?.createdAt?.toMillis === 'function'
            ? (b as any).createdAt.toMillis()
            : typeof (b as any)?.createdAt?.seconds === 'number'
            ? (b as any).createdAt.seconds * 1000
            : 0;
        return sortDir === 'asc' ? am - bm : bm - am;
      }
      if (sortKey === 'price') {
        const ap = typeof a.pricePerYear === 'number' ? a.pricePerYear : -1;
        const bp = typeof b.pricePerYear === 'number' ? b.pricePerYear : -1;
        return sortDir === 'asc' ? ap - bp : bp - ap;
      }
      // title
      const at = (a.title || '').toLowerCase();
      const bt = (b.title || '').toLowerCase();
      return sortDir === 'asc' ? at.localeCompare(bt) : bt.localeCompare(at);
    });

    return arr;
  }, [rows, q, status, verFilter, sortKey, sortDir]);

  // paging
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  useEffect(() => {
    if (page > totalPages) setPage(1);
  }, [totalPages, page]);
  const pageRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  // ----- Minimal audit logger -----
  async function writeAudit(params: {
    action: 'listing_verify' | 'listing_unverify' | 'listing_status_change' | 'bulk';
    listingId?: string;
    before?: any;
    after?: any;
    meta?: any;
  }) {
    const actorId = auth.currentUser?.uid || 'unknown';
    await addDoc(collection(db, 'audit'), {
      ...params,
      actorId,
      createdAt: serverTimestamp(),
    });
  }

  // actions
  const setListingVerified = useCallback(
  async (listing: Listing, value: boolean) => {
    try {
      await updateDoc(doc(db, 'listings', listing.id), { isVerified: value });
      await writeAudit({
        action: value ? 'listing_verify' : 'listing_unverify',
        listingId: listing.id,
        before: { isVerified: !!listing.isVerified },
        after: { isVerified: value },
      });
    } catch (e: any) {
      // rethrow so confirmAction's toast prints the real message
      throw new Error(e?.message || 'Permission denied or rule blocked.');
    }
  },
  [db]
);

const setListingStatus = useCallback(
  async (listing: Listing, next: ListingStatus) => {
    try {
      await updateDoc(doc(db, 'listings', listing.id), { status: next });
      await writeAudit({
        action: 'listing_status_change',
        listingId: listing.id,
        before: { status: listing.status },
        after: { status: next },
      });
    } catch (e: any) {
      throw new Error(e?.message || 'Permission denied or rule blocked.');
    }
  },
  [db]
);


  const confirmAction = useCallback(
    (opts: {
      title: string;
      message: React.ReactNode;
      onConfirm: () => Promise<void>;
      successMsg: string;
      errorMsg: string;
    }) => {
      setConfirm({
        open: true,
        title: opts.title,
        message: opts.message,
        onConfirm: async () => {
          try {
            await opts.onConfirm();
            push({ kind: 'success', msg: opts.successMsg });
          } catch (e) {
            console.error(e);
            push({ kind: 'error', msg: opts.errorMsg });
          }
        },
      });
    },
    [push]
  );

  // landlord contact loader (with cache) — SINGLE definition used everywhere
  const loadLandlordContact = useCallback(
    async (uid: string): Promise<LandlordContact | null> => {
      const cached = landlordCache.current.get(uid);
      if (cached) return cached;
      try {
        const snap = await getDoc(doc(db, 'users', uid));
        if (!snap.exists()) return null;
        const data = snap.data() as any;
        const contact: LandlordContact = {
          id: snap.id,
          displayName: data?.displayName,
          email: data?.email,
          phone: data?.phone,
        };
        landlordCache.current.set(uid, contact);
        return contact;
      } catch {
        return null;
      }
    },
    [db]
  );

  // selection helpers
  const toggleAllOnPage = useCallback(() => {
    const next = { ...sel };
    const allChecked = pageRows.length > 0 && pageRows.every((r) => sel[r.id]);
    if (allChecked) {
      pageRows.forEach((r) => delete next[r.id]);
    } else {
      pageRows.forEach((r) => (next[r.id] = true));
    }
    setSel(next);
  }, [pageRows, sel]);

  const selectedIds = useMemo(() => Object.keys(sel).filter((k) => sel[k]), [sel]);

  // bulk actions
  const bulkVerify = useCallback(
    async (value: boolean) => {
      const targets = rows.filter((r) => sel[r.id]);
      await Promise.all(targets.map((l) => updateDoc(doc(db, 'listings', l.id), { isVerified: value })));
      await writeAudit({
        action: 'bulk',
        meta: { type: value ? 'verify' : 'unverify', count: targets.length, ids: targets.map((t) => t.id) },
      });
      push({ kind: 'success', msg: `Updated ${targets.length} listing(s).` });
      setSel({});
    },
    [rows, sel, db, push]
  );

  const bulkStatus = useCallback(
    async (next: ListingStatus) => {
      const targets = rows.filter((r) => sel[r.id]);
      await Promise.all(targets.map((l) => updateDoc(doc(db, 'listings', l.id), { status: next })));
      await writeAudit({
        action: 'bulk',
        meta: { type: 'status', status: next, count: targets.length, ids: targets.map((t) => t.id) },
      });
      push({ kind: 'success', msg: `Set status=${next} on ${targets.length} listing(s).` });
      setSel({});
    },
    [rows, sel, db, push]
  );

  // export CSV (respects current filters)
  const exportCSV = useCallback(() => {
    const cols = [
      'id',
      'title',
      'landlordId',
      'campus',
      'locationArea',
      'state',
      'roomType',
      'pricePerYear',
      'status',
      'isVerified',
      'createdAt',
    ];
    const lines = [cols.join(',')];
    filtered.forEach((l) => {
      const created =
        (l as any)?.createdAt?.toDate ? (l as any).createdAt.toDate().toISOString() : '';
      const row = [
        l.id,
        JSON.stringify(l.title || ''),
        l.landlordId,
        l.campus || '',
        l.locationArea || '',
        l.state || '',
        l.roomType || '',
        typeof l.pricePerYear === 'number' ? String(l.pricePerYear) : '',
        l.status,
        l.isVerified ? 'yes' : 'no',
        created,
      ];
      lines.push(row.join(','));
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `listings_${new Date().toISOString().slice(0, 19)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [filtered]);

  return (
    <section className="relative rounded-2xl border border-[var(--color-hover-blue)] bg-[var(--color-white)] p-4 shadow-sm">
      <FiltersBar
        searchRaw={searchRaw}
        setSearchRaw={setSearchRaw}
        status={status}
        setStatus={(v) => setStatusFilter(v)}
        verFilter={verFilter}
        setVerFilter={setVerFilter}
        sortKey={sortKey}
        setSortKey={setSortKey}
        sortDir={sortDir}
        setSortDir={setSortDir}
        pageSize={pageSize}
        setPageSize={(n) => {
          setPageSize(n);
          setPage(1);
        }}
        onExportCSV={exportCSV}
      />

      <BulkBar
        selectedCount={selectedIds.length}
        onVerify={() => bulkVerify(true)}
        onUnverify={() => bulkVerify(false)}
        onBulkStatus={bulkStatus}
        onClear={() => setSel({})}
      />

      <Table
        loading={loading}
        pageRows={pageRows}
        sel={sel}
        setSel={setSel}
        onVerifyToggle={(l, value) =>
          confirmAction({
            title: value ? 'Verify listing?' : 'Unverify listing?',
            message: (
              <>
                <strong>{l.title || l.id}</strong> will be marked as <strong>{value ? 'verified' : 'unverified'}</strong>.
              </>
            ),
            onConfirm: () => setListingVerified(l, value),
            successMsg: value ? 'Listing verified.' : 'Listing unverified.',
            errorMsg: 'Failed to update verification.',
          })
        }
        onStatusChange={(l, next) =>
          confirmAction({
            title: 'Change status?',
            message: (
              <>
                Change <strong>{l.title || l.id}</strong> to <strong>{next}</strong>?
              </>
            ),
            onConfirm: () => setListingStatus(l, next),
            successMsg: 'Status updated.',
            errorMsg: 'Failed to update status.',
          })
        }
        onOpen={(l) => window.open(`/listing/${l.id}`, '_blank')}
        onPreview={(l) => {
          setSelected(l);
          setDrawerOpen(true);
        }}
        page={page}
        setPage={setPage}
        totalPages={totalPages}
        pageSize={pageSize}
        filteredTotal={filtered.length}
        toggleAllOnPage={toggleAllOnPage}
      />

      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        listing={selected}
        onVerifyToggle={async (value) => {
          if (!selected) return;
          await setListingVerified(selected, value);
          push({ kind: 'success', msg: value ? 'Listing verified.' : 'Listing unverified.' });
        }}
        onStatusChange={async (next) => {
          if (!selected) return;
          await setListingStatus(selected, next);
          push({ kind: 'success', msg: 'Status updated.' });
        }}
        confirmAction={confirmAction}
        loadLandlordContact={loadLandlordContact}
      />

      <ConfirmDialog
        open={confirm.open}
        title={confirm.title}
        message={confirm.message}
        onConfirm={confirm.onConfirm}
        onClose={() => setConfirm((c) => ({ ...c, open: false }))}
        confirmText="Yes, continue"
        cancelText="Cancel"
      />
      <ToastViewport toasts={toasts} remove={remove} />
    </section>
  );
}
