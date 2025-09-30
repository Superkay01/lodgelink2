"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation"; // ✅ use next/navigation in app dir
import Link from "next/link";
import {
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "@/app/lib/firebase"; 

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  // ---------------- Listen for user session ----------------
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        await redirectUser(user.uid);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // ---------------- Google Login ----------------
  const handleGoogleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      const { user } = await signInWithPopup(auth, provider);
      await redirectUser(user.uid);
    } catch (err: any) {
      setError(err.message);
    }
  };

  // ---------------- Email Login ----------------
  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { user } = await signInWithEmailAndPassword(auth, email, password);
      await redirectUser(user.uid);
    } catch (err: any) {
      setError(err.message);
    }
  };

  // ---------------- Redirect User after Login ----------------
  const redirectUser = async (uid: string) => {
    try {
      const userSnap = await getDoc(doc(db, "users", uid));
      if (userSnap.exists()) {
        const userData = userSnap.data();

        // store user profile in localStorage (or context/provider)
        localStorage.setItem("userProfile", JSON.stringify(userData));

        if (userData.role === "admin") {
          router.push("/admin");
        } else if (userData.role === "landlord") {
          router.push("/landlord");
        } else if (userData.role === "student") {
          router.push("/dashboard");
        } else {
          setError("Your role is not assigned correctly.");
        }
      } else {
        setError("No user profile found.");
      }
    } catch (err) {
      console.error(err);
      setError("Error fetching user data.");
    }
  };

  if (loading) {
    return <p className="text-center mt-10">Loading...</p>;
  }

  return (
    <div className="max-w-md mx-auto p-6 bg-white shadow rounded">
      <h2 className="text-2xl font-bold mb-4">Login</h2>
      {error && <p className="text-red-500 mb-3">{error}</p>}

      {/* Email Login */}
      <form onSubmit={handleEmailLogin} className="space-y-4 mb-6">
        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full border p-2 rounded"
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full border p-2 rounded"
        />
        <button
          type="submit"
          className="w-full bg-blue-500 text-white p-2 rounded"
        >
          Login with Email
        </button>
      </form>

      {/* Google Login */}
      <button
        onClick={handleGoogleLogin}
        className="w-full bg-blue-500 text-white p-2 rounded flex items-center justify-center gap-2"
      >
        <span>Continue with Google</span>
      </button>

      {/* Link to Signup */}
      <p className="text-sm mt-4"> Dont have an account?{" "}
        <Link href="/register" className="text-blue-600">
          Sign up
        </Link>
      </p>
    </div>
  );
}
