
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";

const navigation = [
  { label: "Dashboard", href: "/admin", icon: "dashboard" },
  { label: "Standard Orders", href: "/admin/orders", icon: "receipt_long" },
  { label: "Custom Orders", href: "/admin/custom-orders", icon: "cake" },
  { label: "Products", href: "/admin/products", icon: "restaurant_menu" },
  { label: "Inventory", href: "/admin/inventory", icon: "inventory_2" },
  { label: "Delivery", href: "/admin/delivery", icon: "local_shipping" },
  { label: "Payments", href: "/admin/payments", icon: "payments" },
  { label: "WhatsApp", href: "/admin/whatsapp", icon: "chat" },
  { label: "Reports", href: "/admin/finance", icon: "bar_chart" },
];

const getInitials = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "HO";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export default function AdminSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();

  const handleSignOut = async () => {
    await signOut();
    router.replace("/admin/login");
  };

  const displayName = user?.name || "Kitchen Owner";
  const initials = getInitials(displayName);

  return (
    <aside className="hidden min-h-screen w-64 shrink-0 flex-col justify-between border-r border-outline-variant/50 bg-surface-container-low lg:flex">
      <div className="flex flex-col gap-8 p-6">
        <Link href="/admin" className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
            <span className="material-symbols-outlined text-2xl">
              bakery_dining
            </span>
          </span>

          <span>
            <span className="block font-headline text-xl font-bold text-on-surface">
              Hasi&apos;s Home Made
            </span>
            <span className="text-xs font-bold text-tertiary">
              Kitchen Admin
            </span>
          </span>
        </Link>

        <nav aria-label="Admin navigation" className="flex flex-col gap-1">
          {navigation.map((item) => {
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-md px-3 py-3 text-sm font-bold transition-colors ${
                  active
                    ? "bg-primary text-white"
                    : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                }`}
              >
                <span className="material-symbols-outlined text-xl">
                  {item.icon}
                </span>
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="flex flex-col gap-3 border-t border-outline-variant/50 p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tertiary text-xs font-bold text-white">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-on-surface">
              {displayName}
            </p>
            <p className="text-xs text-on-surface-variant">
              {user?.role === "OWNER" ? "Owner" : "Customer"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="flex items-center gap-2 text-sm font-bold text-primary hover:underline"
        >
          <span className="material-symbols-outlined text-lg">logout</span>
          Sign Out
        </button>
      </div>
    </aside>
  );
}
