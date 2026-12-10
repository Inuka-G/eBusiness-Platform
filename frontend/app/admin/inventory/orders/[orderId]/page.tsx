import OrderInventoryDetailClient from "@/components/admin/inventory/OrderInventoryDetailClient";

export const instant = false;

export default async function AdminInventoryOrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  return <OrderInventoryDetailClient orderId={orderId} />;
}
