import { CrmWorkspace } from "@/components/crm-workspace";

export default async function DealDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CrmWorkspace kind="deals" recordId={id} />;
}
