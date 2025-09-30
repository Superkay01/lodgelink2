"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { onAuthStateChanged } from "firebase/auth";
import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";
import { auth, db } from "@/app/lib/firebase";
import { motion, AnimatePresence } from "framer-motion";
import { CreditCard, Download, Loader2, Lock, Wallet, X, Upload, Copy } from "lucide-react";

/**
 * Student Rent & Payment Management Page (Bank transfer focused)
 *
 * Features:
 * - Overview (outstanding, next due, lease info)
 * - Open invoices list
 * - Payment history
 * - Bank transfer modal: shows multiple bank accounts, generates a reference, uploads receipt
 * - On receipt submission: creates a pending record and **notifies landlord + admins** for review
 *
 * Collections used (suggested):
 * - leases/{id}
 * - invoices/{id}
 * - payments/{id}
 * - bankTransferSubmissions/{id}
 * - notifications/{id}  // {recipientId, type, title, body, link, status, createdAt}
 */

type Lease = {
  id: string;
  tenantId: string;
  listingId: string; // used to resolve landlordId for notifications
  startDate?: Timestamp;
  endDate?: Timestamp;
  rentPerPeriod?: number;
  period?: "monthly" | "annually" | string;
  currency?: string; // e.g., "NGN"
  depositDue?: number;
  status?: string;
};

type Invoice = {
  id: string;
  leaseId: string;
  tenantId: string;
  amount: number;
  currency: string;
  dueDate?: Timestamp;
  status: "open" | "paid" | "overdue" | string;
  createdAt?: Timestamp;
};

type Payment = {
  id: string;
  tenantId: string;
  leaseId: string;
  invoiceId?: string;
  amount: number;
  currency: string;
  method: string; // "card" | "bank_transfer"
  gateway?: string; // "manual" for transfer
  status: "succeeded" | "pending" | "failed" | string;
  ref?: string; // gateway or bank reference
  createdAt?: Timestamp;
};

type UserMeta = { name?: string; email?: string; phone?: string };

function naira(n: number | undefined) {
  if (!n && n !== 0) return "—";
  try {
    return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(n);
  } catch {
    return `₦${(n || 0).toLocaleString()}`;
  }
}

function tsToDate(ts?: Timestamp | null) {
  if (!ts) return undefined;
  return new Date(ts.seconds * 1000);
}

