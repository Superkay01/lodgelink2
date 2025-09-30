// app/(user)/dashboard/page.tsx
import { redirect } from "next/navigation";
import { parse } from "cookie"; // npm install cookie
import { authAdmin } from "@/app/lib/firebaseAdmin"; 
export async function getServerSideProps({ req }) {
  const cookies = parse(req.headers.cookie || "");
  const token = cookies.token;

  if (!token) {
    return { redirect: { destination: "/login", permanent: false } };
  }

  try {
    const decodedToken = await authAdmin.verifyIdToken(token); // Verify the token
    const userRole = decodedToken.role; // Assuming the role is set as a custom claim

    // Check if the user has the required role (e.g., landlord)
    if (userRole !== "landlord") {
      return { redirect: { destination: "/", permanent: false } };
    }

    // If authenticated and authorized, proceed with the page rendering
    return { props: { user: decodedToken } };

  } catch (err) {
    return { redirect: { destination: "/login", permanent: false } };
  }
}

export default function DashboardPage({ user }) {
  return (
    <div>
      <h1>Welcome to your Dashboard, {user?.email}</h1>
      {/* Render user info */}
    </div>
  );
}
