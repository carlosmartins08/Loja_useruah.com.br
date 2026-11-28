import { handleAdminRegistrationActionsPatch } from '@/lib/admin-api/registration-actions';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';

export async function PATCH(request: Request, context: { params: Promise<{ userId: string }> }) {
  const csrfError = sameOriginMutationErrorResponse(request);
  if (csrfError) return csrfError;

  return handleAdminRegistrationActionsPatch(request, context);
}
