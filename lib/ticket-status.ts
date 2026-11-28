export type TicketStatus = 'open' | 'in_progress' | 'resolved';

export function statusAfterTicketReply(status: TicketStatus, actorRole: string): TicketStatus {
  if (status === 'resolved' && actorRole === 'customer') return 'open';
  if (status === 'open' && (actorRole === 'support_agent' || actorRole === 'platform_admin')) return 'in_progress';
  return status;
}
