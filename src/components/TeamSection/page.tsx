'use client';
import { FaFacebookF, FaTwitter, FaInstagram, FaLinkedinIn } from 'react-icons/fa'; // Import social media icons

const teamMembers = [
  {
    name: 'Carls Jhons',
    title: 'Real Estate Agent',
    image: '/Team1.jpg', // Replace with the correct path for the image
    socialLinks: {
      facebook: '#',
      twitter: '#',
      instagram: '#',
      linkedin: '#',
    },
  },
  {
    name: 'Arling Tracy',
    title: 'Real Estate Agent',
    image: '/Team2.jpg', // Replace with the correct path for the image
    socialLinks: {
      facebook: '#',
      twitter: '#',
      instagram: '#',
      linkedin: '#',
    },
  },
  {
    name: 'Mark Web',
    title: 'Real Estate Agent',
    image: '/Team3.jpg', // Replace with the correct path for the image
    socialLinks: {
      facebook: '#',
      twitter: '#',
      instagram: '#',
      linkedin: '#',
    },
  },
  {
    name: 'Katy Grace',
    title: 'Real Estate Agent',
    image: '/Team4.jpg', // Replace with the correct path for the image
    socialLinks: {
      facebook: '#',
      twitter: '#',
      instagram: '#',
      linkedin: '#',
    },
  },
  {
    name: 'Chris Melo',
    title: 'Real Estate Agent',
    image: '/Team3.jpg', // Replace with the correct path for the image
    socialLinks: {
      facebook: '#',
      twitter: '#',
      instagram: '#',
      linkedin: '#',
    },
  },
  {
    name: 'Nina Thomas',
    title: 'Real Estate Agent',
    image: '/Team1.jpg', // Replace with the correct path for the image
    socialLinks: {
      facebook: '#',
      twitter: '#',
      instagram: '#',
      linkedin: '#',
    },
  },
];

const TeamSection = () => {
  return (
    <section className="py-16 bg-gray-50">
      <div className="container mx-auto text-center">
        <h2 className="text-3xl font-semibold mb-6">Meet Our Team</h2>
        <p className="text-xl mb-10 text-gray-600">Our experienced agents are here to help you find the perfect property</p>
        <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-8">
          {teamMembers.map((member, index) => (
            <div
              key={index}
              className="bg-white shadow-lg rounded-lg overflow-hidden hover:shadow-xl transition-shadow duration-300"
            >
              {/* Profile Picture */}
              <img
                src={member.image}
                alt={member.name}
                className="w-full h-48 object-cover"
              />
              {/* Team Member Info */}
              <div className="p-6 text-center">
                <h3 className="text-xl font-semibold text-gray-800">{member.name}</h3>
                <p className="text-sm text-gray-500">{member.title}</p>
                {/* Social Media Icons */}
                <div className="mt-4 flex justify-center gap-4">
                  <a href={member.socialLinks.facebook} target="_blank" rel="noopener noreferrer" className="text-gray-600 hover:text-blue-600">
                    <FaFacebookF size={20} />
                  </a>
                  <a href={member.socialLinks.twitter} target="_blank" rel="noopener noreferrer" className="text-gray-600 hover:text-blue-400">
                    <FaTwitter size={20} />
                  </a>
                  <a href={member.socialLinks.instagram} target="_blank" rel="noopener noreferrer" className="text-gray-600 hover:text-pink-600">
                    <FaInstagram size={20} />
                  </a>
                  <a href={member.socialLinks.linkedin} target="_blank" rel="noopener noreferrer" className="text-gray-600 hover:text-blue-700">
                    <FaLinkedinIn size={20} />
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default TeamSection;
