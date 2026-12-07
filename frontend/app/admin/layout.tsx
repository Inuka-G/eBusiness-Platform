
import AdminShell from "@/components/admin/AdminShell";

export default function AdminLayout({
  children,
}: LayoutProps<"/admin">) {
  return (
    <div className="admin-theme min-h-screen">
      <AdminShell>{children}</AdminShell>
    </div>
  );
}
