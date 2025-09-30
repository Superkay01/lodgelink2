import Image from 'next/image';
import Container from '@/components/ui/Container';
import { mockListings } from '@/app/data/listings.mock';

export default function ListingDetails({ params }: { params: { id: string } }) {
  const listing = mockListings.find(l => l.id === params.id);
  if (!listing) return <Container className="py-10">Listing not found.</Container>;
  return (
    <Container className="py-10">
      <div className="grid lg:grid-cols-2 gap-8">
        <Image src={listing.images[0]} alt={listing.title} className="w-full h-80 object-cover rounded-2xl" />
        <div>
          <h1 className="text-2xl font-semibold">{listing.title}</h1>
          <p className="opacity-80 mt-1">{listing.address}, {listing.city}</p>
          <div className="mt-4 text-xl font-bold">₦{listing.price.toLocaleString()}</div>
          <div className="mt-2 text-sm">{listing.beds} beds • {listing.baths} baths</div>
          <button className="mt-6 rounded-xl px-4 py-2 bg-black text-white">Contact Landlord</button>
        </div>
      </div>
    </Container>
  );
}
