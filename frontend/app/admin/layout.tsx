
import { Cormorant_Garamond, PT_Sans, PT_Mono } from "next/font/google";
import AdminSidebar from "@/components/admin/AdminSidebar";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const ptSans = PT_Sans({
  variable: "--font-pt-sans",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const ptMono = PT_Mono({
  variable: "--font-pt-mono",
  subsets: ["latin"],
  weight: ["400"],
});

export default function AdminLayout({
  children,
}: LayoutProps<"/admin">) {
  return (
    <div
      className={`${cormorant.variable} ${ptSans.variable} ${ptMono.variable} admin-theme min-h-screen lg:flex`}
    >
      <AdminSidebar />

      <div className="min-w-0 flex-1">
        {children}
      </div>
    </div>
  );
}
