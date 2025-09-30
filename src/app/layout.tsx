import './globals.css';
import { ReactNode } from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: "LodgeLink",
  description: "Find your next student lodge easily",
  icons: {
    icon: "/logo.png", 
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh flex flex-col bg-white text-gray-900">
        {children}
      </body>
    </html>
  );
}
