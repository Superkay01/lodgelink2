'use client';
import Student from "@/app/Student/page"
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams, useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  query,
  where,
  onSnapshot,
  orderBy,
  limit as fsLimit,
  getDocs,
  doc,
  setDoc,
  addDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '@/app/lib/firebase';
import { ArrowLeft, Loader2, MessageSquare, Search } from 'lucide-react';

/* ================== Types ================== */
type MediaItem = { url: string; publicId?: string; duration?: number };

type ListingDoc = {
  landlordId: string;
  landlordEmail?: string;
  title?: string;
  campus?: string;
  locationArea?: string;
  roomType?: string;
  pricePerYear?: number | string;
  photos?: MediaItem[];
  status?: string;
  description?: string;
  createdAt?: any;
};

type Inquiry = {
  id: string;
  listingId: string;
  listingTitle?: string;
  locationArea?: string;
  pricePerYear?: number | string;
  studentId: string;
  studentEmail?: string;
  landlordId: string;
  landlordEmail?: string;
  status: 'open' | 'accepted' | 'rejected' | 'resolved';
  createdAt?: any;
};

type LastMsg = { text?: string; createdAtMs: number; isMine: boolean };

/* ================== Small helpers ================== */
function toPriceString(v?: number | string): string {
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') return v;
  return '0';
}
function thumbFrom(photos?: MediaItem[]) {
  const url = Array.isArray(photos) && photos[0]?.url ? photos[0].url : '';
  if (!url) return '';
  if (/^https?:\/\/res\.cloudinary\.com\//.test(url) && url.includes('/upload/')) {
    return url.replace('/upload/', '/upload/c_fill,w_900,h_540,q_auto,f_auto/');
  }
  return url;
}

