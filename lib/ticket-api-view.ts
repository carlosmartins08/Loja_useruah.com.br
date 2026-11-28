import type { UserRole } from '@/lib/auth-session';
import type { TicketRecord } from '@/lib/ticket-store';

export function toTicketApiView(ticket: TicketRecord, viewerRole: UserRole) {
  if (viewerRole === 'platform_admin') return ticket;

  return {
    ticketId: ticket.ticketId,
    orderId: ticket.orderId,
    subject: ticket.subject,
    status: ticket.status,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    messages: ticket.messages.map((message) => ({
      id: message.id,
      actorRole: message.actorRole,
      message: message.message,
      createdAt: message.createdAt,
    })),
  };
}
