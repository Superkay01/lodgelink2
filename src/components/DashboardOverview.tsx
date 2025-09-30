
import Link from 'next/link';
import StatsCounter from './StatsCounter/page';

const DashboardOverview = () => {
  return (
    <div className="flex flex-col p-6 space-y-4">
      <h1 className="text-3xl font-bold">Welcome, Student Name</h1>
      <div className="flex space-x-4">
        <StatsCounter/>
        <div className="flex-1 bg-white p-4 rounded-lg shadow-md">
          <h3 className="text-lg font-semibold">Upcoming Rent Payment</h3>
          <p className="text-sm text-gray-600">Due in 3 days. Pay Now!</p>
          <Link href="/rent" className="text-blue-500 hover:underline">Go to Rent Management</Link>
        </div>
      </div>
    </div>
  );
};

export default DashboardOverview;
