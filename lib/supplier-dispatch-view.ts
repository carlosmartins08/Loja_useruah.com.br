import type { SupplierDispatchRecord } from '@/lib/supplier-dispatch-store';

export type SupplierDispatchSummary = Pick<SupplierDispatchRecord, 'provider' | 'status'>;

export function toSupplierDispatchSummary(dispatch: SupplierDispatchRecord | null): SupplierDispatchSummary | null {
  if (!dispatch) return null;
  return {
    provider: dispatch.provider,
    status: dispatch.status,
  };
}
