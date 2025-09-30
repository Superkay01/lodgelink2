"use client";
import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FaHome, FaMoneyBillAlt, FaEnvelope, FaWrench, FaCog, FaSignOutAlt, FaTachometerAlt } from "react-icons/fa";
import { logout } from "@/app/utils/logout";
import { MessagesSquare } from "lucide-react";

const Sidebar = () => {
  const links = [
    { href: "/dashboard", icon: FaHome, label: "Dashboard Overview" },
    { href: "/properties", icon: FaHome, label: "Property Listings" },
    { href: "/listings", icon: FaTachometerAlt, label: "Listings" },
    { href: "/inquiries", icon: MessagesSquare, label: "Chat" },
    { href: "/rent", icon: FaMoneyBillAlt, label: "Rent & Payment Management" },
    // { href: "/messages", icon: FaEnvelope, label: "Messages" },
    { href: "/maintenance", icon: FaWrench, label: "Maintenance Requests" },
    { href: "/settings", icon: FaCog, label: "Settings" },
  ];

  const pathname = usePathname();

  return (
    <aside className="hidden lg:flex fixed top-0 left-0 h-screen w-64 bg-[#0025cc] text-white flex-col z-40">
      <nav className="mt-6 flex-1 overflow-y-auto">
        <ul>
          {links.map(({ href, icon: Icon, label }) => (
            <li key={href}>
              <Link
                href={href}
                className={`flex items-center px-4 py-3 transition-colors ${
                  pathname === href
                    ? "bg-[#ffffff] text-[#2e4cd5] font-semibold"
                    : "hover:bg-[#9faffa]"
                }`}
              >
                <Icon className="mr-2" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* Logout at bottom */}
      <div className="mb-4">
        <button onClick={logout} className="flex items-center gap-2 px-4 py-3 text-left hover:bg-[#9faffa] text-red-300 hover:text-white"
              >
                <FaSignOutAlt /> Logout
              </button>
      </div>
    </aside>
  );
};

export default Sidebar;
