import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";
import { AuthNotConfigured } from "@/components/auth-not-configured";
import { DemoAuthForm } from "@/components/demo-auth-form";

export const instant = false;

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string }>;
}) {
  const params = await searchParams;
  if (params.demo === "1") return <DemoAuthForm mode="sign-up" />;
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) return <AuthNotConfigured />;
  return (
    <main className="grid min-h-screen place-items-center bg-[#0b0c0b] p-6">
      <div className="w-full max-w-md">
        <p className="mb-6 text-center text-sm font-semibold tracking-wide text-[#d9bd7c]">
          DEALMIND
        </p>
        <Suspense fallback={<div className="h-96 rounded-xl bg-[#111311]" />}>
          <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" />
        </Suspense>
      </div>
    </main>
  );
}
