"use client";

import { useState } from "react";
import { FaBars } from "react-icons/fa";
import LandlordSidebar from "@/components/landlord/Sidebar";

export default function LandlordLayout({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Desktop fixed sidebar */}
      <LandlordSidebar />

      {/* Mobile top bar */}
      <div className="lg:hidden sticky top-0 z-50 bg-white/80 backdrop-blur border-b">
        <div className="h-14 flex items-center px-4">
          <button
            onClick={() => setOpen(true)}
            className="p-2 rounded-md bg-gray-200"
            aria-label="Open menu"
          >
            <FaBars />
          </button>
          <span className="ml-3 font-semibold">Landlord Dashboard</span>
        </div>
      </div>

      {/* Mobile slide-out */}
      {open && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="relative h-full w-64 bg-red-800 text-white">
            <div className="h-14 flex items-center px-4 font-semibold border-b border-white/10">
              LodgeLink • Landlord
            </div>
            {/* Reuse the same Sidebar list without fixed/hidden classes */}
            {/* quick re-render: */}
            {/* You could refactor Sidebar to accept a `variant="mobile"` prop; for brevity: */}
            {/* Minimal mobile menu */}
            <nav className="py-2">
              {[
                { href: "/landlord", label: "Overview" },
                { href: "/landlord/properties", label: "Properties" },
                { href: "/landlord/listings", label: "Listings" },
                { href: "/landlord/tenants", label: "Tenants" },
                { href: "/landlord/payments", label: "Payments" },
                { href: "/landlord/maintenance", label: "Maintenance" },
                { href: "/landlord/messages", label: "Messages" },
                { href: "/landlord/settings", label: "Settings" },
              ].map((i) => (
                <a
                  key={i.href}
                  href={i.href}
                  onClick={() => setOpen(false)}
                  className="block px-4 py-3 hover:bg-gray-700"
                >
                  {i.label}
                </a>
              ))}
              <a href="/api/auth/session" className="block px-4 py-3 hover:bg-gray-700">Logout</a>
            </nav>
          </div>
        </div>
      )}

      {/* Main content (offset for desktop sidebar) */}
      <main className="lg:ml-64 p-4 lg:p-6">{children}</main>
    </div>
  );
}
