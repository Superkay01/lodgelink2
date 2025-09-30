// components/admin/listings/BulkBar.tsx
'use client';

import { PillButton } from './ui';
import type { ListingStatus } from './types';

export default function BulkBar({
  selectedCount,
  onVerify,
  onUnverify,
  onBulkStatus,
  onClear,
}: {
  selectedCount: number;
  onVerify: () => void;
  onUnverify: () => void;
  onBulkStatus: (s: ListingStatus) => void;
  onClear: () => void;
}) {
  if (selectedCount <= 0) return null;
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-hover-blue)] bg-[var(--color-light-blue)] px-3 py-2 text-sm">
      <div>
        Selected: <b>{selectedCount}</b>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <PillButton variant="success" onClick={onVerify}>
          Verify
        </PillButton>
        <PillButton variant="outline" onClick={onUnverify}>
          Unverify
        </PillButton>
        <select
          className="rounded-full border border-[var(--color-hover-blue)] px-2 py-1.5 text-xs"
          onChange={(e) => {
            const next = e.target.value as ListingStatus;
            if (!next) return;
            onBulkStatus(next);
            e.currentTarget.value = '';
          }}
          defaultValue=""
        >
          <option value="" disabled>
            Set status…
          </option>
          <option value="active">active</option>
          <option value="inactive">inactive</option>
          <option value="pending">pending</option>
          <option value="draft">draft</option>
        </select>
        <PillButton variant="outline" onClick={onClear}>
          Clear
        </PillButton>
      </div>
    </div>
  );
}
