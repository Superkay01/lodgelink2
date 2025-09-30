// components/layout/Navbar.tsx
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import Container from '../ui/Container';

const links = [
  { href: '/', label: 'Home' },
  { href: '/listings', label: 'Listings' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
];

export default function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Lock body scroll when mobile menu is open (nice on small screens)
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname?.startsWith(href);
  };

  const closeMenu = () => setOpen(false);

  return (
    <header className="sticky top-0 z-50 bg-white/80 backdrop-blur border-b">
      <Container className="flex items-center justify-between h-16">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2" onClick={closeMenu}>
          <Image src="/logo.png" alt="LodgeLink" width={28} height={28} priority />
          <span className="font-semibold">LodgeLink</span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-6">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`text-sm transition-opacity ${
                isActive(l.href)
                  ? 'font-semibold'
                  : 'opacity-80 hover:opacity-100'
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        {/* Right actions + Mobile toggle */}
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-2">
            <Link href="/login" className="text-sm px-3 py-2 rounded-lg hover:bg-gray-100">
              Log in
            </Link>
            <Link href="/register" className="text-sm px-3 py-2 rounded-lg bg-black text-white hover:opacity-90">
              Sign up
            </Link>
          </div>

          {/* Hamburger (shows on md<) */}
          <button
            type="button"
            className="md:hidden inline-flex items-center justify-center rounded-lg p-2 hover:bg-gray-100"
            aria-label="Toggle menu"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {/* Icon: 3 bars / X */}
            <svg
              className={`h-5 w-5 ${open ? 'hidden' : 'block'}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
            <svg
              className={`h-5 w-5 ${open ? 'block' : 'hidden'}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </Container>

      {/* Mobile panel */}
      <div
        className={`md:hidden border-b bg-white transition-[max-height,opacity] duration-200 ease-out overflow-hidden ${
          open ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'
        }`}
      >
        <nav className="px-4 py-3 space-y-1">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={closeMenu}
              className={`block rounded-lg px-3 py-2 text-sm ${
                isActive(l.href)
                  ? 'font-semibold bg-gray-100'
                  : 'opacity-80 hover:opacity-100 hover:bg-gray-50'
              }`}
            >
              {l.label}
            </Link>
          ))}
          {/* Auth actions in mobile */}
          <div className="mt-2 flex gap-2">
            <Link
              href="/login"
              onClick={closeMenu}
              className="flex-1 text-center text-sm px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200"
            >
              Log in
            </Link>
            <Link
              href="/register"
              onClick={closeMenu}
              className="flex-1 text-center text-sm px-3 py-2 rounded-lg bg-black text-white hover:opacity-90"
            >
              Sign up
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}
