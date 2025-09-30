// src/app/dashboard/PropertyListings.tsx
'use client';

import Image from 'next/image';
import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, X, ChevronLeft, ChevronRight, Play } from 'lucide-react';
import {
  doc, getDoc, updateDoc, arrayUnion, arrayRemove,
  collection, query, where, orderBy, limit as fbLimit, onSnapshot
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '@/app/lib/firebase';

/* ---------- Firestore shapes ---------- */
type MediaItem = { url: string; publicId?: string; duration?: number };

type ListingFS = {
  title?: string;
  campus?: string;
  locationArea?: string;
  pricePerYear?: number;
  description?: string;
  amenities?: string[];
  photos?: string[] | Array<{ url: string; publicId?: string }>;
  video?: { url: string; publicId?: string; duration?: number } | null;
  status?: 'active' | 'inactive' | 'draft' | string;
  landlordId: string;
  createdAt?: any;
};

type PropertyFS = {
  title?: string;
  city?: string;
  country?: string;
  rent?: number;
  description?: string;
  amenities?: string[];
  images?: string[];
  video?: { url: string; publicId?: string; duration?: number } | null;
  status?: 'active' | 'inactive' | 'draft' | string;
  ownerId?: string;
  createdAt?: any;
};

/* ---------- UI shape ---------- */
type Property = {
  id: string;
  title: string;
  location: string;
  price: number;
  description: string;
  amenities: string[];
  image: string;              // primary thumb
  photos: MediaItem[];        // gallery images
  video?: MediaItem | null;   // optional video
  landlordId: string;
  createdAtMs: number;
  landlord?: { name?: string; email?: string; phone?: string };
  status?: string;
};

/* ---------- helpers ---------- */
function cloudinaryTransform(url?: string, transform = 'c_fill,w_900,h_540,q_auto,f_auto') {
  if (!url) return '';
  if (/^https?:\/\/res\.cloudinary\.com\/.*\/upload\//.test(url)) {
    return url.replace('/upload/', `/upload/${transform}/`);
  }
  return url;
}

function firstCloudinaryThumbFromAny(
  photos?: ListingFS['photos'] | PropertyFS['images']
) {
  let url: string | undefined;

  if (Array.isArray(photos) && (photos as any[]).length > 0) {
    const first = (photos as any[])[0];
    if (typeof first === 'string') url = first;
    else if (first && typeof first === 'object' && 'url' in first) url = (first as any).url as string;
  }

  return url ? cloudinaryTransform(url, 'c_fill,w_900,h_540,q_auto,f_auto') : '/placeholder.png';
}

function normalizePhotos(
  photos?: ListingFS['photos'] | PropertyFS['images']
): MediaItem[] {
  if (!Array.isArray(photos)) return [];
  return (photos as any[]).map((p) => {
    const url = typeof p === 'string' ? p : p?.url;
    return url ? { url } : null;
  }).filter(Boolean) as MediaItem[];
}

function toMillis(ts: any): number {
  if (!ts) return 0;
  if (typeof ts?.toMillis === 'function') return ts.toMillis();
  if (typeof ts === 'object' && typeof ts.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

function mapListingDoc(id: string, d: ListingFS): Property {
  const createdAtMs = toMillis(d.createdAt);
  const photos = normalizePhotos(d.photos);
  return {
    id,
    title: d.title || 'Untitled',
    location: [d.locationArea, d.campus].filter(Boolean).join(', '),
    price: typeof d.pricePerYear === 'number' ? d.pricePerYear : 0,
    description: d.description || 'No description provided.',
    amenities: Array.isArray(d.amenities) ? d.amenities : [],
    image: firstCloudinaryThumbFromAny(d.photos),
    photos,
    video: d.video || undefined,
    landlordId: d.landlordId,
    createdAtMs,
    status: d.status,
  };
}

function mapPropertyDoc(id: string, d: PropertyFS): Property {
  const createdAtMs = toMillis(d.createdAt);
  const photos = normalizePhotos(d.images);
  return {
    id,
    title: d.title || 'Untitled',
    location: [d.city, d.country].filter(Boolean).join(', '),
    price: typeof d.rent === 'number' ? d.rent : 0,
    description: d.description || 'No description provided.',
    amenities: Array.isArray(d.amenities) ? d.amenities : [],
    image: firstCloudinaryThumbFromAny(d.images),
    photos,
    video: d.video || undefined,
    landlordId: d.ownerId || '',
    createdAtMs,
    status: d.status,
  };
}


/* ---------- Gallery (images + optional video) ---------- */
function Gallery({ photos, video }: { photos: MediaItem[]; video?: MediaItem | null }) {
  const items: Array<{ type: 'image' | 'video'; url: string }> = [
    ...(photos || []).map((p) => ({ type: 'image' as const, url: p.url })),
    ...(video?.url ? [{ type: 'video' as const, url: video.url }] : []),
  ];

  const [idx, setIdx] = useState(0);

  if (!items.length) {
    return <div className="mt-4 h-56 bg-[var(--color-light-blue)] rounded-xl" />;
  }

  const current = items[idx];
  const prev = () => setIdx((i) => (i - 1 + items.length) % items.length);
  const next = () => setIdx((i) => (i + 1) % items.length);

  const large =
    current.type === 'image' && current.url.includes('/upload/')
      ? cloudinaryTransform(current.url, 'c_fill,w_1280,h_720,q_auto,f_auto')
      : current.url;

  return (
    <div className="mt-4">
      {/* Hero */}
      <div className="relative w-full h-[46vh] sm:h-[58vh] lg:h-[64vh] bg-black/5 rounded-xl overflow-hidden">
        {current.type === 'image' ? (
          <Image
            src={large}
            alt=""
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 900px"
            priority
          />
        ) : (
          <video src={current.url} controls className="w-full h-full object-contain bg-black" />
        )}

        {items.length > 1 && (
          <>
            <button
              onClick={prev}
              className="absolute left-3 top-1/2 -translate-y-1/2 bg-white text-[var(--color-dark-gray)] rounded-full p-2 shadow hover:bg-[var(--color-hover-blue)] hover:text-white"
              title="Previous"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={next}
              className="absolute right-3 top-1/2 -translate-y-1/2 bg-white text-[var(--color-dark-gray)] rounded-full p-2 shadow hover:bg-[var(--color-hover-blue)] hover:text-white"
              title="Next"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {/* Thumbnails */}
      {items.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {items.map((it, i) => {
            const thumb =
              it.type === 'image' && it.url.includes('/upload/')
                ? cloudinaryTransform(it.url, 'c_fill,w_140,h_90,q_auto,f_auto')
                : it.url;
            return (
              <button
                key={i}
                onClick={() => setIdx(i)}
                className={`relative w-[140px] h-[90px] rounded-lg overflow-hidden ring-2 transition ${
                  i === idx ? 'ring-[var(--color-royal-blue)]' : 'ring-transparent'
                }`}
                title={`View ${it.type}`}
              >
                {it.type === 'image' ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumb} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-black text-white grid place-items-center">
                    <Play className="w-6 h-6" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ======================================= */

export default function PropertyListings() {
  const [userId, setUserId] = useState<string | null>(null);

  const [all, setAll] = useState<Property[]>([]);
  const [filtered, setFiltered] = useState<Property[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [selected, setSelected] = useState<Property | null>(null);
  const [showSaved, setShowSaved] = useState(false);

  const [qText, setQText] = useState('');
  const [maxPrice, setMaxPrice] = useState<number | ''>('');
  const [loading, setLoading] = useState(true);

  /* ---- auth + saved list ---- */
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u) {
        setUserId(u.uid);
        const userRef = doc(db, 'users', u.uid);
        const snap = await getDoc(userRef);
        const list = (snap.exists() ? (snap.data() as any).savedProperties : undefined) || [];
        setSaved(Array.isArray(list) ? list : []);
      } else {
        setUserId(null);
        setSaved([]);
      }
    });
    return () => unsub();
  }, []);

  /* ---- Real-time listings from BOTH collections ---- */
  useEffect(() => {
    setLoading(true);

    // LISTENER A: 'listings' (status == active)
    const qListings = query(
      collection(db, 'listings'),
      where('status', '==', 'active'),
      orderBy('createdAt', 'desc'),
      fbLimit(100)
    );

    // LISTENER B: 'properties' (treat missing status as active)
    const qProperties = query(
      collection(db, 'properties'),
      orderBy('createdAt', 'desc'),
      fbLimit(100)
    );

    let listingsRows: Property[] = [];
    let propertiesRows: Property[] = [];

    const mergeAndSet = () => {
      const activeProps = propertiesRows.filter(
        (p) => p.status === 'active' || p.status === undefined
      );

      // Merge by id; keep newest
      const merged = [...listingsRows, ...activeProps]
        .reduce<Map<string, Property>>((acc, item) => {
          const prev = acc.get(item.id);
          if (!prev || item.createdAtMs > prev.createdAtMs) acc.set(item.id, item);
          return acc;
        }, new Map())
        .values();

      const out = Array.from(merged).sort((a, b) => b.createdAtMs - a.createdAtMs);
      setAll(out);
      setLoading(false);
    };

    const unsubA = onSnapshot(
      qListings,
      (snap) => {
        listingsRows = snap.docs.map((d) => mapListingDoc(d.id, d.data() as ListingFS));
        mergeAndSet();
      },
      (err) => {
        console.warn('listings onSnapshot error:', err);
        listingsRows = [];
        mergeAndSet();
      }
    );

    const unsubB = onSnapshot(
      qProperties,
      (snap) => {
        propertiesRows = snap.docs.map((d) => mapPropertyDoc(d.id, d.data() as PropertyFS));
        mergeAndSet();
      },
      (err) => {
        console.warn('properties onSnapshot error:', err);
        propertiesRows = [];
        mergeAndSet();
      }
    );

    return () => {
      unsubA();
      unsubB();
    };
  }, []);

  /* ---- client search/filter ---- */
  useEffect(() => {
    const q = qText.trim().toLowerCase();
    const out = all.filter((p) => {
      const matchesText =
        !q || p.title.toLowerCase().includes(q) || p.location.toLowerCase().includes(q);
      const matchesPrice = !maxPrice || p.price <= maxPrice;
      return matchesText && matchesPrice;
    });
    setFiltered(out);
  }, [all, qText, maxPrice]);

  /* ---- Save / Unsave ---- */
  const toggleSave = async (id: string) => {
    if (!userId) return alert('Please log in to save properties.');
    const userRef = doc(db, 'users', userId);
    try {
      if (saved.includes(id)) {
        await updateDoc(userRef, { savedProperties: arrayRemove(id) });
        setSaved((prev) => prev.filter((pid) => pid !== id));
      } else {
        try {
          await updateDoc(userRef, { savedProperties: arrayUnion(id) });
        } catch {
          const { setDoc } = await import('firebase/firestore');
          await setDoc(userRef, { savedProperties: [id] }, { merge: true });
        }
        setSaved((prev) => [...prev, id]);
      }
    } catch (e) {
      console.error('save/unsave error', e);
    }
  };

  /* ---- Saved subset ---- */
  const savedProperties = useMemo(
    () => filtered.filter((p) => saved.includes(p.id)),
    [filtered, saved]
  );

  /* ---- Lazy landlord contact on modal open ---- */
  useEffect(() => {
    (async () => {
      if (!selected || selected.landlord) return;
      try {
        const snap = await getDoc(doc(db, 'users', selected.landlordId));
        if (snap.exists()) {
          const u = snap.data() as any;
          setSelected((prev) =>
            prev
              ? {
                  ...prev,
                  landlord: {
                    name: u.name || 'Landlord',
                    email: u.email || '',
                    phone: u.phone || '',
                  },
                }
              : prev
          );
        }
      } catch {}
    })();
  }, [selected]);

  /* ---- Body scroll lock + Escape-to-close while modal open ---- */
  useEffect(() => {
    if (!selected) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKey);

    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [selected]);

  return (
    <div className="p-6 bg-[var(--color-light-blue)] min-h-screen">
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-[var(--color-royal-blue)]">Property Listings</h2>
        <button
          onClick={() => setShowSaved(true)}
          className="bg-[var(--color-steel-blue)] text-white px-4 py-2 rounded-xl shadow hover:bg-[var(--color-medium-blue)] transition"
        >
          Saved ({saved.length})
        </button>
      </div>

      {/* Search + Filter */}
      <div className="bg-white p-4 rounded-xl shadow mb-8 flex flex-wrap gap-4">
        <input
          type="text"
          placeholder="Search by campus, city or area…"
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

      {/* Grid */}
      <div className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-48 bg-white rounded-xl shadow animate-pulse" />
          ))
        ) : filtered.length === 0 ? (
          <div className="text-sm text-[var(--color-medium-gray)]">No listings found.</div>
        ) : (
          filtered.map((p) => (
            <div key={p.id} className="bg-white rounded-xl shadow hover:shadow-lg transition overflow-hidden">
              <div className="relative w-full h-48">
                <Image
                  src={p.image}
                  alt={p.title}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 33vw"
                />
              </div>

              <div className="p-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="text-lg font-semibold text-[var(--color-dark-gray)]">{p.title}</h3>
                    <p className="text-xs text-[var(--color-medium-gray)]">{p.location}</p>
                  </div>
                  <button onClick={() => toggleSave(p.id)} title="Save">
                    <Heart
                      className={`w-6 h-6 ${
                        saved.includes(p.id)
                          ? 'fill-[var(--color-bright-green)] text-[var(--color-bright-green)]'
                          : 'text-[var(--color-medium-gray)]'
                      }`}
                    />
                  </button>
                </div>

                <p className="text-sm text-[var(--color-medium-gray)] truncate mt-1">{p.description}</p>
                <p className="mt-2 font-bold text-[var(--color-bright-green)]">₦{p.price.toLocaleString()}</p>

                <button
                  onClick={() => setSelected(p)}
                  className="mt-3 w-full bg-[var(--color-steel-blue)] text-white py-2 rounded-lg hover:bg-[var(--color-medium-blue)] transition"
                >
                  View Details
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Saved Sidebar */}
      <AnimatePresence>
        {showSaved && (
          <motion.div className="fixed inset-0 bg-black bg-opacity-50 z-40 flex justify-end"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="bg-white w-[380px] sm:w-[420px] h-full p-6 overflow-y-auto relative"
              initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}>
              <button onClick={() => setShowSaved(false)} className="absolute top-4 right-4 text-[var(--color-royal-blue)]">
                <X className="w-6 h-6" />
              </button>
              <h3 className="text-xl font-bold text-[var(--color-royal-blue)] mb-4">Saved Listings</h3>

              {savedProperties.length > 0 ? (
                <div className="space-y-4">
                  {savedProperties.map((p) => (
                    <div key={p.id} className="bg-[var(--color-light-blue)] p-3 rounded-lg shadow cursor-pointer flex items-center gap-3"
                      onClick={() => setSelected(p)}>
                      <div className="relative w-16 h-16 flex-shrink-0">
                        <Image src={p.image} alt={p.title} fill className="object-cover rounded" sizes="64px" />
                      </div>
                      <div>
                        <h4 className="font-semibold text-[var(--color-dark-gray)]">{p.title}</h4>
                        <p className="text-sm text-[var(--color-medium-gray)] truncate">
                          {p.location} – ₦{p.price.toLocaleString()}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[var(--color-medium-gray)]">No saved properties yet.</p>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Details Modal (FULL-SCREEN + SCROLLABLE) */}
      <AnimatePresence>
        {selected && (
          <motion.div
            className="fixed inset-0 z-50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            aria-modal
            role="dialog"
          >
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/60" onClick={() => setSelected(null)} />

            {/* Fullscreen container */}
            <motion.div
              className="relative z-10 w-[100vw] h-[100dvh] bg-white overflow-y-auto"
              initial={{ scale: 0.98 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.98 }}
            >
              {/* Sticky header */}
              <div className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b p-4 sm:p-5 flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-[var(--color-royal-blue)] truncate">
                    {selected.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--color-medium-gray)] truncate">
                    {selected.location} · ₦{selected.price.toLocaleString()}
                  </p>
                </div>

                <button
                  onClick={() => setSelected(null)}
                  className="shrink-0 rounded-lg p-2 hover:bg-black/5 text-[var(--color-royal-blue)]"
                  title="Close"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              {/* Scrollable content */}
              <div className="p-4 sm:p-6 max-w-5xl mx-auto">
                {/* Gallery */}
                <div className="mt-2">
                  <Gallery photos={selected.photos || []} video={selected.video} />
                </div>

                {!!selected.description && (
                  <p className="mt-4 text-sm sm:text-base text-[var(--color-dark-gray)] leading-relaxed">
                    {selected.description}
                  </p>
                )}

                {!!selected.amenities?.length && (
                  <div className="mt-5">
                    <h4 className="font-semibold text-[var(--color-dark-gray)] text-sm mb-2">
                      Amenities
                    </h4>
                    <ul className="flex flex-wrap gap-2 text-xs sm:text-sm">
                      {selected.amenities.map((a, i) => (
                        <li
                          key={i}
                          className="px-2 py-1 rounded-full bg-[var(--color-light-blue)] text-[var(--color-dark-gray)] ring-1 ring-black/5"
                        >
                          {a}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {!!selected.landlord && (
                  <div className="mt-6 rounded-xl bg-[var(--color-light-blue)] p-4 ring-1 ring-black/5">
                    <h4 className="font-semibold text-sm text-[var(--color-dark-gray)] mb-1">
                      Landlord Contact
                    </h4>
                    <div className="text-sm text-[var(--color-dark-gray)] space-y-0.5">
                      <div>{selected.landlord.name}</div>
                      {selected.landlord.email && <div>{selected.landlord.email}</div>}
                      {selected.landlord.phone && <div>{selected.landlord.phone}</div>}
                    </div>
                  </div>
                )}

                {/* (Optional) CTA */}
                <div className="mt-8 mb-6">
                  <button className="w-full sm:w-auto bg-[var(--color-steel-blue)] text-white px-5 py-3 rounded-xl hover:bg-[var(--color-medium-blue)] transition cursor-pointer">
                    Proceed to Payment
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
