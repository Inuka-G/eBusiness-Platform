"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useMemo, useRef, useState } from "react";

const navigationItems = [
  { label: "Home", href: "/" },
  { label: "Menu", href: "/products" },
  { label: "Custom Orders", href: "/custom-order" },
  { label: "Our Story", href: "/#our-story" },
] as const;

export function CustomerNavigationFallback() {
  return (
    <>
      <nav
        aria-label="Main navigation"
        className="relative hidden h-full items-center gap-6 lg:flex"
      >
        {navigationItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="relative z-10 inline-flex h-full items-center px-1 text-sm font-bold text-on-surface-variant"
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <div
        aria-hidden="true"
        className="h-10 w-10 rounded-full bg-surface-container-low lg:hidden"
      />
    </>
  );
}

export default function CustomerNavigation() {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const linkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [hash, setHash] = useState("");
  const [indicator, setIndicator] = useState({ x: 0, width: 0 });

  useLayoutEffect(() => {
    const updateHash = () => setHash(window.location.hash);
    updateHash();
    window.addEventListener("hashchange", updateHash);
    return () => window.removeEventListener("hashchange", updateHash);
  }, [pathname]);

  const activeItem = useMemo(() => navigationItems.find((item) => {
    if (item.href === "/#our-story") return pathname === "/" && hash === "#our-story";
    if (item.href === "/") return pathname === "/" && hash !== "#our-story";
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }), [hash, pathname]);

  useLayoutEffect(() => {
    const updateIndicator = () => {
      const activeLink = activeItem ? linkRefs.current[activeItem.href] : null;
      if (!activeLink || !navRef.current) {
        setIndicator({ x: 0, width: 0 });
        return;
      }
      setIndicator({ x: activeLink.offsetLeft, width: activeLink.offsetWidth });
    };

    updateIndicator();
    window.addEventListener("resize", updateIndicator);
    void document.fonts?.ready.then(updateIndicator);
    return () => window.removeEventListener("resize", updateIndicator);
  }, [activeItem]);

  return (
    <>
      <nav ref={navRef} aria-label="Main navigation" className="relative hidden h-full items-center gap-6 lg:flex">
        {navigationItems.map((item) => {
          const isActive = activeItem?.href === item.href;
          return (
            <Link
              key={item.href}
              ref={(node) => { linkRefs.current[item.href] = node; }}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`relative z-10 inline-flex h-full items-center px-1 text-sm font-bold transition-colors hover:text-primary ${isActive ? "text-primary" : "text-on-surface-variant"}`}
            >
              {item.label}
            </Link>
          );
        })}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[17px] left-0 h-0.5 rounded-full bg-primary transition-[transform,width] duration-300 ease-out motion-reduce:transition-none"
          style={{ width: indicator.width, transform: `translateX(${indicator.x}px)` }}
        />
      </nav>

      <details className="relative lg:hidden">
        <summary aria-label="Open menu" className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full bg-surface-container-low">
          <span className="material-symbols-outlined" aria-hidden="true">menu</span>
        </summary>
        <nav aria-label="Mobile navigation" className="absolute right-0 top-12 flex w-56 flex-col gap-1 rounded-xl border border-outline-variant bg-white p-3 shadow-lg">
          {navigationItems.filter((item) => item.label !== "Our Story").map((item) => {
            const isActive = activeItem?.href === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`rounded-lg px-3 py-2 text-sm transition-colors ${isActive ? "bg-surface-container-low font-bold text-primary" : "hover:bg-surface-container-low"}`}
              >
                {item.label}
              </Link>
            );
          })}
          <Link href="/login" className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low">Account</Link>
        </nav>
      </details>
    </>
  );
}
