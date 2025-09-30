'use client';
import Link from 'next/link';
import Image from 'next/image';
import { FaPlay, FaImages, FaCar, FaBath, FaBed } from 'react-icons/fa'; // Import Font Awesome icons for video and images
import { useState } from 'react';

type Listing = {
  id: string;
  title: string;
  address: string;
  city: string;
  price: number;
  beds: number;
  baths: number;
  size: number; // square footage
  garages: number; // number of garages
  status: 'For Sale' | 'For Rent'; // Property status
  videoLink: string; // URL for property video
  images: string[]; // Property images
};

export default function PropertyCard({ listing, href }: { listing: Listing; href: string }) {
  const [showOverlay, setShowOverlay] = useState(false); // To handle hover effect

  const handleMouseEnter = () => {
    setShowOverlay(true);
  };

  const handleMouseLeave = () => {
    setShowOverlay(false);
  };

  return (
    <Link href={href} className="block rounded-2xl overflow-hidden border hover:shadow-lg transition">
      <div 
        className="relative"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {/* Image Carousel */}
        <Image
          src={listing.images[0]}
          alt={listing.title}
          height={300}
          width={600}
          className="object-cover w-full"
        />
        
        {/* Overlay with Icons */}
        {showOverlay && (
          <div className="absolute inset-0 bg-black/40 flex justify-center items-center space-x-4 opacity-100 transition-opacity duration-300">
            {listing.videoLink && (
              <a href={listing.videoLink} target="_blank" rel="noopener noreferrer" className="text-white">
                <FaPlay size={30} />
              </a>
            )}
            {listing.images.length > 1 && (
              <div className="text-white">
                <FaImages size={30} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Property Details */}
      <div className="p-4">
        <div className="flex justify-between items-center">
          {/* Price */}
          <div className="text-xl font-semibold text-green-600">
            ₦{listing.price.toLocaleString()}
          </div>
        </div>

        <h3 className="text-lg font-semibold mt-2">{listing.title}</h3>
        <p className="text-sm opacity-70">{listing.address}, {listing.city}</p>

        {/* Property Features (Beds, Baths, etc.) */}
        <div className="mt-2 flex items-center gap-6 text-sm text-gray-600">
          <div className="flex items-center gap-1">
            <FaBed />
            <span>{listing.beds} Beds</span>
          </div>
          <div className="flex items-center gap-1">
            <FaBath />
            <span>{listing.baths} Baths</span>
          </div>
          <div className="flex items-center gap-1">
            <FaCar />
            <span>{listing.garages} Garages</span>
          </div>
        </div>

        {/* Size */}
        <div className="mt-2 text-sm text-gray-600">
          <span>{listing.size} sq ft</span>
        </div>
      </div>
    </Link>
  );
}
