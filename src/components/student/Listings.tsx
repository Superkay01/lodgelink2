'use client';

import Image from 'next/image';
import Link from 'next/link';
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, X, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  doc, getDoc, updateDoc, arrayUnion, arrayRemove,
  collection, query, where, limit as fbLimit, onSnapshot, setDoc
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '@/app/lib/firebase';

type MediaItem = { url: string; publicId?: string; duration?: number };
type ListingDoc = {
  landlordId: string; landlordEmail?: string; locationArea?: string; state?: string; campus?: string;
  photos?: MediaItem[]; video?: MediaItem | null; pricePerYear?: number; roomType?: string;
  status?: string; title?: string; createdAt?: any; description?: string; amenities?: string[];
};
type CardItem = {
  id: string; title: string; location: string; price: number; description: string;
  amenities: string[]; image: string; photos: MediaItem[]; video?: MediaItem | null;
  landlordId: string; landlordEmail?: string; createdAtMs: number; roomType?: string;
};

function firstThumbFromPhotos(photos?: MediaItem[]) {
  const url = Array.isArray(photos) && photos[0]?.url ? photos[0].url : undefined;
  if (!url) return '/placeholder.png';
  if (/^https?:\/\/res\.cloudinary\.com\//.test(url) && url.includes('/upload/')) {
    return url.replace('/upload/', '/upload/c_fill,w_900,h_540,q_auto,f_auto/');
  }
  return url;
}
function toMillis(ts: any): number {
  if (!ts) return 0;
  if (typeof ts?.toMillis === 'function') return ts.toMillis();
  if (typeof ts === 'object' && typeof ts.seconds === 'number') return ts.seconds * 1000;
  return 0;
}
function mapDoc(id: string, d: ListingDoc): CardItem {
  const photos = Array.isArray(d.photos) ? d.photos.filter(Boolean) : [];
  return {
    id,
    title: d.title || 'Untitled',
    location: [d.locationArea, d.state].filter(Boolean).join(', '),
    price: typeof d.pricePerYear === 'number' ? d.pricePerYear : 0,
    description: d.description || 'No description provided.',
    amenities: Array.isArray(d.amenities) ? d.amenities : [],
    image: firstThumbFromPhotos(photos),
    photos,
    video: d.video || undefined,
    landlordId: d.landlordId,
    landlordEmail: d.landlordEmail,
    createdAtMs: toMillis(d.createdAt),
    roomType: d.roomType,
  };
}
function fmtDate(ms?: number) {
  if (!ms) return '—';
  try { return new Date(ms).toLocaleString(); } catch { return '—'; }
}

