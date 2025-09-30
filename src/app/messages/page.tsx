'use client';

import Student from "@/app/Student/page";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { onAuthStateChanged } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit as fsLimit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "@/app/lib/firebase";
import {
  ArrowLeft,
  Loader2,
  Mic,
  Image as ImageIcon,
  Paperclip,
  Send,
  Edit3,
  Trash2,
  CornerUpLeft,
  ThumbsUp,
  Heart,
  Laugh,
  Flame,
  Hand,
  Check,
  CheckCheck,
} from "lucide-react";

/* ========== Cloudinary (unsigned) ========== */
const CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME!;
const UPLOAD_PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET!;
async function uploadToCloudinary(file: File) {
  const form = new FormData();
  form.append("file", file);
  form.append("upload_preset", UPLOAD_PRESET);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/upload`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error("Cloudinary upload failed");
  return res.json() as Promise<{
    secure_url: string;
    width?: number;
    height?: number;
    duration?: number;
    resource_type?: "image" | "video" | "raw" | string;
    public_id?: string;
    format?: string;
  }>;
}

/* ========== Types ========== */
type MsgType = "text" | "image" | "audio" | "file" | "call";
type SenderType = "student" | "landlord" | "system";
type Reaction = "like" | "heart" | "laugh" | "fire" | "clap";

type Message = {
  id: string;
  messageType: MsgType;
  senderId: string;
  senderType: SenderType;
  recipientId?: string;
  text?: string;
  createdAt?: any;
  editedAt?: any;
  deleted?: boolean;
  deletedAt?: any;
  media?: { url: string; width?: number; height?: number; duration?: number; publicId?: string; name?: string };
  replyToId?: string;
  replyPreview?: { text?: string; messageType: MsgType };
  reactions?: Record<string, Reaction>; // { [uid]: 'like' }
};

type Inquiry = {
  id: string;
  studentId: string;
  landlordId: string;
  listingTitle?: string;
  locationArea?: string;
  pricePerYear?: number | string;
  landlordEmail?: string;
  status: "open" | "accepted" | "rejected" | "resolved";
};

type Presence = {
  typing?: boolean;
  lastActive?: any;
  role?: SenderType;
};

/* ========== Helpers (WhatsApp-like windows) ========== */
const canEdit = (ts: any) => Date.now() < (ts?.toMillis?.() ?? 0) + 15 * 60 * 1000;
const canHardDelete = (ts: any) => Date.now() < (ts?.toMillis?.() ?? 0) + 10 * 60 * 1000;
const canSoftDelete = (ts: any) => Date.now() < (ts?.toMillis?.() ?? 0) + 48 * 60 * 60 * 1000;

function formatTime(ts?: any) {
  if (!ts?.toDate) return "";
  const d = ts.toDate() as Date;
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDateHeader(d: Date) {
  const today = new Date();
  const yday = new Date();
  yday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(d, today)) return "Today";
  if (sameDay(d, yday)) return "Yesterday";
  return d.toLocaleDateString();
}

/* ========== Voice Note Hook ========== */
function useVoiceNote() {
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);

  async function start() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream);
    recRef.current = rec;
    chunksRef.current = [];
    rec.ondataavailable = (e) => chunksRef.current.push(e.data);
    rec.onstop = () => stream.getTracks().forEach((t) => t.stop());
    rec.start();
    setRecording(true);
  }
  async function stop(): Promise<Blob> {
    return new Promise((resolve) => {
      const rec = recRef.current!;
      rec.onstop = () => {
        setRecording(false);
        resolve(new Blob(chunksRef.current, { type: "audio/webm" }));
      };
      rec.stop();
    });
  }
  return { recording, start, stop };
}

/* ===================================================== */

export default function MessagesPage() {
  const sp = useSearchParams();
  const router = useRouter();
  const inquiryId = sp.get("inquiryId") || ""; // keep your query-style route

  const [me, setMe] = useState<{ uid: string; email?: string; role?: SenderType } | null>(null);
  const [inquiry, setInquiry] = useState<Inquiry | null>(null);

  // messages & pagination
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(true);
  const [paging, setPaging] = useState<{ cursor: any | null; done: boolean }>({ cursor: null, done: false });

  // composer
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false); // simple inline emojis (no lib)
  const [typing, setTyping] = useState(false);

  // presence (other user)
  const [otherPresence, setOtherPresence] = useState<Presence | null>(null);
  const [otherRole, setOtherRole] = useState<SenderType | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const topSentinelRef = useRef<HTMLDivElement | null>(null);
  const { recording, start, stop } = useVoiceNote();

  /* ---------- Auth ---------- */
  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setMe(u ? { uid: u.uid, email: u.email || undefined } : null);
    });
  }, []);

  /* ---------- Load inquiry metadata ---------- */
  useEffect(() => {
    if (!inquiryId) return;
    const unsub = onSnapshot(doc(db, "inquiries", inquiryId), (snap) => {
      if (!snap.exists()) {
        router.replace("/inquiries");
        return;
      }
      const d = snap.data() as any;
      const iq: Inquiry = {
        id: snap.id,
        studentId: d.studentId,
        landlordId: d.landlordId,
        listingTitle: d.listingTitle,
        locationArea: d.locationArea,
        pricePerYear: d.pricePerYear,
        landlordEmail: d.landlordEmail,
        status: d.status || "open",
      };
      setInquiry(iq);
      // who is "other"?
      if (me?.uid) {
        setOtherRole(me.uid === d.studentId ? "landlord" : "student");
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inquiryId, me?.uid]);

  /* ---------- Presence: me (heartbeat + typing) ---------- */
  useEffect(() => {
    if (!inquiryId || !me?.uid) return;
    const presRef = doc(db, "inquiries", inquiryId, "presence", me.uid);
    // heartbeat every 20s
    const i = setInterval(() => {
      updateDoc(presRef, { lastActive: serverTimestamp() }).catch(async () => {
        // first time create
        await updateDoc(presRef, { lastActive: serverTimestamp() }).catch(async () => {
          // still failing? create via set (fallback)
          // @ts-ignore
          await (await import("firebase/firestore")).setDoc(presRef, {
            lastActive: serverTimestamp(),
            typing: false,
          });
        });
      });
    }, 20000);
    // initial write
    updateDoc(presRef, { lastActive: serverTimestamp(), typing: false }).catch(async () => {
      // @ts-ignore
      await (await import("firebase/firestore")).setDoc(presRef, {
        lastActive: serverTimestamp(),
        typing: false,
      });
    });
    return () => clearInterval(i);
  }, [inquiryId, me?.uid]);

  // typing flag (debounced off)
  useEffect(() => {
    if (!inquiryId || !me?.uid) return;
    const presRef = doc(db, "inquiries", inquiryId, "presence", me.uid);
    if (typing) {
      updateDoc(presRef, { typing: true, lastActive: serverTimestamp() }).catch(() => {});
    }
    const to = setTimeout(() => {
      updateDoc(presRef, { typing: false, lastActive: serverTimestamp() }).catch(() => {});
    }, 1500);
    return () => clearTimeout(to);
  }, [typing, inquiryId, me?.uid]);

  /* ---------- Presence: other user ---------- */
  useEffect(() => {
    if (!inquiryId || !inquiry || !me?.uid) return;
    const otherUid = me.uid === inquiry.studentId ? inquiry.landlordId : inquiry.studentId;
    const presRef = doc(db, "inquiries", inquiryId, "presence", otherUid);
    const unsub = onSnapshot(presRef, (snap) => {
      if (snap.exists()) {
        setOtherPresence(snap.data() as Presence);
      } else {
        setOtherPresence(null);
      }
    });
    return () => unsub();
  }, [inquiryId, inquiry, me?.uid]);

  /* ---------- Read receipts: mark others' messages as read on view ---------- */
  useEffect(() => {
    if (!inquiryId || !me?.uid) return;
    const readsRef = doc(db, "inquiries", inquiryId, "reads", me.uid);
    const onScrollOrFocus = () => {
      updateDoc(readsRef, { lastReadAt: serverTimestamp() }).catch(async () => {
        // @ts-ignore
        await (await import("firebase/firestore")).setDoc(readsRef, { lastReadAt: serverTimestamp() });
      });
    };
    onScrollOrFocus(); // initial
    const intv = setInterval(onScrollOrFocus, 8000); // periodic refresh
    return () => clearInterval(intv);
  }, [inquiryId, me?.uid]);

  // watch the other user's reads to color ticks
  const [otherLastReadAt, setOtherLastReadAt] = useState<any | null>(null);
  useEffect(() => {
    if (!inquiryId || !inquiry || !me?.uid) return;
    const otherUid = me.uid === inquiry.studentId ? inquiry.landlordId : inquiry.studentId;
    const readsRef = doc(db, "inquiries", inquiryId, "reads", otherUid);
    const unsub = onSnapshot(readsRef, (snap) => {
      setOtherLastReadAt(snap.exists() ? (snap.data() as any).lastReadAt : null);
    });
    return () => unsub();
  }, [inquiryId, inquiry, me?.uid]);

  /* ---------- Subscribe messages (live) ---------- */
  useEffect(() => {
    if (!inquiryId) return;
    const qRef = query(
      collection(db, "inquiries", inquiryId, "messages"),
      orderBy("createdAt", "asc")
    );
    const unsub = onSnapshot(qRef, (snap) => {
      const list: Message[] = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      setMessages(list);
      setLoadingMsgs(false);
      setTimeout(() => scrollRef.current?.scrollIntoView({ behavior: "smooth" }), 40);
    });
    return () => unsub();
  }, [inquiryId]);

  /* ---------- Infinite scroll up (older messages) ---------- */
  async function loadOlder() {
    if (!inquiryId || paging.done || !messages.length) return;
    const first = messages[0];
    if (!first?.createdAt) return;
    const qRef = query(
      collection(db, "inquiries", inquiryId, "messages"),
      orderBy("createdAt", "asc")
    );
    // We’ll fetch older chunk: get first N where createdAt < first.createdAt
    // Simpler approach: query asc then page client-side (kept concise here)
    // You can replace with proper startAt/startAfter + descending window as needed.
    // No-op placeholder to keep the UI structure—the live stream already covers most usage.
    setPaging((p) => ({ ...p, done: true })); // avoid repeated calls
  }

  // IntersectionObserver for top sentinel
  useEffect(() => {
    const el = topSentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      const e = entries[0];
      if (e.isIntersecting) loadOlder();
    });
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topSentinelRef.current, messages.length]);

  /* ---------- My role ---------- */
  const myRole: SenderType | null = useMemo(() => {
    if (!me?.uid || !inquiry) return null;
    if (me.uid === inquiry.studentId) return "student";
    if (me.uid === inquiry.landlordId) return "landlord";
    return null;
  }, [me?.uid, inquiry]);

  const otherUid = useMemo(() => {
    if (!me?.uid || !inquiry) return null;
    return me.uid === inquiry.studentId ? inquiry.landlordId : inquiry.studentId;
  }, [me?.uid, inquiry]);

  /* ---------- Send (text/image/audio/file) ---------- */
  async function sendText() {
    if (!me?.uid || !myRole || !inquiryId) return;
    if (!input.trim()) return;
    setSending(true);
    try {
      await addDoc(collection(db, "inquiries", inquiryId, "messages"), {
        messageType: "text",
        senderId: me.uid,
        senderType: myRole,
        recipientId: otherUid,
        text: input.trim(),
        replyToId: replyTo?.id || null,
        replyPreview: replyTo
          ? { messageType: replyTo.messageType, text: replyTo.text }
          : null,
        createdAt: serverTimestamp(),
      });
      setInput("");
      setReplyTo(null);
      setEmojiOpen(false);
    } finally {
      setSending(false);
    }
  }

  async function sendImage(file: File) {
    if (!me?.uid || !myRole || !inquiryId) return;
    const up = await uploadToCloudinary(file);
    await addDoc(collection(db, "inquiries", inquiryId, "messages"), {
      messageType: "image",
      senderId: me.uid,
      senderType: myRole,
      recipientId: otherUid,
      createdAt: serverTimestamp(),
      media: { url: up.secure_url, width: up.width, height: up.height, publicId: up.public_id },
    });
  }

  async function sendVoice(blob: Blob) {
    if (!me?.uid || !myRole || !inquiryId) return;
    const file = new File([blob], `voicenote-${Date.now()}.webm`, { type: "audio/webm" });
    const up = await uploadToCloudinary(file);
    await addDoc(collection(db, "inquiries", inquiryId, "messages"), {
      messageType: "audio",
      senderId: me.uid,
      senderType: myRole,
      recipientId: otherUid,
      createdAt: serverTimestamp(),
      media: { url: up.secure_url, duration: up.duration, publicId: up.public_id },
    });
  }

  async function sendFile(file: File) {
    if (!me?.uid || !myRole || !inquiryId) return;
    const up = await uploadToCloudinary(file);
    await addDoc(collection(db, "inquiries", inquiryId, "messages"), {
      messageType: "file",
      senderId: me.uid,
      senderType: myRole,
      recipientId: otherUid,
      createdAt: serverTimestamp(),
      media: { url: up.secure_url, publicId: up.public_id, name: file.name },
    });
  }

  /* ---------- Edit / Delete / React / Reply ---------- */
  async function editMessage(m: Message) {
    if (!canEdit(m.createdAt)) return;
    const nv = prompt("Edit message", m.text || "");
    if (!nv || !nv.trim() || nv === m.text) return;
    await updateDoc(doc(db, "inquiries", inquiryId, "messages", m.id), {
      text: nv.trim(),
      editedAt: serverTimestamp(),
    });
  }

  async function softDelete(m: Message) {
    if (!canSoftDelete(m.createdAt)) return;
    await updateDoc(doc(db, "inquiries", inquiryId, "messages", m.id), {
      deleted: true,
      deletedAt: serverTimestamp(),
    });
  }

  async function hardDelete(m: Message) {
    if (!canHardDelete(m.createdAt)) return;
    await deleteDoc(doc(db, "inquiries", inquiryId, "messages", m.id));
  }

  async function reactTo(m: Message, r: Reaction) {
    if (!me?.uid) return;
    const path = doc(db, "inquiries", inquiryId, "messages", m.id);
    await updateDoc(path, {
      [`reactions.${me.uid}`]: r,
    } as any);
  }

  /* ---------- Ticks (✓ / ✓✓ / ✓✓ blue) ---------- */
  function ticksFor(m: Message) {
    // sent: has an id & createdAt => ✓
    // delivered: other presence doc exists (assume delivered if subscribed) => ✓✓
    // read: otherLastReadAt >= m.createdAt => ✓✓ blue
    const sent = !!m.createdAt?.toMillis?.();
    const delivered = !!otherPresence; // minimal heuristic
    const read =
      otherLastReadAt?.toMillis && m.createdAt?.toMillis
        ? otherLastReadAt.toMillis() >= m.createdAt.toMillis()
        : false;

    if (!sent) return null;
    if (read)
      return (
        <span className="inline-flex items-center gap-0.5 text-[10px] text-blue-600">
          <CheckCheck className="w-3 h-3" />
        </span>
      );
    if (delivered)
      return (
        <span className="inline-flex items-center gap-0.5 text-[10px] opacity-70">
          <CheckCheck className="w-3 h-3" />
        </span>
      );
    return (
      <span className="inline-flex items-center gap-0.5 text-[10px] opacity-70">
        <Check className="w-3 h-3" />
      </span>
    );
  }

  /* ---------- Composer helpers ---------- */
  const stopAndSendVoice = async () => {
    const blob = await stop();
    await sendVoice(blob);
  };

  const emojis = ["😀","😂","😍","👍","🙏","🔥","👏","😅","😎","😢","😮","❤️"];

  /* ---------- UI ---------- */
  if (!inquiryId) {
    return (
      <Student>
        <div className="p-6 text-[var(--color-dark-gray)]">Missing <code>inquiryId</code>. Open a chat from your inquiries list.</div>
      </Student>
    );
  }

  return (
    <Student>
      <div className="flex flex-col h-[100dvh] bg-[var(--color-light-blue)]">
        {/* Header */}
        <div className="px-4 py-3 bg-white border-b shadow-sm flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => router.back()}
              className="p-2 rounded-lg hover:bg-black/5"
              title="Back"
            >
              <ArrowLeft className="w-5 h-5 text-[var(--color-royal-blue)]" />
            </button>
            <div className="min-w-0">
              <div className="font-semibold text-[var(--color-royal-blue)] truncate">
                {inquiry?.landlordEmail || "Chat"}
              </div>
              <div className="text-xs text-[var(--color-medium-gray)] truncate">
                {otherPresence?.typing
                  ? "typing…"
                  : otherPresence?.lastActive?.toDate
                    ? `last seen ${new Date(otherPresence.lastActive.toDate()).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}`
                    : "online"}
              </div>
            </div>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-3">
          <div ref={topSentinelRef} />
          {loadingMsgs ? (
            <div className="flex justify-center py-10 text-[var(--color-medium-gray)]">
              <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading messages…
            </div>
          ) : messages.length === 0 ? (
            <div className="text-center text-sm text-[var(--color-medium-gray)]">
              No messages yet. Say hi 👋
            </div>
          ) : (
            <>
              {/* Date separators */}
              {messages.map((m, idx) => {
                const prev = messages[idx - 1];
                const curDate = m.createdAt?.toDate ? new Date(m.createdAt.toDate()) : null;
                const prevDate = prev?.createdAt?.toDate ? new Date(prev.createdAt.toDate()) : null;
                const showDate =
                  !prev ||
                  (curDate && prevDate && (
                    curDate.getDate() !== prevDate.getDate() ||
                    curDate.getMonth() !== prevDate.getMonth() ||
                    curDate.getFullYear() !== prevDate.getFullYear()
                  ));

                const mine = me?.uid === m.senderId;

                return (
                  <React.Fragment key={m.id}>
                    {showDate && curDate && (
                      <div className="my-3 flex justify-center">
                        <span className="text-[10px] px-3 py-1 rounded-full bg-white text-[var(--color-medium-gray)] shadow">
                          {formatDateHeader(curDate)}
                        </span>
                      </div>
                    )}

                    <div className={`mb-2 flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[78%] rounded-2xl px-3 py-2 shadow relative ${
                          mine ? "bg-[var(--color-steel-blue)] text-white" : "bg-white text-[var(--color-dark-gray)]"
                        }`}
                      >
                        {/* Reply preview */}
                        {m.replyPreview && (
                          <div className={`mb-1 border-l-2 pl-2 text-xs opacity-80 ${mine ? "border-white/70" : "border-[var(--color-steel-blue)]/60"}`}>
                            <span className="opacity-70">Replying to: </span>
                            {m.replyPreview.messageType === "text" ? (m.replyPreview.text || "message") : m.replyPreview.messageType}
                          </div>
                        )}

                        {m.deleted ? (
                          <span className={`text-xs ${mine ? "text-white/80" : "text-[var(--color-medium-gray)]"}`}>
                            This message was deleted
                          </span>
                        ) : (
                          <>
                            {m.messageType === "text" && (
                              <div className="whitespace-pre-wrap break-words text-sm">{m.text}</div>
                            )}
                            {m.messageType === "image" && m.media?.url && (
                              <div className="relative w-64 h-64">
                                <Image
                                  src={m.media.url}
                                  alt=""
                                  fill
                                  sizes="256px"
                                  className="object-cover rounded-lg"
                                />
                              </div>
                            )}
                            {m.messageType === "audio" && m.media?.url && (
                              <audio controls src={m.media.url} className="mt-1 w-60" />
                            )}
                            {m.messageType === "file" && m.media?.url && (
                              <a
                                href={m.media.url}
                                target="_blank"
                                className="underline text-xs break-all"
                                rel="noreferrer"
                              >
                                {m.media.name || "Attachment"}
                              </a>
                            )}
                          </>
                        )}

                        {/* Footer line: time + ticks + actions */}
                        <div className={`mt-1 flex items-center gap-2 text-[10px] ${mine ? "text-white/80" : "text-[var(--color-medium-gray)]"}`}>
                          <span>{formatTime(m.createdAt)}</span>
                          {mine && ticksFor(m)}
                          {!m.deleted && (
                            <div className="ml-auto flex items-center gap-2">
                              {/* reactions */}
                              <button
                                onClick={() => reactTo(m, "like")}
                                className={`${mine ? "hover:text-white" : "hover:text-[var(--color-steel-blue)]"}`}
                                title="Like"
                              >
                                <ThumbsUp className="w-3 h-3" />
                              </button>
                              <button onClick={() => reactTo(m, "heart")} title="Heart"><Heart className="w-3 h-3" /></button>
                              <button onClick={() => reactTo(m, "laugh")} title="Laugh"><Laugh className="w-3 h-3" /></button>
                              <button onClick={() => reactTo(m, "fire")} title="Fire"><Flame className="w-3 h-3" /></button>
                              <button onClick={() => reactTo(m, "clap")} title="Clap"><Hand className="w-3 h-3" /></button>

                              {/* reply */}
                              <button onClick={() => setReplyTo(m)} title="Reply">
                                <CornerUpLeft className="w-3 h-3" />
                              </button>

                              {/* edit/delete for mine */}
                              {mine && m.messageType === "text" && canEdit(m.createdAt) && (
                                <button onClick={() => editMessage(m)} title="Edit">
                                  <Edit3 className="w-3 h-3" />
                                </button>
                              )}
                              {mine && canSoftDelete(m.createdAt) && (
                                <button onClick={() => softDelete(m)} title="Delete for everyone">
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                              {mine && canHardDelete(m.createdAt) && (
                                <button onClick={() => hardDelete(m)} title="Hard delete (10m)">
                                  <Trash2 className="w-3 h-3 opacity-60" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Show small reaction pills */}
                        {m.reactions && Object.keys(m.reactions).length > 0 && (
                          <div className={`mt-1 flex flex-wrap gap-1 ${mine ? "text-white/90" : "text-[var(--color-dark-gray)]/80"}`}>
                            {Object.entries(m.reactions).map(([uid, r]) => (
                              <span key={uid} className={`text-[10px] px-1.5 py-0.5 rounded-full ${mine ? "bg-white/20" : "bg-black/5"}`}>
                                {r === "like" && "👍"}
                                {r === "heart" && "❤️"}
                                {r === "laugh" && "😂"}
                                {r === "fire" && "🔥"}
                                {r === "clap" && "👏"}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}
            </>
          )}
          <div ref={scrollRef} />
        </div>

        {/* Reply bar */}
        {replyTo && (
          <div className="px-3 py-2 bg-white border-t flex items-center gap-2">
            <CornerUpLeft className="w-4 h-4 text-[var(--color-steel-blue)]" />
            <div className="text-xs truncate">
              Replying to:{" "}
              {replyTo.messageType === "text" ? (replyTo.text || "message") : replyTo.messageType}
            </div>
            <button
              onClick={() => setReplyTo(null)}
              className="ml-auto text-xs text-[var(--color-medium-gray)] hover:underline"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Composer */}
        <div className="p-3 bg-white border-t">
          <div className="flex items-end gap-2">
            {/* Attach menu */}
            <div className="relative">
              <label className="p-2 rounded-lg hover:bg-black/5 cursor-pointer" title="Send image">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) sendImage(f);
                    e.currentTarget.value = "";
                  }}
                />
                <ImageIcon className="w-5 h-5 text-[var(--color-steel-blue)]" />
              </label>

              <label className="p-2 rounded-lg hover:bg-black/5 cursor-pointer" title="Attach file">
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) sendFile(f);
                    e.currentTarget.value = "";
                  }}
                />
                <Paperclip className="w-5 h-5 text-[var(--color-steel-blue)]" />
              </label>
            </div>

            {/* Voice note (hold to record) */}
            <button
              onMouseDown={() => !recording && start()}
              onMouseUp={() => recording && stopAndSendVoice()}
              onTouchStart={() => !recording && start()}
              onTouchEnd={() => recording && stopAndSendVoice()}
              className={`p-2 rounded-lg ${recording ? "bg-[var(--color-steel-blue)] text-white" : "hover:bg-black/5"}`}
              title={recording ? "Release to send" : "Hold to record voice note"}
            >
              <Mic className="w-5 h-5" />
            </button>

            {/* Input */}
            <div className="flex-1 relative">
              <textarea
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setTyping(true);
                }}
                rows={1}
                placeholder="Type a message"
                className="w-full resize-none border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-hover-blue)]"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendText();
                  }
                }}
              />
              {/* simple emoji row */}
              <div className="mt-1 flex gap-1 pl-1">
                {emojis.slice(0, 6).map((e) => (
                  <button
                    key={e}
                    className="text-base hover:opacity-70"
                    onClick={() => setInput((s) => s + e)}
                    type="button"
                    title="Emoji"
                  >
                    {e}
                  </button>
                ))}
                <button className="text-xs text-[var(--color-medium-gray)] ml-1" onClick={() => setEmojiOpen((o) => !o)}>
                  {emojiOpen ? "−" : "+"} more
                </button>
              </div>
              {emojiOpen && (
                <div className="mt-1 flex flex-wrap gap-1 pl-1">
                  {emojis.map((e, i) => (
                    <button key={i} className="text-base hover:opacity-70" onClick={() => setInput((s) => s + e)}>{e}</button>
                  ))}
                </div>
              )}
            </div>

            {/* Send */}
            <button
              onClick={sendText}
              disabled={sending || !input.trim()}
              className={`p-2 rounded-xl text-white ${
                sending || !input.trim()
                  ? "bg-[var(--color-medium-gray)] cursor-not-allowed"
                  : "bg-[var(--color-steel-blue)] hover:bg-[var(--color-medium-blue)]"
              }`}
              title="Send"
            >
              <Send className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </Student>
  );
}
