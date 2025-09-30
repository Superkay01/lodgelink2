// components/admin/listings/FiltersBar.tsx
'use client';

import { PillButton } from './ui';

export default function FiltersBar({
  searchRaw,
  setSearchRaw,
  status,
  setStatus,
  verFilter,
  setVerFilter,
  sortKey,
  setSortKey,
  sortDir,
  setSortDir,
  pageSize,
  setPageSize,
  onExportCSV,
}: {
  searchRaw: string;
  setSearchRaw: (v: string) => void;
  status: 'all' | 'active' | 'inactive' | 'pending' | 'draft';
  setStatus: (v: 'all' | 'active' | 'inactive' | 'pending' | 'draft') => void;
  verFilter: 'all' | 'yes' | 'no';
  setVerFilter: (v: 'all' | 'yes' | 'no') => void;
  sortKey: 'createdAt' | 'price' | 'title';
  setSortKey: (v: 'createdAt' | 'price' | 'title') => void;
  sortDir: 'asc' | 'desc';
  setSortDir: (v: 'asc' | 'desc') => void;
  pageSize: number;
  setPageSize: (n: number) => void;
  onExportCSV: () => void;
}) {
  return (
    <header className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <h2 className="text-lg font-semibold">Listings</h2>
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="rounded-xl border border-[var(--color-hover-blue)] px-3 py-2"
          placeholder="Search title / landlord / campus / area / state / id"
          value={searchRaw}
          onChange={(e) => setSearchRaw(e.target.value)}
        />
        <select
          className="rounded-xl border border-[var(--color-hover-blue)] px-3 py-2"
          value={status}
          onChange={(e) => setStatus(e.target.value as any)}
        >
          <option value="all">All status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="pending">Pending</option>
          <option value="draft">Draft</option>
        </select>
        <select
          className="rounded-xl border border-[var(--color-hover-blue)] px-3 py-2"
          value={verFilter}
          onChange={(e) => setVerFilter(e.target.value as any)}
        >
          <option value="all">Any verification</option>
          <option value="yes">Verified only</option>
          <option value="no">Unverified only</option>
        </select>

        <select
          className="rounded-xl border border-[var(--color-hover-blue)] px-3 py-2"
          value={`${sortKey}:${sortDir}`}
          onChange={(e) => {
            const [k, d] = e.target.value.split(':') as any;
            setSortKey(k);
            setSortDir(d);
          }}
        >
          <option value="createdAt:desc">Newest first</option>
          <option value="createdAt:asc">Oldest first</option>
          <option value="price:desc">Price high → low</option>
          <option value="price:asc">Price low → high</option>
          <option value="title:asc">Title A → Z</option>
          <option value="title:desc">Title Z → A</option>
        </select>

        <select
          className="rounded-xl border border-[var(--color-hover-blue)] px-3 py-2"
          value={pageSize}
          onChange={(e) => setPageSize(Number(e.target.value))}
        >
          {[10, 20, 50, 100].map((n) => (
            <option key={n} value={n}>
              {n} / page
            </option>
          ))}
        </select>

        <PillButton variant="outline" onClick={onExportCSV}>
          Export CSV
        </PillButton>
      </div>
    </header>
  );
}
