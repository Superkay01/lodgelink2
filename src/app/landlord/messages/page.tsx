'use client';

import LandlordLayout from '@/components/LandlordLayout';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';

import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '@/app/lib/firebase';
import {
  addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query,
  serverTimestamp, updateDoc
} from 'firebase/firestore';

import {
  ArrowLeft, Smile, Image as ImageIcon, Paperclip, Mic, Send,
  Phone, Video, MoreVertical, Edit3, Trash2, CornerUpLeft,
  Check, CheckCheck, X
} from 'lucide-react';

/* ================= Cloudinary (unsigned) ================= */
const CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME!;
const UPLOAD_PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET!;
async function uploadToCloudinary(file: File) {
  const form = new FormData();
  form.append('file', file);
  form.append('upload_preset', UPLOAD_PRESET);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/upload`, { method: 'POST', body: form });
  if (!res.ok) throw new Error('Cloudinary upload failed');
  return res.json() as Promise<{
    secure_url: string; width?: number; height?: number; duration?: number;
    public_id?: string; resource_type?: string; format?: string;
  }>;
}

/* ================= Types ================= */
type MsgType = 'text'|'image'|'audio'|'file'|'call';
type SenderType = 'student'|'landlord'|'system';
type Reaction = 'like'|'heart'|'laugh'|'fire'|'clap';

type MessageDoc = {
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
  replyToId?: string | null;
  replyPreview?: { text?: string; messageType: MsgType } | null;
  reactions?: Record<string, Reaction>;
  call?: {
    action: 'offer'|'answer'|'ice'|'hangup'|'busy'|'missed'|'ringing'|'accepted'|'ended';
    sdpType?: 'offer'|'answer';
    sdp?: string;
    candidate?: any;
    callId?: string;
  };
};

type Inquiry = {
  id: string;
  studentId: string;
  landlordId: string;
  listingTitle?: string;
  locationArea?: string;
  pricePerYear?: number | string;
  studentEmail?: string;
  landlordEmail?: string;
  status?: string;
};

type Presence = { typing?: boolean; lastActive?: any };

/* ================= Helpers (WhatsApp-like limits) ================= */
const canEdit = (ts: any) => Date.now() < (ts?.toMillis?.() ?? 0) + 15 * 60 * 1000;
const canHardDelete = (ts: any) => Date.now() < (ts?.toMillis?.() ?? 0) + 10 * 60 * 1000;
const canSoftDelete = (ts: any) => Date.now() < (ts?.toMillis?.() ?? 0) + 48 * 60 * 60 * 1000;

function formatTime(ts?: any) {
  if (!ts?.toDate) return '';
  const d = ts.toDate() as Date;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
function formatDateHeader(d: Date) {
  const t = new Date();
  const y = new Date(); y.setDate(t.getDate() - 1);
  const same = (a: Date, b: Date) =>
    a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate();
  if (same(d,t)) return 'Today';
  if (same(d,y)) return 'Yesterday';
  return d.toLocaleDateString();
}

/* ================= Voice Note Hook ================= */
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
    rec.onstop = () => stream.getTracks().forEach(t => t.stop());
    rec.start();
    setRecording(true);
  }
  async function stop(): Promise<Blob> {
    return new Promise((resolve) => {
      const rec = recRef.current!;
      rec.onstop = () => {
        setRecording(false);
        resolve(new Blob(chunksRef.current, { type: 'audio/webm' }));
      };
      rec.stop();
    });
  }
  return { recording, start, stop };
}

/* ================= Minimal WebRTC (signaling via Firestore) ================= */
function useCall(inquiryId: string, meId: string | null, myRole: SenderType | null) {
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const [incoming, setIncoming] = useState<null | { from: string; sdp: string }>(null);
  const [inCall, setInCall] = useState(false);

  useEffect(() => {
    if (!inquiryId) return;
    const qRef = query(collection(db, 'inquiries', inquiryId, 'messages'), orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(qRef, (snap) => {
      snap.docChanges().forEach((ch) => {
        const d = ch.doc.data() as MessageDoc;
        if (d.messageType !== 'call' || !d.call) return;
        const { action, sdp, candidate } = d.call;
        const pc = pcRef.current;
        if (!pc) return;

        if (action === 'offer' && meId && d.senderId !== meId && sdp) {
          setIncoming({ from: d.senderId, sdp });
        }
        if (action === 'answer' && meId && d.senderId !== meId && sdp) {
          pc.setRemoteDescription({ type: 'answer', sdp });
        }
        if (action === 'ice' && candidate) {
          pc.addIceCandidate(candidate);
        }
        if (action === 'hangup' || action === 'ended') {
          endCall();
        }
      });
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inquiryId, meId]);

  async function startCall(video = true) {
    if (!meId || !myRole) return;
    pcRef.current = new RTCPeerConnection();
    const pc = pcRef.current;
    const stream = await navigator.mediaDevices.getUserMedia({ video, audio: true });
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;
    stream.getTracks().forEach(t => pc.addTrack(t, stream));
    pc.ontrack = (e) => (remoteVideoRef.current && (remoteVideoRef.current.srcObject = e.streams[0]));
    pc.onicecandidate = async (e) => {
      if (e.candidate) {
        await addDoc(collection(db, 'inquiries', inquiryId, 'messages'), {
          messageType: 'call', senderId: meId, senderType: myRole, createdAt: serverTimestamp(),
          call: { action: 'ice', candidate: e.candidate }
        } as MessageDoc);
      }
    };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await addDoc(collection(db, 'inquiries', inquiryId, 'messages'), {
      messageType: 'call', senderId: meId, senderType: myRole, createdAt: serverTimestamp(),
      call: { action: 'offer', sdpType: 'offer', sdp: offer.sdp }
    } as MessageDoc);
    setInCall(true);
  }

  async function acceptCall(fromSdp: string) {
    if (!meId || !myRole) return;
    pcRef.current = new RTCPeerConnection();
    const pc = pcRef.current;
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;
    stream.getTracks().forEach(t => pc.addTrack(t, stream));
    pc.ontrack = (e) => (remoteVideoRef.current && (remoteVideoRef.current.srcObject = e.streams[0]));
    pc.onicecandidate = async (e) => {
      if (e.candidate) {
        await addDoc(collection(db, 'inquiries', inquiryId, 'messages'), {
          messageType: 'call', senderId: meId, senderType: myRole, createdAt: serverTimestamp(),
          call: { action: 'ice', candidate: e.candidate }
        } as MessageDoc);
      }
    };
    await pc.setRemoteDescription({ type: 'offer', sdp: fromSdp });
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await addDoc(collection(db, 'inquiries', inquiryId, 'messages'), {
      messageType: 'call', senderId: meId, senderType: myRole, createdAt: serverTimestamp(),
      call: { action: 'answer', sdpType: 'answer', sdp: answer.sdp }
    } as MessageDoc);
    setInCall(true); setIncoming(null);
  }

  async function endCall() {
    pcRef.current?.getSenders().forEach(s => s.track?.stop());
    pcRef.current?.close(); pcRef.current = null;
    setInCall(false); setIncoming(null);
    if (inquiryId && meId && myRole) {
      await addDoc(collection(db, 'inquiries', inquiryId, 'messages'), {
        messageType: 'call', senderId: meId, senderType: myRole, createdAt: serverTimestamp(),
        call: { action: 'hangup' }
      } as MessageDoc);
    }
  }

  return { localVideoRef, remoteVideoRef, incoming, inCall, startCall, acceptCall, endCall };
}

/* ================= Component ================= */
export default function LandlordMessagesPage() {
  const router = useRouter();
  const sp = useSearchParams();
  const inquiryId = sp.get('inquiryId') || ''; // list links use ?inquiryId=

  const [me, setMe] = useState<{ uid: string; email?: string } | null>(null);
  const [inquiry, setInquiry] = useState<Inquiry | null>(null);
  const [msgs, setMsgs] = useState<MessageDoc[]>([]);
  const [input, setInput] = useState('');
  const [replyTo, setReplyTo] = useState<MessageDoc | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [typing, setTyping] = useState(false);

  const [otherPresence, setOtherPresence] = useState<Presence | null>(null);
  const [otherLastReadAt, setOtherLastReadAt] = useState<any | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);

  // ✅ single voice-note hook (renamed recording -> isRecording to avoid duplicates)
  const { recording: isRecording, start: startRec, stop: stopRec } = useVoiceNote();

  // auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setMe(u ? { uid: u.uid, email: u.email || undefined } : null));
    return () => unsub();
  }, []);

  // inquiry meta
  useEffect(() => {
    if (!inquiryId) return;
    const unsub = onSnapshot(doc(db, 'inquiries', inquiryId), (snap) => {
      if (!snap.exists()) return router.replace('/landlord/inquiries');
      const d = snap.data() as any;
      setInquiry({
        id: snap.id,
        studentId: d.studentId,
        landlordId: d.landlordId,
        listingTitle: d.listingTitle,
        locationArea: d.locationArea,
        pricePerYear: d.pricePerYear,
        studentEmail: d.studentEmail,
        landlordEmail: d.landlordEmail,
        status: d.status,
      });
    });
    return () => unsub();
  }, [inquiryId, router]);

  // messages stream
  useEffect(() => {
    if (!inquiryId) return;
    const qRef = query(collection(db, 'inquiries', inquiryId, 'messages'), orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(qRef, (snap) => {
      const out = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as MessageDoc[];
      setMsgs(out);
      setTimeout(() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }), 40);
    });
    return () => unsub();
  }, [inquiryId]);

  // role & other uid
  const myRole: SenderType | null = useMemo(() => {
    if (!me?.uid || !inquiry) return null;
    if (me.uid === inquiry.landlordId) return 'landlord';
    if (me.uid === inquiry.studentId) return 'student';
    return null;
  }, [me?.uid, inquiry]);

  const otherUid = useMemo(() => {
    if (!me?.uid || !inquiry) return null;
    return me.uid === inquiry.landlordId ? inquiry.studentId : inquiry.landlordId;
  }, [me?.uid, inquiry]);

  /* ===== presence: me ===== */
  useEffect(() => {
    if (!inquiryId || !me?.uid) return;
    const presRef = doc(db, 'inquiries', inquiryId, 'presence', me.uid);
    const write = () => updateDoc(presRef, { lastActive: serverTimestamp(), typing: false }).catch(async () => {
     
      await (await import('firebase/firestore')).setDoc(presRef, { lastActive: serverTimestamp(), typing: false });
    });
    write();
    const intv = setInterval(write, 20000);
    return () => clearInterval(intv);
  }, [inquiryId, me?.uid]);

  // typing flag debounce
  useEffect(() => {
    if (!inquiryId || !me?.uid) return;
    const presRef = doc(db, 'inquiries', inquiryId, 'presence', me.uid);
    if (typing) updateDoc(presRef, { typing: true, lastActive: serverTimestamp() }).catch(() => {});
    const to = setTimeout(() => updateDoc(presRef, { typing: false, lastActive: serverTimestamp() }).catch(() => {}), 1500);
    return () => clearTimeout(to);
  }, [typing, inquiryId, me?.uid]);

  /* ===== presence: other ===== */
  useEffect(() => {
    if (!inquiryId || !otherUid) return;
    const presRef = doc(db, 'inquiries', inquiryId, 'presence', otherUid);
    const unsub = onSnapshot(presRef, (snap) => setOtherPresence(snap.exists() ? (snap.data() as any) : null));
    return () => unsub();
  }, [inquiryId, otherUid]);

  /* ===== read receipts ===== */
  useEffect(() => {
    if (!inquiryId || !me?.uid) return;
    const readsRef = doc(db, 'inquiries', inquiryId, 'reads', me.uid);
    const write = () => updateDoc(readsRef, { lastReadAt: serverTimestamp() }).catch(async () => {
      
      await (await import('firebase/firestore')).setDoc(readsRef, { lastReadAt: serverTimestamp() });
    });
    write();
    const intv = setInterval(write, 8000);
    return () => clearInterval(intv);
  }, [inquiryId, me?.uid]);

  useEffect(() => {
    if (!inquiryId || !otherUid) return;
    const readsRef = doc(db, 'inquiries', inquiryId, 'reads', otherUid);
    const unsub = onSnapshot(readsRef, (snap) => setOtherLastReadAt(snap.exists() ? (snap.data() as any).lastReadAt : null));
    return () => unsub();
  }, [inquiryId, otherUid]);

  /* ===== send actions ===== */
  async function sendText() {
    if (!me?.uid || !myRole || !inquiryId || !otherUid) return;
    if (!input.trim()) return;
    await addDoc(collection(db, 'inquiries', inquiryId, 'messages'), {
      messageType: 'text',
      senderId: me.uid,
      senderType: myRole,
      recipientId: otherUid,
      text: input.trim(),
      replyToId: replyTo?.id || null,
      replyPreview: replyTo ? { messageType: replyTo.messageType, text: replyTo.text } : null,
      createdAt: serverTimestamp(),
    } as any);
    setInput(''); setReplyTo(null); setEmojiOpen(false);
  }

  async function sendImage(file: File) {
    if (!me?.uid || !myRole || !inquiryId || !otherUid) return;
    const up = await uploadToCloudinary(file);
    await addDoc(collection(db, 'inquiries', inquiryId, 'messages'), {
      messageType: 'image',
      senderId: me.uid,
      senderType: myRole,
      recipientId: otherUid,
      createdAt: serverTimestamp(),
      media: { url: up.secure_url, width: up.width, height: up.height, publicId: up.public_id },
    } as any);
  }

  async function sendFile(file: File) {
    if (!me?.uid || !myRole || !inquiryId || !otherUid) return;
    const up = await uploadToCloudinary(file);
    await addDoc(collection(db, 'inquiries', inquiryId, 'messages'), {
      messageType: 'file',
      senderId: me.uid,
      senderType: myRole,
      recipientId: otherUid,
      createdAt: serverTimestamp(),
      media: { url: up.secure_url, publicId: up.public_id, name: file.name },
    } as any);
  }

  const stopAndSendVoice = async () => {
    if (!me?.uid || !myRole || !inquiryId || !otherUid) return;
    const blob = await stopRec();
    const file = new File([blob], `voicenote-${Date.now()}.webm`, { type: 'audio/webm' });
    const up = await uploadToCloudinary(file);
    await addDoc(collection(db, 'inquiries', inquiryId, 'messages'), {
      messageType: 'audio',
      senderId: me.uid,
      senderType: myRole,
      recipientId: otherUid,
      createdAt: serverTimestamp(),
      media: { url: up.secure_url, duration: up.duration, publicId: up.public_id },
    } as any);
  };

  // edit/delete/reply/react
  async function editMessage(m: MessageDoc) {
    if (m.messageType !== 'text' || !canEdit(m.createdAt)) return;
    const nv = prompt('Edit message', m.text || '');
    if (!nv || !nv.trim() || nv === m.text) return;
    await updateDoc(doc(db, 'inquiries', inquiryId, 'messages', m.id), {
      text: nv.trim(),
      editedAt: serverTimestamp(),
    });
  }
  async function softDelete(m: MessageDoc) {
    if (!canSoftDelete(m.createdAt)) return;
    await updateDoc(doc(db, 'inquiries', inquiryId, 'messages', m.id), {
      deleted: true, deletedAt: serverTimestamp(),
    });
  }
  async function hardDelete(m: MessageDoc) {
    if (!canHardDelete(m.createdAt)) return;
    await deleteDoc(doc(db, 'inquiries', inquiryId, 'messages', m.id));
  }
  async function reactTo(m: MessageDoc, r: Reaction) {
    if (!me?.uid) return;
    await updateDoc(doc(db, 'inquiries', inquiryId, 'messages', m.id), { [`reactions.${me.uid}`]: r } as any);
  }

  // ticks (✓ / ✓✓ / ✓✓ blue)
  function ticksFor(m: MessageDoc) {
    const sent = !!m.createdAt?.toMillis?.();
    const delivered = !!otherPresence;
    const read =
      otherLastReadAt?.toMillis && m.createdAt?.toMillis
        ? otherLastReadAt.toMillis() >= m.createdAt.toMillis()
        : false;

    if (!sent) return null;
    if (read) return <span className="inline-flex items-center gap-0.5 text-[10px] text-blue-600"><CheckCheck className="w-3 h-3" /></span>;
    if (delivered) return <span className="inline-flex items-center gap-0.5 text-[10px] opacity-70"><CheckCheck className="w-3 h-3" /></span>;
    return <span className="inline-flex items-center gap-0.5 text-[10px] opacity-70"><Check className="w-3 h-3" /></span>;
  }

  // call controls
  const { localVideoRef, remoteVideoRef, incoming, inCall, startCall, acceptCall, endCall } =
    useCall(inquiryId, me?.uid || null, myRole);

  const emojis =
    '😀😁😂🤣😊😍😘😎😇🙂🙃😉😌😋😜🤪🤫🤭🤔😴🥱😴🤗🤝👍👏🙏💪🔥❤️🧡💛💚💙💜🤍🤎🖤✨🎉🎊💯✅❌❗❓😢😭😮🤯😤😡😱😅😆😏😑🤤🤓🤠😷🤒🤕🤧🤮🤢🥳😺😸😹😻😼😽🙀😿😾'.split('');

  if (!inquiryId) {
    return (
      <LandlordLayout>
        <div className="p-6 text-[var(--color-dark-gray)]">Missing <code>inquiryId</code>. Open from your Inquiries list.</div>
      </LandlordLayout>
    );
  }

  return (
    <LandlordLayout>
      <div className="flex flex-col h-[100dvh] bg-[var(--color-light-blue)]">
        {/* Header */}
        <div className="px-4 py-3 bg-white shadow flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/landlord/inquiries" className="p-2 rounded-lg hover:bg-black/5" title="Back">
              <ArrowLeft className="w-5 h-5 text-[var(--color-royal-blue)]" />
            </Link>
            <div className="min-w-0">
              <div className="font-semibold text-[var(--color-royal-blue)] truncate">
                {inquiry?.studentEmail || 'Student'}
              </div>
              <div className="text-xs text-[var(--color-medium-gray)] truncate">
                {otherPresence?.typing
                  ? 'typing…'
                  : otherPresence?.lastActive?.toDate
                    ? `last seen ${new Date(otherPresence.lastActive.toDate()).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}`
                    : 'online'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => startCall(false)} className="p-2 rounded-lg hover:bg-black/5" title="Voice call"><Phone className="w-5 h-5" /></button>
            <button onClick={() => startCall(true)} className="p-2 rounded-lg hover:bg-black/5" title="Video call"><Video className="w-5 h-5" /></button>
            <button className="p-2 rounded-lg hover:bg-black/5" title="More"><MoreVertical className="w-5 h-5" /></button>
          </div>
        </div>

        {/* Call area */}
        {(inCall || incoming) && (
          <div className="p-3 bg-white border-b">
            {incoming && (
              <div className="mb-2 flex items-center gap-2">
                <span className="text-sm text-[var(--color-dark-gray)]">Incoming call…</span>
                <button
                  onClick={() => acceptCall(incoming.sdp)}
                  className="px-3 py-1 rounded bg-[var(--color-steel-blue)] text-white text-sm"
                >
                  Accept
                </button>
                <button
                  onClick={endCall}
                  className="px-3 py-1 rounded bg-[var(--color-medium-gray)] text-white text-sm"
                >
                  Decline
                </button>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <video ref={localVideoRef} autoPlay muted playsInline className="w-full rounded-lg bg-black/80" />
              <video ref={remoteVideoRef} autoPlay playsInline className="w-full rounded-lg bg-black/80" />
            </div>
            <div className="mt-2 text-right">
              <button onClick={endCall} className="inline-flex items-center gap-2 px-3 py-1 rounded bg-red-600 text-white text-sm">
                <X className="w-4 h-4" /> End
              </button>
            </div>
          </div>
        )}

        {/* Messages */}
        <div ref={listRef} className="flex-1 overflow-y-auto p-3 bg-[url('/whatsapp-bg.png')] bg-cover bg-center">
          {msgs.length === 0 ? (
            <div className="text-center text-sm text-[var(--color-medium-gray)] mt-8">No messages yet. Say hi 👋</div>
          ) : (
            msgs.map((m, i) => {
              const prev = msgs[i - 1];
              const curD = m.createdAt?.toDate ? new Date(m.createdAt.toDate()) : null;
              const prevD = prev?.createdAt?.toDate ? new Date(prev.createdAt.toDate()) : null;
              const showDate =
                !prev ||
                (curD && prevD && (
                  curD.getDate() !== prevD.getDate() ||
                  curD.getMonth() !== prevD.getMonth() ||
                  curD.getFullYear() !== prevD.getFullYear()
                ));
              const mine = me?.uid === m.senderId;

              return (
                <React.Fragment key={m.id}>
                  {showDate && curD && (
                    <div className="my-3 flex justify-center">
                      <span className="text-[10px] px-3 py-1 rounded-full bg-white text-[var(--color-medium-gray)] shadow">
                        {formatDateHeader(curD)}
                      </span>
                    </div>
                  )}

                  <div className={`mb-2 flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[78%] rounded-2xl px-3 py-2 shadow relative ${
                      mine ? 'bg-[var(--color-steel-blue)] text-white' : 'bg-white text-[var(--color-dark-gray)]'
                    }`}>
                      {/* reply preview */}
                      {m.replyPreview && (
                        <div className={`mb-1 border-l-2 pl-2 text-xs opacity-80 ${mine ? 'border-white/70' : 'border-[var(--color-steel-blue)]/60'}`}>
                          <span className="opacity-70">Replying to: </span>
                          {m.replyPreview.messageType === 'text' ? (m.replyPreview.text || 'message') : m.replyPreview.messageType}
                        </div>
                      )}

                      {m.deleted ? (
                        <span className={`text-xs ${mine ? 'text-white/80' : 'text-[var(--color-medium-gray)]'}`}>This message was deleted</span>
                      ) : (
                        <>
                          {m.messageType === 'text' && <div className="whitespace-pre-wrap break-words text-sm">{m.text}</div>}
                          {m.messageType === 'image' && m.media?.url && (
                            <div className="relative w-64 h-64"><Image src={m.media.url} alt="" fill sizes="256px" className="object-cover rounded-lg" /></div>
                          )}
                          {m.messageType === 'audio' && m.media?.url && (
                            <audio controls src={m.media.url} className="mt-1 w-60" />
                          )}
                          {m.messageType === 'file' && m.media?.url && (
                            <a href={m.media.url} target="_blank" rel="noreferrer" className="underline text-xs break-all">
                              {m.media.name || 'Attachment'}
                            </a>
                          )}
                          {m.messageType === 'call' && <div className="text-xs opacity-80">Call: {m.call?.action}</div>}
                        </>
                      )}

                      {/* footer: time + ticks + actions */}
                      <div className={`mt-1 flex items-center gap-2 text-[10px] ${mine ? 'text-white/80' : 'text-[var(--color-medium-gray)]'}`}>
                        <span>{formatTime(m.createdAt)}</span>
                        {mine && ticksFor(m)}
                        {!m.deleted && (
                          <div className="ml-auto flex items-center gap-2">
                            {/* reactions */}
                            <button onClick={() => reactTo(m, 'like')} title="Like">👍</button>
                            <button onClick={() => reactTo(m, 'heart')} title="Heart">❤️</button>
                            <button onClick={() => reactTo(m, 'laugh')} title="Laugh">😂</button>
                            <button onClick={() => reactTo(m, 'fire')} title="Fire">🔥</button>
                            <button onClick={() => reactTo(m, 'clap')} title="Clap">👏</button>

                            {/* reply */}
                            <button onClick={() => setReplyTo(m)} title="Reply">
                              <CornerUpLeft className="w-3 h-3" />
                            </button>

                            {/* edit/delete for mine */}
                            {mine && m.messageType === 'text' && canEdit(m.createdAt) && (
                              <button onClick={() => editMessage(m)} title="Edit"><Edit3 className="w-3 h-3" /></button>
                            )}
                            {mine && canSoftDelete(m.createdAt) && (
                              <button onClick={() => softDelete(m)} title="Delete for everyone"><Trash2 className="w-3 h-3" /></button>
                            )}
                            {mine && canHardDelete(m.createdAt) && (
                              <button onClick={() => hardDelete(m)} title="Hard delete"><Trash2 className="w-3 h-3 opacity-60" /></button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* reaction pills */}
                      {m.reactions && Object.keys(m.reactions).length > 0 && (
                        <div className={`mt-1 flex flex-wrap gap-1 ${mine ? 'text-white/90' : 'text-[var(--color-dark-gray)]/80'}`}>
                          {Object.entries(m.reactions).map(([uid, r]) => (
                            <span key={uid} className={`text-[10px] px-1.5 py-0.5 rounded-full ${mine ? 'bg-white/20' : 'bg-black/5'}`}>
                              {r === 'like' && '👍'}
                              {r === 'heart' && '❤️'}
                              {r === 'laugh' && '😂'}
                              {r === 'fire' && '🔥'}
                              {r === 'clap' && '👏'}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* Reply bar */}
        {replyTo && (
          <div className="px-3 py-2 bg-white border-t flex items-center gap-2">
            <CornerUpLeft className="w-4 h-4 text-[var(--color-steel-blue)]" />
            <div className="text-xs truncate">
              Replying to: {replyTo.messageType === 'text' ? (replyTo.text || 'message') : replyTo.messageType}
            </div>
            <button onClick={() => setReplyTo(null)} className="ml-auto text-xs text-[var(--color-medium-gray)] hover:underline">Cancel</button>
          </div>
        )}

        {/* Composer */}
        <div className="p-3 bg-white border-t">
          <div className="flex items-end gap-2">
            {/* Emoji picker */}
            <div className="relative">
              <button
                onClick={() => setEmojiOpen((o) => !o)}
                className="p-2 rounded-lg hover:bg-black/5"
                title="Emoji"
              >
                <Smile className="w-5 h-5 text-[var(--color-steel-blue)]" />
              </button>
              {emojiOpen && (
                <div className="absolute bottom-12 left-0 z-20 w-72 max-h-64 overflow-y-auto p-2 rounded-xl bg-white shadow border">
                  <div className="grid grid-cols-8 gap-1 text-xl leading-none">
                    {emojis.map((e, i) => (
                      <button
                        key={i}
                        className="hover:bg-black/5 rounded p-1"
                        onClick={() => setInput((s) => s + e)}
                        type="button"
                        title={e}
                      >
                        {e}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Image */}
            <label className="p-2 rounded-lg hover:bg-black/5 cursor-pointer" title="Send image">
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) sendImage(f);
                  e.currentTarget.value = '';
                }}
              />
              <ImageIcon className="w-5 h-5 text-[var(--color-steel-blue)]" />
            </label>

            {/* Any file */}
            <label className="p-2 rounded-lg hover:bg-black/5 cursor-pointer" title="Attach file">
              <input
                type="file"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) sendFile(f);
                  e.currentTarget.value = '';
                }}
              />
              <Paperclip className="w-5 h-5 text-[var(--color-steel-blue)]" />
            </label>

            {/* Voice note (hold) */}
            <button
              onMouseDown={() => !isRecording && startRec()}
              onMouseUp={() => isRecording && stopAndSendVoice()}
              onTouchStart={() => !isRecording && startRec()}
              onTouchEnd={() => isRecording && stopAndSendVoice()}
              className={`p-2 rounded-lg ${isRecording ? 'bg-[var(--color-steel-blue)] text-white' : 'hover:bg-black/5'}`}
              title={isRecording ? 'Release to send' : 'Hold to record voice note'}
            >
              <Mic className="w-5 h-5" />
            </button>

            {/* Text */}
            <div className="flex-1">
              <textarea
                value={input}
                onChange={(e) => { setInput(e.target.value); setTyping(true); }}
                rows={1}
                placeholder="Type a message"
                className="w-full resize-none border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-hover-blue)]"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendText(); }
                }}
              />
            </div>

            {/* Send */}
            <button
              onClick={sendText}
              disabled={!input.trim()}
              className={`p-2 rounded-xl text-white ${
                !input.trim() ? 'bg-[var(--color-medium-gray)] cursor-not-allowed' : 'bg-[var(--color-steel-blue)] hover:bg-[var(--color-medium-blue)]'
              }`}
              title="Send"
            >
              <Send className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </LandlordLayout>
  );
}
