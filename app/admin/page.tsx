import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAuthorizedAdmin } from "@/lib/admin/auth";
import { AdminDashboard } from "@/features/admin/admin-dashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};

/**
 * Private admin console. Immediately returns plain 404 to anonymous and
 * non-allowlisted users so the route never reveals itself.
 */
export default async function AdminPage() {
  const admin = await getAuthorizedAdmin();
  if (!admin) {
    notFound();
  }
  return <AdminDashboard adminEmail={admin.email} />;
}
