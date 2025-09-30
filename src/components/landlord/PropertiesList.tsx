'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  onSnapshot,
  query,
  where,
  updateDoc,
  doc,
  serverTimestamp,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';
import { auth, db } from '@/app/lib/firebase';

/* ================== Types ================== */
type MediaItem = { url: string; publicId?: string };
type PropertyDoc = {
  ownerId: string;
  title: string;
  address?: string;
  state?: string;
  city?: string;
  country?: string;
  bedrooms?: number;
  bathrooms?: number;
  rent?: number;         // for sale you could also add price; keeping rent to match your schema
  status?: 'active' | 'inactive' | 'draft' | string;
  description?: string;
  amenities?: string[];
  images?: MediaItem[];
  video?: MediaItem & { duration?: number };
  createdAt?: any;
  updatedAt?: any;
};
type Row = PropertyDoc & { id: string; createdAtMs: number };

/* ================== Cloudinary helpers ================== */
const CLOUD_NAME = 'dlksl9ydu'; // or process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME

async function signUpload(folder: string) {
  const res = await fetch('/api/cloudinary/sign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folder }),
  });
  if (!res.ok) throw new Error(`Sign failed: ${await res.text()}`);
  return res.json() as Promise<{ signature: string; timestamp: number; apiKey: string }>;
}

async function uploadToCloudinary(
  file: File,
  folder: string,
  resourceType: 'image' | 'video'
): Promise<MediaItem & { duration?: number }> {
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
  fd.append('folder', folder);

  const res = await fetch(endpoint, { method: 'POST', body: fd });
  if (!res.ok) throw new Error(`Cloudinary upload error: ${res.status} ${await res.text()}`);
  const json = await res.json();
  return {
    url: json.secure_url || json.url,
    publicId: json.public_id,
    duration: json.duration,
  };
}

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

/* ================== UI helpers ================== */
function firstThumb(imgs?: MediaItem[]) {
  const u = imgs?.[0]?.url;
  if (!u) return '';
  return u.includes('/upload/')
    ? u.replace('/upload/', '/upload/c_fill,w_160,h_120,q_auto,f_auto/')
    : u;
}
function largePreview(u: string) {
  return u.includes('/upload/')
    ? u.replace('/upload/', '/upload/c_fill,w_1200,h_720,q_auto,f_auto/')
    : u;
}
function smallThumb(u: string) {
  return u.includes('/upload/')
    ? u.replace('/upload/', '/upload/c_fill,w_140,h_90,q_auto,f_auto/')
    : u;
}

