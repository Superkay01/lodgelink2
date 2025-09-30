'use client';

import React, { useState } from 'react';
import {
  GoogleAuthProvider,
  signInWithPopup,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
} from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/app/lib/firebase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { finalizeSessionAndRedirect } from '@/app/utils/auth';

type Role = 'student' | 'landlord' | 'admin';

export default function RegisterPage() {
  const router = useRouter();

  // form state
  const [role, setRole] = useState<Role>('student');
  const [superkey, setSuperkey] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [wantPasswordWithGoogle, setWantPasswordWithGoogle] = useState(false);

  // ui state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');

  // ---- helpers ----
  const ensureUserDoc = async (uid: string, data: Record<string, any>) => {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);

    if (snap.exists()) {
      const existing = snap.data();
      await setDoc(
        ref,
        {
          ...existing,
          ...data,
          role: data.role ?? (existing as any).role ?? 'student',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      await setDoc(ref, {
        uid,
        createdAt: serverTimestamp(),
        ...data,
      });
    }
  };

  const validateRole = () => {
    if (role === 'landlord' && superkey !== 'superland') {
      setError('Incorrect Landlord superkey.');
      return false;
    }
    if (role === 'admin' && superkey !== 'superadmin') {
      setError('Incorrect Admin code.');
      return false;
    }
    return true;
  };

  // ---- Google sign up (optional password linking) ----
  const handleGoogleSignup = async () => {
    setError('');
    if (!validateRole()) return;

    try {
      setLoading(true);
      const provider = new GoogleAuthProvider();
      const { user } = await signInWithPopup(auth, provider);

      // Optionally add email/password credential to the Google account
      if (wantPasswordWithGoogle && email && password) {
        if (email.toLowerCase() !== (user.email || '').toLowerCase()) {
          throw new Error('Email must match your Google account email to add a password.');
        }
        const cred = EmailAuthProvider.credential(email, password);
        await linkWithCredential(user, cred);
      }

      await ensureUserDoc(user.uid, {
        email: user.email ?? email ?? '',
        name: user.displayName || '',
        profileImage: user.photoURL || '',
        role,
      });

      // set session cookies + redirect by role
      await finalizeSessionAndRedirect(router);
    } catch (err: any) {
      setError(err?.message || 'Google sign-up failed.');
    } finally {
      setLoading(false);
    }
  };

  // ---- Email/password sign up ----
  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!validateRole()) return;

    if (!email || !password) {
      setError('Please enter your email and a password.');
      return;
    }

    try {
      setLoading(true);
      const { user } = await createUserWithEmailAndPassword(auth, email, password);

      await ensureUserDoc(user.uid, {
        email,
        name: user.displayName || '',
        profileImage: user.photoURL || '',
        role,
      });

      // set session cookies + redirect by role
      await finalizeSessionAndRedirect(router);
    } catch (err: any) {
      setError(err?.message || 'Email sign-up failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto p-6 bg-white shadow rounded">
      <h1 className="text-2xl font-bold mb-2">Create your account</h1>
      <p className="text-sm text-gray-600 mb-4">
        Join LodgeLink to manage housing with ease.
      </p>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 mb-4">
          {error}
        </div>
      )}

      {/* Role selection */}
      <div className="mb-4">
        <label className="block mb-2 font-semibold">Select Role</label>
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as Role)}
          className="w-full border p-2 rounded"
        >
          <option value="student">Student</option>
          <option value="landlord">Landlord</option>
          <option value="admin">Admin</option>
        </select>
      </div>

      {/* Superkey for privileged roles */}
      {(role === 'landlord' || role === 'admin') && (
        <div className="mb-4">
          <input
            type="text"
            placeholder={role === 'admin' ? 'Enter Admin code' : 'Enter Landlord code'}
            value={superkey}
            onChange={(e) => setSuperkey(e.target.value)}
            className="w-full border p-2 rounded"
          />
        </div>
      )}

      {/* Email + Password */}
      <form onSubmit={handleEmailSignup} className="space-y-3 mb-4">
        <label className="block mb-1 font-semibold">Email</label>
        <input
          type="email"
          placeholder="yourname@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full border p-2 rounded"
          autoComplete="email"
          required
        />
        <label className="block mb-1 font-semibold">Password</label>
        <input
          type="password"
          placeholder="Create a password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full border p-2 rounded"
          autoComplete="new-password"
          required
        />
        <button
          type="submit"
          disabled={loading}
          className="mt-2 w-full bg-black text-white p-2 rounded hover:opacity-90 disabled:opacity-60"
        >
          {loading ? 'Creating account…' : 'Sign up with Email'}
        </button>
      </form>

      {/* Divider */}
      <div className="flex items-center gap-3 my-4">
        <div className="h-px bg-gray-200 flex-1" />
        <span className="text-xs text-gray-500">OR</span>
        <div className="h-px bg-gray-200 flex-1" />
      </div>

      {/* Google Sign-up + optional password link */}
      <div className="mb-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={wantPasswordWithGoogle}
            onChange={(e) => setWantPasswordWithGoogle(e.target.checked)}
            className="h-4 w-4"
          />
          Also let me set a password for this Google account (so I can use email + password later)
        </label>
      </div>

      <button
        onClick={handleGoogleSignup}
        disabled={loading}
        className="w-full bg-blue-500 text-white p-2 rounded hover:bg-blue-600 disabled:opacity-60"
      >
        {loading ? 'Signing in…' : 'Continue with Google'}
      </button>

      <p className="text-sm mt-4">
        Already have an account?{' '}
        <Link href="/login" className="text-blue-600 hover:underline">
          Log in
        </Link>
      </p>

      <p className="text-xs text-gray-500 mt-3">
        We’ll create your profile and sign you in securely. By continuing you agree to our Terms & Privacy Policy.
      </p>
    </div>
  );
}
