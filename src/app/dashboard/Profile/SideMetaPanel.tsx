// components/dashboard/profile/SideMetaPanel.tsx
'use client';

import Link from 'next/link';

export default function SideMetaPanel({
  verified,
  onVerify,
}: {
  verified: boolean;
  onVerify: () => void;
}) {
  const item =
    'block w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-[color:var(--color-light-blue)]';

  return (
    <aside className="bg-[color:var(--color-white)] rounded-2xl shadow-lg p-4 sm:p-6 ring-1 ring-black/5 h-fit">
      <h3 className="text-base font-semibold text-[color:var(--color-dark-gray)] mb-3">
        Quick Links
      </h3>
      <nav className="space-y-1">
        <Link href="/dashboard/payments" className={item}>
          Payment Methods
        </Link>
        <Link href="/dashboard/notifications" className={item}>
          Notification Preferences
        </Link>
        <Link href="/dashboard/privacy" className={item}>
          Privacy
        </Link>
        <Link href="/dashboard/delete-account" className={item}>
          Delete Account
        </Link>
      </nav>

      <div className="mt-5 rounded-xl p-3"
        style={{ background: 'rgba(105,127,225,0.08)', border: '1px solid var(--color-periwinkle)' }}
      >
        <p className="text-sm text-[color:var(--color-dark-gray)]">
          Account status:{' '}
          <span
            className="font-medium"
            style={{ color: verified ? 'var(--color-bright-green)' : 'var(--color-steel-blue)' }}
          >
            {verified ? 'Verified' : 'Unverified'}
          </span>
        </p>
        {!verified && (
          <button
            onClick={onVerify}
            className="mt-2 px-3 py-2 rounded-lg text-sm font-medium
                       bg-[color:var(--color-royal-blue)] text-[color:var(--color-white)]
                       hover:bg-[color:var(--color-medium-blue)]
                       focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[color:var(--color-periwinkle)]"
          >
            Verify now
          </button>
        )}
      </div>
    </aside>
  );
}