/* ================== Main ================== */
export default function PropertiesList() {
  const [uid, setUid] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [showDrawer, setShowDrawer] = useState<false | 'create' | 'edit'>(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [view, setView] = useState<Row | null>(null);

  // Form state (used for both create/edit)
  const [form, setForm] = useState<Partial<PropertyDoc>>({
    title: '',
    address: '',
    state: '',
    city: '',
    country: '',
    bedrooms: undefined,
    bathrooms: undefined,
    rent: undefined,
    status: 'active',
    description: '',
    amenities: [],
    images: [],
    video: undefined,
  });

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUid(u?.uid ?? null));
    return () => unsub();
  }, []);

  // realtime load
  useEffect(() => {
    if (!uid) return;
    setLoading(true);
    const qRef = query(collection(db, 'properties'), where('ownerId', '==', uid));
    const unsub = onSnapshot(
      qRef,
      (snap) => {
        const next: Row[] = snap.docs.map((d) => {
          const data = d.data() as PropertyDoc;
          const ms =
            typeof data.createdAt?.toMillis === 'function'
              ? data.createdAt.toMillis()
              : typeof data.createdAt?.seconds === 'number'
              ? data.createdAt.seconds * 1000
              : 0;
          return { id: d.id, ...data, createdAtMs: ms };
        });
        next.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setRows(next);
        setLoading(false);
      },
      (e) => {
        console.error('onSnapshot(properties) error:', e);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [uid]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.title, r.address, r.city, r.state, r.country]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [rows, search]);

  /* =========== Create/Edit handlers =========== */
  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      address: '',
      state: '',
      city: '',
      country: '',
      bedrooms: undefined,
      bathrooms: undefined,
      rent: undefined,
      status: 'active',
      description: '',
      amenities: [],
      images: [],
      video: undefined,
    });
    setShowDrawer('create');
  };

  const openEdit = (row: Row) => {
    setEditing(row);
    setForm({
      title: row.title,
      address: row.address,
      state: row.state,
      city: row.city,
      country: row.country,
      bedrooms: row.bedrooms,
      bathrooms: row.bathrooms,
      rent: row.rent,
      status: (row.status as any) || 'active',
      description: row.description,
      amenities: row.amenities || [],
      images: row.images || [],
      video: row.video,
    });
    setShowDrawer('edit');
  };

  async function onPickImages(e: React.ChangeEvent<HTMLInputElement>) {
    if (!e.target.files?.length) return;
    const files = Array.from(e.target.files);
    try {
      setSaving(true);
      const uploaded: MediaItem[] = [];
      for (const f of files) {
        const itm = await uploadToCloudinary(f, 'lodgelink/properties', 'image');
        uploaded.push(itm);
      }
      setForm((prev) => ({ ...prev, images: [...(prev.images || []), ...uploaded] }));
    } catch (err: any) {
      console.error(err);
      alert(err?.message || 'Failed to upload image(s).');
    } finally {
      setSaving(false);
      e.target.value = '';
    }
  }

  async function onPickVideo(e: React.ChangeEvent<HTMLInputElement>) {
    if (!e.target.files?.[0]) return;
    const file = e.target.files[0];
    try {
      setSaving(true);
      const dur = await getVideoDuration(file);
      // Allow videos up to 2 minutes (≤ 120s)
      if (dur > 120 + 2) {
        alert('Please upload a video of 2 minutes or less.');
        return;
      }
      const itm = await uploadToCloudinary(file, 'lodgelink/properties', 'video');
      setForm((prev) => ({
        ...prev,
        video: { url: itm.url, publicId: itm.publicId, duration: itm.duration || dur },
      }));
    } catch (err: any) {
      console.error(err);
      alert(err?.message || 'Failed to upload video.');
    } finally {
      setSaving(false);
      e.target.value = '';
    }
  }

  function removeImage(index: number) {
    setForm((prev) => ({ ...prev, images: (prev.images || []).filter((_, i) => i !== index) }));
  }
  function clearVideo() {
    setForm((prev) => ({ ...prev, video: undefined }));
  }

  async function saveCreate() {
    if (!uid) return alert('Sign in required');
    if (!form.title?.trim()) return alert('Title is required');
    setSaving(true);
    try {
      const ref = doc(collection(db, 'properties')); // auto id
      const payload: PropertyDoc = {
        ownerId: uid,
        title: form.title.trim(),
        address: form.address?.trim() || '',
        state: form.state?.trim() || '',
        city: form.city?.trim() || '',
        country: form.country?.trim() || '',
        bedrooms: typeof form.bedrooms === 'number' ? form.bedrooms : undefined,
        bathrooms: typeof form.bathrooms === 'number' ? form.bathrooms : undefined,
        rent: typeof form.rent === 'number' ? form.rent : undefined,
        status: (form.status as any) || 'active',
        description: form.description || '',
        amenities: Array.isArray(form.amenities) ? form.amenities : [],
        images: (form.images || []).map((p) => ({ url: p.url, publicId: p.publicId })),
        video: form.video
          ? { url: form.video.url, publicId: form.video.publicId, duration: form.video.duration }
          : undefined,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
      setShowDrawer(false);
    } catch (e) {
      console.error('create error:', e);
      alert('Failed to create property.');
    } finally {
      setSaving(false);
    }
  }

  async function saveEdit() {
    if (!uid || !editing) return;
    if (!form.title?.trim()) return alert('Title is required');
    setSaving(true);
    try {
      const ref = doc(db, 'properties', editing.id);
      const payload: Partial<PropertyDoc> = {
        title: form.title.trim(),
        address: form.address?.trim() || '',
        state: form.state?.trim() || '',
        city: form.city?.trim() || '',
        country: form.country?.trim() || '',
        bedrooms: typeof form.bedrooms === 'number' ? form.bedrooms : null,
        bathrooms: typeof form.bathrooms === 'number' ? form.bathrooms : null,
        rent: typeof form.rent === 'number' ? form.rent : null,
        status: (form.status as any) || 'active',
        description: form.description || '',
        amenities: Array.isArray(form.amenities) ? form.amenities : [],
        images: (form.images || []).map((p) => ({ url: p.url, publicId: p.publicId })),
        video: form.video
          ? { url: form.video.url, publicId: form.video.publicId, duration: form.video.duration }
          : null,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(ref, payload as any);
      setShowDrawer(false);
      setEditing(null);
    } catch (e) {
      console.error('edit error:', e);
      alert('Failed to update property.');
    } finally {
      setSaving(false);
    }
  }

  async function removeProperty(id: string) {
    if (!confirm('Delete this property? This cannot be undone.')) return;
    try {
      await deleteDoc(doc(db, 'properties', id));
    } catch (e) {
      console.error(e);
      alert('Failed to delete property.');
    }
  }

  /* ================== Render ================== */
  if (!uid) {
    return (
      <div className="rounded-2xl bg-[var(--color-white)] ring-1 ring-black/5 shadow p-4">
        <p className="text-sm text-[var(--color-medium-gray)]">
          Please sign in as a landlord to manage your properties.
        </p>
      </div>
    );
  }

  return (
    <section className="rounded-2xl bg-[var(--color-white)] ring-1 ring-black/5 shadow">
      {/* Header & guide */}
      <div className="p-4 border-b" style={{ background: 'var(--color-light-blue)' }}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold" style={{ color: 'var(--color-royal-blue)' }}>
              Properties for Sale
            </h2>
            <p className="text-xs mt-1 max-w-3xl" style={{ color: 'var(--color-dark-gray)' }}>
              This section is for people who want to <strong>sell properties</strong>. Add detailed information,
              upload <strong>multiple images</strong> and <strong>one short video (≤ 2 mins)</strong>, and keep your listing updated anytime.
            </p>
          </div>
          <button
            onClick={openCreate}
            className="px-4 py-2 rounded-xl shadow text-[var(--color-white)] hover:opacity-90"
            style={{ background: 'var(--color-royal-blue)' }}
          >
            + New Property
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title or location…"
            className="rounded-lg border p-2.5 min-h-[44px] w-full sm:w-[420px] focus:outline-none"
            style={{ borderColor: '#e5e7eb', boxShadow: '0 0 0 2px transparent' }}
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-left border-t" style={{ color: 'var(--color-medium-gray)' }}>
              <th className="py-3 pl-4 pr-3">Property</th>
              <th className="py-3 px-3">Location</th>
              <th className="py-3 px-3">Bedrooms</th>
              <th className="py-3 px-3">Bathrooms</th>
              <th className="py-3 px-3">Price</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="p-4" colSpan={7}>
                  <div className="h-16 rounded animate-pulse" style={{ background: 'var(--color-light-blue)' }} />
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td className="p-6 text-center" style={{ color: 'var(--color-medium-gray)' }} colSpan={7}>
                  No properties yet.{' '}
                  <button
                    onClick={openCreate}
                    className="underline"
                    style={{ color: 'var(--color-royal-blue)' }}
                  >
                    Create one
                  </button>
                  .
                </td>
              </tr>
            ) : (
              filtered.map((p) => {
                const thumb = firstThumb(p.images);
                return (
                  <tr key={p.id} className="border-t hover:bg-[color:var(--color-light-blue)]/40">
                    <td className="py-3 pl-4 pr-3">
                      <div className="flex items-center gap-3">
                        <div className="w-16 h-12 rounded-lg overflow-hidden ring-1 ring-black/5"
                             style={{ background: 'var(--color-light-blue)' }}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {thumb ? <img src={thumb} alt="" className="w-full h-full object-cover" /> : null}
                        </div>
                        <div>
                          <div className="font-medium" style={{ color: 'var(--color-dark-gray)' }}>
                            {p.title || 'Untitled'}
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--color-medium-gray)' }}>
                            {p.createdAtMs ? new Date(p.createdAtMs).toLocaleDateString() : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span style={{ color: 'var(--color-dark-gray)' }}>{p.address || p.city || '-'}</span>
                      <span style={{ color: 'var(--color-medium-gray)' }}>
                        {p.state ? `, ${p.state}` : ''}{p.country ? `, ${p.country}` : ''}
                      </span>
                    </td>
                    <td className="py-3 px-3">{typeof p.bedrooms === 'number' ? p.bedrooms : '-'}</td>
                    <td className="py-3 px-3">{typeof p.bathrooms === 'number' ? p.bathrooms : '-'}</td>
                    <td className="py-3 px-3">{typeof p.rent === 'number' ? `₦${p.rent.toLocaleString()}` : '-'}</td>
                    <td className="py-3 px-3">
                      <select
                        value={(p.status as any) || 'active'}
                        onChange={(e) =>
                          updateDoc(doc(db, 'properties', p.id), {
                            status: e.target.value,
                            updatedAt: serverTimestamp(),
                          }).catch((err) => {
                            console.error(err);
                            alert('Could not update status.');
                          })
                        }
                        className="rounded-md border p-1.5 text-xs bg-white focus:outline-none"
                        style={{ borderColor: '#e5e7eb' }}
                        title="Change status"
                      >
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                        <option value="draft">Draft</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      <button
                        onClick={() => setView(p)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-white hover:opacity-90"
                        style={{ background: 'var(--color-steel-blue)' }}
                      >
                        View
                      </button>
                      <button
                        onClick={() => openEdit(p)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-white hover:opacity-90"
                        style={{ background: 'var(--color-periwinkle)' }}
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => removeProperty(p.id)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-white hover:opacity-90"
                        style={{ background: '#dc2626' }}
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

      {/* ===== Create/Edit Drawer ===== */}
      {showDrawer && (
        <div className="fixed inset-0 z-40 flex">
          <div className="flex-1 bg-black/40" onClick={() => !saving && setShowDrawer(false)} />
          <div className="w-full max-w-md bg-white h-full p-5 overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold" style={{ color: 'var(--color-dark-gray)' }}>
                {showDrawer === 'create' ? 'New Property' : 'Edit Property'}
              </h3>
              <button disabled={saving} onClick={() => setShowDrawer(false)} className="text-gray-500">✕</button>
            </div>

            <div className="space-y-3">
              <input
                className="w-full border rounded p-2"
                placeholder="Title"
                value={form.title || ''}
                onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
              />
              <textarea
                className="w-full border rounded p-2"
                placeholder="Description (optional)"
                value={form.description || ''}
                onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  className="border rounded p-2"
                  placeholder="Address"
                  value={form.address || ''}
                  onChange={(e) => setForm((s) => ({ ...s, address: e.target.value }))}
                />
                <input
                  className="border rounded p-2"
                  placeholder="City"
                  value={form.city || ''}
                  onChange={(e) => setForm((s) => ({ ...s, city: e.target.value }))}
                />
                <input
                  className="border rounded p-2"
                  placeholder="State"
                  value={form.state || ''}
                  onChange={(e) => setForm((s) => ({ ...s, state: e.target.value }))}
                />
                <input
                  className="border rounded p-2"
                  placeholder="Country"
                  value={form.country || ''}
                  onChange={(e) => setForm((s) => ({ ...s, country: e.target.value }))}
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  className="border rounded p-2"
                  placeholder="Bedrooms"
                  value={form.bedrooms ?? ''}
                  onChange={(e) => setForm((s) => ({ ...s, bedrooms: e.target.value ? Number(e.target.value) : undefined }))}
                />
                <input
                  type="number"
                  className="border rounded p-2"
                  placeholder="Bathrooms"
                  value={form.bathrooms ?? ''}
                  onChange={(e) => setForm((s) => ({ ...s, bathrooms: e.target.value ? Number(e.target.value) : undefined }))}
                />
                <input
                  type="number"
                  className="border rounded p-2"
                  placeholder="Price (₦)"
                  value={form.rent ?? ''}
                  onChange={(e) => setForm((s) => ({ ...s, rent: e.target.value ? Number(e.target.value) : undefined }))}
                />
              </div>

              {/* Images */}
              <div>
                <label className="block text-sm mb-1" style={{ color: 'var(--color-dark-gray)' }}>
                  Images (you can select multiple)
                </label>
                <input type="file" accept="image/*" multiple onChange={onPickImages} />
                {!!form.images?.length && (
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {form.images.map((p, i) => (
                      <div key={i} className="relative w-full h-20 bg-gray-100 rounded overflow-hidden ring-1 ring-black/5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={smallThumb(p.url)}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeImage(i)}
                          title="Remove"
                          className="absolute top-1 right-1 text-xs px-1.5 py-0.5 rounded bg-black/70 text-white"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Video */}
              <div>
                <label className="block text-sm mb-1" style={{ color: 'var(--color-dark-gray)' }}>
                  Video (≤ 2 minutes)
                </label>
                <input type="file" accept="video/*" onChange={onPickVideo} />
                {form.video?.url && (
                  <div className="mt-2">
                    <video controls className="w-full rounded" src={form.video.url} />
                    <div className="mt-1 flex justify-end">
                      <button
                        type="button"
                        onClick={clearVideo}
                        className="text-xs px-2 py-1 rounded border"
                        title="Remove video"
                      >
                        Remove video
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-sm" style={{ color: 'var(--color-dark-gray)' }}>Status</label>
                  <select
                    className="w-full border rounded p-2 bg-white"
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
                <button
                  disabled={saving}
                  className="px-3 py-2 rounded border"
                  onClick={() => setShowDrawer(false)}
                >
                  Cancel
                </button>
                {showDrawer === 'create' ? (
                  <button
                    disabled={saving}
                    onClick={saveCreate}
                    className="px-4 py-2 rounded-lg text-white disabled:opacity-50"
                    style={{ background: 'var(--color-royal-blue)' }}
                  >
                    {saving ? 'Saving…' : 'Save Property'}
                  </button>
                ) : (
                  <button
                    disabled={saving}
                    onClick={saveEdit}
                    className="px-4 py-2 rounded-lg text-white disabled:opacity-50"
                    style={{ background: 'var(--color-steel-blue)' }}
                  >
                    {saving ? 'Updating…' : 'Update Property'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== Details Modal (gallery + video) ===== */}
      {view && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl relative">
            <button
              className="absolute top-3 right-3 text-gray-600"
              onClick={() => setView(null)}
              title="Close"
            >
              ✕
            </button>

            <div className="p-5">
              <h3 className="text-xl font-semibold" style={{ color: 'var(--color-royal-blue)' }}>
                {view.title}
              </h3>
              <p className="text-xs mt-1" style={{ color: 'var(--color-dark-gray)' }}>
                {view.address || view.city || '-'}
                {view.state ? `, ${view.state}` : ''}{view.country ? `, ${view.country}` : ''} ·{' '}
                {typeof view.bedrooms === 'number' ? `${view.bedrooms} bed` : '—'} ·{' '}
                {typeof view.bathrooms === 'number' ? `${view.bathrooms} bath` : '—'} ·{' '}
                {typeof view.rent === 'number' ? `₦${view.rent.toLocaleString()}` : '—'}
              </p>

              {/* Gallery + video */}
              <Gallery photos={view.images || []} video={view.video} />
              {!!view.description && (
                <p className="mt-3 text-sm" style={{ color: 'var(--color-dark-gray)' }}>
                  {view.description}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/* ================== Gallery ================== */
function Gallery({
  photos,
  video,
}: {
  photos: MediaItem[];
  video?: MediaItem & { duration?: number };
}) {
  const items: Array<{ type: 'image' | 'video'; url: string }> = [
    ...(photos || []).map((p) => ({ type: 'image' as const, url: p.url })),
    ...(video?.url ? [{ type: 'video' as const, url: video.url }] : []),
  ];
  const [idx, setIdx] = useState(0);

  if (!items.length) {
    return <div className="mt-4 h-56 bg-[var(--color-light-blue)] rounded" />;
  }
  const current = items[idx];
  const prev = () => setIdx((i) => (i - 1 + items.length) % items.length);
  const next = () => setIdx((i) => (i + 1) % items.length);

  const imgUrl = current.type === 'image' ? largePreview(current.url) : current.url;

  return (
    <div className="mt-4">
      <div className="relative w-full h-[320px] sm:h-[420px] bg-black/5 rounded overflow-hidden">
        {current.type === 'image' ? (
          <Image src={imgUrl} alt="" fill className="object-cover" sizes="(max-width: 768px) 100vw, 800px" />
        ) : (
          <video src={current.url} controls className="w-full h-full object-contain bg-black" />
        )}
        {items.length > 1 && (
          <>
            <button
              onClick={prev}
              className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full px-3 py-1 shadow text-[var(--color-black)] hover:opacity-90"
              style={{ background: 'var(--color-white)' }}
              title="Previous"
            >
              ‹
            </button>
            <button
              onClick={next}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full px-3 py-1 shadow text-[var(--color-black)] hover:opacity-90"
              style={{ background: 'var(--color-white)' }}
              title="Next"
            >
              ›
            </button>
          </>
        )}
      </div>

      {items.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {items.map((it, i) => {
            const thumb = it.type === 'image' ? smallThumb(it.url) : it.url;
            return (
              <button
                key={i}
                onClick={() => setIdx(i)}
                className={`relative w-[140px] h-[90px] rounded overflow-hidden ring-2 ${
                  i === idx ? 'ring-[color:var(--color-royal-blue)]' : 'ring-transparent'
                }`}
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
