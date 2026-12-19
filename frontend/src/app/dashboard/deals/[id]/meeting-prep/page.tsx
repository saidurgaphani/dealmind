import Link from "next/link";
import { DealIntelligence } from "@/components/deal-intelligence";

export default async function MeetingPrepPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <Link href={`/dashboard/deals/${id}`} className="text-xs text-[#8d8e85] hover:text-white">
        ← Deal details
      </Link>
      <p className="mt-5 text-xs font-semibold uppercase tracking-[.18em] text-[#c6a15b]">
        Meeting preparation
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Deal intelligence</h1>
      <DealIntelligence dealId={id} />
    </>
  );
}
