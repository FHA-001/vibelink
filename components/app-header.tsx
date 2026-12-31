"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";
import { cn } from "@/lib/utils";

/* Consistent with the public site navigation, plus the signed-in screens. */
const appLinks = [
  { name: "My Card", href: "/my-card" },
  { name: "Cards", href: "/cards" },
  { name: "Partners", href: "/partners" },
  { name: "Orders", href: "/orders" },
  { name: "Connections", href: "/connections" },
];

/**
 * Glass header for signed-in screens: full navigation links, theme toggle,
 * and `right` for page-level actions such as Sign out.
 */
export function AppHeader({
  right,
  homeHref = "/",
}: {
  right?: ReactNode;
  homeHref?: string;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/65 shadow-[0_10px_36px_-18px_rgb(24_45_58/0.35)] backdrop-blur-xl backdrop-saturate-150">
      {/* Gold hairline along the bottom edge of the glass */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent"
      />
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link href={homeHref} aria-label="VibeLink home" className="shrink-0 rounded-lg">
          <Logo />
        </Link>

        {/* Desktop navigation */}
        <nav aria-label="App" className="hidden items-center gap-1 md:flex">
          {appLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isActive(link.href) ? "page" : undefined}
              className={cn(
                "group relative rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive(link.href)
                  ? "text-navy-ink"
                  : "text-muted-foreground hover:text-navy-ink"
              )}
            >
              {link.name}
              <span
                aria-hidden="true"
                className={cn(
                  "absolute inset-x-3 -bottom-0.5 h-px origin-left bg-primary transition-transform duration-300 ease-out",
                  isActive(link.href)
                    ? "scale-x-100"
                    : "scale-x-0 group-hover:scale-x-100"
                )}
              />
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          <ThemeToggle />
          {right}
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="flex size-11 items-center justify-center rounded-xl text-navy-ink transition-colors hover:bg-muted md:hidden"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="app-header-menu"
          >
            {menuOpen ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation panel */}
      {menuOpen && (
        <nav
          id="app-header-menu"
          aria-label="App"
          className="border-t border-border/60 bg-background/80 backdrop-blur-xl md:hidden"
        >
          <ul className="mx-auto max-h-[calc(100dvh-4rem)] w-full max-w-7xl touch-pan-y overflow-y-auto overscroll-contain px-4 py-2 sm:px-6">
            {appLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  aria-current={isActive(link.href) ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center justify-between rounded-lg px-2 py-3 text-base font-medium",
                    isActive(link.href) ? "text-gold" : "text-navy-ink"
                  )}
                >
                  {link.name}
                  {isActive(link.href) && (
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
