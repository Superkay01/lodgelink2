"use client";
import 'slick-carousel/slick/slick.css';
import 'slick-carousel/slick/slick-theme.css';
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/app/lib/firebase"; 

import Navbar from '@/components/layout/Navbar';
import Container from '@/components/ui/Container';
import HeroSearch from '@/components/home/HeroSearch';
import PropertyCard from '@/components/listings/PropertyCard';
import { mockListings } from '@/app/data/listings.mock';

import Slider from "react-slick";
import StatsCounter from '@/components/StatsCounter/page';
import FeatureTiles from '@/components/FeatureTiles/page';
import TeamSection from '@/components/TeamSection/page';
import TestimonialsCarousel from '@/components/TestimonialsCarousel/page';
import PartnerLogos from '@/components/PartnerLogos/page';
import CTASection from "@/components/CTASection/page";
import Footer from '@/components/layout/Footer';

const settings = {
  dots: true,
  infinite: false,
  speed: 500,
  slidesToShow: 3,
  autoplay: true, // <-- lowercase 'autoplay' for react-slick
  slidesToScroll: 1,
  initialSlide: 0,
  responsive: [
    { breakpoint: 1024, settings: { slidesToShow: 2, slidesToScroll: 1, infinite: true, dots: true } },
    { breakpoint: 600, settings: { slidesToShow: 2, slidesToScroll: 1 } },
    { breakpoint: 480, settings: { slidesToShow: 1, slidesToScroll: 1 } }
  ]
};

export default function HomePage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        router.replace("/dashboard"); // redirect logged-in users
      } else {
        setAuthChecked(true); // show homepage for guests
      }
    });
    return () => unsub();
  }, [router]);

  // Prevent flash while checking auth
  if (!authChecked) {
    return null; // or return a tiny loader/skeleton if you prefer
  }

  return (
    <>
      <Navbar />
      <HeroSearch />
      <Container className="py-10">
        <h2 className="text-xl font-semibold mb-4">Featured listings</h2>
        <Slider {...settings}>
          {mockListings.slice(0, 6).map((l) => (
            <div key={l.id} className="px-2">
              <PropertyCard listing={l} href={`/listings/${l.id}`} />
            </div>
          ))}
        </Slider>
      </Container>
      <StatsCounter />
      <FeatureTiles />
      <TeamSection />
      <TestimonialsCarousel />
      <PartnerLogos />
      <CTASection />
      <Footer />
    </>
  );
}
