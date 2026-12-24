"use client";

import { useActionState } from "react";
import { loginAction } from "./actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(loginAction, {});
  return (
    <main className="flex min-h-[calc(100vh-70px)] items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-emerald-100 text-xl font-black text-emerald-900">L</div>
        <p className="mt-6 text-sm font-medium text-emerald-700">Lumen Signage CRM</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Employee sign in</h1>
        <p className="mt-2 text-sm text-slate-500">Sign in to manage customer enquiries and follow-ups.</p>
        <form action={action} className="mt-7 space-y-4">
          {state.error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{state.error}</p>}
          <label className="block text-xs font-semibold text-slate-700">Work email
            <input className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" type="email" name="email" autoComplete="username" required />
          </label>
          <label className="block text-xs font-semibold text-slate-700">Password
            <input className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" type="password" name="password" autoComplete="current-password" required />
          </label>
          <button className="h-11 w-full rounded-xl bg-emerald-700 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60" disabled={pending} type="submit">
            {pending ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}
