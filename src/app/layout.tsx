import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { canManageAllEmployees, getCurrentEmployee } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lumen Signage CRM",
  description: "Manage LED signage enquiries, quotations, and customer follow-ups.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <Document>{children}</Document>;
}

async function Document({ children }: { children: React.ReactNode }) {
  const employee = await getCurrentEmployee();
  const followUpCount = employee
    ? await prisma.followUp.count({
        where: {
          status: "PENDING",
          ...(canManageAllEmployees(employee) ? {} : { OR: [{ assignedToId: employee.id }, { createdById: employee.id }] }),
        },
      })
    : 0;

  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <AppShell employee={employee} followUpCount={followUpCount}>{children}</AppShell>
      </body>
    </html>
  );
}
