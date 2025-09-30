// app/landlord/properties/new/page.tsx
'use client';

import { useEffect, useState } from 'react';
import { useCloudinaryUpload } from '@/app/hooks/useCloudinaryUpload';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '@/app/lib/firebase';
import { useRouter } from 'next/navigation';

type FilePreview = { file: File; url: string };

export default function CreateListingPage() {
  const router = useRouter();
  const { upload, isUploading, progress } = useCloudinaryUpload();

  const [uid, setUid] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [campus, setCampus] = useState('');
  const [locationArea, setLocationArea] = useState('');
  const [pricePerYear, setPricePerYear] = useState('');
  const [roomType, setRoomType] = useState<'shared' | 'self-contained' | ''>('');
  const [files, setFiles] = useState<FilePreview[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUid(u?.uid ?? null));
    return () => unsub();
  }, []);

  function onChooseFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const f = Array.from(e.target.files || []);
    const next = f.map((file) => ({
      file,
      url: URL.createObjectURL(file),
    }));
    setFiles((prev) => [...prev, ...next]);
  }

  function removePreview(idx: number) {
    setFiles((prev) => {
      const copy = [...prev];
      URL.revokeObjectURL(copy[idx].url);
      copy.splice(idx, 1);
      return copy;
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);

    if (!uid) {
      setError('You must be signed in as a landlord.');
      return;
    }
    if (!title.trim()) return setError('Please add a title.');
    if (!campus.trim()) return setError('Please add campus.');
    if (!locationArea.trim()) return setError('Please add location/area.');
    if (!pricePerYear.trim()) return setError('Please add price per year.');
    if (files.length === 0) return setError('Please select at least one image.');

    setSaving(true);
    try {
      // 1) Upload all selected images to Cloudinary
      const uploaded = await upload(files.map((f) => f.file));
      // 2) Write the Firestore listing
      const priceNum = Number(pricePerYear.replace(/[,₦\s]/g, '')) || 0;

      await addDoc(collection(db, 'listings'), {
        title: title.trim(),
        campus: campus.trim(),
        locationArea: locationArea.trim(),
        pricePerYear: priceNum,         // normalized number
        roomType: roomType || 'shared', // optional
        landlordId: uid,
        status: 'active',
        isVerified: false,              // you can flip later in admin
        photos: uploaded.map((u) => ({ url: u.secure_url, publicId: u.public_id })),
        createdAt: serverTimestamp(),
      });

      setOk('Listing created.');
      // Optional: redirect to landlord list
      router.push('/landlord'); // or '/landlord/properties'
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'Failed to save listing');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto p-4">
      <h1 className="text-xl font-semibold mb-4">Create Listing</h1>

      {error && (
        <div className="mb-3 rounded-lg bg-red-50 text-red-700 ring-1 ring-red-200 px-3 py-2 text-sm">
          {error}
        </div>
      )}
      {ok && (
        <div className="mb-3 rounded-lg bg-green-50 text-green-700 ring-1 ring-green-200 px-3 py-2 text-sm">
          {ok}
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">Title</span>
            <input
              className="border rounded-lg p-2.5"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder='e.g., "2-Bedroom Self Contained"'
              required
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">Campus</span>
            <input
              className="border rounded-lg p-2.5"
              value={campus}
              onChange={(e) => setCampus(e.target.value)}
              placeholder="Gateway Polytechnic"
              required
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">Location / Area</span>
            <input
              className="border rounded-lg p-2.5"
              value={locationArea}
              onChange={(e) => setLocationArea(e.target.value)}
              placeholder="Ode"
              required
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">Price per Year (₦)</span>
            <input
              className="border rounded-lg p-2.5"
              value={pricePerYear}
              onChange={(e) => setPricePerYear(e.target.value)}
              placeholder="45000"
              inputMode="numeric"
              required
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">Room Type (optional)</span>
            <select
              className="border rounded-lg p-2.5"
              value={roomType}
              onChange={(e) => setRoomType(e.target.value as any)}
            >
              <option value="">Select…</option>
              <option value="shared">Shared</option>
              <option value="self-contained">Self-contained</option>
            </select>
          </label>
        </div>

        {/* Images */}
        <div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-600">Photos</span>
            {isUploading && (
              <span className="text-xs text-gray-500">Uploading… {progress}%</span>
            )}
          </div>

          <div className="mt-2">
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={onChooseFiles}
            />
          </div>

          {files.length > 0 && (
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {files.map((f, i) => (
                <div key={i} className="relative rounded-lg overflow-hidden ring-1 ring-black/10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url} alt="" className="w-full h-28 object-cover" />
                  <button
                    type="button"
                    onClick={() => removePreview(i)}
                    className="absolute top-1 right-1 bg-white/80 text-xs px-2 py-0.5 rounded shadow"
                    title="Remove"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving || isUploading}
            className="px-4 py-2 rounded-lg text-white bg-[color:var(--color-royal-blue)] hover:bg-[color:var(--color-medium-blue)] disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save Listing'}
          </button>

          {isUploading && (
            <div className="h-2 w-48 bg-gray-200 rounded">
              <div
                className="h-2 rounded"
                style={{
                  width: `${progress}%`,
                  background: 'var(--color-bright-green)',
                  transition: 'width .2s ease',
                }}
              />
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
