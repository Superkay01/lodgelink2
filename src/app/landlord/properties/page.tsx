'use client';

import LandlordLayout from '@/components/LandlordLayout';
import PropertiesList from '@/components/landlord/PropertiesList';
import Link from 'next/link';

export default function PropertiesPage() {
  return (
    <LandlordLayout>
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-[color:var(--color-dark-gray)]">Properties</h1>
            <p className="text-sm text-[color:var(--color-medium-gray)] mt-1">
              Manage your listings, units and availability.
            </p>
          </div>
          <Link
            href="/landlord/properties/new"
            className="px-4 py-2 rounded-lg text-sm font-medium
                       bg-[color:var(--color-royal-blue)] text-[color:var(--color-white)]
                       hover:bg-[color:var(--color-medium-blue)]"
          >
            + Add Property
          </Link>
        </div>

        <div className="mt-6">
          <PropertiesList />
        </div>
      </div>
    </LandlordLayout>
  );
}
