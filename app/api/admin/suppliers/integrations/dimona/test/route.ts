import { handleAdminSupplierDimonaTestPost } from '@/lib/admin-api/supplier-integrations';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';

export async function POST(request: Request) {
  const csrfError = sameOriginMutationErrorResponse(request);
  if (csrfError) return csrfError;

  return handleAdminSupplierDimonaTestPost(request);
}
