"use client";

import { usePathname } from "next/navigation";
import AdminAuthGuard from "@/components/admin/AdminAuthGuard";
import AdminSidebar from "@/components/admin/AdminSidebar";

const PUBLIC_ADMIN_PATHS = new Set(["/admin/login", "/admin/register"]);

export default function AdminShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  if (PUBLIC_ADMIN_PATHS.has(pathname)) {
    return <>{children}</>;
  }

  const layout = (
    <div className="min-h-screen lg:flex">
      <AdminSidebar />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );

  if (process.env.NODE_ENV === "development" &&
      process.env.NEXT_PUBLIC_WHATSAPP_DEMO === "1" &&
      pathname === "/admin/whatsapp") {
    return layout;
  }

  return <AdminAuthGuard>{layout}</AdminAuthGuard>;
}
