import { handleAdminOpsAlertPatch } from '@/lib/admin-api/ops-alerts';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = sameOriginMutationErrorResponse(request);
  if (originError) return originError;

  return handleAdminOpsAlertPatch(request, context);
}
