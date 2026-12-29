import { findOrder } from '@/lib/p04-orders';

export async function GET(request: Request, context: { params: Promise<{ orderId: string }> }) {
  return findOrder(request,'id',(await context.params).orderId);
}
