import { parse } from "cookie"; // npm install cookie
import { adminAuth } from "@/app/lib/firebaseAdmin"; // Import adminAuth correctly
import { redirect } from "next/navigation";

// Define an async function to fetch the user data
async function fetchUserData(req) {
  const cookies = parse(req.headers.cookie || "");
  const token = cookies.token;

  if (!token) {
    // Redirect if no token is found
    return { redirect: "/login" };
  }

  try {
    // Verify the Firebase token
    const decodedToken = await adminAuth.verifyIdToken(token);
    const userRole = decodedToken.role; // Assuming role is set in token

    // Check if the user has the correct role (landlord in this case)
    if (userRole !== "landlord") {
      return { redirect: "/" }; // Redirect to home page if the role doesn't match
    }

    // Return user data if role matches
    return { user: decodedToken };

  } catch (err) {
    // Handle any errors (invalid token, etc.)
    return { redirect: "/login" };
  }
}

// Main dashboard page component
export default async function DashboardPage({ req }) {
  // Fetch user data (this should be an async function call)
  const { user, redirect } = await fetchUserData(req);

  // If there's a redirect, perform the redirect action
  if (redirect) {
    return redirect(redirect); // This will redirect the user to login or home page
  }

  // Render the dashboard page with user data
  return (
    <div>
      <h1>Welcome to your Dashboard, {user?.email}</h1>
      {/* Render user info */}
    </div>
  );
}