/* ================== Page ================== */
export default function StudentInquiriesPage() {
  const sp = useSearchParams();
  const router = useRouter();

  // From URL (landlordId/title/area/price may be absent)
  const listingId = sp.get('listingId') || '';
  const landlordIdQS = sp.get('landlordId') || '';
  const titleQS = sp.get('title') || '';
  const areaQS = sp.get('area') || '';
  const priceQS = sp.get('pricePerYear') || '';

  const [uid, setUid] = useState<string | null>(null);
  const [email, setEmail] = useState<string | undefined>(undefined);

  const [tab, setTab] = useState<'new' | 'mine'>(listingId ? 'new' : 'mine');

  // listing (used to derive landlordId when missing)
  const [listing, setListing] = useState<(ListingDoc & { id: string }) | null>(null);
  const [listingLoading, setListingLoading] = useState<boolean>(!!listingId);

  // list of my inquiries
  const [rows, setRows] = useState<Inquiry[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [qText, setQText] = useState('');

  // last message preview per inquiry
  const [last, setLast] = useState<Record<string, LastMsg | undefined>>({});

  /* ---------- Auth ---------- */
  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUid(u?.uid ?? null);
      setEmail(u?.email || undefined);
    });
  }, []);

  /* ---------- Load listing if listingId is present ---------- */
  useEffect(() => {
    if (!listingId) {
      setListing(null);
      setListingLoading(false);
      return;
    }
    setListingLoading(true);
    const ref = doc(db, 'listings', listingId);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        setListing(snap.exists() ? ({ id: snap.id, ...(snap.data() as ListingDoc) }) : null);
        setListingLoading(false);
      },
      () => setListingLoading(false)
    );
    return () => unsub();
  }, [listingId]);

  // Prefer URL values; fallback to listing fields
  const effectiveLandlordId = useMemo(
    () => landlordIdQS || listing?.landlordId || '',
    [landlordIdQS, listing]
  );
  const effectiveLandlordEmail = listing?.landlordEmail || '';
  const effectiveTitle = titleQS || listing?.title || 'Untitled';
  const effectiveArea = areaQS || listing?.locationArea || '';
  const effectivePriceStr = priceQS || toPriceString(listing?.pricePerYear);

  /* ---------- Load my inquiries list ---------- */
  useEffect(() => {
    if (!uid) return;
    setLoadingList(true);
    const qRef = query(collection(db, 'inquiries'), where('studentId', '==', uid), fsLimit(200));
    const unsub = onSnapshot(
      qRef,
      (snap) => {
        const list: Inquiry[] = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
        // newest first (client sort avoids composite index)
        list.sort((a, b) => {
          const am = a.createdAt?.toMillis?.() ?? (a.createdAt?.seconds || 0) * 1000;
          const bm = b.createdAt?.toMillis?.() ?? (b.createdAt?.seconds || 0) * 1000;
          return bm - am;
        });
        setRows(list);
        setLoadingList(false);
      },
      () => setLoadingList(false)
    );
    return () => unsub();
  }, [uid]);

  /* ---------- Last message preview per inquiry (orderBy createdAt desc, limit 1) ---------- */
  useEffect(() => {
    if (!rows.length) return;
    const unsubs = rows.map((inq) => {
      const mref = query(
        collection(db, 'inquiries', inq.id, 'messages'),
        orderBy('createdAt', 'desc'),
        fsLimit(1)
      );
      return onSnapshot(mref, (ss) => {
        const d = ss.docs[0]?.data() as any;
        if (!d) return setLast((p) => ({ ...p, [inq.id]: undefined }));
        const createdAtMs = d.createdAt?.toMillis?.() ?? (d.createdAt?.seconds || 0) * 1000;
        setLast((p) => ({
          ...p,
          [inq.id]: {
            text: d.messageType === 'text' ? d.text : d.messageType,
            createdAtMs,
            isMine: d.senderId === uid,
          },
        }));
      });
    });
    return () => unsubs.forEach((fn) => fn && fn());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.length, uid]);

  /* ---------- Create (or reuse) an inquiry ---------- */
  const [submitting, setSubmitting] = useState(false);

  async function startInquiry() {
    if (!uid) {
      alert('Please sign in.');
      return;
    }
    if (!listingId || !effectiveLandlordId) {
      alert('Missing listingId or landlordId. Please open “Make Enquiry” from a valid listing.');
      return;
    }
    try {
      setSubmitting(true);

      // Reuse existing inquiry for same student+listing
      const qRef = query(
        collection(db, 'inquiries'),
        where('studentId', '==', uid),
        where('listingId', '==', listingId),
        fsLimit(1)
      );
      const existing = await getDocs(qRef);
      if (!existing.empty) {
        router.push(`/messages?inquiryId=${encodeURIComponent(existing.docs[0].id)}`);
        return;
      }

      // Create a new inquiry (note pricePerYear can be string per rules)
      const ref = doc(collection(db, 'inquiries'));
      await setDoc(ref, {
        studentId: uid,
        studentEmail: email || '',
        landlordId: effectiveLandlordId,
        landlordEmail: effectiveLandlordEmail || '',
        listingId,
        listingTitle: effectiveTitle,
        locationArea: effectiveArea,
        pricePerYear: effectivePriceStr || '0', // keep as string to fit your schema
        status: 'open',
        createdAt: serverTimestamp(),
      });

      router.push(`/messages?inquiryId=${encodeURIComponent(ref.id)}`);
    } catch (e: any) {
      console.error(e);
      alert(e?.message || 'Failed to start inquiry.');
    } finally {
      setSubmitting(false);
    }
  }

  /* ---------- Filters for list ---------- */
  const filtered = useMemo(() => {
    const q = qText.trim().toLowerCase();
    return rows.filter((r) =>
      !q ||
      r.listingTitle?.toLowerCase().includes(q) ||
      r.locationArea?.toLowerCase().includes(q) ||
      (typeof r.pricePerYear === 'string' ? r.pricePerYear : String(r.pricePerYear || '')).includes(q) ||
      r.landlordEmail?.toLowerCase().includes(q)
    );
  }, [rows, qText]);

  /* ================== UI ================== */
  return (
    <Student>
    <div className="px-4 py-6 bg-[var(--color-light-blue)] min-h-[100dvh]">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="mb-4 flex items-center justify-between">
          <button
            onClick={() => router.back()}
            className="inline-flex items-center gap-2 text-[var(--color-steel-blue)] hover:text-[var(--color-medium-blue)]"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </button>

          <div className="bg-white rounded-xl shadow p-1">
            <button
              onClick={() => setTab('new')}
              className={`px-3 py-1.5 rounded-lg text-sm ${
                tab === 'new'
                  ? 'bg-[var(--color-steel-blue)] text-white'
                  : 'text-[var(--color-steel-blue)] hover:bg-[var(--color-hover-blue)]/20'
              }`}
            >
              New Enquiry
            </button>
            <button
              onClick={() => setTab('mine')}
              className={`ml-1 px-3 py-1.5 rounded-lg text-sm ${
                tab === 'mine'
                  ? 'bg-[var(--color-steel-blue)] text-white'
                  : 'text-[var(--color-steel-blue)] hover:bg-[var(--color-hover-blue)]/20'
              }`}
            >
              Your Inquiries
            </button>
          </div>
        </div>

        {/* ================== Tab: New Enquiry ================== */}
        {tab === 'new' && (
          <div className="bg-white rounded-xl shadow overflow-hidden">
            <div className="p-4 border-b">
              <h2 className="text-lg font-semibold text-[var(--color-dark-gray)]">Make an Enquiry</h2>
              <p className="text-sm text-[var(--color-medium-gray)]">
                Ask the landlord about availability, viewing, rent terms, or facilities.
              </p>
            </div>

            {/* Listing summary or hint */}
            {listingId ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-0">
                <div className="relative h-48 sm:h-full min-h-48 sm:col-span-1 bg-black/5">
                  {listingLoading ? (
                    <div className="absolute inset-0 grid place-items-center text-[var(--color-medium-gray)]">
                      <Loader2 className="w-5 h-5 animate-spin" />
                    </div>
                  ) : (
                    !!thumbFrom(listing?.photos) && (
                      <Image
                        src={thumbFrom(listing?.photos)}
                        alt={effectiveTitle || 'Listing'}
                        fill
                        className="object-cover"
                      />
                    )
                  )}
                </div>
                <div className="sm:col-span-2 p-5">
                  <div className="text-sm text-[var(--color-medium-gray)] mb-2">
                    Listing:
                  </div>
                  <h3 className="text-xl font-semibold text-[var(--color-dark-gray)]">
                    {effectiveTitle}
                  </h3>
                  <div className="text-sm text-[var(--color-medium-gray)] mt-1">
                    {effectiveArea || '-'}
                  </div>
                  <div className="mt-2 font-bold text-[var(--color-bright-green)]">
                    ₦{Number(effectivePriceStr || '0').toLocaleString()}
                  </div>

                  <div className="mt-4">
                    <button
                      onClick={startInquiry}
                      disabled={submitting || !effectiveLandlordId}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-white ${
                        submitting || !effectiveLandlordId
                          ? 'bg-[var(--color-medium-gray)] cursor-not-allowed'
                          : 'bg-[var(--color-steel-blue)] hover:bg-[var(--color-medium-blue)]'
                      }`}
                      title={
                        !effectiveLandlordId
                          ? 'This listing is missing a landlord. Please open from a valid listing.'
                          : 'Start a chat with the landlord'
                      }
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" /> Starting…
                        </>
                      ) : (
                        <>
                          <MessageSquare className="w-4 h-4" /> Start chat with landlord
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-5 text-sm text-[var(--color-medium-gray)]">
                You didn’t come from a listing. Go to{' '}
                <Link href="/listings" className="text-[var(--color-steel-blue)] underline">
                  Listings
                </Link>{' '}
                and click <b>Make Enquiry</b>, or switch to <b>Your Inquiries</b> to resume a chat.
              </div>
            )}
          </div>
        )}

        {/* ================== Tab: Your Inquiries ================== */}
        {tab === 'mine' && (
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-2 top-1/2 -translate-y-1/2 text-[var(--color-medium-gray)]" />
                <input
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  placeholder="Search title, area, landlord email…"
                  className="pl-8 pr-3 py-2 border rounded-lg text-sm bg-white"
                />
              </div>
              <div className="text-xs text-[var(--color-medium-gray)]">
                {rows.length} thread{rows.length === 1 ? '' : 's'}
              </div>
            </div>

            {loadingList ? (
              <div className="grid gap-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-20 bg-white rounded-xl shadow animate-pulse" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-sm text-[var(--color-medium-gray)]">No inquiries yet.</div>
            ) : (
              <div className="grid gap-3">
                {filtered.map((r) => {
                  const lm = last[r.id];
                  return (
                    <Link
                      key={r.id}
                      href={`/messages?inquiryId=${encodeURIComponent(r.id)}`}
                      className="block bg-white rounded-xl shadow p-4 hover:bg-[var(--color-hover-blue)]/10"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <div className="font-semibold text-[var(--color-dark-gray)] truncate">
                              {r.listingTitle || 'Untitled'}
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-xs ${
                                r.status === 'open'
                                  ? 'bg-amber-100 text-amber-800'
                                  : r.status === 'accepted'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : r.status === 'rejected'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-gray-100 text-gray-700'
                              }`}
                            >
                              {r.status}
                            </span>
                          </div>
                          <div className="text-xs text-[var(--color-medium-gray)] truncate">
                            {r.locationArea} · ₦{Number(toPriceString(r.pricePerYear)).toLocaleString()}
                          </div>
                          {lm && (
                            <div className="text-xs text-[var(--color-medium-gray)] truncate mt-0.5">
                              {lm.isMine ? 'You: ' : ''}{lm.text || '(attachment)'}
                            </div>
                          )}
                        </div>
                        <div className="text-[10px] text-[var(--color-medium-gray)] whitespace-nowrap">
                          {lm?.createdAtMs ? new Date(lm.createdAtMs).toLocaleString() : ''}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
    </Student>
  );
}
