import type { Metadata } from "next";
import { AdminLoginForm } from "@/features/admin/admin-login-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminLoginPage() {
  return <AdminLoginForm />;
}
