'use client';
import LandlordLayout from "@/components/LandlordLayout";

export default function SettingsPage() {
  return (
    <LandlordLayout>
      <div className="h-40 bg-[color:var(--color-light-blue)] rounded-2xl px-2 py-2 mb-6">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <p className="text-sm text-gray-600 mt-1">Update profile, notifications, and preferences.</p>
      </div>
    </LandlordLayout>
  );
}
