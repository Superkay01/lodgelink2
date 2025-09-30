"use client";

import { useEffect, useMemo, useState } from "react";
import {
  getFirestore,
  collection,
  query as fsQuery,
  where,
  orderBy,
  limit,
  onSnapshot,
  updateDoc,
  doc,
  DocumentData,
  QueryDocumentSnapshot,
} from "firebase/firestore";
import { app } from "@/app/lib/firebase"; 

// Reflects your current schema
export type AdminPayment = {
  id: string;
  amount: string;                // "120000"
  createdAt?: any;               // Timestamp OR stringified { _seconds, _nanoseconds }
  currency?: string;             // "NGN"
  gateway?: string;              // "manual"
  invoiceId?: string;            // "inv_001"
  leaseId?: string;              // "lease_123"
  method?: string;               // "bank_transfer"
  ref?: string;                  // "LL-INV001-457812"
  status: "pending" | "approved" | "rejected";
  tenantId?: string;             // "uid_abc"
};

function parseCreatedAt(raw: any): Date | undefined {
  if (!raw) return undefined;
  try {
    // Firestore Timestamp
    if (typeof raw === "object" && typeof raw.toDate === "function") return raw.toDate();
    // Stringified `{ _seconds: 1725000100, _nanoseconds: 0 }`
    if (typeof raw === "string" && raw.includes("_seconds")) {
      // Fix unquoted keys if needed
      const safe = raw.replace(/(\w+)\s*:/g, '"$1":');
      const o = JSON.parse(safe) as { _seconds: number };
      return new Date(o._seconds * 1000);
    }
    // ISO string
    if (typeof raw === "string" && !Number.isNaN(Date.parse(raw))) return new Date(raw);
    // Millis
    if (typeof raw === "number") return new Date(raw);
  } catch {}
  return undefined;
}

export default function AdminReceiptsPage() {
  const db = useMemo(() => getFirestore(app), []);
  const [rows, setRows] = useState<AdminPayment[]>([]);
  const [status, setStatus] = useState<AdminPayment["status"]>("pending");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  useEffect(() => {
    setLoading(true);
    const ref = collection(db, "payments"); // change if your collection name differs
    const qry = fsQuery(ref, where("status", "==", status), orderBy("createdAt", "desc"), limit(25));
    const unsub = onSnapshot(qry, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as AdminPayment[];
      setRows(list);
      setCursor(snap.docs.length ? snap.docs[snap.docs.length - 1] : null);
      setLoading(false);
    });
    return () => unsub();
  }, [db, status]);

  const filtered = useMemo(() => {
    if (!q) return rows;
    const s = q.toLowerCase();
    return rows.filter((r) =>
      [r.ref, r.invoiceId, r.tenantId, r.leaseId]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(s))
    );
  }, [rows, q]);

  async function approve(id: string) {
    await updateDoc(doc(db, "payments", id), { status: "approved" });
    // TIP: A Cloud Function can listen for this and:
    // - create `tenancies` record
    // - mark the listing occupied
    // - notify both parties
  }

  async function reject(id: string) {
    await updateDoc(doc(db, "payments", id), { status: "rejected" });
  }

  return (
    <section className="rounded-2xl border border-[var(--color-hover-blue)] bg-[var(--color-white)] p-4 shadow-sm">
      <header className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold">Receipts</h2>
        <div className="flex items-center gap-2">
          <input
            className="rounded-xl border border-[var(--color-hover-blue)] px-3 py-2"
            placeholder="Search ref / invoice / tenant"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select
            className="rounded-xl border border-[var(--color-hover-blue)] px-3 py-2"
            value={status}
            onChange={(e) => setStatus(e.target.value as AdminPayment["status"])}
          >
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </header>

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-[var(--color-light-blue)] text-left">
              <th className="px-3 py-2">Ref</th>
              <th className="px-3 py-2">Invoice</th>
              <th className="px-3 py-2">Tenant</th>
              <th className="px-3 py-2 text-right">Amount (NGN)</th>
              <th className="px-3 py-2">Method</th>
              <th className="px-3 py-2">Gateway</th>
              <th className="px-3 py-2">Created</th>
              <th className="px-3 py-2 text-center">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-[var(--color-medium-gray)]">Loading…</td>
              </tr>
            )}
            {!loading && filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-[var(--color-medium-gray)]">No receipts found</td>
              </tr>
            )}
            {filtered.map((p) => {
              const dt = parseCreatedAt(p.createdAt);
              const created = dt ? dt.toLocaleString() : "—";
              const amountFmt = new Intl.NumberFormat("en-NG").format(Number(p.amount || 0));
              return (
                <tr key={p.id} className="border-t border-[var(--color-light-blue)]">
                  <td className="px-3 py-2 font-medium">{p.ref || "—"}</td>
                  <td className="px-3 py-2">{p.invoiceId || "—"}</td>
                  <td className="px-3 py-2">{p.tenantId || "—"}</td>
                  <td className="px-3 py-2 text-right">₦{amountFmt}</td>
                  <td className="px-3 py-2">{p.method || "—"}</td>
                  <td className="px-3 py-2">{p.gateway || "—"}</td>
                  <td className="px-3 py-2">{created}</td>
                  <td className="px-3 py-2 text-center space-x-2">
                    {p.status === "pending" ? (
                      <>
                        <button
                          onClick={() => approve(p.id)}
                          className="rounded-lg bg-[var(--color-bright-green)] px-3 py-1 text-[var(--color-white)]"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => reject(p.id)}
                          className="rounded-lg bg-red-500 px-3 py-1 text-white"
                        >
                          Reject
                        </button>
                      </>
                    ) : (
                      <span className="rounded-full bg-[var(--color-light-blue)] px-2 py-1 text-xs">
                        {p.status}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
