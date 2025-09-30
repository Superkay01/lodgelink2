'use client';

import LandlordLayout from "@/components/LandlordLayout";
import CreatePropertyForm from "@/components/landlord/CreatePropertyForm";

export default function NewPropertyPage() {
  return (
    <LandlordLayout>
      <CreatePropertyForm />
    </LandlordLayout>
  );
}
