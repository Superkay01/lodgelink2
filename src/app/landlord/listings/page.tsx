import LandlordLayout from '@/components/LandlordLayout'
import Listings from '@/components/landlord/listings'
import React from 'react'


const page = () => {
  return (
    <LandlordLayout>
        <Listings/>
    </LandlordLayout>
  )
}

export default page