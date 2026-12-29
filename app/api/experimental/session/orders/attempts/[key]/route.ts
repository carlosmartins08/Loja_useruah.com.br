import { findOrder } from '@/lib/p04-orders';

export async function GET(request: Request, context: { params: Promise<{ key: string }> }) {
  return findOrder(request,'key',(await context.params).key);
}
