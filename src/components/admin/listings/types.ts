// src/components/admin/listings/types.ts
export type Photo = { publicId?: string; url: string };
export type Video = { url: string; poster?: string };

export type ListingStatus = 'active' | 'inactive' | 'pending' | 'draft';

export type Listing = {
  id: string;
  landlordId: string;
  title: string;
  pricePerYear?: number;
  campus?: string;
  locationArea?: string;
  state?: string;
  roomType?: string;
  status: ListingStatus;
  isVerified?: boolean;
  photos?: Photo[];
  videos?: Video[];        // <-- add this
  createdAt?: any;
};

export type LandlordContact = {
  id: string;
  displayName?: string;
  email?: string;
  phone?: string;
};
