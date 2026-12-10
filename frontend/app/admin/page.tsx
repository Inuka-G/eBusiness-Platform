
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  ClipboardList,
  Package,
  Warehouse,
  Truck,
  ChartNoAxesCombined,
} from "lucide-react";

import DashboardStats from "@/components/admin/DashboardStats";

const quickAccessItems = [
  {
    title: "Standard Orders",
    description: "Manage customer orders",
    href: "/admin/orders",
    icon: ShoppingBag,
  },
  {
    title: "Custom Orders",
    description: "Review custom order requests",
    href: "/admin/custom-orders",
    icon: ClipboardList,
  },
  {
    title: "Products",
    description: "Manage your food products",
    href: "/admin/products",
    icon: Package,
  },
  {
    title: "Inventory",
    description: "Manage ingredients and stock",
    href: "/admin/inventory",
    icon: Warehouse,
  },
  {
    title: "Delivery",
    description: "Manage customer deliveries",
    href: "/admin/delivery",
    icon: Truck,
  },
  {
    title: "Reports & Analytics",
    description: "View business performance",
    href: "/admin/finance",
    icon: ChartNoAxesCombined,
  },
];

export default function AdminDashboard() {
  const [greeting, setGreeting] = useState("Hello");

  useEffect(() => {
    const hour = new Date().getHours();

    if (hour < 12) {
      setGreeting("Good morning");
    } else if (hour < 17) {
      setGreeting("Good afternoon");
    } else {
      setGreeting("Good evening");
    }
  }, []);

  return (
    <main className="flex min-h-screen flex-col gap-8 p-6 sm:p-8 lg:p-10">
      <div>
        <h1 className="font-headline text-3xl font-bold tracking-tight text-on-surface sm:text-4xl">
          {greeting}, Hasi
        </h1>

        <p className="mt-2 font-body text-sm text-on-surface-variant">
          Here is your kitchen's financial and operational summary.
        </p>
      </div>

      <DashboardStats />

      {/* Quick Access */}
      <section>
        <div className="mb-5">
          <h2 className="font-headline text-2xl font-bold text-on-surface">
            Quick Access
          </h2>
          <p className="mt-1 font-body text-sm text-on-surface-variant">
            Quickly navigate to your kitchen management sections.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {quickAccessItems.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                key={item.title}
                href={item.href}
                className="group flex items-center gap-4 rounded-xl border border-outline-variant bg-surface p-5 transition-all duration-200 hover:border-primary hover:shadow-md"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-white">
                  <Icon size={24} />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="font-body font-semibold text-on-surface">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-sm text-on-surface-variant">
                    {item.description}
                  </p>
                </div>

                <span className="text-lg text-on-surface-variant transition-transform group-hover:translate-x-1">
                  →
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </main>
  );
}
