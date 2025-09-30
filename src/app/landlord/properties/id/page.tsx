'use client';

import { useEffect, useMemo, useState } from 'react';
import LandlordLayout from '@/components/LandlordLayout';
import { useParams, useRouter } from 'next/navigation';
import { auth, db, storage } from '@/app/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { deleteObject, ref } from 'firebase/storage';
import Link from 'next/link';

type PropertyDoc = {
  id: string;
  ownerId: string;
  title: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  rent?: number;
  bedrooms?: string;
  bathrooms?: string;
  description?: string;
  amenities?: string[];
  images?: string[];
  status?: 'active' | 'inactive' | 'draft';
  createdAt?: any;
  updatedAt?: any;
};

export default function PropertyDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;

  const [uid, setUid] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [prop, setProp] = useState<PropertyDoc | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUid(u?.uid ?? null));
    return () => unsub();
  }, []);

  useEffect(() => {
    (async () => {
      if (!uid || !id) return;
      setLoading(true);
      const snap = await getDoc(doc(db, 'properties', id));
      if (!snap.exists()) {
        setProp(null);
        setLoading(false);
        return;
      }
      const data = { id: snap.id, ...(snap.data() as any) } as PropertyDoc;
      if (data.ownerId !== uid) {
        // not owned → redirect (safety)
        router.replace('/landlord/properties');
        return;
      }
      setProp(data);
      setLoading(false);
    })();
  }, [uid, id, router]);

  const cover = useMemo(() => prop?.images?.[0], [prop]);

  const removeImage = async (url: string) => {
    if (!prop) return;
    setBusy(true);
    try {
      // Try deleting from storage only if using same bucket URLs
      // Safer approach: just remove from array
      const newImages = (prop.images || []).filter((i) => i !== url);
      await setDoc(doc(db, 'properties', prop.id), { images: newImages, updatedAt: serverTimestamp() }, { merge: true });
      setProp({ ...prop, images: newImages });
      // Optional: delete underlying file if path known; skipping because URL doesn't include full path
      // If you saved the storage path alongside, call deleteObject(ref(storage, path));
    } finally {
      setBusy(false);
    }
  };

  const setAsCover = async (url: string) => {
    if (!prop) return;
    if (!prop.images?.includes(url)) return;
    const re = [url, ...(prop.images || []).filter((i) => i !== url)];
    setBusy(true);
    try {
      await setDoc(doc(db, 'properties', prop.id), { images: re, updatedAt: serverTimestamp() }, { merge: true });
      setProp({ ...prop, images: re });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <LandlordLayout>
        <div className="max-w-6xl mx-auto">
          <div className="h-48 rounded-2xl bg-[color:var(--color-light-blue)] animate-pulse mb-6" />
          <div className="h-40 rounded-2xl bg-[color:var(--color-light-blue)] animate-pulse" />
        </div>
      </LandlordLayout>
    );
  }

  if (!prop) {
    return (
      <LandlordLayout>
        <div className="max-w-5xl mx-auto p-6 rounded-2xl bg-[color:var(--color-white)] ring-1 ring-black/5 shadow">
          <p className="text-[color:var(--color-medium-gray)]">Property not found.</p>
          <Link href="/landlord/properties" className="text-[color:var(--color-royal-blue)] underline ml-2">
            Back to Properties
          </Link>
        </div>
      </LandlordLayout>
    );
  }

  return (
    <LandlordLayout>
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="rounded-2xl overflow-hidden bg-[color:var(--color-white)] ring-1 ring-black/5 shadow">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="w-full h-56 object-cover" />
          ) : (
            <div className="w-full h-56 bg-[color:var(--color-light-blue)]" />
          )}
          <div className="p-4">
            <h1 className="text-2xl font-semibold text-[color:var(--color-dark-gray)]">{prop.title}</h1>
            <p className="text-sm text-[color:var(--color-medium-gray)]">
              {prop.address ? `${prop.address}, ` : ''}{prop.city}{prop.state ? `, ${prop.state}` : ''}{prop.country ? `, ${prop.country}` : ''}
            </p>
            <div className="mt-2 text-sm text-[color:var(--color-dark-gray)]">
              <span className="mr-4">{prop.bedrooms || '-'}</span>
              <span>{prop.bathrooms || '-'}</span>
            </div>
            <div className="mt-2 text-sm">
              <span className="px-2 py-1 rounded text-xs"
                style={{
                  background:
                    prop.status === 'active'
                      ? 'rgba(0,219,0,0.12)'
                      : prop.status === 'inactive'
                      ? 'rgba(66,66,66,0.1)'
                      : 'rgba(105,127,225,0.12)',
                  color:
                    prop.status === 'active'
                      ? 'var(--color-bright-green)'
                      : prop.status === 'inactive'
                      ? 'var(--color-dark-gray)'
                      : 'var(--color-periwinkle)',
                }}
              >
                {prop.status || 'active'}
              </span>
              <span className="ml-3 text-[color:var(--color-royal-blue)]">
                {typeof prop.rent === 'number' ? `₦${prop.rent.toLocaleString()}` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
          {/* Details */}
          <section className="lg:col-span-2 rounded-2xl bg-[color:var(--color-white)] ring-1 ring-black/5 shadow p-4">
            <h2 className="text-lg font-semibold text-[color:var(--color-dark-gray)]">Details</h2>
            {prop.description && (
              <p className="mt-2 text-[color:var(--color-dark-gray)] whitespace-pre-line">{prop.description}</p>
            )}
            {prop.amenities && prop.amenities.length > 0 && (
              <div className="mt-4">
                <h3 className="text-sm font-medium text-[color:var(--color-dark-gray)]">Amenities</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {prop.amenities.map((a, i) => (
                    <span
                      key={i}
                      className="px-2 py-1 rounded-lg text-xs border"
                      style={{ borderColor: 'var(--color-steel-blue)', color: 'var(--color-dark-gray)' }}
                    >
                      {a}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Quick actions */}
          <aside className="rounded-2xl bg-[color:var(--color-white)] ring-1 ring-black/5 shadow p-4">
            <h3 className="text-lg font-semibold text-[color:var(--color-dark-gray)]">Actions</h3>
            <div className="mt-3 space-y-2">
              <Link
                href="/landlord/properties/new"
                className="block px-3 py-2 rounded-lg bg-[color:var(--color-royal-blue)] text-[color:var(--color-white)] text-sm hover:bg-[color:var(--color-medium-blue)]"
              >
                Add another property
              </Link>
              <Link
                href="/landlord/properties"
                className="block px-3 py-2 rounded-lg border text-sm hover:bg-[color:var(--color-hover-blue)]"
                style={{ borderColor: 'var(--color-steel-blue)', color: 'var(--color-royal-blue)' }}
              >
                Back to list
              </Link>
            </div>
          </aside>
        </div>

        {/* Images grid */}
        <section className="rounded-2xl bg-[color:var(--color-white)] ring-1 ring-black/5 shadow p-4 mt-6">
          <h2 className="text-lg font-semibold text-[color:var(--color-dark-gray)]">Images</h2>
          {(!prop.images || prop.images.length === 0) ? (
            <p className="mt-2 text-[color:var(--color-medium-gray)]">No images uploaded.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 mt-4">
              {prop.images!.map((url, idx) => (
                <figure key={url} className="relative rounded-xl overflow-hidden ring-1 ring-black/5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="w-full aspect-[4/3] object-cover" />
                  {idx === 0 && (
                    <figcaption
                      className="absolute top-2 left-2 px-2 py-1 text-xs rounded-lg"
                      style={{ background: 'var(--color-black)', color: 'var(--color-white)' }}
                    >
                      Cover
                    </figcaption>
                  )}
                  <div className="absolute inset-x-0 bottom-0 p-2 flex items-center gap-2 bg-black/30">
                    <button
                      onClick={() => setAsCover(url)}
                      disabled={busy || idx === 0}
                      className="px-2 py-1 rounded text-xs text-[color:var(--color-white)] bg-[color:var(--color-royal-blue)] hover:bg-[color:var(--color-medium-blue)] disabled:opacity-60"
                      title="Set as cover"
                    >
                      Set cover
                    </button>
                    <button
                      onClick={() => removeImage(url)}
                      disabled={busy}
                      className="px-2 py-1 rounded text-xs text-[color:var(--color-white)]"
                      style={{ background: 'crimson' }}
                      title="Remove image"
                    >
                      Remove
                    </button>
                  </div>
                </figure>
              ))}
            </div>
          )}
        </section>
      </div>
    </LandlordLayout>
  );
}
