'use client';

import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { onAuthStateChanged } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit as fbLimit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '@/app/lib/firebase';

/* ================== Types ================== */
type MediaItem = { url: string; publicId?: string };
type ListingDoc = {
  landlordId: string;
  title?: string;
  campus?: string;
  state?: string;
  locationArea?: string;
  roomType?: string;      // e.g., "shared"
  pricePerYear?: number;  // number
  status?: 'active' | 'inactive' | 'draft' | string;
  isVerified?: boolean | string;
  photos?: MediaItem[];
  video?: MediaItem & { duration?: number };
  rating?: number;        // 1..5 (landlord-provided for now)
  createdAt?: any;
  updatedAt?: any;
  description?: string;
};

type Row = ListingDoc & { id: string; createdAtMs: number };

/* ================== Cloudinary helpers ================== */
const CLOUD_NAME = 'dlksl9ydu'; // or process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME

async function signUpload(folder: string) {
  const res = await fetch('/api/cloudinary/sign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folder }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Sign failed: ${txt}`);
  }
  return res.json() as Promise<{ signature: string; timestamp: number; apiKey: string }>;
}

async function uploadToCloudinary(
  file: File,
  folder: string,
  resourceType: 'image' | 'video'
) {
  const { signature, timestamp, apiKey } = await signUpload(folder);

  const endpoint =
    resourceType === 'video'
      ? `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/video/upload`
      : `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;

  const fd = new FormData();
  fd.append('file', file);
  fd.append('api_key', apiKey);
  fd.append('timestamp', String(timestamp));
  fd.append('signature', signature);
  fd.append('folder', folder); // MUST be included in both signature and payload

  // Optional: set `resource_type: auto` only when using `auto/upload`.
  // We’re using image/upload or video/upload explicitly, so not needed.

  const res = await fetch(endpoint, { method: 'POST', body: fd });
  if (!res.ok) {
    const errorText = await res.text().catch(() => '(no body)');
    throw new Error(`Cloudinary upload error: ${res.status} ${errorText}`);
  }
  const json = await res.json();
  return {
    url: json.secure_url || json.url,
    publicId: json.public_id as string,
    duration: json.duration as number | undefined, // present for videos
  };
}
function deepStripUndefined<T>(val: T): T {
  if (Array.isArray(val)) {
    // keep array shape; strip undefined items inside objects
    return val.map((v: any) => deepStripUndefined(v)).filter((v) => v !== undefined) as any;
  }
  if (val && typeof val === 'object') {
    const out: any = {};
    for (const [k, v] of Object.entries(val as any)) {
      const nv = deepStripUndefined(v as any);
      if (nv !== undefined) out[k] = nv;
    }
    return out;
  }
  return (val === undefined ? undefined : val) as T;
}

// Validate video length <= 60s
function getVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const el = document.createElement('video');
    el.preload = 'metadata';
    el.onloadedmetadata = () => {
      window.URL.revokeObjectURL(el.src);
      resolve(el.duration || 0);
    };
    el.onerror = () => reject(new Error('Cannot load video metadata'));
    el.src = URL.createObjectURL(file);
  });
}

/* ================== Stars ================== */
function StarRating({
  value,
  onChange,
}: {
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex gap-1">
      {Array.from({ length: 5 }).map((_, i) => {
        const n = i + 1;
        const active = n <= value;
        return (
          <button
            key={n}
            type="button"
            className={`text-xl ${active ? 'text-yellow-500' : 'text-gray-300'}`}
            onClick={() => onChange(n)}
            aria-label={`Rate ${n} star${n > 1 ? 's' : ''}`}
            title={`${n} star${n > 1 ? 's' : ''}`}
          >
            ★
          </button>
        );
      })}
    </div>
  );
}

/* ================== Main ================== */
export default function LandlordListingsPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState('');
  const [showDrawer, setShowDrawer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<Row | null>(null); // details modal

  // Form state
  const [form, setForm] = useState<Partial<ListingDoc>>({
    title: '',
    campus: '',
    state: '',
    locationArea: '',
    roomType: '',
    pricePerYear: undefined,
    status: 'active',
    rating: 0,
    description: '',
    photos: [],
    video: undefined,
  });

  // Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUid(u?.uid ?? null));
    return () => unsub();
  }, []);

  // Realtime listings for this landlord (no orderBy — we sort client-side, avoids index)
  useEffect(() => {
    if (!uid) return;
    setLoading(true);
    const qRef = query(
      collection(db, 'listings'),
      where('landlordId', '==', uid),
      fbLimit(200)
    );
    const unsub = onSnapshot(
      qRef,
      (snap) => {
        const next: Row[] = snap.docs.map((d) => {
          const data = d.data() as ListingDoc;
          const ms =
            typeof data.createdAt?.toMillis === 'function'
              ? data.createdAt.toMillis()
              : typeof data.createdAt?.seconds === 'number'
              ? data.createdAt.seconds * 1000
              : 0;
        return { id: d.id, ...data, createdAtMs: ms };
        });
        // newest first
        next.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setRows(next);
        setLoading(false);
      },
      (err) => {
        console.error('onSnapshot(listings) error:', err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [uid]);

  // Filter
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [
        r.title,
        r.campus,
        r.state,
        r.locationArea,
        r.roomType,
        String(r.pricePerYear ?? ''),
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [rows, search]);

  // ===== uploads =====
  const onPickImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    const files = Array.from(e.target.files);
    try {
      setSaving(true);
      const uploaded: MediaItem[] = [];
      for (const f of files) {
        const itm = await uploadToCloudinary(f, 'lodgelink/uploads', 'image');
        uploaded.push(itm);
      }
      setForm((prev) => ({
        ...prev,
        photos: [...(prev.photos || []), ...uploaded],
      }));
    } catch (err) {
  console.error(err);
  alert((err as Error).message || 'Failed to upload image(s).');
}
 finally {
      setSaving(false);
      e.target.value = '';
    }
  };

  const onPickVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.[0]) return;
    const file = e.target.files[0];
    try {
      setSaving(true);
      const dur = await getVideoDuration(file);
      if (dur > 62) {
        alert('Please upload a video of 60 seconds or less.');
        return;
      }
      const itm = await uploadToCloudinary(file, 'lodgelink/uploads', 'video');
      setForm((prev) => ({
        ...prev,
        video: { url: itm.url, publicId: itm.publicId, duration: itm.duration || dur },
      }));
    } catch (err) {
      console.error(err);
      alert('Failed to upload video.');
    } finally {
      setSaving(false);
      e.target.value = '';
    }
  };

  // ===== save listing =====
  const saveListing = async () => {
  if (!uid) return alert('Sign in required');
  if (!form.title?.trim()) return alert('Title is required');

  const price = Number(form.pricePerYear);
  if (!Number.isFinite(price) || price <= 0) {
    return alert('Enter a valid price');
  }

  setSaving(true);
  try {
    const ref = doc(collection(db, 'listings')); // auto-id

    // Build nested objects WITHOUT undefined fields
    const photos = (form.photos || []).map(p => ({
      url: p.url,
      ...(p.publicId ? { publicId: p.publicId } : {}),
    }));

    const video = form.video
      ? {
          url: form.video.url,
          ...(form.video.publicId ? { publicId: form.video.publicId } : {}),
          ...(Number.isFinite(form.video.duration as any) ? { duration: form.video.duration } : {}),
        }
      : undefined;

    const rawPayload = {
      landlordId: uid,
      title: form.title?.trim(),
      campus: form.campus?.trim(),
      state: form.state?.trim(),
      locationArea: form.locationArea?.trim(),
      roomType: form.roomType?.trim(),
      pricePerYear: price,
      status: (form.status as any) || 'active',
      rating: Number(form.rating || 0),
      photos,
      video,                       // may be undefined → stripped below
      description: form.description || '',
      isVerified: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    // 🔑 Remove every undefined at every level before writing
    const payload = deepStripUndefined(rawPayload);
    console.log('UID', uid);
console.log('payload keys', Object.keys(payload));


    await setDoc(ref, payload);

    // reset form
    setForm({
      title: '',
      campus: '',
      state: '',
      locationArea: '',
      roomType: '',
      pricePerYear: undefined,
      status: 'active',
      rating: 0,
      photos: [],
      video: undefined,
      description: '',
    });
    setShowDrawer(false);
  } catch (e: any) {
    console.error('setDoc error:', e);
    alert(e?.message || 'Failed to save listing.');
  } finally {
    setSaving(false);
  }
};

  const changeStatus = async (id: string, status: 'active' | 'inactive' | 'draft') => {
    try {
      await updateDoc(doc(db, 'listings', id), { status, updatedAt: serverTimestamp() });
    } catch (e) {
      console.error(e);
      alert('Could not update status.');
    }
  };

  const removeListing = async (id: string) => {
    if (!confirm('Delete this listing? This cannot be undone.')) return;
    try {
      await deleteDoc(doc(db, 'listings', id));
    } catch (e) {
      console.error(e);
      alert('Failed to delete listing.');
    }
  };

  // ===== UI =====
  if (!uid) {
    return (
      <div className="rounded-2xl bg-white ring-1 ring-black/5 shadow p-4">
        <p className="text-sm text-gray-600">Please sign in as a landlord to manage your listings.</p>
      </div>
    );
  }

  return (
    <section className="rounded-2xl bg-white ring-1 ring-black/5 shadow">
      {/* Header & guide */}
      <div className="p-4 border-b bg-[color:var(--color-light-blue,#f6f9ff)]">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-800">Your Listings</h2>
            <p className="text-xs text-gray-600 mt-1 max-w-2xl">
              This section is specifically for uploading information about renting a <strong>Hostel</strong>,
              <strong> room</strong>, <strong>house</strong>, and other <strong>accommodations</strong>.
              Add multiple images, a short video (≤ 60s), a rating, and details students need.
            </p>
          </div>
          <button
            onClick={() => setShowDrawer(true)}
            className="px-4 py-2 rounded-lg bg-[color:var(--color-royal-blue,#234bea)] text-white hover:opacity-90"
          >
            + New Listing
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, campus, state, area, room type…"
            className="rounded-lg border p-2.5 min-h-[44px] w-full sm:w-[420px] focus:outline-none focus:ring-2 focus:ring-blue-300"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-t">
              <th className="py-3 pl-4 pr-3">Listing</th>
              <th className="py-3 px-3">Location</th>
              <th className="py-3 px-3">Room</th>
              <th className="py-3 px-3">Price/yr</th>
              <th className="py-3 px-3">Rating</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td className="p-4" colSpan={7}><div className="h-16 bg-gray-100 animate-pulse rounded" /></td></tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td className="p-6 text-center text-gray-500" colSpan={7}>
                  No listings yet.{' '}
                  <button className="text-blue-600 underline" onClick={() => setShowDrawer(true)}>
                    Create one
                  </button>.
                </td>
              </tr>
            ) : (
              filtered.map((r) => {
                const thumb = r.photos?.[0]?.url
                  ? r.photos[0].url.includes('/upload/')
                    ? r.photos[0].url.replace('/upload/', '/upload/c_fill,w_160,h_120,q_auto,f_auto/')
                    : r.photos[0].url
                  : '';
                return (
                  <tr key={r.id} className="border-t hover:bg-gray-50">
                    <td className="py-3 pl-4 pr-3">
                      <div className="flex items-center gap-3">
                        <div className="w-16 h-12 rounded-lg overflow-hidden bg-gray-100 ring-1 ring-black/5">
                          {thumb ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={thumb} alt="" className="w-full h-full object-cover" />
                          ) : null}
                        </div>
                        <div>
                          <div className="font-medium text-gray-800">{r.title || 'Untitled'}</div>
                          <div className="text-[11px] text-gray-500">
                            {r.createdAtMs ? new Date(r.createdAtMs).toLocaleDateString() : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="text-gray-800">{r.locationArea || '-'}</span>
                      <span className="text-gray-500">{r.state ? `, ${r.state}` : ''}</span>
                    </td>
                    <td className="py-3 px-3">{r.roomType || '-'}</td>
                    <td className="py-3 px-3">{typeof r.pricePerYear === 'number' ? `₦${r.pricePerYear.toLocaleString()}` : '-'}</td>
                    <td className="py-3 px-3">
                      <span className="text-yellow-500">{'★'.repeat(Math.max(0, Math.min(5, Math.round(r.rating || 0))))}</span>
                      <span className="text-gray-300">{'★'.repeat(5 - Math.round(r.rating || 0))}</span>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={(r.status as any) || 'active'}
                        onChange={(e) => changeStatus(r.id, e.target.value as any)}
                        className="rounded-md border p-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white"
                        title="Change status"
                      >
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                        <option value="draft">Draft</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      <button
                        onClick={() => setView(r)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-500"
                      >
                        View
                      </button>
                      <button
                        onClick={() => removeListing(r.id)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-600 text-white hover:bg-red-500"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ===== Create Drawer ===== */}
      {showDrawer && (
        <div className="fixed inset-0 z-40 flex">
          <div className="flex-1 bg-black/40" onClick={() => !saving && setShowDrawer(false)} />
          <div className="w-full max-w-md bg-white h-full p-5 overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">New Listing</h3>
              <button disabled={saving} onClick={() => setShowDrawer(false)} className="text-gray-500">✕</button>
            </div>

            <p className="text-xs text-gray-600 mb-4">
              Upload details for a <strong>Hostel</strong>, <strong>room</strong>, <strong>house</strong> or other
              <strong> accommodation</strong>. Add multiple images and one short video (≤60s) to give students a better view.
            </p>

            <div className="space-y-3">
              <input className="w-full border rounded p-2" placeholder="Title" value={form.title || ''} onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))} />
              <textarea className="w-full border rounded p-2" placeholder="Description (optional)" value={form.description || ''} onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))} />
              <div className="grid grid-cols-2 gap-2">
                <input className="border rounded p-2" placeholder="Campus" value={form.campus || ''} onChange={(e) => setForm((s) => ({ ...s, campus: e.target.value }))} />
                <input className="border rounded p-2" placeholder="State" value={form.state || ''} onChange={(e) => setForm((s) => ({ ...s, state: e.target.value }))} />
                <input className="border rounded p-2 col-span-2" placeholder="Location Area" value={form.locationArea || ''} onChange={(e) => setForm((s) => ({ ...s, locationArea: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input className="border rounded p-2" placeholder="Room Type (e.g., shared)" value={form.roomType || ''} onChange={(e) => setForm((s) => ({ ...s, roomType: e.target.value }))} />
                <input type="number" className="border rounded p-2" placeholder="Price per year (₦)" value={form.pricePerYear ?? ''} onChange={(e) => setForm((s) => ({ ...s, pricePerYear: e.target.value ? Number(e.target.value) : undefined }))} />
              </div>

              <div className="flex items-center justify-between">
                <label className="text-sm text-gray-700">Rating</label>
                <StarRating value={Number(form.rating || 0)} onChange={(v) => setForm((s) => ({ ...s, rating: v }))} />
              </div>

              {/* Images */}
              <div>
                <label className="block text-sm text-gray-700 mb-1">Images (you can select multiple)</label>
                <input type="file" accept="image/*" multiple onChange={onPickImages} />
                {!!form.photos?.length && (
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {form.photos.map((p, i) => (
                      <div key={i} className="w-full h-20 bg-gray-100 rounded overflow-hidden ring-1 ring-black/5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.url.includes('/upload/') ? p.url.replace('/upload/', '/upload/c_fill,w_160,h_120,q_auto,f_auto/') : p.url} alt="" className="w-full h-full object-cover" />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Video */}
              <div>
                <label className="block text-sm text-gray-700 mb-1">Short video (≤ 60 seconds)</label>
                <input type="file" accept="video/*" onChange={onPickVideo} />
                {form.video?.url && (
                  <video controls className="mt-2 w-full rounded" src={form.video.url} />
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-sm text-gray-700">Status</label>
                  <select
                    className="w-full border rounded p-2"
                    value={(form.status as any) || 'active'}
                    onChange={(e) => setForm((s) => ({ ...s, status: e.target.value as any }))}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button disabled={saving} className="px-3 py-2 rounded border" onClick={() => setShowDrawer(false)}>
                  Cancel
                </button>
                <button
                  disabled={saving}
                  onClick={saveListing}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save Listing'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== Details Modal (gallery + video) ===== */}
      {view && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl relative">
            <button
              className="absolute top-3 right-3 text-gray-600"
              onClick={() => setView(null)}
              title="Close"
            >
              ✕
            </button>

            <div className="p-5">
              <h3 className="text-xl font-semibold text-gray-800">{view.title}</h3>
              <p className="text-xs text-gray-500 mt-1">
                {view.locationArea}{view.state ? `, ${view.state}` : ''} · {view.roomType || 'Room'} · ₦{(view.pricePerYear || 0).toLocaleString()}
              </p>

              {/* Gallery + player */}
              <Gallery photos={view.photos || []} video={view.video} />

              {!!view.description && (
                <p className="mt-3 text-sm text-gray-700">{view.description}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/* ================== Gallery (images carousel + optional video) ================== */
function Gallery({ photos, video }: { photos: MediaItem[]; video?: MediaItem & { duration?: number } }) {
  const [idx, setIdx] = useState(0);

  const items: Array<{ type: 'image' | 'video'; url: string }> = [
    ...(photos || []).map((p) => ({ type: 'image' as const, url: p.url })),
    ...(video?.url ? [{ type: 'video' as const, url: video.url }] : []),
  ];

  if (!items.length) {
    return <div className="mt-4 h-56 bg-gray-100 rounded" />;
  }

  const current = items[idx];

  const prev = () => setIdx((i) => (i - 1 + items.length) % items.length);
  const next = () => setIdx((i) => (i + 1) % items.length);

  // Cloudinary transform for large preview images
  const imgUrl =
    current.type === 'image' && current.url.includes('/upload/')
      ? current.url.replace('/upload/', '/upload/c_fill,w_1200,h_720,q_auto,f_auto/')
      : current.url;

  return (
    <div className="mt-4">
      <div className="relative w-full h-[320px] sm:h-[420px] bg-black/5 rounded overflow-hidden">
        {current.type === 'image' ? (
          // Next/Image is fine if you’ve allowed res.cloudinary.com in next.config
          <Image
            src={imgUrl}
            alt=""
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 800px"
          />
        ) : (
          <video src={current.url} controls className="w-full h-full object-contain bg-black" />
        )}
        {items.length > 1 && (
          <>
            <button
              onClick={prev}
              className="absolute left-2 top-1/2 -translate-y-1/2 bg-white/90 rounded-full px-3 py-1 shadow"
              title="Previous"
            >
              ‹
            </button>
            <button
              onClick={next}
              className="absolute right-2 top-1/2 -translate-y-1/2 bg-white/90 rounded-full px-3 py-1 shadow"
              title="Next"
            >
              ›
            </button>
          </>
        )}
      </div>

      {/* Thumbnails */}
      {items.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {items.map((it, i) => {
            const thumb =
              it.type === 'image' && it.url.includes('/upload/')
                ? it.url.replace('/upload/', '/upload/c_fill,w_140,h_90,q_auto,f_auto/')
                : it.url;
            return (
              <button
                key={i}
                onClick={() => setIdx(i)}
                className={`relative w-[140px] h-[90px] rounded overflow-hidden ring-2 ${i === idx ? 'ring-blue-600' : 'ring-transparent'}`}
                title={`View ${it.type}`}
              >
                {it.type === 'image' ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumb} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-black text-white grid place-items-center">▶</div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
