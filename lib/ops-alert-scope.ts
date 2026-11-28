import type { UserRole } from '@/lib/auth-session';

const IMPACT_ALERT_PREFIX = 'impact_review_notify.';
const PAYOUT_ALERT_PREFIX = 'payout_batch_settlement.alert.at_risk';
const OVERDUE_OPS_ALERT_PREFIX = 'ops_alerts.alert.overdue';

export function canReadOpsAlertsRole(role: UserRole | null | undefined) {
  return role === 'platform_admin' || role === 'finance_admin';
}

export function getOpsAlertActionPrefixes(role: UserRole | null | undefined) {
  if (role === 'platform_admin') {
    return [IMPACT_ALERT_PREFIX, PAYOUT_ALERT_PREFIX, OVERDUE_OPS_ALERT_PREFIX];
  }
  if (role === 'finance_admin') return [PAYOUT_ALERT_PREFIX];
  return [];
}

export function canAccessOpsAlertAction(role: UserRole | null | undefined, action: string) {
  if (role === 'finance_admin') return action === PAYOUT_ALERT_PREFIX;
  if (role === 'platform_admin') {
    return action.startsWith(IMPACT_ALERT_PREFIX) || action === PAYOUT_ALERT_PREFIX || action === OVERDUE_OPS_ALERT_PREFIX;
  }
  return false;
}
