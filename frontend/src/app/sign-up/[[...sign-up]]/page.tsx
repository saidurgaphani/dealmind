import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";

export const instant = false;

export default function SignUpPage() {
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
