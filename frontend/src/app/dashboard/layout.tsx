import { OrganizationSwitcher, UserButton } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { redirect } from "next/navigation";

export const instant = false;

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  return (
    <div className="min-h-screen bg-[#0b0c0b] text-[#f1f0eb]">
      <header className="sticky top-0 z-10 border-b border-white/8 bg-[#0b0c0b]/95">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link href="/dashboard" className="flex items-center gap-3 text-lg font-semibold">
            <span className="grid size-9 place-items-center rounded-xl bg-[#c6a15b] text-black">
              D
            </span>
            dealmind
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-[#a3a399] md:flex">
            <Link className="hover:text-white" href="/dashboard">
              Overview
            </Link>
            <Link className="hover:text-white" href="/dashboard/customers">
              Customers
            </Link>
            <Link className="hover:text-white" href="/dashboard/deals">
              Deals
            </Link>
          </nav>
          <div className="flex items-center gap-3">
            <OrganizationSwitcher hidePersonal createOrganizationMode="modal" />
            <UserButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">{children}</main>
    </div>
  );
}
