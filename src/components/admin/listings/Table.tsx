'use client';

import React from 'react';
import type { Listing, ListingStatus } from './types';

type Props = {
  loading: boolean;
  pageRows: Listing[];
  sel: Record<string, boolean>;
  setSel: (next: Record<string, boolean>) => void;
  onVerifyToggle: (l: Listing, value: boolean) => void;
  onStatusChange: (l: Listing, next: ListingStatus) => void;
  onOpen: (l: Listing) => void;
  onPreview: (l: Listing) => void;
  page: number;
  setPage: (n: number) => void;
  totalPages: number;
  pageSize: number;
  filteredTotal: number;
  toggleAllOnPage: () => void;
};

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

export default function Table({
  loading,
  pageRows,
  sel,
  setSel,
  onVerifyToggle,
  onStatusChange,
  onOpen,
  onPreview,
  page,
  setPage,
  totalPages,
  pageSize,
  filteredTotal,
  toggleAllOnPage,
}: Props) {
  const toggleOne = (id: string) => setSel({ ...sel, [id]: !sel[id] });

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="bg-[var(--color-light-blue)] text-left">
            <th className="px-3 py-2 w-10">
              <input
                type="checkbox"
                aria-label="Select all"
                onChange={toggleAllOnPage}
                checked={pageRows.length > 0 && pageRows.every((r) => sel[r.id])}
              />
            </th>
            <th className="px-3 py-2 w-[84px]">Photo</th>
            <th className="px-3 py-2">Title</th>
            <th className="px-3 py-2">Landlord</th>
            <th className="px-3 py-2">Campus / Area / State</th>
            <th className="px-3 py-2">Room</th>
            <th className="px-3 py-2 text-right">Price/yr</th>
            <th className="px-3 py-2">Status</th>
            <th className="px-3 py-2 text-center">Verified</th>
            <th className="px-3 py-2">Listed On</th>
            <th className="px-3 py-2 text-right">Actions</th>
          </tr>
        </thead>

        <tbody>
          {loading && (
            <tr>
              <td colSpan={11} className="px-3 py-6 text-center text-[var(--color-medium-gray)]">
                Loading…
              </td>
            </tr>
          )}

          {!loading && pageRows.length === 0 && (
            <tr>
              <td colSpan={11} className="px-3 py-10 text-center text-[var(--color-medium-gray)]">
                No listings found
              </td>
            </tr>
          )}

          {pageRows.map((l) => {
            const loc = [l.campus, l.locationArea, l.state].filter(Boolean).join(' • ') || '—';
            const thumb = l.photos?.[0]?.url || l.videos?.[0]?.url || '';

            return (
              <tr key={l.id} className="border-t border-[var(--color-light-blue)]">
                <td className="px-3 py-2 align-top">
                  <input
                    type="checkbox"
                    checked={!!sel[l.id]}
                    onChange={() => toggleOne(l.id)}
                    aria-label={`Select ${l.title || l.id}`}
                  />
                </td>

                {/* thumbnail column */}
                <td className="px-3 py-2 align-top">
                  <div className="h-14 w-20 overflow-hidden rounded-md bg-[var(--color-light-blue)]">
                    {thumb ? (
                      l.videos?.length
                        ? (
                          <video src={thumb} className="h-full w-full object-cover" muted />
                        )
                        : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={thumb} alt="" className="h-full w-full object-cover" />
                        )
                    ) : (
                      <div className="h-full w-full text-[10px] text-[var(--color-medium-gray)] flex items-center justify-center">
                        No media
                      </div>
                    )}
                  </div>
                </td>

                <td className="px-3 py-2 align-top">
                  <div className="font-medium">{l.title || '—'}</div>
                  <div className="text-xs text-[var(--color-medium-gray)]">{l.id}</div>
                </td>

                <td className="px-3 py-2 align-top">{l.landlordId || '—'}</td>
                <td className="px-3 py-2 align-top">{loc}</td>
                <td className="px-3 py-2 align-top">{l.roomType || '—'}</td>

                <td className="px-3 py-2 align-top text-right">
                  {typeof l.pricePerYear === 'number'
                    ? new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(
                        l.pricePerYear
                      )
                    : '—'}
                </td>

                <td className="px-3 py-2 align-top">
                  {{
                    active: <Badge color="green">active</Badge>,
                    inactive: <Badge color="gray">inactive</Badge>,
                    pending: <Badge color="amber">pending</Badge>,
                    draft: <Badge color="gray">draft</Badge>,
                  }[l.status] || <Badge color="gray">{l.status}</Badge>}
                </td>

                <td className="px-3 py-2 align-top text-center">
                  {l.isVerified ? <Badge color="green">yes</Badge> : <Badge color="gray">no</Badge>}
                </td>

                <td className="px-3 py-2 align-top">
                  {'toDate' in (l.createdAt || {})
                    ? (l.createdAt as any).toDate().toLocaleDateString()
                    : '—'}
                </td>

                <td className="px-3 py-2 align-top">
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {l.isVerified ? (
                      <button
                        className="rounded-full border border-[var(--color-hover-blue)] px-3 py-1 text-xs text-[var(--color-royal-blue)] hover:bg-[var(--color-light-blue)]"
                        onClick={() => onVerifyToggle(l, false)}
                      >
                        Unverify
                      </button>
                    ) : (
                      <button
                        className="rounded-full bg-[var(--color-periwinkle)] px-3 py-1 text-xs text-white hover:opacity-95"
                        onClick={() => onVerifyToggle(l, true)}
                      >
                        Verify
                      </button>
                    )}

                    <select
                      className="rounded-full border border-[var(--color-hover-blue)] px-2 py-1 text-xs"
                      value={l.status}
                      onChange={(e) => onStatusChange(l, e.target.value as ListingStatus)}
                    >
                      <option value="active">active</option>
                      <option value="inactive">inactive</option>
                      <option value="pending">pending</option>
                      <option value="draft">draft</option>
                    </select>

                    <button
                      className="rounded-full border border-[var(--color-hover-blue)] px-3 py-1 text-xs hover:bg-[var(--color-light-blue)]"
                      onClick={() => onOpen(l)}
                    >
                      Open
                    </button>
                    <button
                      className="rounded-full border border-[var(--color-hover-blue)] px-3 py-1 text-xs hover:bg-[var(--color-light-blue)]"
                      onClick={() => onPreview(l)}
                    >
                      Preview
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* footer / paging */}
      <div className="flex items-center justify-between mt-3 text-xs text-[var(--color-medium-gray)]">
        <div>
          Showing <b>{Math.min(page * pageSize, filteredTotal)}</b> of <b>{filteredTotal}</b>
        </div>
        <div className="flex items-center gap-2">
          <button
            className="rounded border px-2 py-1 disabled:opacity-50"
            onClick={() => page > 1 && setPage(page - 1)}
            disabled={page <= 1}
          >
            Prev
          </button>
          <div>
            Page <b>{page}</b> / {Math.max(1, totalPages)}
          </div>
          <button
            className="rounded border px-2 py-1 disabled:opacity-50"
            onClick={() => page < totalPages && setPage(page + 1)}
            disabled={page >= totalPages}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
