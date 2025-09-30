"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  getFirestore,
  collection,
  query as fsQuery,
  orderBy,
  onSnapshot,
  updateDoc,
  doc,
  addDoc,
  serverTimestamp,
  getDoc,
} from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { app } from "@/app/lib/firebase";

// ---------- Types ----------
type TenancyStatus =
  | "inquiry"
  | "accepted"
  | "receipt_pending"
  | "approved"
  | "active"
  | "ended"
  | "cancelled";

type Tenancy = {
  id: string;
  listingId: string;
  landlordId: string;
  studentId: string;
  status: TenancyStatus;
  rentPerPeriod?: number;
  period?: "month" | "year";
  deposit?: number;
  nextDueAt?: any; // Firestore Timestamp
  lastReminderAt?: any; // Firestore Timestamp
  lastReminderBucket?: number; // stores last milestone sent: 30|15|5|1|0
  createdAt?: any; // Firestore Timestamp
};

type UserContact = {
  id: string;
  displayName?: string;
  email?: string;
  phone?: string;
};

type ListingLite = {
  id: string;
  title?: string;
  pricePerYear?: number;
  campus?: string;
  locationArea?: string;
  state?: string;
  roomType?: string;
  photos?: { url: string }[];
};

// ---------- Small UI ----------
function Badge({
  color,
  children,
}: {
  color: "green" | "blue" | "gray" | "red" | "amber" | "indigo";
  children: React.ReactNode;
}) {
  const map = {
    green: "bg-emerald-100 text-emerald-700",
    blue: "bg-[var(--color-light-blue)] text-[var(--color-royal-blue)]",
    gray: "bg-gray-100 text-gray-600",
    red: "bg-red-100 text-red-700",
    amber: "bg-amber-100 text-amber-700",
    indigo: "bg-indigo-100 text-indigo-700",
  };
  return <span className={`rounded-full px-2 py-0.5 text-xs ${map[color]}`}>{children}</span>;
}

