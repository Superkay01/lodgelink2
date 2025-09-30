'use client';

import LandlordLayout from "@/components/LandlordLayout";

const Stat = ({ label, value, hint }: { label: string; value: string; hint?: string }) => (
  <div className="rounded-2xl bg-white ring-1 ring-black/5 shadow-sm p-4">
    <div className="text-sm text-gray-500">{label}</div>
    <div className="mt-1 text-2xl font-semibold text-gray-900">{value}</div>
    {hint && <div className="mt-1 text-xs text-gray-500">{hint}</div>}
  </div>
);

export default function LandlordOverviewPage() {
  // Replace with real data (e.g., Firestore queries)
  const stats = [
    { label: "Total Properties", value: "12" },
    { label: "Occupied Units", value: "38 / 45", hint: "84% occupancy" },
    { label: "Pending Maintenance", value: "5" },
    { label: "Payments Due (30d)", value: "₦1.2m" },
  ];

  const payments = [
    { id: "PMT-1039", tenant: "Chinonso O.", property: "Cedar Court A2", amount: "₦120,000", status: "Paid" },
    { id: "PMT-1040", tenant: "Aisha B.", property: "Maple House 3B", amount: "₦95,000", status: "Overdue" },
    { id: "PMT-1041", tenant: "Ifeanyi U.", property: "Oak Residence 1A", amount: "₦110,000", status: "Pending" },
  ];

  return (
    <LandlordLayout>
      <div className="max-w-7xl mx-auto bg-[color:var(--color-light-blue)] rounded-2xl px-4 py-6 mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">Overview</h1>
        <p className="text-sm text-gray-600 mt-1">
          Quick snapshot of your portfolio performance.
        </p>

        {/* KPI cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mt-6">
          {stats.map((s) => (
            <Stat key={s.label} {...s} />
          ))}
        </div>

        {/* Two-column: recent payments + quick actions */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
          {/* Recent payments */}
          <section className="lg:col-span-2 rounded-2xl bg-white ring-1 ring-black/5 shadow-sm p-4">
            <header className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold text-gray-900">Recent Payments</h2>
              <a href="/landlord/payments" className="text-sm text-blue-600 hover:underline">View all</a>
            </header>

            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500">
                    <th className="py-2 pr-4">Ref</th>
                    <th className="py-2 pr-4">Tenant</th>
                    <th className="py-2 pr-4">Property</th>
                    <th className="py-2 pr-4">Amount</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id} className="border-t">
                      <td className="py-2 pr-4">{p.id}</td>
                      <td className="py-2 pr-4">{p.tenant}</td>
                      <td className="py-2 pr-4">{p.property}</td>
                      <td className="py-2 pr-4">{p.amount}</td>
                      <td className="py-2">
                        <span
                          className={`px-2 py-1 rounded text-xs ${
                            p.status === "Paid"
                              ? "bg-green-50 text-green-700"
                              : p.status === "Overdue"
                              ? "bg-red-50 text-red-600"
                              : "bg-yellow-50 text-yellow-700"
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Quick actions */}
          <section className="rounded-2xl bg-white ring-1 ring-black/5 shadow-sm p-4">
            <h2 className="text-lg font-semibold text-gray-900">Quick Actions</h2>
            <div className="mt-3 space-y-2">
              <a href="/landlord/properties/new" className="block px-3 py-2 rounded-lg bg-black text-white text-sm hover:opacity-90">
                Add Property
              </a>
              <a href="/landlord/tenants/invite" className="block px-3 py-2 rounded-lg border text-sm hover:bg-gray-50">
                Invite Tenant
              </a>
              <a href="/landlord/maintenance/new" className="block px-3 py-2 rounded-lg border text-sm hover:bg-gray-50">
                Create Maintenance Job
              </a>
            </div>
          </section>
        </div>
      </div>
    </LandlordLayout>
  );
}
