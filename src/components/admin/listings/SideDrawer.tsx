'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { LandlordContact, Listing, ListingStatus } from './types';
import { PlayCircle, X } from 'lucide-react';

/* ────────────────────────────────────────────────────────────────────────── */
/* Small UI bits                                                             */
/* ────────────────────────────────────────────────────────────────────────── */

function Badge({
  color,
  children,
}: {
  color: 'green' | 'blue' | 'gray' | 'red' | 'amber';
  children: React.ReactNode;
}) {
  const map = {
    green: 'bg-emerald-100 text-emerald-700',
    blue: 'bg-[var(--color-light-blue)] text-[var(--color-royal-blue)]',
    gray: 'bg-gray-100 text-gray-600',
    red: 'bg-red-100 text-red-700',
    amber: 'bg-amber-100 text-amber-700',
  };
  return <span className={`rounded-full px-2 py-0.5 text-xs ${map[color]}`}>{children}</span>;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
      <div className="text-[var(--color-medium-gray)] text-xs">{label}</div>
      <div className="font-medium break-words">{children}</div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/* Types for local media normalization                                       */
/* ────────────────────────────────────────────────────────────────────────── */

type MediaItem =
  | { type: 'image'; url: string; thumb: string }
  | { type: 'video'; url: string; thumb: string };

/* ────────────────────────────────────────────────────────────────────────── */
/* Component                                                                 */
/* ────────────────────────────────────────────────────────────────────────── */

type Props = {
  open: boolean;
  onClose: () => void;
  listing: Listing | null;
  onVerifyToggle: (value: boolean) => void;
  onStatusChange: (next: ListingStatus) => void;
  confirmAction: (opts: {
    title: string;
    message: React.ReactNode;
    onConfirm: () => Promise<void>;
    successMsg: string;
    errorMsg: string;
  }) => void;
  loadLandlordContact: (uid: string) => Promise<LandlordContact | null>;
};

export default function SideDrawer({
  open,
  onClose,
  listing,
  onVerifyToggle,
  onStatusChange,
  confirmAction,
  loadLandlordContact,
}: Props) {
  // ESC to close
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const [contact, setContact] = useState<LandlordContact | null>(null);
  const [loadingC, setLoadingC] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!open || !listing?.landlordId) return;
      setLoadingC(true);
      try {
        const c = await loadLandlordContact(listing.landlordId);
        if (!cancelled) setContact(c);
      } finally {
        if (!cancelled) setLoadingC(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [open, listing?.landlordId, loadLandlordContact]);

  /* ── Robust gallery normalization (fixes TS errors) ───────────────────── */

  const gallery = useMemo<MediaItem[]>(() => {
    if (!listing) return [];

    // photos can be: string[] | {url: string}[]
    const rawPhotos = (listing as any)?.photos ?? [];
    const photoArr = Array.isArray(rawPhotos)
      ? (rawPhotos as Array<string | { url?: string }>)
      : [];

    // videos can be: {url, poster?}[] OR a single {url, poster?} OR undefined
    const rawVideos = (listing as any)?.videos ?? (listing as any)?.video ?? [];
    const videoArr = Array.isArray(rawVideos)
      ? (rawVideos as Array<{ url?: string; poster?: string }>)
      : rawVideos && typeof rawVideos === 'object' && 'url' in rawVideos
      ? ([rawVideos] as Array<{ url?: string; poster?: string }>)
      : [];

    const imgs: MediaItem[] = photoArr
      .map((p) => {
        const url = typeof p === 'string' ? p : p?.url;
        return url ? ({ type: 'image' as const, url, thumb: url } as MediaItem) : null;
      })
      .filter((item): item is MediaItem => item !== null);

    const vids: MediaItem[] = videoArr
      .map((v) =>
        v?.url ? ({ type: 'video' as const, url: v.url, thumb: v.poster ?? v.url } as MediaItem) : null
      )
      .filter((item): item is MediaItem => item !== null);

    return [...imgs, ...vids];
  }, [listing]);

  const hasMedia = gallery.length > 0;
  const [activeIdx, setActiveIdx] = useState(0);
  const active = gallery[activeIdx] || null;

  // Reset when listing changes
  useEffect(() => setActiveIdx(0), [listing?.id]);

  // Fit mode for hero media (no inner scrollbars)
  const [fit, setFit] = useState<'cover' | 'contain'>('cover');
  const objCls = fit === 'cover' ? 'object-cover' : 'object-contain';

  // zoom / large player
  const [zoom, setZoom] = useState(false);

  if (!open || !listing) return null;

  return (
    <div className="fixed inset-0 z-[120] flex items-start justify-center">
      {/* backdrop */}
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />

      {/* 90% viewport width, whole thing scrollable by columns, not the hero itself */}
      <div
        className="relative z-[121] mt-6 mb-6 w-[90vw] max-w-[1400px] h-[95%] bg-white shadow-2xl rounded-2xl border border-[var(--color-hover-blue)] overflow-hidden"
        role="dialog"
        aria-modal="true"
      >
        {/* header */}
        <div className="flex items-center justify-between border-b border-[var(--color-light-blue)] px-5 py-4">
          <h3 className="text-lg font-semibold text-[var(--color-dark-gray)]">Listing preview</h3>
          <div className="flex items-center gap-2">
            {/* Fit toggle */}
            <button
              className="rounded-full border border-[var(--color-hover-blue)] px-3 py-1 text-xs text-[var(--color-royal-blue)] hover:bg-[var(--color-light-blue)]"
              onClick={() => setFit((f) => (f === 'cover' ? 'contain' : 'cover'))}
              title="Toggle fit"
              type="button"
            >
              Fit: {fit}
            </button>
            <button
              className="rounded-full p-1 hover:bg-black/5 text-[var(--color-medium-gray)]"
              onClick={onClose}
              aria-label="Close"
              type="button"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* grid body */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-0">
          {/* left: details (scrollable) */}
          <div className="p-5 lg:p-6 overflow-y-auto max-h-[calc(100vh-200px)]">
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <h4 className="text-xl font-semibold truncate">{listing.title || '—'}</h4>
                <div className="mt-1 text-xs text-[var(--color-medium-gray)]">{listing.id}</div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {{
                    active: <Badge color="green">active</Badge>,
                    inactive: <Badge color="gray">inactive</Badge>,
                    pending: <Badge color="amber">pending</Badge>,
                    draft: <Badge color="gray">draft</Badge>,
                  }[listing.status] || <Badge color="gray">{listing.status}</Badge>}
                  {listing.isVerified ? (
                    <Badge color="green">verified</Badge>
                  ) : (
                    <Badge color="gray">unverified</Badge>
                  )}
                </div>
              </div>
            </div>

            {/* property facts */}
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <Fact label="Landlord">{listing.landlordId || '—'}</Fact>
              <Fact label="Price / year">
                {typeof listing.pricePerYear === 'number'
                  ? new Intl.NumberFormat('en-NG', {
                      style: 'currency',
                      currency: 'NGN',
                      maximumFractionDigits: 0,
                    }).format(listing.pricePerYear)
                  : '—'}
              </Fact>
              <Fact label="Room type">{listing.roomType || '—'}</Fact>
              <Fact label="Created">
                {'toDate' in (listing.createdAt || {})
                  ? (listing.createdAt as any).toDate().toLocaleString()
                  : '—'}
              </Fact>
              <div className="sm:col-span-2">
                <Fact label="Location">
                  {[listing.campus, listing.locationArea, listing.state].filter(Boolean).join(' • ') || '—'}
                </Fact>
              </div>
            </div>

            {/* landlord contact */}
            <div className="mt-6 rounded-xl border border-[var(--color-light-blue)] p-3">
              <div className="mb-2 text-sm font-semibold">Landlord contact</div>
              {loadingC ? (
                <div className="text-sm text-[var(--color-medium-gray)]">Loading…</div>
              ) : contact ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <Fact label="Name">{contact.displayName || '—'}</Fact>
                  <Fact label="Phone">
                    {contact.phone ? (
                      <a href={`tel:${contact.phone}`} className="text-[var(--color-royal-blue)] underline">
                        {contact.phone}
                      </a>
                    ) : (
                      '—'
                    )}
                  </Fact>
                  <div className="sm:col-span-2">
                    <Fact label="Email">
                      {contact.email ? (
                        <a href={`mailto:${contact.email}`} className="text-[var(--color-royal-blue)] underline">
                          {contact.email}
                        </a>
                      ) : (
                        '—'
                      )}
                    </Fact>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-[var(--color-medium-gray)]">No contact found.</div>
              )}
            </div>

            {/* actions */}
            <div className="mt-6 flex flex-wrap items-center gap-2">
              {listing.isVerified ? (
                <button
                  className="rounded-full border border-[var(--color-hover-blue)] px-4 py-1.5 text-sm text-[var(--color-royal-blue)] hover:bg-[var(--color-light-blue)]"
                  onClick={() =>
                    confirmAction({
                      title: 'Unverify this listing?',
                      message: (
                        <>
                          <strong>{listing.title || listing.id}</strong> will be marked as <strong>unverified</strong>.
                        </>
                      ),
                      onConfirm: async () => onVerifyToggle(false),
                      successMsg: 'Listing marked as unverified.',
                      errorMsg: 'Failed to update verification.',
                    })
                  }
                  type="button"
                >
                  Unverify
                </button>
              ) : (
                <button
                  className="rounded-full bg-[var(--color-periwinkle)] px-4 py-1.5 text-sm text-white hover:opacity-95"
                  onClick={() =>
                    confirmAction({
                      title: 'Verify this listing?',
                      message: (
                        <>
                          <strong>{listing.title || listing.id}</strong> will be marked as <strong>verified</strong>.
                        </>
                      ),
                      onConfirm: async () => onVerifyToggle(true),
                      successMsg: 'Listing verified.',
                      errorMsg: 'Failed to verify listing.',
                    })
                  }
                  type="button"
                >
                  Verify
                </button>
              )}

              <select
                className="rounded-full border border-[var(--color-hover-blue)] px-2 py-1.5 text-xs"
                value={listing.status}
                onChange={(e) => {
                  const next = e.target.value as ListingStatus;
                  confirmAction({
                    title: 'Change status?',
                    message: (
                      <>
                        Change <strong>{listing.title || listing.id}</strong> to <strong>{next}</strong>?
                      </>
                    ),
                    onConfirm: async () => onStatusChange(next),
                    successMsg: 'Status updated.',
                    errorMsg: 'Failed to update status.',
                  });
                }}
              >
                <option value="active">active</option>
                <option value="inactive">inactive</option>
                <option value="pending">pending</option>
                <option value="draft">draft</option>
              </select>
            </div>
          </div>

          {/* right: media column (scrollable column, hero itself not scrollable) */}
          <div className="border-l border-[var(--color-light-blue)] bg-white overflow-y-auto max-h-[calc(100vh-200px)]">
            {/* hero */}
            <div className="p-4 lg:p-5">
              <div
                className={`relative w-full aspect-[4/5] lg:aspect-[3/4] bg-[var(--color-light-blue)] rounded-xl overflow-hidden ${
                  active?.type === 'image' ? 'cursor-zoom-in' : 'cursor-pointer'
                }`}
                onClick={() => hasMedia && setZoom(true)}
                title={hasMedia ? 'Click to enlarge' : undefined}
              >
                {!hasMedia ? (
                  <div className="flex h-full w-full items-center justify-center text-sm text-[var(--color-medium-gray)]">
                    No media
                  </div>
                ) : active?.type === 'image' ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={active.url} alt="preview" className={`h-full w-full ${objCls}`} />
                ) : (
                  <video src={active.url} controls className={`h-full w-full ${objCls} bg-black`} playsInline />
                )}

                {active?.type === 'video' && (
                  <div className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-1 text-xs text-white">Video</div>
                )}
              </div>
            </div>

            {/* thumbs */}
            {hasMedia && (
              <div className="px-4 pb-5 lg:px-5">
                <div className="flex flex-wrap gap-2">
                  {gallery.map((m, i) => (
                    <button
                      key={`${m.type}-${i}`}
                      className={`relative h-16 w-20 rounded-lg overflow-hidden border ${
                        i === activeIdx ? 'border-[var(--color-periwinkle)]' : 'border-[var(--color-light-blue)]'
                      }`}
                      onClick={() => setActiveIdx(i)}
                      title={m.type === 'video' ? 'Video' : 'Image'}
                      type="button"
                    >
                      {m.type === 'image' ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.thumb} alt={`thumb-${i}`} className="h-full w-full object-cover" />
                      ) : (
                        <>
                          <video src={m.thumb} className="h-full w-full object-cover bg-black" muted />
                          <PlayCircle className="absolute right-1 bottom-1 w-5 h-5 text-white drop-shadow" />
                        </>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* fullscreen zoom / large player */}
      {zoom && hasMedia && active && (
        <div className="fixed inset-0 z-[130]">
          <div className="absolute inset-0 bg-black/80" />
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <button
              className="absolute right-4 top-4 rounded-full p-2 text-white/90 hover:bg-white/10"
              onClick={() => setZoom(false)}
              aria-label="Close zoom"
              type="button"
            >
              <X className="w-6 h-6" />
            </button>

            {active.type === 'image' ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={active.url} alt="zoom" className="max-h-[90vh] max-w-[90vw] object-contain" />
            ) : (
              <video src={active.url} controls autoPlay className="max-h-[90vh] max-w-[90vw] bg-black" playsInline />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