/* ------------ Gallery ------------ */
function Gallery({ photos, video }: { photos: MediaItem[]; video?: MediaItem | null }) {
  const items = [
    ...(photos || []).map((p) => ({ type: 'image' as const, url: p.url })),
    ...(video?.url ? [{ type: 'video' as const, url: video.url }] : []),
  ];
  const [idx, setIdx] = useState(0);
  if (!items.length) return <div className="mt-4 h-56 bg-[var(--color-light-blue)] rounded-xl" />;

  const current = items[idx];
  const prev = () => setIdx((i) => (i - 1 + items.length) % items.length);
  const next = () => setIdx((i) => (i + 1) % items.length);
  const large = current.type === 'image' && current.url.includes('/upload/')
    ? current.url.replace('/upload/', '/upload/c_fill,w_1280,h_720,q_auto,f_auto/')
    : current.url;

  return (
    <div className="mt-4">
      <div className="relative w-full h-[46vh] sm:h-[58vh] lg:h-[64vh] bg-black/5 rounded-xl overflow-hidden">
        {current.type === 'image'
          ? <Image src={large} alt="" fill className="object-cover" />
          : <video src={current.url} controls className="w-full h-full object-contain bg-black" />}
        {items.length > 1 && (
          <>
            <button onClick={prev} className="absolute left-3 top-1/2 -translate-y-1/2 bg-white rounded-full p-2 shadow" title="Previous">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button onClick={next} className="absolute right-3 top-1/2 -translate-y-1/2 bg-white rounded-full p-2 shadow" title="Next">
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* ------------ Page ------------ */
export default function Listings() {
  const [userId, setUserId] = useState<string | null>(null);
  const [all, setAll] = useState<CardItem[]>([]);
  const [filtered, setFiltered] = useState<CardItem[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [selected, setSelected] = useState<CardItem | null>(null);
  const [qText, setQText] = useState(''); const [maxPrice, setMaxPrice] = useState<number | ''>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u) {
        setUserId(u.uid);
        const snap = await getDoc(doc(db, 'users', u.uid));
        const list = (snap.exists() ? (snap.data() as any).savedProperties : undefined) || [];
        setSaved(Array.isArray(list) ? list : []);
      } else {
        setUserId(null); setSaved([]);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    setLoading(true);
    const qRef = query(collection(db, 'listings'), where('status', '==', 'active'), fbLimit(120));
    const unsub = onSnapshot(qRef, (snap) => {
      const rows: CardItem[] = snap.docs.map((d) => mapDoc(d.id, d.data() as ListingDoc));
      rows.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      setAll(rows); setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const q = qText.trim().toLowerCase();
    const out = all.filter((p) => {
      const matchesText = !q || p.title.toLowerCase().includes(q)
        || p.location.toLowerCase().includes(q) || (p.roomType || '').toLowerCase().includes(q);
      const matchesPrice = !maxPrice || p.price <= maxPrice;
      return matchesText && matchesPrice;
    });
    setFiltered(out);
  }, [all, qText, maxPrice]);

  const toggleSave = async (id: string) => {
    if (!userId) return alert('Please log in to save listings.');
    const userRef = doc(db, 'users', userId);
    if (saved.includes(id)) {
      await updateDoc(userRef, { savedProperties: arrayRemove(id) });
      setSaved((prev) => prev.filter((pid) => pid !== id));
    } else {
      try { await updateDoc(userRef, { savedProperties: arrayUnion(id) }); }
      catch { await setDoc(userRef, { savedProperties: [id] }, { merge: true }); }
      setSaved((prev) => [...prev, id]);
    }
  };

  return (
    <div className="p-6 bg-[var(--color-light-blue)] min-h-screen">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-[var(--color-royal-blue)]">Listings</h2>
        <p className="mt-2 text-sm text-[var(--color-dark-gray)] max-w-2xl">
          Find accommodation near your campus. Save favorites and contact landlords directly.
        </p>
      </div>

      <div className="bg-white p-4 rounded-xl shadow mb-8 flex flex-wrap gap-4">
        <input
          type="text"
          placeholder="Search by area, state, room type…"
          className="border rounded p-2 flex-1"
          value={qText}
          onChange={(e) => setQText(e.target.value)}
        />
        <input
          type="number"
          placeholder="Max Price"
          className="border rounded p-2 w-40"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value ? Number(e.target.value) : '')}
        />
      </div>

      <div className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        {loading
          ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-48 bg-white rounded-xl shadow animate-pulse" />)
          : filtered.length === 0
          ? <div className="text-sm text-[var(--color-medium-gray)]">No listings found.</div>
          : filtered.map((p) => (
              <div key={p.id} className="bg-white rounded-xl shadow hover:shadow-lg transition overflow-hidden">
                <div className="relative w-full h-48">
                  <Image src={p.image} alt={p.title} fill className="object-cover" />
                </div>
                <div className="p-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="text-lg font-semibold text-[var(--color-dark-gray)]">{p.title}</h3>
                      <p className="text-xs text-[var(--color-medium-gray)]">{p.location}</p>
                      {p.roomType && <p className="text-xs text-[var(--color-medium-gray)] mt-0.5">Room type: {p.roomType}</p>}
                    </div>
                    <button onClick={() => toggleSave(p.id)} title="Save">
                      <Heart className={`w-6 h-6 ${saved.includes(p.id)
                        ? 'fill-[var(--color-bright-green)] text-[var(--color-bright-green)]'
                        : 'text-[var(--color-medium-gray)]'}`} />
                    </button>
                  </div>

                  <p className="text-sm text-[var(--color-medium-gray)] truncate mt-1">{p.description}</p>
                  <p className="mt-2 font-bold text-[var(--color-bright-green)]">₦{p.price.toLocaleString()}</p>

                  {/* Go to WhatsApp-style chat page */}
                  <Link
                      href={`/inquiries?listingId=${encodeURIComponent(p.id)}`}
                      className="mt-3 block w-full text-center bg-[var(--color-steel-blue)] text-white py-2 rounded-lg hover:bg-[var(--color-medium-blue)] transition"
                    >
                      Make Enquiry
                  </Link>


                  {/* Optional: still allow viewing details/gallery in a modal */}
                  <button
                    onClick={() => setSelected(p)}
                    className="mt-2 w-full border border-[var(--color-steel-blue)] text-[var(--color-steel-blue)] py-2 rounded-lg hover:bg-[var(--color-light-blue)] transition"
                  >
                    View Details
                  </button>
                </div>
              </div>
            ))}
      </div>

      <AnimatePresence>
        {selected && (
          <motion.div className="fixed inset-0 z-50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-modal role="dialog">
            <div className="absolute inset-0 bg-black/60" onClick={() => setSelected(null)} />
            <motion.div className="relative z-10 w-[100vw] h-[100dvh] bg-white overflow-y-auto" initial={{ scale: 0.98 }} animate={{ scale: 1 }} exit={{ scale: 0.98 }}>
              <div className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b p-4 sm:p-5 flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-[var(--color-royal-blue)] truncate">{selected.title}</h3>
                  <p className="text-xs sm:text-sm text-[var(--color-medium-gray)] truncate">
                    {selected.location}{selected.roomType ? ` · ${selected.roomType}` : ''}{` · ₦${selected.price.toLocaleString()}`}
                  </p>
                  <p className="text-[11px] sm:text-xs text-[var(--color-medium-gray)] mt-0.5">
                    Listed on: {fmtDate(selected.createdAtMs)}
                  </p>
                </div>
                <button onClick={() => setSelected(null)} className="shrink-0 rounded-lg p-2 hover:bg-black/5 text-[var(--color-royal-blue)]" title="Close">
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="p-4 sm:p-6 max-w-5xl mx-auto">
                <Gallery photos={selected.photos || []} video={selected.video} />
                {!!selected.description && (
                  <p className="mt-4 text-sm sm:text-base text-[var(--color-dark-gray)] leading-relaxed">{selected.description}</p>
                )}
                {!!selected.amenities?.length && (
                  <div className="mt-5">
                    <h4 className="font-semibold text-[var(--color-dark-gray)] text-sm mb-2">Amenities</h4>
                    <ul className="flex flex-wrap gap-2 text-xs sm:text-sm">
                      {selected.amenities.map((a, i) => (
                        <li key={i} className="px-2 py-1 rounded-full bg-[var(--color-light-blue)] text-[var(--color-dark-gray)] ring-1 ring-black/5">
                          {a}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
