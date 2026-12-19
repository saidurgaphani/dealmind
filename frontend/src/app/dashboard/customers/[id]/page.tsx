import { CrmWorkspace } from "@/components/crm-workspace";

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CrmWorkspace kind="customers" recordId={id} />;
}
