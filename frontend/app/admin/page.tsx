
import DashboardStats from "@/components/admin/DashboardStats";

export default function AdminDashboard() {
  return (
    <main className="flex min-h-screen flex-col gap-8 p-6 sm:p-8 lg:p-10">
      <div>
        <h1 className="font-headline text-3xl font-bold text-on-surface sm:text-4xl">
          Good evening, Hasi
        </h1>
        <p className="mt-2 font-body text-sm text-on-surface-variant">
          Here is your kitchen's financial and operational summary.
        </p>
      </div>

      <DashboardStats />
    </main>
  );
}
