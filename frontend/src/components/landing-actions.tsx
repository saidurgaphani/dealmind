"use client";

import Link from "next/link";
import { useState } from "react";

const primary =
  "inline-flex items-center justify-center rounded-lg bg-[#c6a15b] px-5 py-3 text-sm font-semibold text-[#15130f] transition hover:bg-[#d5b66f]";
const secondary =
  "inline-flex items-center justify-center rounded-lg border border-white/15 px-5 py-3 text-sm text-[#f1f0eb] transition hover:border-white/30";

export function LandingActions() {
  const [demoMode, setDemoMode] = useState(false);

  return (
    <div className="mt-9">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-[#a3a399]">Experience</span>
        <button
          type="button"
          role="switch"
          aria-checked={demoMode}
          aria-label="Demo mode"
          onClick={() => setDemoMode((active) => !active)}
          className={`relative inline-flex h-8 min-w-[134px] items-center rounded-full border px-1 text-xs font-medium transition ${
            demoMode
              ? "border-[#c6a15b]/70 bg-[#c6a15b]/15 text-[#e5c777]"
              : "border-white/15 bg-[#141614] text-[#d4d4cd]"
          }`}
        >
          <span
            className={`grid size-6 place-items-center rounded-full transition ${
              demoMode ? "translate-x-[99px] bg-[#c6a15b] text-[#17140f]" : "bg-white/15 text-white"
            }`}
          >
            {demoMode ? "✓" : "•"}
          </span>
          <span className="absolute inset-0 grid place-items-center pl-5">
            {demoMode ? "Demo mode on" : "Live workspace"}
          </span>
        </button>
        <span className="text-xs text-[#74756c]">
          {demoMode ? "Sample data · saved in this browser" : "Connect your own workspace"}
        </span>
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        {demoMode ? (
          <>
            <Link href="/demo" className={primary}>
              Open interactive demo
            </Link>
            <Link href="/demo/sign-in" className={secondary}>
              Demo sign in
            </Link>
            <Link href="/demo/sign-up" className={secondary}>
              Demo sign up
            </Link>
          </>
        ) : (
          <>
            <Link href="/sign-up" className={primary}>
              Create your workspace
            </Link>
            <Link href="/sign-in" className={secondary}>
              Sign in
            </Link>
            <Link href="/demo" className="px-3 py-3 text-sm text-[#d9bd7c] hover:text-white">
              Preview demo
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
