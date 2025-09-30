"use client";

import { useEffect, useState } from "react";
import { auth, db } from "@/app/lib/firebase"; 
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";

import ProfileHeader from "@/app/dashboard/Profile/ProfileHeader";
import ProfileDetailsForm, { ProfileDetails } from "@/app/dashboard/Profile/ProfileDetailsForm";
import SecurityForm from "@/app/dashboard/Profile/SecurityForm";
import SideMetaPanel from "@/app/dashboard/Profile/SideMetaPanel";

export default function StudentDashboardProfilePage() {
  const [loading, setLoading] = useState(true);
  const [verified, setVerified] = useState(false);
  const [isGoogleAccount, setIsGoogleAccount] = useState(false);
  const [details, setDetails] = useState<ProfileDetails | null>(null);

  // ✅ Fetch profile on login / refresh
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setLoading(false);
        return;
      }

      try {
        const userDocRef = doc(db, "users", user.uid);
        const snap = await getDoc(userDocRef);

        if (snap.exists()) {
          const data = snap.data();
          setDetails({
            fullName: data.fullName || user.displayName || "",
            email: data.email || user.email || "",
            phone: data.phone || "",
            school: data.school || "",
            department: data.department || "",
            avatarUrl: data.avatarUrl || user.photoURL || "/avatar-placeholder.png",
          });
          setVerified(data.verified ?? false);
        } else {
          // Create blank profile if not exists
          const newProfile: ProfileDetails = {
            fullName: user.displayName || "",
            email: user.email || "",
            phone: "",
            school: "",
            department: "",
            avatarUrl: user.photoURL || "/avatar-placeholder.png",
          };
          await setDoc(userDocRef, { ...newProfile, verified: false });
          setDetails(newProfile);
        }

        // Mark if this is a Google account
        setIsGoogleAccount(user.providerData.some((p) => p.providerId === "google.com"));
      } catch (err) {
        console.error("Error fetching profile:", err);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // ✅ Save updated profile
  const handleSaveDetails = async (values: ProfileDetails) => {
    if (!auth.currentUser) return;

    try {
      const userRef = doc(db, "users", auth.currentUser.uid);
      await setDoc(userRef, { ...values, verified }, { merge: true });
      setDetails(values);
      alert("Profile updated ✅");
    } catch (err) {
      console.error("Error updating profile:", err);
    }
  };

  // ✅ Update password (only if not Google)
  const handlePasswordChange = async (current: string, next: string) => {
    // Normally use re-authenticate + updatePassword from firebase/auth
    console.log("Password change requested:", current, next);
    alert("Password updated ✅ (simulate)");
  };

  if (loading || !details) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="h-40 rounded-2xl bg-[color:var(--color-light-blue)] animate-pulse mb-6" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 rounded-2xl bg-[color:var(--color-light-blue)] animate-pulse" />
          <div className="h-80 rounded-2xl bg-[color:var(--color-light-blue)] animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[color:var(--color-light-blue)] min-h-screen py-6">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <ProfileHeader
          details={details}
          verified={verified}
          onEditClick={() => {
            const form = document.getElementById("profile-details-form");
            form?.scrollIntoView({ behavior: "smooth", block: "start" });
            (form?.querySelector('input[name="fullName"]') as HTMLInputElement)?.focus();
          }}
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
          <div className="lg:col-span-2 space-y-6">
            <ProfileDetailsForm
              id="profile-details-form"
              initialValues={details}
              isGoogleAccount={isGoogleAccount}
              onSave={handleSaveDetails}
              onCancel={() => setDetails((d) => ({ ...d! }))}
              onAvatarChange={(file, previewUrl) =>
                setDetails((d) => ({ ...d!, avatarUrl: previewUrl || d!.avatarUrl }))
              }
            />
            <SecurityForm
              isGoogleAccount={isGoogleAccount}
              onChangePassword={handlePasswordChange}
            />
          </div>
          <SideMetaPanel verified={verified} onVerify={() => setVerified(true)} />
        </div>
      </div>
    </div>
  );
}