export default function StudentRentPayments() {
  const [uid, setUid] = useState<string | null>(null);
  const [userMeta, setUserMeta] = useState<UserMeta | null>(null);

  const [leases, setLeases] = useState<Lease[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Pay modal state (BANK TRANSFER FOCUS)
  const [showPay, setShowPay] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [customAmount, setCustomAmount] = useState<string>("");

  // Bank transfer specifics (MULTI-ACCOUNT)
  const BANK_ACCOUNTS = [
    { bank: "Wema Bank", accountNumber: "0278644274", accountName: "Oluwakayode Akinkunmi Adegbesan" },
    { bank: "Access Bank", accountNumber: "1831202724", accountName: "Oluwakayode Akinkunmi Adegbesan" },
  ];
  const [bankNote, setBankNote] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
  const [bankRef, setBankRef] = useState<string | null>(null);

  // Auth bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!u) {
        setUid(null);
        setLeases([]);
        setInvoices([]);
        setPayments([]);
        setUserMeta(null);
        setLoading(false);
        return;
      }
      setUid(u.uid);
      try {
        const us = await getDoc(doc(db, "users", u.uid));
        if (us.exists()) {
          const d = us.data() as any;
          setUserMeta({ name: d.name, email: d.email, phone: d.phone });
        }
      } catch {}
    });
    return () => unsub();
  }, []);

  // Subscriptions
  useEffect(() => {
    if (!uid) return;
    setLoading(true);
    setError(null);

    const qLeases = query(collection(db, "leases"), where("tenantId", "==", uid), where("status", "in", ["active", "pending"]))
    const qInvoices = query(collection(db, "invoices"), where("tenantId", "==", uid), orderBy("createdAt", "desc"), limit(120));
    const qPayments = query(collection(db, "payments"), where("tenantId", "==", uid), orderBy("createdAt", "desc"), limit(120));

    const unsubA = onSnapshot(qLeases, (snap) => {
      const rows: Lease[] = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      setLeases(rows);
    });

    const unsubB = onSnapshot(qInvoices, (snap) => {
      const rows: Invoice[] = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      setInvoices(rows);
    });

    const unsubC = onSnapshot(qPayments, (snap) => {
      const rows: Payment[] = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      setPayments(rows);
      setLoading(false);
    }, (err) => {
      setError(err.message);
      setLoading(false);
    });

    return () => { unsubA(); unsubB(); unsubC(); };
  }, [uid]);

  const activeLease = useMemo(() => leases.find((l) => l.status === "active") || leases[0], [leases]);
  const openInvoices = useMemo(() => invoices.filter((i) => i.status === "open" || i.status === "overdue"), [invoices]);
  const nextDue = useMemo(() => {
    const sorted = [...openInvoices].sort((a,b) => (a.dueDate?.seconds||0) - (b.dueDate?.seconds||0));
    return sorted[0];
  }, [openInvoices]);
  const outstanding = useMemo(() => openInvoices.reduce((sum, i) => sum + (i.amount || 0), 0), [openInvoices]);

  function openPayModal(inv?: Invoice) {
    setSelectedInvoice(inv || nextDue || null);
    setCustomAmount(inv?.amount ? String(inv.amount) : "");
    setShowPay(true);
  }

  function generateBankRef() {
    const inv = selectedInvoice || nextDue || null;
    const short = inv ? inv.id.slice(-6).toUpperCase() : "GEN";
    const r = `LL-${short}-${Date.now().toString().slice(-6)}`;
    setBankRef(r);
    return r;
  }

  async function submitBankTransfer() {
    if (!uid || !activeLease) return;
    const invoice = selectedInvoice || nextDue || null;
    const amount = Number(customAmount || invoice?.amount || 0);
    if (!amount || amount <= 0) return alert("Enter a valid amount");
    if (!receiptFile) return alert("Please upload your payment receipt screenshot or PDF");

    try {
      setIsUploadingReceipt(true);
      const storage = getStorage();
      const refPath = `receipts/${uid}/${Date.now()}-${receiptFile.name}`;
      const sref = storageRef(storage, refPath);
      await uploadBytes(sref, receiptFile);
      const url = await getDownloadURL(sref);

      const refCode = bankRef || generateBankRef();

      // Create submission doc
      const submissionRef = await addDoc(collection(db, "bankTransferSubmissions"), {
        tenantId: uid,
        leaseId: activeLease.id,
        invoiceId: invoice?.id || null,
        amount,
        currency: activeLease.currency || "NGN",
        bankRef: refCode,
        receiptUrl: url,
        note: bankNote || "",
        status: "pending", // admin/landlord will verify later
        createdAt: serverTimestamp(),
      });

      // Pending payment record for visibility
      await addDoc(collection(db, "payments"), {
        tenantId: uid,
        leaseId: activeLease.id,
        invoiceId: invoice?.id || null,
        amount,
        currency: activeLease.currency || "NGN",
        method: "bank_transfer",
        gateway: "manual",
        status: "pending",
        ref: refCode,
        createdAt: serverTimestamp(),
      });

      // === Notify Landlord & Admins ===
      try {
        // Resolve landlordId from the listing referenced by the lease
        let landlordId: string | null = null;
        if (activeLease.listingId) {
          const listingSnap = await getDoc(doc(db, "listings", activeLease.listingId));
          if (listingSnap.exists()) {
            const ld = listingSnap.data() as any;
            landlordId = ld.landlordId || null;
          }
        }

        const title = "New Bank Transfer Receipt";
        const body = `A tenant submitted a receipt (Ref: ${refCode}) for ${amount.toLocaleString()} NGN.`;
        const link = `/dashboard/admin/receipts?id=${submissionRef.id}`;

        const writes: Promise<any>[] = [];
        if (landlordId) {
          writes.push(addDoc(collection(db, "notifications"), {
            recipientId: landlordId,
            type: "bank_transfer_receipt",
            title,
            body,
            link,
            status: "unread",
            createdAt: serverTimestamp(),
          }));
        }

        // Notify admins (role == 'admin')
        const adminsSnap = await getDocs(query(collection(db, "users"), where("role", "==", "admin")));
        adminsSnap.forEach((a) => {
          writes.push(addDoc(collection(db, "notifications"), {
            recipientId: a.id,
            type: "bank_transfer_receipt",
            title,
            body,
            link,
            status: "unread",
            createdAt: serverTimestamp(),
          }));
        });

        await Promise.all(writes);
      } catch (e) {
        console.warn("notification error", e);
      }

      alert("Receipt submitted. Landlord & Admin have been notified for verification.");
      setIsUploadingReceipt(false);
      setShowPay(false);
      setReceiptFile(null);
      setBankNote("");
      setBankRef(null);
    } catch (e: any) {
      setIsUploadingReceipt(false);
      alert(e?.message || "Failed to submit receipt");
    }
  }

  return (
    <div className="p-6 min-h-screen bg-[var(--color-light-blue)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-royal-blue)]">Rent & Payments</h1>
          <p className="text-sm text-[var(--color-dark-gray)]">Pay by bank transfer and upload receipt for quick approval.</p>
        </div>
        <div className="hidden sm:flex items-center gap-3 text-xs text-[var(--color-medium-gray)]">
          <Lock className="w-4 h-4" /> Secured
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="bg-white rounded-xl p-5 shadow ring-1 ring-black/5">
          <div className="text-xs text-[var(--color-medium-gray)]">Outstanding Balance</div>
          <div className="text-2xl font-extrabold mt-1 text-[var(--color-bright-green)]">{naira(outstanding)}</div>
          <button onClick={() => openPayModal()} className="mt-4 bg-[var(--color-steel-blue)] text-white px-4 py-2 rounded-lg hover:bg-[var(--color-medium-blue)] cursor-pointer">
            Pay Now
          </button>
        </div>
        <div className="bg-white rounded-xl p-5 shadow ring-1 ring-black/5">
          <div className="text-xs text-[var(--color-medium-gray)]">Next Due</div>
          <div className="mt-1 text-[var(--color-dark-gray)] font-semibold">
            {nextDue ? naira(nextDue.amount) : "No upcoming invoice"}
          </div>
          <div className="text-xs text-[var(--color-medium-gray)] mt-1">
            {nextDue?.dueDate ? tsToDate(nextDue.dueDate)?.toLocaleDateString() : "—"}
          </div>
        </div>
        <div className="bg-white rounded-xl p-5 shadow ring-1 ring-black/5">
          <div className="text-xs text-[var(--color-medium-gray)]">Current Lease</div>
          <div className="mt-1 text-[var(--color-dark-gray)] font-semibold">{activeLease ? (activeLease.period || "—") : "—"}</div>
          <div className="text-xs text-[var(--color-medium-gray)] mt-1">{activeLease ? naira(activeLease.rentPerPeriod || 0) : "—"} / {activeLease?.period || "period"}</div>
        </div>
      </div>

      {/* Open Invoices */}
      <div className="bg-white rounded-xl p-5 shadow ring-1 ring-black/5 mb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-[var(--color-dark-gray)]">Open Invoices</h2>
        </div>
        {openInvoices.length === 0 ? (
          <div className="text-sm text-[var(--color-medium-gray)]">You have no open invoices.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-[var(--color-medium-gray)]">
                  <th className="py-2 pr-4">Invoice</th>
                  <th className="py-2 pr-4">Due Date</th>
                  <th className="py-2 pr-4">Amount</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4"></th>
                </tr>
              </thead>
              <tbody>
                {openInvoices.map((inv) => (
                  <tr key={inv.id} className="border-t">
                    <td className="py-3 pr-4">#{inv.id.slice(-6).toUpperCase()}</td>
                    <td className="py-3 pr-4">{inv.dueDate ? tsToDate(inv.dueDate)?.toLocaleDateString() : "—"}</td>
                    <td className="py-3 pr-4 font-medium">{naira(inv.amount)}</td>
                    <td className="py-3 pr-4">
                      <span className={`px-2 py-1 rounded-full text-xs ${inv.status === "overdue" ? "bg-red-50 text-red-700" : "bg-yellow-50 text-yellow-800"}`}>
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <button onClick={() => openPayModal(inv)} className="bg-[var(--color-steel-blue)] text-white px-3 py-1.5 rounded-lg hover:bg-[var(--color-medium-blue)] cursor-pointer">Pay</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment History */}
      <div className="bg-white rounded-xl p-5 shadow ring-1 ring-black/5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-[var(--color-dark-gray)]">Payment History</h2>
        </div>
        {payments.length === 0 ? (
          <div className="text-sm text-[var(--color-medium-gray)]">No payments yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-[var(--color-medium-gray)]">
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Amount</th>
                  <th className="py-2 pr-4">Method</th>
                  <th className="py-2 pr-4">Gateway</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Reference</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-t">
                    <td className="py-3 pr-4">{p.createdAt ? tsToDate(p.createdAt)?.toLocaleString() : "—"}</td>
                    <td className="py-3 pr-4 font-medium">{naira(p.amount)}</td>
                    <td className="py-3 pr-4">{p.method || "—"}</td>
                    <td className="py-3 pr-4">{p.gateway || "—"}</td>
                    <td className="py-3 pr-4">
                      <span className={`px-2 py-1 rounded-full text-xs ${p.status === "succeeded" ? "bg-green-50 text-green-700" : p.status === "pending" ? "bg-yellow-50 text-yellow-800" : "bg-red-50 text-red-700"}`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs">{p.ref || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* PAY MODAL (Bank Transfer) */}
      <AnimatePresence>
        {showPay && (
          <motion.div className="fixed inset-0 z-50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/60" onClick={() => setShowPay(false)} />
            <motion.div className="relative z-10 w-[100vw] h-[100dvh] bg-white overflow-y-auto"
              initial={{ scale: 0.98 }} animate={{ scale: 1 }} exit={{ scale: 0.98 }}>

              {/* Sticky header */}
              <div className="sticky top-0 bg-white/90 backdrop-blur border-b p-4 flex items-center justify-between">
                <div className="font-semibold text-[var(--color-dark-gray)]">Bank Transfer</div>
                <button onClick={() => setShowPay(false)} className="p-2 hover:bg-black/5 rounded cursor-pointer" title="Close">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="max-w-2xl mx-auto p-4 sm:p-6">
                {/* Selected invoice */}
                <div className="bg-[var(--color-light-blue)] rounded-xl p-4 ring-1 ring-black/5">
                  <div className="text-sm text-[var(--color-medium-gray)]">Selected Invoice</div>
                  <div className="mt-1 text-[var(--color-dark-gray)] font-semibold">
                    {selectedInvoice ? `#${selectedInvoice.id.slice(-6).toUpperCase()}` : (nextDue ? `#${nextDue.id.slice(-6).toUpperCase()}` : "—")}
                  </div>
                  <div className="text-xs text-[var(--color-medium-gray)]">
                    Due: {selectedInvoice?.dueDate ? tsToDate(selectedInvoice.dueDate)?.toLocaleDateString() : (nextDue?.dueDate ? tsToDate(nextDue.dueDate)?.toLocaleDateString() : "—")}
                  </div>
                </div>

                {/* Amount */}
                <div className="mt-6">
                  <label className="text-sm font-medium text-[var(--color-dark-gray)]">Amount (NGN)</label>
                  <input
                    inputMode="numeric"
                    className="mt-1 w-full border rounded-lg px-3 py-2"
                    placeholder={String(selectedInvoice?.amount || nextDue?.amount || 0)}
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                  />
                  <div className="text-xs text-[var(--color-medium-gray)] mt-1">Leave blank to pay full invoice amount.</div>
                </div>

                {/* Bank details (two accounts) */}
                <div className="mt-6 bg-white rounded-xl p-4 ring-1 ring-black/5 space-y-4">
                  <div className="text-sm font-semibold text-[var(--color-dark-gray)]">Transfer to:</div>
                  {BANK_ACCOUNTS.map((acc, idx) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                      <div>
                        <div className="text-[var(--color-medium-gray)]">Bank</div>
                        <div className="font-medium">{acc.bank}</div>
                      </div>
                      <div>
                        <div className="text-[var(--color-medium-gray)]">Account Name</div>
                        <div className="font-medium">{acc.accountName}</div>
                      </div>
                      <div className="sm:col-span-1 flex items-center gap-2">
                        <div className="flex-1">
                          <div className="text-[var(--color-medium-gray)]">Account Number</div>
                          <div className="font-mono font-semibold text-lg">{acc.accountNumber}</div>
                        </div>
                        <button onClick={() => navigator.clipboard.writeText(acc.accountNumber)} className="inline-flex items-center gap-1 px-2 py-1 rounded border hover:bg-black/5 text-xs cursor-pointer">
                          <Copy className="w-4 h-4" /> Copy
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Bank reference + note */}
                <div className="mt-6">
                  <label className="text-sm font-medium text-[var(--color-dark-gray)]">Reference (will help us verify)</label>
                  <div className="flex gap-2 mt-1">
                    <input className="flex-1 border rounded-lg px-3 py-2" value={bankRef || ""} placeholder="Click Generate"
                      onChange={(e) => setBankRef(e.target.value)} />
                    <button onClick={generateBankRef} className="px-3 py-2 rounded-lg border hover:bg-black/5 cursor-pointer">Generate</button>
                  </div>
                  <div className="text-xs text-[var(--color-medium-gray)] mt-1">Use this reference in your transfer narration if possible.</div>
                </div>

                {/* Receipt upload */}
                <div className="mt-6">
                  <label className="text-sm font-medium text:[var(--color-dark-gray)]">Upload Receipt (image or PDF)</label>
                  <input type="file" accept="image/*,application/pdf" className="mt-1 block w-full text-sm" onChange={(e) => setReceiptFile(e.target.files?.[0] || null)} />
                  <textarea className="mt-3 w-full border rounded-lg px-3 py-2 text-sm" rows={3} placeholder="Optional note (e.g., sender name, bank)" value={bankNote} onChange={(e) => setBankNote(e.target.value)} />
                </div>

                <div className="mt-8 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-[var(--color-medium-gray)]"><Upload className="w-4 h-4" /> Submit receipt for verification</div>
                  <button disabled={isUploadingReceipt} onClick={submitBankTransfer} className="inline-flex items-center gap-2 bg-[var(--color-bright-green)] text-white px-5 py-2.5 rounded-lg hover:opacity-90 disabled:opacity-60 cursor-pointer">
                    {isUploadingReceipt ? (<><Loader2 className="w-4 h-4 animate-spin" /> Uploading...</>) : (<><Wallet className="w-4 h-4" /> Submit</>)}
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
