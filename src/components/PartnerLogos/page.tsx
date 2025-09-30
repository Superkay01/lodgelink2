'use client';
import Slider from 'react-slick'; // Importing react-slick for carousel
import Image from 'next/image'; // For optimized image handling

// Data for the partner logos
const partnerLogos = [
  {
    id: 1,
    logo: '/partners/logo.png', // Replace with actual image paths
    alt: 'Partner 1',
  },
  {
    id: 2,
    logo: '/partners/logo.png', // Replace with actual image paths
    alt: 'Partner 2',
  },
  {
    id: 3,
    logo: '/partners/logo.png', // Replace with actual image paths
    alt: 'Partner 3',
  },
  {
    id: 4,
    logo: '/logo4.png', // Replace with actual image paths
    alt: 'Partner 4',
  },
  {
    id: 5,
    logo: '/logo.png', // Replace with actual image paths
    alt: 'Partner 5',
  },
  {
    id: 6,
    logo: '/logo.png', // Replace with actual image paths
    alt: 'Partner 6',
  },
];

const PartnerLogos = () => {
  const settings = {
    dots: false,  
    infinite: true,  
    speed: 500,  
    slidesToShow: 5,  
    slidesToScroll: 1,  
    autoplay: true,  
    autoplaySpeed: 2000,  
    responsive: [
      {
        breakpoint: 1024,
        settings: {
          slidesToShow: 4,
          slidesToScroll: 1,
        },
      },
      {
        breakpoint: 600,
        settings: {
          slidesToShow: 3,
          slidesToScroll: 1,
        },
      },
      {
        breakpoint: 480,
        settings: {
          slidesToShow: 2,
          slidesToScroll: 1,
        },
      },
    ],
  };

  return (
    <section className="py-16 bg-gray-50">
      <div className="container mx-auto text-center">
        <h2 className="text-3xl font-semibold mb-6">Our Trusted Partners</h2>
        <Slider {...settings}>
          {partnerLogos.map((partner) => (
            <div key={partner.id} className="px-6">
              <Image
                src={partner.logo}
                alt={partner.alt}
                width={150}  // Set width for logo images
                height={100}  // Set height for logo images
                objectFit="contain"  // Ensures logos fit within container without distortion
                className="mx-auto"  // Centers the logos
              />
            </div>
          ))}
        </Slider>
      </div>
    </section>
  );
};

export default PartnerLogos;
