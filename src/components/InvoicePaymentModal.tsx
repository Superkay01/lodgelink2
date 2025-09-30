'use client';

import { useState } from 'react';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '@/app/lib/firebase'; // ensure storage is exported in your firebase init

type Props = {
  open: boolean;
  onClose: () => void;
  invoice: { _id: string; amount: number; dueDate?: string } | null;
  user: { id: string; email: string };
  onSubmitted?: (submission: any) => void;
};

export default function InvoicePaymentModal({ open, onClose, invoice, user, onSubmitted }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [transferRef, setTransferRef] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const bankName = process.env.NEXT_PUBLIC_BANK_NAME ?? 'GTBank';
  const accountName = process.env.NEXT_PUBLIC_ACCOUNT_NAME ?? 'LodgeLink Ltd';
  const accountNumber = process.env.NEXT_PUBLIC_ACCOUNT_NUMBER ?? '0000000000';

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); } catch {}
  };

  if (!open || !invoice) return null;

  const submitProof = async () => {
    if (!file) { alert('Please upload your transfer screenshot.'); return; }
    setSubmitting(true);
    try {
      // 1) Upload screenshot to Firebase Storage
      const path = `payment_proofs/${user.id}/${invoice._id}-${Date.now()}-${file.name}`;
      const storageRef = ref(storage, path);
      await uploadBytes(storageRef, file);
      const proofUrl = await getDownloadURL(storageRef);

      // 2) Create Pending Admin Review record
      const res = await fetch('/api/transfer-payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceId: invoice._id,
          amount: invoice.amount,
          userId: user.id,
          email: user.email,
          proofUrl,
          transferRef
        })
      });

      if (!res.ok) throw new Error('Failed to submit payment proof');
      const data = await res.json();
      onSubmitted?.(data.payment);
      alert('Proof submitted. We’ll approve it after admin review.');
      onClose();
    } catch (e) {
      console.error(e);
      alert('Upload failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
        <h3 className="text-xl font-semibold">Pay by Bank Transfer</h3>
        <p className="text-sm text-gray-600 mb-4">Transfer the invoice amount to the account below, then upload your screenshot.</p>

        <div className="rounded-xl border p-4 space-y-2">
          <Row label="Bank" value={bankName} />
          <Row label="Account Name" value={accountName} />
          <div className="flex items-center justify-between">
            <span className="font-medium">Account Number</span>
            <div className="flex items-center gap-2">
              <span className="font-mono tracking-wider">{accountNumber}</span>
              <button className="text-xs underline" onClick={() => copy(accountNumber)}>Copy</button>
            </div>
          </div>
          <Row label="Amount" value={`₦${(invoice.amount ?? 0).toLocaleString()}`} />
        </div>

        <label className="block mt-4 text-sm font-medium">Transfer Reference (optional)</label>
        <input
          value={transferRef}
          onChange={(e) => setTransferRef(e.target.value)}
          className="mt-1 w-full rounded-lg border p-2"
          placeholder="e.g., 1234-WEMA-ABCD"
        />

        <label className="block mt-4 text-sm font-medium">Upload Screenshot</label>
        <input
          type="file"
          accept="image/*"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="mt-1 w-full rounded-lg border p-2"
        />

        <div className="mt-6 flex justify-end gap-3">
          <button className="px-4 py-2 rounded-lg border" onClick={onClose} disabled={submitting}>Cancel</button>
          <button
            className={`px-4 py-2 rounded-lg text-white ${submitting ? 'bg-gray-400' : 'bg-green-600 hover:bg-green-500'}`}
            onClick={submitProof}
            disabled={submitting}
          >
            {submitting ? 'Submitting...' : 'Submit Proof'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="font-medium">{label}</span>
      <span>{value}</span>
    </div>
  );
}
