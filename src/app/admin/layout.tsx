"use client";

import AdminSidebar from "@/app/admin/AdminSidebar/page";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      {/* Sidebar */}
      <AdminSidebar />

      {/* Main content area */}
      <div className="flex-1 ml-64 bg-[var(--color-light-blue)] text-[var(--color-dark-gray)]">
        {/* Top bar placeholder (optional) */}
        <header className="h-16 flex items-center px-6 border-b border-[var(--color-hover-blue)] bg-[var(--color-white)] shadow-sm">
          <h1 className="text-lg font-semibold">Admin Dashboard</h1>
        </header>

        {/* Page content */}
        <main className="p-6">{children}</main>
      </div>
    </div>
  );
}
