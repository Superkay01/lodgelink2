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
// -------------------- Types (match your schema) --------------------
type Status = "active" | "inactive" | "pending" | "draft";

type MediaImage = { publicId: string; url: string };
type MediaVideo = { publicId: string; url: string; duration?: number };

type Property = {
  id: string;
  title: string;
  description?: string;
  status: Status;

  // Owner / pricing
  ownerId: string;
  rent?: number; // treat as price

  // Location
  address?: string;
  city?: string;
  state?: string;
  country?: string;

  // Attributes
  bedrooms?: number;
  bathrooms?: number;
  amenities?: string[];

  // Media
  images?: MediaImage[];
  video?: MediaVideo | null;

  // Timestamps
  createdAt?: any; // Firestore Timestamp
  updatedAt?: any;
};

type OwnerContact = {
  id: string;
  displayName?: string;
  email?: string;
  phone?: string;
};

// -------------------- Small UI bits --------------------
function Badge({
  color,
  children,
}: {
  color: "green" | "blue" | "gray" | "red" | "amber";
  children: React.ReactNode;
}) {
  const map = {
    green: "bg-emerald-100 text-emerald-700",
    blue: "bg-[var(--color-light-blue)] text-[var(--color-royal-blue)]",
    gray: "bg-gray-100 text-gray-600",
    red: "bg-red-100 text-red-700",
    amber: "bg-amber-100 text-amber-700",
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

// -------------------- Confirm Dialog & Toasts --------------------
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

// -------------------- Drawer --------------------
function SideDrawer({
  open,
  onClose,
  property,
  onStatusChange,
  confirmAction,
  loadOwnerContact,
}: {
  open: boolean;
  onClose: () => void;
  property: Property | null;
  onStatusChange: (next: Status) => void;
  confirmAction: (opts: {
    title: string;
    message: React.ReactNode;
    onConfirm: () => Promise<void>;
    successMsg: string;
    errorMsg: string;
  }) => void;
  loadOwnerContact: (uid: string) => Promise<OwnerContact | null>;
}) {
  // ESC to close
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // owner contact state
  const [contact, setContact] = useState<OwnerContact | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!property?.ownerId) {
        setContact(null);
        return;
      }
      setLoading(true);
      try {
        const c = await loadOwnerContact(property.ownerId);
        if (!cancelled) setContact(c);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (open && property?.ownerId) load();
    return () => {
      cancelled = true;
    };
  }, [open, property?.ownerId, loadOwnerContact]);

  if (!open || !property) return null;
  const cover = property.images?.[0]?.url;

  return (
    <div className="fixed inset-0 z-[120]">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <aside className="absolute right-0 top-0 h-full w-[min(620px,95vw)] overflow-y-auto bg-white shadow-2xl border-l border-[var(--color-hover-blue)]">
        <div className="flex items-center justify-between border-b border-[var(--color-light-blue)] p-4">
          <h3 className="text-lg font-semibold text-[var(--color-dark-gray)]">Property preview</h3>
          <button className="text-[var(--color-medium-gray)] hover:text-black" onClick={onClose}>
            ✕
          </button>
        </div>

        {/* hero image */}
        <div className="aspect-video w-full bg-[var(--color-light-blue)]">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt={property.title} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm text-[var(--color-medium-gray)]">
              No image
            </div>
          )}
        </div>

        {/* body */}
        <div className="space-y-4 p-4">
          <div>
            <h4 className="text-lg font-semibold">{property.title || "—"}</h4>
            <div className="mt-1 text-sm text-[var(--color-medium-gray)]">{property.id}</div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
              <div className="text-[var(--color-medium-gray)]">Owner</div>
              <div className="font-medium">{property.ownerId || "—"}</div>
            </div>
            <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
              <div className="text-[var(--color-medium-gray)]">Price</div>
              <div className="font-medium">
                {typeof property.rent === "number"
                  ? new Intl.NumberFormat("en-NG", {
                      style: "currency",
                      currency: "NGN",
                      maximumFractionDigits: 0,
                    }).format(property.rent)
                  : "—"}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
              <div className="text-[var(--color-medium-gray)]">Bedrooms</div>
              <div className="font-medium">{property.bedrooms ?? "—"}</div>
            </div>
            <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
              <div className="text-[var(--color-medium-gray)]">Bathrooms</div>
              <div className="font-medium">{property.bathrooms ?? "—"}</div>
            </div>
            <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
              <div className="text-[var(--color-medium-gray)]">Listed on</div>
              <div className="font-medium">
                {"toDate" in (property.createdAt || {})
                  ? (property.createdAt as any).toDate().toLocaleString()
                  : "—"}
              </div>
            </div>
            <div className="col-span-2 rounded-xl border border-[var(--color-light-blue)] p-3">
              <div className="text-[var(--color-medium-gray)]">Address / Location</div>
              <div className="font-medium">
                {[property.address, property.city, property.state, property.country].filter(Boolean).join(", ") || "—"}
              </div>
            </div>
          </div>

          {/* owner contact */}
          <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
            <div className="mb-2 text-sm font-semibold">Owner contact</div>
            {loading ? (
              <div className="text-sm text-[var(--color-medium-gray)]">Loading…</div>
            ) : contact ? (
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <div className="text-[var(--color-medium-gray)]">Name</div>
                  <div className="font-medium">{contact.displayName || "—"}</div>
                </div>
                <div>
                  <div className="text-[var(--color-medium-gray)]">Phone</div>
                  {contact.phone ? (
                    <a href={`tel:${contact.phone}`} className="font-medium text-[var(--color-royal-blue)] underline">
                      {contact.phone}
                    </a>
                  ) : (
                    <div className="font-medium">—</div>
                  )}
                </div>
                <div className="col-span-2">
                  <div className="text-[var(--color-medium-gray)]">Email</div>
                  {contact.email ? (
                    <a href={`mailto:${contact.email}`} className="font-medium text-[var(--color-royal-blue)] underline">
                      {contact.email}
                    </a>
                  ) : (
                    <div className="font-medium">—</div>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-sm text-[var(--color-medium-gray)]">No contact found.</div>
            )}
          </div>

          {/* description */}
          {property.description ? (
            <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
              <div className="mb-1 text-sm font-semibold">Description</div>
              <p className="text-sm text-[var(--color-dark-gray)] whitespace-pre-wrap">{property.description}</p>
            </div>
          ) : null}

          {/* amenities */}
          {property.amenities?.length ? (
            <div className="rounded-xl border border-[var(--color-light-blue)] p-3">
              <div className="mb-2 text-sm font-semibold">Amenities</div>
              <div className="flex flex-wrap gap-2">
                {property.amenities.map((a, i) => (
                  <span
                    key={i}
                    className="rounded-full bg-[var(--color-light-blue)] px-2 py-0.5 text-xs text-[var(--color-royal-blue)]"
                  >
                    {a}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {/* images */}
          {property.images?.length ? (
            <div>
              <div className="mb-2 text-sm font-medium">Images</div>
              <div className="flex flex-wrap gap-2">
                {property.images.map((img, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={img.publicId || i}
                    src={img.url}
                    alt={`image-${i}`}
                    className="h-20 w-28 rounded-lg object-cover"
                  />
                ))}
              </div>
            </div>
          ) : null}

          {/* video */}
          {property.video?.url ? (
            <div>
              <div className="mb-2 text-sm font-medium">Video</div>
              <video controls className="w-full rounded-xl border border-[var(--color-light-blue)]">
                <source src={property.video.url} />
              </video>
              {typeof property.video.duration === "number" ? (
                <div className="mt-1 text-xs text-[var(--color-medium-gray)]">
                  Duration: {property.video.duration.toFixed(1)}s
                </div>
              ) : null}
            </div>
          ) : null}

          {/* actions in drawer */}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <select
              className="rounded-full border border-[var(--color-hover-blue)] px-2 py-1.5 text-xs"
              value={property.status}
              onChange={(e) => {
                const next = e.target.value as Status;
                confirmAction({
                  title: "Change status?",
                  message: (
                    <>
                      Change <strong>{property.title || property.id}</strong> to <strong>{next}</strong>?
                    </>
                  ),
                  onConfirm: async () => onStatusChange(next),
                  successMsg: "Status updated.",
                  errorMsg: "Failed to update status.",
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
      </aside>
    </div>
  );
}

// -------------------- Page --------------------
export default function AdminPropertiesPage() {
  const db = useMemo(() => getFirestore(app), []);
  const auth = getAuth(app);

  const [rows, setRows] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [status, setStatusFilter] = useState<Status | "all">("all");

  const [confirm, setConfirm] = useState<{
    open: boolean;
    title: string;
    message: React.ReactNode;
    onConfirm: () => void;
  }>({ open: false, title: "", message: "", onConfirm: () => {} });

  const { toasts, push, remove } = useToasts();

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selected, setSelected] = useState<Property | null>(null);

  // Contact cache
  const ownerCache = useRef<Map<string, OwnerContact>>(new Map());

  // Live query
  useEffect(() => {
    setLoading(true);
    const ref = collection(db, "properties");
    const qry = fsQuery(ref, orderBy("createdAt", "desc"));
    const unsub = onSnapshot(qry, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Property[];
      setRows(list);
      setLoading(false);
    });
    return () => unsub();
  }, [db]);

  // Client filters/search
  const filtered = rows.filter((p) => {
    if (status !== "all" && p.status !== status) return false;
    if (q) {
      const s = q.toLowerCase();
      const hay = [
        p.title,
        p.ownerId,
        p.address,
        p.city,
        p.state,
        p.country,
        p.id,
        p.description,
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
    action: "property_status_change";
    propertyId: string;
    before: any;
    after: any;
  }) {
    const actorId = auth.currentUser?.uid || "unknown";
    await addDoc(collection(db, "audit"), {
      ...params,
      actorId,
      createdAt: serverTimestamp(),
    });
  }

  function fmtAmountNGN(v?: number) {
    if (typeof v !== "number") return "—";
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      maximumFractionDigits: 0,
    }).format(v);
  }

  // ---------- Actions ----------
  async function setPropertyStatus(property: Property, next: Status) {
    await updateDoc(doc(db, "properties", property.id), { status: next, updatedAt: serverTimestamp() as any });
    await writeAudit({
      action: "property_status_change",
      propertyId: property.id,
      before: { status: property.status },
      after: { status: next },
    });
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

  // owner contact loader (with cache)
  const loadOwnerContact = async (uid: string): Promise<OwnerContact | null> => {
    const cached = ownerCache.current.get(uid);
    if (cached) return cached;
    try {
      const snap = await getDoc(doc(db, "users", uid));
      if (!snap.exists()) return null;
      const data = snap.data() as any;
      const contact: OwnerContact = {
        id: snap.id,
        displayName: data?.displayName,
        email: data?.email,
        phone: data?.phone,
      };
      ownerCache.current.set(uid, contact);
      return contact;
    } catch {
      return null;
    }
  };

  return (
    <section className="relative rounded-2xl border border-[var(--color-hover-blue)] bg-[var(--color-white)] p-4 shadow-sm">
      {/* Filters */}
      <header className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold">Properties</h2>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="rounded-xl border border-[var(--color-hover-blue)] px-3 py-2"
            placeholder="Search title / owner / address / city / state / country / id"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select
            className="rounded-xl border border-[var(--color-hover-blue)] px-3 py-2"
            value={status}
            onChange={(e) => setStatusFilter(e.target.value as Status | "all")}
          >
            <option value="all">All status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="pending">Pending</option>
            <option value="draft">Draft</option>
          </select>
        </div>
      </header>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-[var(--color-light-blue)] text-left">
              <th className="px-3 py-2">Title</th>
              <th className="px-3 py-2">Owner</th>
              <th className="px-3 py-2">Address / City / State</th>
              <th className="px-3 py-2">Country</th>
              <th className="px-3 py-2">Beds</th>
              <th className="px-3 py-2">Baths</th>
              <th className="px-3 py-2 text-right">Price</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Listed On</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={10} className="px-3 py-6 text-center text-[var(--color-medium-gray)]">
                  Loading…
                </td>
              </tr>
            )}
            {!loading && filtered.length === 0 && (
              <tr>
                <td colSpan={10} className="px-3 py-10 text-center text-[var(--color-medium-gray)]">
                  No properties found
                </td>
              </tr>
            )}
            {filtered.map((p) => {
              const loc = [p.address, p.city, p.state].filter(Boolean).join(" • ") || "—";
              return (
                <tr key={p.id} className="border-t border-[var(--color-light-blue)]">
                  <td className="px-3 py-2">
                    <div className="font-medium">{p.title || "—"}</div>
                    <div className="text-xs text-[var(--color-medium-gray)]">{p.id}</div>
                  </td>
                  <td className="px-3 py-2">{p.ownerId || "—"}</td>
                  <td className="px-3 py-2">{loc}</td>
                  <td className="px-3 py-2">{p.country || "—"}</td>
                  <td className="px-3 py-2">{p.bedrooms ?? "—"}</td>
                  <td className="px-3 py-2">{p.bathrooms ?? "—"}</td>
                  <td className="px-3 py-2 text-right">
                    {typeof p.rent === "number" ? fmtAmountNGN(p.rent) : "—"}
                  </td>
                  <td className="px-3 py-2">
                    {{
                      active: <Badge color="green">active</Badge>,
                      inactive: <Badge color="gray">inactive</Badge>,
                      pending: <Badge color="amber">pending</Badge>,
                      draft: <Badge color="gray">draft</Badge>,
                    }[p.status] || <Badge color="gray">{p.status}</Badge>}
                  </td>
                  <td className="px-3 py-2">
                    {"toDate" in (p.createdAt || {})
                      ? (p.createdAt as any).toDate().toLocaleDateString()
                      : "—"}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <select
                        className="rounded-full border border-[var(--color-hover-blue)] px-2 py-1.5 text-xs"
                        value={p.status}
                        onChange={(e) => {
                          const next = e.target.value as Status;
                          confirmAction({
                            title: "Change status?",
                            message: (
                              <>
                                Change <strong>{p.title || p.id}</strong> to <strong>{next}</strong>?
                              </>
                            ),
                            onConfirm: () => setPropertyStatus(p, next),
                            successMsg: "Status updated.",
                            errorMsg: "Failed to update status.",
                          });
                        }}
                      >
                        <option value="active">active</option>
                        <option value="inactive">inactive</option>
                        <option value="pending">pending</option>
                        <option value="draft">draft</option>
                      </select>

                      <PillButton variant="outline" onClick={() => window.open(`/property/${p.id}`, "_blank")}>
                        Open
                      </PillButton>

                      <PillButton
                        variant="outline"
                        onClick={() => {
                          setSelected(p);
                          setDrawerOpen(true);
                        }}
                      >
                        Preview
                      </PillButton>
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
        property={selected}
        onStatusChange={async (next) => {
          if (!selected) return;
          await setPropertyStatus(selected, next);
          push({ kind: "success", msg: "Status updated." });
        }}
        confirmAction={confirmAction}
        loadOwnerContact={loadOwnerContact}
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
