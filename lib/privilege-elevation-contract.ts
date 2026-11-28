export const PRIVILEGE_ELEVATION_DECISION_BODY_MAX_BYTES = 16 * 1024;
const PRIVILEGE_ELEVATION_RATIONALE_MAX_LENGTH = 4000;

export interface PrivilegeElevationDecisionPayload {
  rationale: string;
}

export function isPrivilegeElevationDecisionPayload(payload: unknown): payload is PrivilegeElevationDecisionPayload {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  const row = payload as Record<string, unknown>;
  return (
    typeof row.rationale === 'string' &&
    row.rationale.trim().length > 0 &&
    row.rationale.length <= PRIVILEGE_ELEVATION_RATIONALE_MAX_LENGTH
  );
}
