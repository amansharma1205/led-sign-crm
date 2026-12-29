"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logoutAction } from "@/app/login/actions";
import type { EmployeeSession } from "@/lib/auth";

const navigation = [
  { href: "/", label: "Dashboard", icon: "▦" },
  { href: "/leads", label: "Enquiries", icon: "▤" },
  { href: "/follow-ups", label: "Follow-ups", icon: "◷", badge: true },
  { href: "/quotations", label: "Quotations", icon: "▧" },
  { href: "/quick-enquiry", label: "AI Quick Enquiry", icon: "✦" },
  { href: "/orders", label: "Production orders", icon: "▣" },
  { href: "/attendance", label: "Attendance", icon: "◉" },
  { href: "/employees", label: "Employees", icon: "♙", adminOnly: true },
  { href: "/reports/calls", label: "Call reports", icon: "▥", adminOnly: true },
  { href: "/leads/new", label: "Add enquiry", icon: "+" },
];

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-3 rounded-xl px-2 py-3" aria-label="Lumen Signage CRM home">
      <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-400 text-lg font-black text-emerald-950 shadow-sm shadow-emerald-950/15">
        L
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold tracking-wide text-white">Lumen Signage</span>
        <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">Sales workspace</span>
      </span>
    </Link>
  );
}

function SidebarContent({ onNavigate, followUpCount, isAdmin }: { onNavigate?: () => void; followUpCount: number; isAdmin: boolean }) {
  const pathname = usePathname();

  return (
    <>
      <Brand />
      <div className="mt-10 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Workspace</div>
      <nav aria-label="Main navigation" className="mt-3 space-y-1">
        {navigation.filter((item) => !item.adminOnly || isAdmin).map((item) => {
          const active = item.href === "/"
            ? pathname === "/"
            : item.href === "/leads"
              ? pathname === "/leads" || (pathname.startsWith("/leads/") && pathname !== "/leads/new")
              : item.href === "/orders"
                ? pathname.startsWith("/orders")
                : item.href === "/quotations"
                  ? pathname.startsWith("/quotations")
                  : item.href === "/quick-enquiry"
                    ? pathname.startsWith("/quick-enquiry")
                : item.href === "/employees"
                  ? pathname.startsWith("/employees")
                  : item.href === "/attendance"
                    ? pathname.startsWith("/attendance")
                  : item.href === "/reports/calls"
                    ? pathname.startsWith("/reports/calls")
                    : pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-white text-slate-950 shadow-sm"
                  : "text-slate-300 hover:bg-white/8 hover:text-white"
              }`}
            >
              <span className={`flex size-7 items-center justify-center rounded-lg text-base ${active ? "bg-emerald-100 text-emerald-800" : "bg-white/5 text-slate-400 group-hover:text-white"}`} aria-hidden="true">
                {item.icon}
              </span>
              {item.label}
              {item.badge && followUpCount > 0 && <span className="ml-auto min-w-5 rounded-full bg-amber-300 px-1.5 py-0.5 text-center text-[10px] font-bold text-amber-950">{followUpCount}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto rounded-2xl border border-white/10 bg-white/[0.04] p-4">
        <div className="text-xs font-semibold text-white">Built for signage teams</div>
        <p className="mt-2 text-xs leading-5 text-slate-400">Keep customer requirements connected from first enquiry through installation.</p>
      </div>
    </>
  );
}

export function AppShell({ children, employee, followUpCount }: { children: React.ReactNode; employee: EmployeeSession | null; followUpCount: number }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();

  if (pathname === "/login" || !employee) return <>{children}</>;

  return (
    <div className="min-h-screen bg-[#f5f7f5] text-slate-900 lg:flex">
      {menuOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col bg-[#14231e] px-4 pb-5 pt-4 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${menuOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <SidebarContent onNavigate={() => setMenuOpen(false)} followUpCount={followUpCount} isAdmin={employee.role === "ADMIN"} />
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-[70px] items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur md:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={menuOpen}
              className="flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 lg:hidden"
              onClick={() => setMenuOpen(true)}
            >
              <span aria-hidden="true">☰</span>
            </button>
            <div>
              <div className="text-xs font-medium text-slate-500">LED Signage CRM</div>
              <div className="text-sm font-semibold text-slate-900">Customer workspace</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-right sm:block">
              <span className="block text-xs font-semibold text-slate-800">{employee.name}</span>
              <span className="block text-[11px] text-slate-500">{employee.role.toLowerCase().replaceAll("_", " ")}</span>
            </span>
            <span className="flex size-9 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800" aria-label={`${employee.name} avatar`}>{employee.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
            <form action={logoutAction}><button className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800" type="submit">Sign out</button></form>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
