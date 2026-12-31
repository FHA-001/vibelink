"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardList,
  Flag,
  Handshake,
  Hourglass,
  IdCard,
  LayoutDashboard,
  Link2,
  Package,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { BottomNav } from "@/components/bottom-nav";
import { cn } from "@/lib/utils";

const tabs: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/connections", label: "Connections", icon: Link2 },
  { href: "/admin/reports", label: "Reports", icon: Flag },
  { href: "/admin/cards", label: "Cards", icon: IdCard },
  { href: "/admin/prepared-cards", label: "Prepared", icon: Package },
  { href: "/admin/waitlist", label: "Waitlist", icon: Hourglass },
  { href: "/admin/partners", label: "Partners", icon: Handshake },
  { href: "/admin/orders", label: "Orders", icon: ClipboardList },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="page-canvas relative flex min-h-screen flex-col overflow-x-clip pb-24 md:pb-28">
      {/* Colourful glass backdrop: soft navy / teal / gold glows behind
          the translucent panels. Decorative only. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -top-32 right-[-10%] h-96 w-96 rounded-full bg-[radial-gradient(circle,rgb(201_165_43/0.35),transparent_65%)] blur-3xl" />
        <div className="absolute top-64 left-[-12%] h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(circle,rgb(57_169_141/0.32),transparent_65%)] blur-3xl" />
        <div className="absolute right-[5%] bottom-[-10%] h-80 w-80 rounded-full bg-[radial-gradient(circle,rgb(24_45_58/0.28),transparent_65%)] blur-3xl dark:bg-[radial-gradient(circle,rgb(92_203_174/0.18),transparent_65%)]" />
      </div>

      <AppHeader />
      <main id="main-content" className="relative z-10 flex-1 px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="mb-5 flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#182D3A] via-[#1E5B4C] to-[#C9A52B] text-white shadow-lg shadow-[#182D3A]/25 ring-1 ring-white/40"
            >
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <p className="font-heading text-lg leading-tight font-semibold text-navy-ink">
                Admin console
              </p>
              <p className="text-xs text-muted-foreground">
                VibeLink at a glance - members, cards, orders and partners.
              </p>
            </div>
          </div>

          <nav
            aria-label="Admin sections"
            className="mb-8 flex gap-1.5 overflow-x-auto rounded-3xl border border-white/50 bg-white/45 p-2 shadow-lg shadow-[#182D3A]/10 backdrop-blur-xl dark:border-white/15 dark:bg-white/5"
          >
            {tabs.map((tab) => {
              const active =
                tab.href === "/admin"
                  ? pathname === tab.href
                  : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium whitespace-nowrap",
                    "transition-[color,background-color,box-shadow,transform] duration-200 motion-reduce:transition-none",
                    active
                      ? "bg-gradient-to-r from-[#182D3A] via-[#1E7A63] to-[#257A66] text-white shadow-md shadow-[#1E7A63]/30 ring-1 ring-[#C9A52B]/60"
                      : "text-muted-foreground hover:bg-white/70 hover:text-navy-ink motion-safe:hover:-translate-y-px dark:hover:bg-white/10"
                  )}
                >
                  <Icon aria-hidden="true" className="h-4 w-4" />
                  {tab.label}
                </Link>
              );
            })}
          </nav>
          {children}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
