
"use client";

import { useState } from "react";
import { FaBars } from "react-icons/fa";
import Sidebar from "@/components/StudentSidebar/Sidebar";

export default function DashboardLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <div className="hidden lg:block w-64">
        <Sidebar />
      </div>

      {/* Mobile sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative h-full w-64 bg-yellow-800 text-white">
            <Sidebar />
          </div>
        </div>
      )}

      {/* Main content */}
      <main className="flex-1 p-4 lg:p-6 bg-gray-50">
        {/* Mobile top bar */}
        <div className="lg:hidden flex items-center mb-4">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-md bg-gray-200"
            aria-label="Open menu"
          >
            <FaBars size={20} />
          </button>
          <h1 className="ml-4 font-semibold text-lg">Dashboard</h1>
        </div>

        {children}
      </main>
    </div>
  );
}
