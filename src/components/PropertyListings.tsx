import Image from "next/image";

const PropertyListings = () => {
  // Placeholder for property listings data
  const properties = [
    { id: 1, title: 'Spacious 2 Bedroom Apartment', price: '$1200/month', imageUrl: '/property1.jpg' },
    { id: 2, title: 'Cozy Studio in the City', price: '$800/month', imageUrl: '/property2.jpg' },
    // Add more properties here
  ];

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-semibold">Property Listings</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {properties.map((property) => (
          <div key={property.id} className="bg-white p-4 rounded-lg shadow-md">
            <Image src={property.imageUrl} alt={property.title} width={40} height={40} className="w-full h-48 object-cover rounded-md" />
            <h3 className="mt-2 text-xl font-semibold">{property.title}</h3>
            <p className="text-lg text-gray-600">{property.price}</p>
            <button className="mt-3 bg-blue-500 text-white py-2 px-4 rounded-lg hover:bg-blue-400">View Details</button>
          </div>
        ))}
      </div>
    </div>
  );
};

export default PropertyListings;