function PillButton({
  variant,
  children,
  onClick,
  disabled,
}: {
  variant: "primary" | "danger" | "outline" | "success";
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const base =
    "inline-flex items-center justify-center rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-60";
  const map = {
    primary:
      "bg-[var(--color-periwinkle)] text-white border border-[var(--color-periwinkle)] hover:opacity-90 focus:ring-[var(--color-periwinkle)]",
    danger: "bg-red-600 text-white border border-red-600 hover:bg-red-700 focus:ring-red-400",
    outline:
      "bg-white text-[var(--color-royal-blue)] border border-[var(--color-hover-blue)] hover:bg-[var(--color-light-blue)] focus:ring-[var(--color-hover-blue)]",
    success:
      "bg-emerald-600 text-white border border-emerald-600 hover:bg-emerald-700 focus:ring-emerald-400",
  };
  return (
    <button type="button" className={`${base} ${map[variant]}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

// ---------- Confirm & Toast ----------
function ConfirmDialog({
  open,
  title,
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string | React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative z-[101] w-[min(520px,92vw)] rounded-2xl border border-[var(--color-hover-blue)] bg-white p-5 shadow-xl">
        <h3 className="text-lg font-semibold text-[var(--color-dark-gray)]">{title}</h3>
        <div className="mt-2 text-sm text-[var(--color-dark-gray)]">{message}</div>
        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            className="rounded-full border border-[var(--color-hover-blue)] px-4 py-1.5 text-sm text-[var(--color-royal-blue)] hover:bg-[var(--color-light-blue)]"
            onClick={onClose}
            type="button"
          >
            {cancelText}
          </button>
          <button
            className="rounded-full bg-[var(--color-periwinkle)] px-4 py-1.5 text-sm text-white hover:opacity-95"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            type="button"
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

type Toast = { id: string; kind: "success" | "error" | "info"; msg: string };

function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  function push(t: Omit<Toast, "id">) {
    const id = Math.random().toString(36).slice(2);
    setToasts((p) => [...p, { id, ...t }]);
    setTimeout(() => setToasts((p) => p.filter((x) => x.id !== id)), 3000);
  }
  function remove(id: string) {
    setToasts((p) => p.filter((x) => x.id !== id));
  }
  return { toasts, push, remove };
}

function ToastViewport({ toasts, remove }: { toasts: Toast[]; remove: (id: string) => void }) {
  const color: Record<Toast["kind"], string> = {
    success: "bg-emerald-600",
    error: "bg-red-600",
    info: "bg-[var(--color-periwinkle)]",
  };
  return (
    <div className="pointer-events-none fixed right-4 top-4 z-[110] flex w-[min(92vw,380px)] flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto rounded-xl px-4 py-2 text-sm text-white shadow-lg ${color[t.kind]}`}
        >
          <div className="flex items-start justify-between gap-3">
            <span>{t.msg}</span>
            <button className="opacity-80 hover:opacity-100" onClick={() => remove(t.id)}>
              ✕
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------- Helpers ----------
function fmtNGN(v?: number) {
  if (typeof v !== "number") return "—";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(v);
}
function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function daysUntil(ts?: any) {
  if (!ts || !("toDate" in ts)) return null;
  const target = startOfDay(ts.toDate() as Date).getTime();
  const today = startOfDay(new Date()).getTime();
  const diffMs = target - today;
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}
const STATUS_ORDER: TenancyStatus[] = [
  "inquiry",
  "accepted",
  "receipt_pending",
  "approved",
  "active",
  "ended",
];
const MILESTONES: number[] = [30, 15, 5, 1, 0];

// ---------- Drawer ----------
function SideDrawer({
  open,
  onClose,
  t,
  onStatusChange,
  onSendReminder,
  confirmAction,
  loadUser,
  loadListing,
}: {
  open: boolean;
  onClose: () => void;
  t: Tenancy | null;
  onStatusChange: (next: TenancyStatus) => void;
  onSendReminder: (bucketDays?: number) => void;
  confirmAction: (opts: {
    title: string;
    message: React.ReactNode;
    onConfirm: () => Promise<void>;
    successMsg: string;
    errorMsg: string;
  }) => void;
  loadUser: (uid: string) => Promise<UserContact | null>;
  loadListing: (id: string) => Promise<ListingLite | null>;
}) {
  const [student, setStudent] = useState<UserContact | null>(null);
  const [landlord, setLandlord] = useState<UserContact | null>(null);
  const [listing, setListing] = useState<ListingLite | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadAll() {
      if (!t) return;
      setLoading(true);
      try {
        const [s, l, ls] = await Promise.all([
          t.studentId ? loadUser(t.studentId) : Promise.resolve(null),
          t.landlordId ? loadUser(t.landlordId) : Promise.resolve(null),
          t.listingId ? loadListing(t.listingId) : Promise.resolve(null),
        ]);
        if (!cancelled) {
          setStudent(s);
          setLandlord(l);
          setListing(ls);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (open && t) loadAll();
    return () => {
      cancelled = true;
    };
  }, [open, t, loadUser, loadListing]);

  if (!open || !t) return null;

  const cover = listing?.photos?.[0]?.url;
  const dueIn = daysUntil(t.nextDueAt);

  return (
    <div className="fixed inset-0 z-[120]">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <aside className="absolute right-0 top-0 h-full w-[min(640px,95vw)] overflow-y-auto bg-white shadow-2xl border-l border-[var(--color-hover-blue)]">
        <div className="flex items-center justify-between border-b border-[var(--color-light-blue)] p-4">
          <h3 className="text-lg font-semibold text-[var(--color-dark-gray)]">Tenancy</h3>
          <button className="text-[var(--color-medium-gray)] hover:text-black" onClick={onClose}>
            ✕
          </button>
        </div>

        {/* Listing hero */}
        <div className="aspect-video w-full bg-[var(--color-light-blue)]">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt={listing?.title || t.listingId} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm text-[var(--color-medium-gray)]">
              No image
            </div>
          )}
        </div>

        <div className="space-y-4 p-4 text-sm">
          {/* IDs */}
          <div>
            <div className="text-xs text-[var(--color-medium-gray)]">{t.id}</div>
          </div>

          {/* Status timeline */}
          <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
            <div className="mb-2 text-sm font-semibold">Status timeline</div>
            <div className="flex flex-wrap items-center gap-2">
              {STATUS_ORDER.map((s, idx) => {
                const activeIdx = STATUS_ORDER.indexOf(t.status);
                const reached = idx <= activeIdx;
                return (
                  <div key={s} className="flex items-center gap-2">
                    <span className={reached ? "opacity-100" : "opacity-40"}>
                      <Badge color={reached ? "green" : "gray"}>{s.replace("_", " ")}</Badge>
                    </span>
                    {idx < STATUS_ORDER.length - 1 && <span className="text-[var(--color-medium-gray)]">→</span>}
                  </div>
                );
              })}
            </div>

            <div className="mt-3">
              <label className="mr-2 text-[var(--color-medium-gray)]">Change status:</label>
              <select
                className="rounded-full border border-[var(--color-hover-blue)] px-2 py-1.5 text-xs"
                value={t.status}
                onChange={(e) => {
                  const next = e.target.value as TenancyStatus;
                  confirmAction({
                    title: "Change status?",
                    message: (
                      <>
                        Change tenancy <strong>{t.id}</strong> to <strong>{next}</strong>?
                      </>
                    ),
                    onConfirm: async () => onStatusChange(next),
                    successMsg: "Status updated.",
                    errorMsg: "Failed to update status.",
                  });
                }}
              >
                <option value="inquiry">inquiry</option>
                <option value="accepted">accepted</option>
                <option value="receipt_pending">receipt_pending</option>
                <option value="approved">approved</option>
                <option value="active">active</option>
                <option value="ended">ended</option>
                <option value="cancelled">cancelled</option>
              </select>
            </div>
          </div>

          {/* Parties */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
              <div className="text-[var(--color-medium-gray)]">Student</div>
              <>
                <div className="font-medium">{student?.displayName || t.studentId}</div>
                <div className="text-xs">
                  {student?.email ? (
                    <a className="text-[var(--color-royal-blue)] underline" href={`mailto:${student.email}`}>
                      {student.email}
                    </a>
                  ) : (
                    <span className="text-[var(--color-medium-gray)]">No email</span>
                  )}
                </div>
                <div className="text-xs">
                  {student?.phone ? (
                    <a className="text-[var(--color-royal-blue)] underline" href={`tel:${student.phone}`}>
                      {student.phone}
                    </a>
                  ) : (
                    <span className="text-[var(--color-medium-gray)]">No phone</span>
                  )}
                </div>
              </>
            </div>
            <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
              <div className="text-[var(--color-medium-gray)]">Landlord</div>
              <>
                <div className="font-medium">{landlord?.displayName || t.landlordId}</div>
                <div className="text-xs">
                  {landlord?.email ? (
                    <a className="text-[var(--color-royal-blue)] underline" href={`mailto:${landlord.email}`}>
                      {landlord.email}
                    </a>
                  ) : (
                    <span className="text-[var(--color-medium-gray)]">No email</span>
                  )}
                </div>
                <div className="text-xs">
                  {landlord?.phone ? (
                    <a className="text-[var(--color-royal-blue)] underline" href={`tel:${landlord.phone}`}>
                      {landlord.phone}
                    </a>
                  ) : (
                    <span className="text-[var(--color-medium-gray)]">No phone</span>
                  )}
                </div>
              </>
            </div>
          </div>

          {/* Listing card */}
          <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
            <div className="text-[var(--color-medium-gray)]">Listing</div>
            <>
              <div className="font-medium">{listing?.title || t.listingId}</div>
              <div className="text-xs text-[var(--color-medium-gray)]">
                {[listing?.campus, listing?.locationArea, listing?.state].filter(Boolean).join(" • ") || "—"}
              </div>
              <div className="text-xs">
                {typeof listing?.pricePerYear === "number" ? `₦${listing!.pricePerYear.toLocaleString()}/yr` : "—"}
              </div>
              {listing?.roomType && <div className="text-xs">Room: {listing.roomType}</div>}
              <div className="mt-2">
                <PillButton variant="outline" onClick={() => window.open(`/listing/${t.listingId}`, "_blank")}>
                  Open listing
                </PillButton>
              </div>
            </>
          </div>

          {/* Money & schedule */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
              <div className="text-[var(--color-medium-gray)]">Rent</div>
              <div className="font-medium">
                {fmtNGN(t.rentPerPeriod)} {t.period ? `/${t.period}` : ""}
              </div>
              <div className="mt-2 text-[var(--color-medium-gray)]">Deposit</div>
              <div className="font-medium">{fmtNGN(t.deposit)}</div>
            </div>
            <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
              <div className="text-[var(--color-medium-gray)]">Next due</div>
              <div className="font-medium">
                {"toDate" in (t.nextDueAt || {})
                  ? (t.nextDueAt as any).toDate().toLocaleString()
                  : "—"}
              </div>
              {typeof dueIn === "number" && (
                <div className="mt-1">
                  {dueIn > 0 ? (
                    <Badge color="blue">
                      {dueIn} day{dueIn === 1 ? "" : "s"} left
                    </Badge>
                  ) : dueIn === 0 ? (
                    <Badge color="amber">Due today</Badge>
                  ) : (
                    <Badge color="red">
                      {Math.abs(dueIn)} day{Math.abs(dueIn) === 1 ? "" : "s"} overdue
                    </Badge>
                  )}
                </div>
              )}
              <div className="mt-3 text-xs text-[var(--color-medium-gray)]">
                Last reminder:{" "}
                {"toDate" in (t.lastReminderAt || {})
                  ? (t.lastReminderAt as any).toDate().toLocaleString()
                  : "—"}
                {typeof t.lastReminderBucket === "number" ? ` • Bucket: ${t.lastReminderBucket}d` : ""}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {MILESTONES.map((m) => (
                  <PillButton
                    key={m}
                    variant="outline"
                    onClick={() =>
                      confirmAction({
                        title: `Send ${m}-day reminder?`,
                        message: (
                          <>
                            Send a {m === 0 ? "due-day" : `${m} day`} reminder to{" "}
                            <strong>{student?.displayName || t.studentId}</strong>?
                          </>
                        ),
                        onConfirm: async () => onSendReminder(m),
                        successMsg: "Reminder queued.",
                        errorMsg: "Failed to queue reminder.",
                      })
                    }
                  >
                    {m === 0 ? "Due-day" : `${m}d`}
                  </PillButton>
                ))}
              </div>
            </div>
          </div>

          {/* Created */}
          <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
            <div className="text-[var(--color-medium-gray)]">Created</div>
            <div className="font-medium">
              {"toDate" in (t.createdAt || {}) ? (t.createdAt as any).toDate().toLocaleString() : "—"}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

// ---------- Page ----------
export default function AdminTenanciesPage() {
  const db = useMemo(() => getFirestore(app), []);
  const auth = getAuth(app);

  const [rows, setRows] = useState<Tenancy[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [status, setStatus] = useState<TenancyStatus | "all">("all");
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [confirm, setConfirm] = useState<{
    open: boolean;
    title: string;
    message: React.ReactNode;
    onConfirm: () => void;
  }>({ open: false, title: "", message: "", onConfirm: () => {} });

  const { toasts, push, remove } = useToasts();

  // Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selected, setSelected] = useState<Tenancy | null>(null);

  // Bulk reminder state
  const [bulkLoading, setBulkLoading] = useState(false);

  // Caches
  const userCache = useRef<Map<string, UserContact>>(new Map());
  const listingCache = useRef<Map<string, ListingLite>>(new Map());

  // Live query
  useEffect(() => {
    setLoading(true);
    const ref = collection(db, "tenancies");
    const qry = fsQuery(ref, orderBy("createdAt", "desc"));
    const unsub = onSnapshot(qry, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Tenancy[];
      setRows(list);
      setLoading(false);
    });
    return () => unsub();
  }, [db]);

  // Local filters
  const filtered = rows.filter((t) => {
    if (status !== "all" && t.status !== status) return false;

    if (overdueOnly) {
      const d = daysUntil(t.nextDueAt);
      if (!(d !== null && d < 0)) return false;
    }

    if (q) {
      const s = q.toLowerCase();
      const hay = [
        t.id,
        t.listingId,
        t.landlordId,
        t.studentId,
        t.status,
        userCache.current.get(t.studentId)?.displayName,
        userCache.current.get(t.studentId)?.email,
        listingCache.current.get(t.listingId)?.title,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(s)) return false;
    }
    return true;
  });

  // ----- Audit logger -----
  async function writeAudit(params: {
    action: "tenancy_status_change" | "tenancy_send_reminder";
    tenancyId: string;
    before?: any;
    after?: any;
    metadata?: any;
  }) {
    const actorId = auth.currentUser?.uid || "unknown";
    await addDoc(collection(db, "audit"), {
      ...params,
      actorId,
      createdAt: serverTimestamp(),
    });
  }

  // ----- Loaders with cache -----
  const loadUser = async (uid: string): Promise<UserContact | null> => {
    const cached = userCache.current.get(uid);
    if (cached) return cached;
    try {
      const snap = await getDoc(doc(db, "users", uid));
      if (!snap.exists()) return null;
      const d = snap.data() as any;
      const res: UserContact = { id: snap.id, displayName: d?.displayName, email: d?.email, phone: d?.phone };
      userCache.current.set(uid, res);
      return res;
    } catch {
      return null;
    }
  };

  const loadListing = async (id: string): Promise<ListingLite | null> => {
    const cached = listingCache.current.get(id);
    if (cached) return cached;
    try {
      const snap = await getDoc(doc(db, "listings", id));
      if (!snap.exists()) return null;
      const d = snap.data() as any;
      const res: ListingLite = {
        id: snap.id,
        title: d?.title,
        pricePerYear: d?.pricePerYear,
        campus: d?.campus,
        locationArea: d?.locationArea,
        state: d?.state,
        roomType: d?.roomType,
        photos: d?.photos,
      };
      listingCache.current.set(id, res);
      return res;
    } catch {
      return null;
    }
  };

  // ----- Actions -----
  async function setTenancyStatus(t: Tenancy, next: TenancyStatus) {
    await updateDoc(doc(db, "tenancies", t.id), { status: next });
    await writeAudit({
      action: "tenancy_status_change",
      tenancyId: t.id,
      before: { status: t.status },
      after: { status: next },
    });
  }

  async function sendReminder(t: Tenancy, bucketDays?: number) {
    // Skip if same milestone already sent, or already reminded today
    const todayStr = startOfDay(new Date()).toISOString();
    const lastIsToday =
      t.lastReminderAt && "toDate" in t.lastReminderAt
        ? startOfDay(t.lastReminderAt.toDate()).toISOString() === todayStr
        : false;
    if (lastIsToday) return;

    // Minimal notifications write (backend can pick this up to send Email/FCM)
    await addDoc(collection(db, "notifications"), {
      type: "rent_due",
      tenancyId: t.id,
      listingId: t.listingId,
      toUserId: t.studentId,
      landlordId: t.landlordId,
      nextDueAt: t.nextDueAt || null,
      bucketDays: typeof bucketDays === "number" ? bucketDays : null,
      createdAt: serverTimestamp(),
      channel: "auto", // let backend choose (email/fcm)
      status: "queued",
      payload: {
        title:
          typeof bucketDays === "number" && bucketDays > 0
            ? `Rent due in ${bucketDays} day${bucketDays === 1 ? "" : "s"}`
            : bucketDays === 0
            ? "Rent due today"
            : "Rent payment reminder",
        message:
          typeof bucketDays === "number" && bucketDays > 0
            ? `Your rent is due in ${bucketDays} day${bucketDays === 1 ? "" : "s"}. Please plan your payment.`
            : bucketDays === 0
            ? "Your rent is due today. Please complete payment to avoid penalties."
            : "Your rent is due. Please complete payment to avoid penalties.",
      },
    });

    // Mark last reminder timestamp + bucket on tenancy
    const patch: any = { lastReminderAt: serverTimestamp() };
    if (typeof bucketDays === "number") patch.lastReminderBucket = bucketDays;
    await updateDoc(doc(db, "tenancies", t.id), patch);

    // Audit
    await writeAudit({
      action: "tenancy_send_reminder",
      tenancyId: t.id,
      metadata: { channel: "auto", bucketDays: bucketDays ?? null },
    });
  }

  // Bulk: send only for milestones 30/15/5/1/0
  async function bulkRemindMilestones() {
    const eligible = filtered.filter((t) => {
      const d = daysUntil(t.nextDueAt);
      if (d === null) return false;
      if (!MILESTONES.includes(d)) return false;

      // Not the same milestone already sent & not reminded today
      const todayStr = startOfDay(new Date()).toISOString();
      const lastIsToday =
        t.lastReminderAt && "toDate" in t.lastReminderAt
          ? startOfDay(t.lastReminderAt.toDate()).toISOString() === todayStr
          : false;
      if (lastIsToday) return false;

      if (typeof t.lastReminderBucket === "number" && t.lastReminderBucket === d) return false;

      return true;
    });

    const count = eligible.length;
    if (count === 0) {
      push({ kind: "info", msg: "No tenancies at 30/15/5/1/0-day milestones in the current view." });
      return;
    }

    setBulkLoading(true);
    try {
      const results = await Promise.allSettled(
        eligible.map((t) => sendReminder(t, daysUntil(t.nextDueAt) ?? undefined))
      );
      const ok = results.filter((r) => r.status === "fulfilled").length;
      const fail = results.length - ok;
      push({ kind: "success", msg: `Milestone reminders queued: ${ok}${fail ? `, failed: ${fail}` : ""}` });
    } catch (e) {
      console.error(e);
      push({ kind: "error", msg: "Bulk milestone reminder failed." });
    } finally {
      setBulkLoading(false);
    }
  }

  function confirmAction(opts: {
    title: string;
    message: React.ReactNode;
    onConfirm: () => Promise<void>;
    successMsg: string;
    errorMsg: string;
  }) {
    setConfirm({
      open: true,
      title: opts.title,
      message: opts.message,
      onConfirm: async () => {
        try {
          await opts.onConfirm();
          push({ kind: "success", msg: opts.successMsg });
        } catch (e) {
          console.error(e);
          push({ kind: "error", msg: opts.errorMsg });
        }
      },
    });
  }

  return (
    <section className="relative rounded-2xl border border-[var(--color-hover-blue)] bg-[var(--color-white)] p-4 shadow-sm">
      {/* Filters */}
      <header className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold">Tenancies</h2>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="rounded-xl border border-[var(--color-hover-blue)] px-3 py-2"
            placeholder="Search student/listing/landlord/id"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select
            className="rounded-xl border border-[var(--color-hover-blue)] px-3 py-2"
            value={status}
            onChange={(e) => setStatus(e.target.value as TenancyStatus | "all")}
          >
            <option value="all">All status</option>
            <option value="inquiry">Inquiry</option>
            <option value="accepted">Accepted</option>
            <option value="receipt_pending">Receipt pending</option>
            <option value="approved">Approved</option>
            <option value="active">Active</option>
            <option value="ended">Ended</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[var(--color-periwinkle)]"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
            />
            Overdue only
          </label>

          {/* Bulk milestone button */}
          <PillButton
            variant="primary"
            onClick={() =>
              confirmAction({
                title: "Run milestone reminders?",
                message: (
                  <>
                    This will send reminders for all tenancies in the current view whose due date is exactly{" "}
                    <strong>30, 15, 5, 1, or 0</strong> days away (today). Already-reminded milestones today are skipped.
                  </>
                ),
                onConfirm: bulkRemindMilestones,
                successMsg: "Milestone reminders triggered.",
                errorMsg: "Failed to start milestone reminders.",
              })
            }
            disabled={bulkLoading}
          >
            {bulkLoading ? "Sending…" : "Run milestone reminders (30/15/5/1/0)"}
          </PillButton>
        </div>
      </header>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-[var(--color-light-blue)] text-left">
              <th className="px-3 py-2">Student</th>
              <th className="px-3 py-2">Listing</th>
              <th className="px-3 py-2">Rent</th>
              <th className="px-3 py-2">Deposit</th>
              <th className="px-3 py-2">Next Due</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Created</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-[var(--color-medium-gray)]">
                  Loading…
                </td>
              </tr>
            )}
            {!loading && filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-[var(--color-medium-gray)]">
                  No tenancies found
                </td>
              </tr>
            )}
            {filtered.map((t) => {
              const d = daysUntil(t.nextDueAt);
              return (
                <tr key={t.id} className="border-t border-[var(--color-light-blue)]">
                  <td className="px-3 py-2">
                    <div className="font-medium">{userCache.current.get(t.studentId)?.displayName || t.studentId}</div>
                    <div className="text-xs text-[var(--color-medium-gray)]">
                      {userCache.current.get(t.studentId)?.email || "—"}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="font-medium">{listingCache.current.get(t.listingId)?.title || t.listingId}</div>
                    <div className="text-xs text-[var(--color-medium-gray)]">
                      {[
                        listingCache.current.get(t.listingId)?.campus,
                        listingCache.current.get(t.listingId)?.locationArea,
                        listingCache.current.get(t.listingId)?.state,
                      ]
                        .filter(Boolean)
                        .join(" • ") || "—"}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    {fmtNGN(t.rentPerPeriod)} {t.period ? `/${t.period}` : ""}
                  </td>
                  <td className="px-3 py-2">{fmtNGN(t.deposit)}</td>
                  <td className="px-3 py-2">
                    <div>
                      {"toDate" in (t.nextDueAt || {})
                        ? (t.nextDueAt as any).toDate().toLocaleDateString()
                        : "—"}
                    </div>
                    {typeof d === "number" && (
                      <div className="mt-1">
                        {d > 0 ? (
                          <Badge color="blue">
                            {d} day{d === 1 ? "" : "s"} left
                          </Badge>
                        ) : d === 0 ? (
                          <Badge color="amber">Due today</Badge>
                        ) : (
                          <Badge color="red">
                            {Math.abs(d)} day{Math.abs(d) === 1 ? "" : "s"} overdue
                          </Badge>
                        )}
                      </div>
                    )}
                    {/* show last milestone */}
                    {typeof t.lastReminderBucket === "number" && (
                      <div className="mt-1 text-xs text-[var(--color-medium-gray)]">
                        Last milestone: {t.lastReminderBucket}d
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {{
                      inquiry: <Badge color="gray">inquiry</Badge>,
                      accepted: <Badge color="indigo">accepted</Badge>,
                      receipt_pending: <Badge color="amber">receipt_pending</Badge>,
                      approved: <Badge color="blue">approved</Badge>,
                      active: <Badge color="green">active</Badge>,
                      ended: <Badge color="gray">ended</Badge>,
                      cancelled: <Badge color="red">cancelled</Badge>,
                    }[t.status] || <Badge color="gray">{t.status}</Badge>}
                  </td>
                  <td className="px-3 py-2">
                    {"toDate" in (t.createdAt || {})
                      ? (t.createdAt as any).toDate().toLocaleDateString()
                      : "—"}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {/* Quick: individual milestone buttons */}
                      {MILESTONES.map((m) => (
                        <PillButton
                          key={`${t.id}-${m}`}
                          variant="outline"
                          onClick={() =>
                            setConfirm({
                              open: true,
                              title: `Send ${m}-day reminder?`,
                              message: (
                                <>
                                  Send a {m === 0 ? "due-day" : `${m} day`} reminder to{" "}
                                  <strong>{t.studentId}</strong>?
                                </>
                              ),
                              onConfirm: async () => {
                                await sendReminder(t, m);
                                push({ kind: "success", msg: "Reminder queued." });
                              },
                            })
                          }
                        >
                          {m === 0 ? "Due-day" : `${m}d`}
                        </PillButton>
                      ))}

                      {/* Drawer preview */}
                      <PillButton
                        variant="outline"
                        onClick={async () => {
                          await Promise.all([loadUser(t.studentId), loadUser(t.landlordId), loadListing(t.listingId)]);
                          setSelected(t);
                          setDrawerOpen(true);
                        }}
                      >
                        Preview
                      </PillButton>

                      {/* Quick status select */}
                      <select
                        className="rounded-full border border-[var(--color-hover-blue)] px-2 py-1.5 text-xs"
                        value={t.status}
                        onChange={(e) => {
                          const next = e.target.value as TenancyStatus;
                          setConfirm({
                            open: true,
                            title: "Change status?",
                            message: (
                              <>
                                Change tenancy <strong>{t.id}</strong> to <strong>{next}</strong>?
                              </>
                            ),
                            onConfirm: async () => {
                              await setTenancyStatus(t, next);
                              push({ kind: "success", msg: "Status updated." });
                            },
                          });
                        }}
                      >
                        <option value="inquiry">inquiry</option>
                        <option value="accepted">accepted</option>
                        <option value="receipt_pending">receipt_pending</option>
                        <option value="approved">approved</option>
                        <option value="active">active</option>
                        <option value="ended">ended</option>
                        <option value="cancelled">cancelled</option>
                      </select>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Drawer */}
      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        t={selected}
        onStatusChange={async (next) => {
          if (!selected) return;
          await setTenancyStatus(selected, next);
          push({ kind: "success", msg: "Status updated." });
        }}
        onSendReminder={async (bucketDays) => {
          if (!selected) return;
          await sendReminder(selected, bucketDays);
          push({ kind: "success", msg: "Reminder queued." });
        }}
        confirmAction={(opts) =>
          setConfirm({
            open: true,
            title: opts.title,
            message: opts.message,
            onConfirm: async () => {
              try {
                await opts.onConfirm();
                push({ kind: "success", msg: opts.successMsg });
              } catch (e) {
                console.error(e);
                push({ kind: "error", msg: opts.errorMsg });
              }
            },
          })
        }
        loadUser={loadUser}
        loadListing={loadListing}
      />

      {/* Overlays */}
      <ConfirmDialog
        open={confirm.open}
        title={confirm.title}
        message={confirm.message}
        onConfirm={confirm.onConfirm}
        onClose={() => setConfirm((c) => ({ ...c, open: false }))}
        confirmText="Yes, continue"
        cancelText="Cancel"
      />
      <ToastViewport toasts={toasts} remove={remove} />
    </section>
  );
}
