// components/dashboard/profile/ProfileHeader.tsx
'use client';

import Image from 'next/image';
import { ProfileDetails } from './ProfileDetailsForm';

export default function ProfileHeader({
  details,
  verified,
  onEditClick,
}: {
  details: ProfileDetails;
  verified: boolean;
  onEditClick: () => void;
}) {
  return (
    <section className="bg-[color:var(--color-white)] rounded-2xl shadow-lg p-4 sm:p-6 ring-1 ring-black/5">
      <div className="flex items-center gap-4 sm:gap-6">
        <div className="relative shrink-0">
          <Image
            src={details.avatarUrl || '/avatar-placeholder.png'}
            alt={details.fullName}
            width={96}
            height={96}
            className="rounded-full object-cover bg-[color:var(--color-light-blue)]"
            priority
          />
        </div>

        <div className="flex-1">
          <h1 className="text-xl sm:text-2xl font-semibold text-[color:var(--color-dark-gray)]">
            {details.fullName}
          </h1>
          <p className="text-sm text-[color:var(--color-medium-gray)] mt-0.5">Student</p>

          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="text-sm text-[color:var(--color-medium-gray)]">
              {details.email}
            </span>
            <span className="text-sm text-[color:var(--color-medium-gray)]">
              {details.phone}
            </span>

            <span className="ml-auto inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium"
              style={{
                background: 'rgba(0,219,0,0.12)',
                color: 'var(--color-bright-green)',
              }}
            >
              {verified ? 'Verified' : 'Unverified'}
            </span>

            <button
              type="button"
              onClick={onEditClick}
              className="inline-flex items-center px-3 py-2 rounded-lg text-sm font-medium
                         bg-[color:var(--color-royal-blue)] text-[color:var(--color-white)]
                         hover:bg-[color:var(--color-medium-blue)]
                         focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[color:var(--color-periwinkle)]"
            >
              Edit Profile
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
