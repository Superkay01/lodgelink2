'use client';
import Link from 'next/link';

const CTASection = () => {
  return (
    <section className="py-16 bg-cover bg-center relative" style={{ backgroundImage: 'url(/CTA.jpg)' }}>
        <span className='bg-black/50 absolute inset-0 z-0'></span>
      <div className="container mx-auto text-center">
        <h2 className="text-3xl font-bold mb-4 text-white">Ready to Find Your Dream Home?</h2>
        <p className="text-lg mb-6">
          Whether you’re buying or renting, we’ve got the perfect property for you. Start your journey today with just a few clicks.
        </p>
        <div className="flex justify-center gap-6">
          <Link href="/register" className="px-8 py-3 bg-yellow-500 text-black rounded-lg hover:bg-yellow-400 transition duration-300">
            Get Started
          </Link>
          <Link href="/contact" className="px-8 py-3 bg-transparent border-2 border-white text-white rounded-lg hover:bg-white hover:text-black transition duration-300">
            Contact Us
          </Link>
        </div>
      </div>
    </section>
  );
};

export default CTASection;