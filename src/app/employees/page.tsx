import { notFound } from "next/navigation";
import { requireEmployee } from "@/lib/auth";
import { humanize } from "@/lib/lead-options";
import { prisma } from "@/lib/prisma";
import { createEmployeeAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function EmployeesPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const employee = await requireEmployee();
  if (employee.role !== "ADMIN") notFound();
  const params = await searchParams;
  const users = await prisma.user.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true } });
  return <div className="space-y-6">
    <header><p className="text-sm font-medium text-emerald-700">Access administration</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-[30px]">Employees</h1><p className="mt-2 text-sm text-slate-500">Create employee accounts and choose which workspace areas their role can access.</p></header>
    {params.error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{params.error === "invalid" ? "Check the name, email, role, and password (at least 6 characters)." : params.error === "duplicate" ? "An account with that email already exists." : "The employee account could not be created."}</p>}
    {params.saved && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Employee account created. Share the initial password securely with the employee.</p>}
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6"><h2 className="text-sm font-semibold text-slate-900">Add employee</h2><p className="mt-1 text-xs text-slate-500">The password is stored as a salted hash and never shown again after account creation.</p>
      <form action={createEmployeeAction} className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-semibold text-slate-700">Full name<input name="name" autoComplete="name" minLength={2} maxLength={120} required className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm font-normal" /></label>
        <label className="text-xs font-semibold text-slate-700">Work email<input name="email" type="email" autoComplete="email" maxLength={254} required className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm font-normal" /></label>
        <label className="text-xs font-semibold text-slate-700">Initial password<input name="password" type="password" autoComplete="new-password" minLength={6} maxLength={256} required className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm font-normal" /><span className="mt-1 block text-[11px] font-normal text-slate-500">At least 6 characters. Share it securely.</span></label>
        <label className="text-xs font-semibold text-slate-700">Role<select name="role" defaultValue="SALES_REP" className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-normal"><option value="SALES_REP">Sales representative</option><option value="MANAGER">Manager</option><option value="PRODUCTION">Production</option></select></label>
        <div className="sm:col-span-2"><button className="h-11 rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800">Create employee account</button></div>
      </form>
    </section>
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-semibold text-slate-900">Team accounts</h2></div><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left"><thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Employee</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Role</th><th className="px-5 py-3 text-right">Access</th></tr></thead><tbody className="divide-y divide-slate-100">{users.map((user) => <tr key={user.id}><td className="px-5 py-4 text-sm font-semibold text-slate-800">{user.name}</td><td className="px-4 py-4 text-sm text-slate-600">{user.email}</td><td className="px-4 py-4 text-sm text-slate-600">{humanize(user.role)}</td><td className="px-5 py-4 text-right"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${user.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{user.isActive ? "Active" : "Inactive"}</span></td></tr>)}</tbody></table></div></section>
  </div>;
}
