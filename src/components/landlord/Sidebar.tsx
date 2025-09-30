"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FaHome,
  FaBuilding,
  FaUsers,
  FaMoneyBillWave,
  FaWrench,
  FaEnvelope,
  FaCog,
  FaSignOutAlt,
} from "react-icons/fa";
import { logout } from "@/app/utils/logout";
import { MessagesSquare } from "lucide-react";

const nav = [
  { href: "/landlord", icon: FaHome, label: "Overview" },
  { href: "/landlord/properties", icon: FaBuilding, label: "Properties" },
  { href: "/landlord/listings", icon: FaBuilding, label: "Listings" },
  { href: "/landlord/inquires", icon: MessagesSquare, label: "Chat" },
  { href: "/landlord/tenants", icon: FaUsers, label: "Tenants" },
  { href: "/landlord/payments", icon: FaMoneyBillWave, label: "Payments" },
  { href: "/landlord/maintenance", icon: FaWrench, label: "Maintenance" },
  // { href: "/landlord/messages", icon: FaEnvelope, label: "Messages" },
  { href: "/landlord/settings", icon: FaCog, label: "Settings" },
];

export default function LandlordSidebar() {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/landlord" ? pathname === href : pathname?.startsWith(href));

  return (
    <aside className="hidden lg:flex fixed top-0 left-0 h-screen w-64 bg-[#0025cc] text-white flex-col z-40">
      <div className="px-4 h-16 flex items-center font-semibold">Landlord</div>

      <nav className="flex-1 overflow-y-auto">
        <ul className="py-2">
          {nav.map(({ href, icon: Icon, label }) => (
            <li key={href}>
              <Link
                href={href}
                className={`flex items-center gap-2 px-4 py-3 transition-colors ${
                  isActive(href)
                    ? "bg-[#ffffff] text-[#2e4cd5] font-semibold"
                    : "hover:bg-[#9faffa]"
                }`}
              >
                <Icon className="shrink-0" />
                <span>{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <button onClick={logout} className="flex items-center gap-2 px-4 py-3 text-left hover:bg-[#9faffa] text-red-300 hover:text-white"
      >
        <FaSignOutAlt /> Logout
      </button>
    </aside>
  );
}
