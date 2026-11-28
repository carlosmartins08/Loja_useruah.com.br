interface TicketMessageSnapshot {
  id: string;
  actorRole: string;
  message: string;
}

interface TicketSnapshot {
  ticketId: string;
  orderId: string;
  subject: string;
  messages: TicketMessageSnapshot[];
}

export interface TicketCreationAttempt {
  orderId: string;
  subject: string;
  message: string;
  baselineTicketIds: readonly string[] | null;
}

export interface TicketReplyAttempt {
  ticketId: string;
  message: string;
  baselineMessageIds: readonly string[];
}

export interface PendingTicketReplyReconciliation extends TicketReplyAttempt {
  refreshSucceeded: boolean;
}

export function findMatchingNewTicket<T extends TicketSnapshot>(
  tickets: readonly T[],
  attempt: TicketCreationAttempt
): T | null {
  if (!attempt.baselineTicketIds) return null;
  const baseline = new Set(attempt.baselineTicketIds);
  return tickets.find((ticket) =>
    !baseline.has(ticket.ticketId) &&
    ticket.orderId === attempt.orderId &&
    ticket.subject === attempt.subject &&
    ticket.messages.some((entry) => entry.actorRole === 'customer' && entry.message === attempt.message)
  ) ?? null;
}

export function hasMatchingNewCustomerReply(
  tickets: readonly TicketSnapshot[],
  attempt: TicketReplyAttempt
): boolean {
  const baseline = new Set(attempt.baselineMessageIds);
  const ticket = tickets.find((row) => row.ticketId === attempt.ticketId);
  return Boolean(ticket?.messages.some((entry) =>
    !baseline.has(entry.id) && entry.actorRole === 'customer' && entry.message === attempt.message
  ));
}

export function reconcilePendingTicketReplies(
  tickets: readonly TicketSnapshot[],
  attempts: Readonly<Record<string, PendingTicketReplyReconciliation>>
): { pending: Record<string, PendingTicketReplyReconciliation>; matchedTicketIds: string[] } {
  const pending: Record<string, PendingTicketReplyReconciliation> = {};
  const matchedTicketIds: string[] = [];

  for (const [ticketId, attempt] of Object.entries(attempts)) {
    if (hasMatchingNewCustomerReply(tickets, attempt)) {
      matchedTicketIds.push(ticketId);
    } else {
      pending[ticketId] = { ...attempt, refreshSucceeded: true };
    }
  }

  return { pending, matchedTicketIds };
}
