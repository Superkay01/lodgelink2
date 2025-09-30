
import Container from '@/components/ui/Container';
import PropertyCard from '@/components/listings/PropertyCard';
import { mockListings } from '@/app/data/listings.mock';

export default function ListingsPage() {
  // TODO: read search params for filters; later replace with Firestore query.
  return (
    <Container className="py-10">
      <h1 className="text-2xl font-semibold mb-4">All Listings</h1>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {mockListings.map(l => (
          <PropertyCard key={l.id} listing={l} href={`/listings/${l.id}`} />
        ))}
      </div>
    </Container>
  );
}
