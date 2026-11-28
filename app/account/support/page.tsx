'use client';

import React from 'react';
import { LifeBuoy, MessageSquarePlus } from 'lucide-react';
import { getJson, HttpRequestError, postJson } from '@/lib/http-client';
import {
  findMatchingNewTicket,
  reconcilePendingTicketReplies,
  type TicketCreationAttempt,
  type PendingTicketReplyReconciliation,
} from '@/lib/ticket-ambiguous-reconciliation';

interface SupportOrder {
  orderId: string;
  createdAt: string;
}

interface SupportTicket {
  ticketId: string;
  orderId: string;
  subject: string;
  status: string;
  updatedAt: string;
  messages: Array<{
    id: string;
    actorRole: string;
    message: string;
    createdAt: string;
  }>;
}

interface SubmissionReconciliation extends TicketCreationAttempt {
  refreshSucceeded: boolean;
  candidateTicketId: string | null;
}

export default function AccountSupportPage() {
  const [orders, setOrders] = React.useState<SupportOrder[]>([]);
  const [tickets, setTickets] = React.useState<SupportTicket[]>([]);
  const [orderId, setOrderId] = React.useState('');
  const [subject, setSubject] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [replyDrafts, setReplyDrafts] = React.useState<Record<string, string>>({});
  const [replyingTicketId, setReplyingTicketId] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [submissionReconciliation, setSubmissionReconciliation] = React.useState<SubmissionReconciliation | null>(null);
  const [replyReconciliations, setReplyReconciliations] = React.useState<Record<string, PendingTicketReplyReconciliation>>({});
  const [ordersError, setOrdersError] = React.useState<string | null>(null);
  const [ticketsError, setTicketsError] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const ticketListLoadGenerationRef = React.useRef(0);
  const retryLoadInProgressRef = React.useRef(false);
  const replyingTicketIdRef = React.useRef<string | null>(null);

  const load = React.useCallback(async () => {
    const requestGeneration = ++ticketListLoadGenerationRef.current;
    const [ordersResult, ticketsResult] = await Promise.allSettled([
      getJson<{ ok: true; orders: SupportOrder[] }>('/api/orders'),
      getJson<{ ok: true; tickets: SupportTicket[] }>('/api/tickets'),
    ]);

    const isCurrent = requestGeneration === ticketListLoadGenerationRef.current;
    if (isCurrent) {
      if (ordersResult.status === 'fulfilled') {
        setOrders(ordersResult.value.orders);
        setOrderId((current) => current || ordersResult.value.orders[0]?.orderId || '');
        setOrdersError(null);
      } else {
        setOrdersError(
          ordersResult.reason instanceof HttpRequestError && ordersResult.reason.status === 401
            ? 'Sua sessao expirou. Entre novamente para consultar pedidos.'
            : 'Nao foi possivel carregar seus pedidos. O formulario de chamado fica indisponivel ate a lista carregar.'
        );
      }

      if (ticketsResult.status === 'fulfilled') {
        setTickets(ticketsResult.value.tickets);
        setTicketsError(null);
      } else {
        setTicketsError(
          ticketsResult.reason instanceof HttpRequestError && ticketsResult.reason.status === 401
            ? 'Sua sessao expirou. Entre novamente para consultar chamados.'
            : 'Nao foi possivel carregar seus chamados.'
        );
      }
      setLoading(false);
    }

    return {
      isCurrent,
      tickets: ticketsResult.status === 'fulfilled' ? ticketsResult.value.tickets : null,
    };
  }, []);

  const retryLoad = React.useCallback(async () => {
    if (retryLoadInProgressRef.current || submitting || replyingTicketIdRef.current) return;
    retryLoadInProgressRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const refreshResult = await load();
      if (!refreshResult.isCurrent || !refreshResult.tickets) return;
      const refreshedTickets = refreshResult.tickets;

      const confirmations: string[] = [];
      if (submissionReconciliation) {
        const candidate = findMatchingNewTicket(refreshedTickets, submissionReconciliation);
        setSubmissionReconciliation((current) => current ? {
          ...current,
          refreshSucceeded: true,
          candidateTicketId: candidate?.ticketId ?? null,
        } : current);
        confirmations.push(candidate
          ? 'Um chamado novo corresponde aos dados da tentativa e aparece na lista.'
          : 'A lista foi atualizada, mas a tentativa ainda precisa de verificacao antes de qualquer reenvio.');
      }

      if (Object.keys(replyReconciliations).length > 0) {
        const result = reconcilePendingTicketReplies(refreshedTickets, replyReconciliations);
        setReplyReconciliations(result.pending);
        if (result.matchedTicketIds.length > 0) {
          setReplyDrafts((current) => {
            const next = { ...current };
            for (const ticketId of result.matchedTicketIds) delete next[ticketId];
            return next;
          });
          confirmations.push(`Resposta registrada encontrada em ${result.matchedTicketIds.length} chamado(s); os rascunhos correspondentes foram removidos.`);
        }
        if (Object.keys(result.pending).length > 0) {
          confirmations.push('Alguma resposta incerta nao apareceu nesta atualizacao. Ela ainda pode ter sido gravada; confira antes de liberar o reenvio.');
        }
      }

      setSuccess(confirmations.join(' ') || 'Lista atualizada.');
    } finally {
      retryLoadInProgressRef.current = false;
    }
  }, [load, replyReconciliations, submissionReconciliation, submitting]);

  React.useEffect(() => {
    let active = true;
    const timeoutId = window.setTimeout(() => {
      if (!active) return;
      setError(null);
      void load();
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [load]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (retryLoadInProgressRef.current) return;
    const payload = { orderId: orderId.trim(), subject: subject.trim(), message: message.trim() };
    if (!payload.orderId || !payload.subject || !payload.message) {
      setError('Preencha pedido, assunto e mensagem para abrir o chamado.');
      return;
    }
    if (new TextEncoder().encode(JSON.stringify(payload)).byteLength > 32 * 1024) {
      setError('Os dados do chamado excedem o limite de 32 KiB. Reduza o texto e tente novamente.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      await postJson('/api/tickets', payload);
    } catch (err) {
      if (err instanceof HttpRequestError && err.status === 422) {
        setError('Preencha pedido, assunto e mensagem para abrir o chamado.');
      } else if (err instanceof HttpRequestError && err.status === 401) {
        setError('Sua sessao expirou. Entre novamente para abrir o chamado.');
      } else if (err instanceof HttpRequestError && err.body?.error === 'csrf_rejected') {
        setError('Nao foi possivel validar esta solicitacao. Atualize a pagina e tente novamente.');
      } else if (err instanceof HttpRequestError && err.status === 403) {
        setError('Voce nao pode abrir suporte para este pedido.');
      } else if (err instanceof HttpRequestError && err.status < 500) {
        setError('Nao foi possivel abrir o chamado. Revise os dados e tente novamente.');
      } else {
        setSubmissionReconciliation({
          ...payload,
          baselineTicketIds: !loading && !ticketsError ? tickets.map((ticket) => ticket.ticketId) : null,
          refreshSucceeded: false,
          candidateTicketId: null,
        });
        setTicketsError('A resposta nao confirmou se o chamado foi registrado. Atualize a lista antes de tentar novamente.');
        setError('Nao foi possivel confirmar a abertura. Atualize seus chamados e confira se ele apareceu antes de reenviar.');
      }
      setSubmitting(false);
      return;
    }

    setSubject('');
    setMessage('');
    setSuccess('Chamado aberto com sucesso.');
    try {
      await load();
    } catch {
      setError('Chamado criado, mas nao foi possivel atualizar a lista. Tente recarregar o suporte.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReply(event: React.FormEvent<HTMLFormElement>, ticket: SupportTicket) {
    event.preventDefault();
    const reply = replyDrafts[ticket.ticketId]?.trim() ?? '';
    if (!reply || replyingTicketIdRef.current || retryLoadInProgressRef.current) return;
    if (new TextEncoder().encode(JSON.stringify({ message: reply })).byteLength > 16 * 1024) {
      setError('A mensagem excede o limite de 16 KiB. Reduza o texto e tente novamente.');
      return;
    }

    replyingTicketIdRef.current = ticket.ticketId;
    setReplyingTicketId(ticket.ticketId);
    setError(null);
    setSuccess(null);
    try {
      const response = await postJson<{ ok: true; ticket: SupportTicket }>(
        `/api/tickets/${encodeURIComponent(ticket.ticketId)}/reply`,
        { message: reply }
      );
      setTickets((current) => current.map((item) => item.ticketId === ticket.ticketId ? response.ticket : item));
      setReplyDrafts((current) => {
        const next = { ...current };
        delete next[ticket.ticketId];
        return next;
      });
      setSuccess(
        ticket.status === 'resolved' && response.ticket.status === 'open'
          ? 'Resposta enviada. O chamado esta aberto novamente.'
          : 'Resposta enviada ao suporte.'
      );
    } catch (err) {
      if (err instanceof HttpRequestError && err.status === 401) {
        setError('Sua sessao expirou. Entre novamente para responder ao chamado.');
      } else if (err instanceof HttpRequestError && err.body?.error === 'csrf_rejected') {
        setError('Nao foi possivel validar esta solicitacao. Atualize a pagina e tente novamente.');
      } else if (err instanceof HttpRequestError && err.status === 403) {
        setError('Voce nao pode responder a este chamado.');
      } else if (err instanceof HttpRequestError && err.status === 413) {
        setError('A mensagem excede o limite permitido. Reduza o texto e tente novamente.');
      } else if (err instanceof HttpRequestError && err.status === 422) {
        setError('Escreva uma mensagem antes de enviar.');
      } else if (err instanceof HttpRequestError && err.status < 500) {
        setError('Nao foi possivel enviar a resposta. Confira o chamado e os dados antes de tentar novamente.');
      } else {
        setReplyReconciliations((current) => ({
          ...current,
          [ticket.ticketId]: {
            ticketId: ticket.ticketId,
            message: reply,
            baselineMessageIds: ticket.messages.map((item) => item.id),
            refreshSucceeded: false,
          },
        }));
        setTicketsError('A resposta nao confirmou se a mensagem foi registrada. Atualize a conversa antes de tentar novamente.');
        setError('Nao foi possivel confirmar o envio. Atualize a conversa e confira se a mensagem apareceu antes de reenviar.');
      }
    } finally {
      replyingTicketIdRef.current = null;
      setReplyingTicketId(null);
    }
  }

  const useMatchingCreatedTicket = () => {
    if (!submissionReconciliation?.candidateTicketId) return;
    setSubject('');
    setMessage('');
    setSubmissionReconciliation(null);
    setSuccess('O chamado correspondente ja aparece na lista; o rascunho de abertura foi descartado.');
    setError(null);
  };

  const allowAmbiguousTicketResend = () => {
    if (!submissionReconciliation?.refreshSucceeded) return;
    setSubmissionReconciliation(null);
    setSuccess('Reenvio liberado por decisao do cliente; um chamado duplicado ainda e possivel.');
  };

  const allowAmbiguousReplyResend = (ticketId: string) => {
    const attempt = replyReconciliations[ticketId];
    if (!attempt?.refreshSucceeded) return;
    setReplyReconciliations((current) => {
      const next = { ...current };
      delete next[ticketId];
      return next;
    });
    setSuccess('Reenvio da resposta liberado por decisao do cliente; uma mensagem duplicada ainda e possivel.');
  };

  return (
    <div className="flex flex-col gap-8">
      <section className="rounded-[2rem] border border-ruah-100 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <LifeBuoy size={18} className="text-accent-gold" />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-ruah-400">Suporte do cliente</p>
            <h1 className="mt-2 text-3xl font-serif italic text-ruah-950">Fale sobre um pedido</h1>
          </div>
        </div>
        <p className="mt-4 max-w-2xl text-sm text-ruah-500">
          Na Fase 1 o suporte e simples: voce abre um chamado vinculado ao pedido e acompanha a resposta por aqui.
        </p>
      </section>

      {loading ? <p role="status" className="text-sm text-ruah-500">Carregando suporte...</p> : null}
      {error ? (
        <p role="alert" className="text-sm text-ruah-500">{error}</p>
      ) : null}
      {success ? <p role="status" className="text-sm text-green-700">{success}</p> : null}

      {(ordersError || ticketsError) && !loading ? (
        <div role="alert" className="flex flex-wrap items-center gap-4 text-sm text-ruah-500">
          <p>{[ordersError, ticketsError].filter(Boolean).join(' ')}</p>
          <button type="button" onClick={retryLoad} className="rounded-xl border border-ruah-200 px-4 py-2 font-semibold hover:border-accent-gold">
            Tentar novamente
          </button>
        </div>
      ) : null}

      {!loading ? (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-[0.95fr_1.05fr]">
          <form onSubmit={handleSubmit} className="rounded-[2rem] border border-ruah-100 bg-white p-8 shadow-sm">
            <div className="flex items-center gap-3">
              <MessageSquarePlus size={18} className="text-accent-gold" />
              <h2 className="text-lg font-bold text-ruah-950">Abrir chamado</h2>
            </div>

            <div className="mt-6 space-y-4">
              <label className="block">
                <span className="mb-2 block text-[10px] font-bold uppercase tracking-[0.12em] text-ruah-400">Pedido</span>
                <select
                  value={orderId}
                  onChange={(event) => setOrderId(event.target.value)}
                  disabled={Boolean(submissionReconciliation) || Boolean(ordersError) || orders.length === 0}
                  className="w-full rounded-2xl border border-ruah-200 px-4 py-3 text-sm text-ruah-950"
                >
                  {orders.length === 0 ? <option value="">Nenhum pedido disponivel</option> : null}
                  {orders.map((order) => (
                    <option key={order.orderId} value={order.orderId}>
                      {order.orderId} • {new Date(order.createdAt).toLocaleDateString('pt-BR')}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-2 block text-[10px] font-bold uppercase tracking-[0.12em] text-ruah-400">Assunto</span>
                <input
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  required
                  disabled={Boolean(submissionReconciliation)}
                  className="w-full rounded-2xl border border-ruah-200 px-4 py-3 text-sm text-ruah-950"
                  placeholder="Ex.: duvida sobre envio"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-[10px] font-bold uppercase tracking-[0.12em] text-ruah-400">Mensagem</span>
                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  required
                  disabled={Boolean(submissionReconciliation)}
                  className="min-h-32 w-full rounded-2xl border border-ruah-200 px-4 py-3 text-sm text-ruah-950"
                  placeholder="Descreva o que aconteceu com o seu pedido."
                />
              </label>

              <button
                type="submit"
                disabled={submitting || Boolean(submissionReconciliation) || Boolean(ordersError) || orders.length === 0}
                className="rounded-2xl bg-ruah-950 px-5 py-4 text-[10px] font-bold uppercase tracking-[0.12em] text-white disabled:opacity-50"
              >
                {submitting ? 'Abrindo chamado...' : 'Abrir chamado'}
              </button>
              {submissionReconciliation?.refreshSucceeded ? (
                <div role="status" className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                  <p>
                    {submissionReconciliation.candidateTicketId
                      ? `O chamado ${submissionReconciliation.candidateTicketId} corresponde aos dados enviados e apareceu na lista.`
                      : submissionReconciliation.baselineTicketIds === null
                        ? 'Nao foi possivel comparar com uma lista anterior. O chamado pode ter sido criado mesmo sem aparecer nesta atualizacao.'
                        : 'Nenhum chamado correspondente apareceu nesta atualizacao, mas a resposta anterior continua incerta.'}
                    {' '}Um novo envio ainda pode criar um chamado duplicado.
                  </p>
                  {submissionReconciliation.candidateTicketId ? (
                    <div className="flex flex-wrap gap-3">
                      <a href={`#support-ticket-${encodeURIComponent(submissionReconciliation.candidateTicketId)}`} className="underline underline-offset-2">
                        Ver chamado encontrado
                      </a>
                      <button type="button" onClick={useMatchingCreatedTicket} className="font-semibold underline underline-offset-2">
                        Usar chamado encontrado e descartar este rascunho
                      </button>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-3">
                    <button type="button" onClick={() => void retryLoad()} className="rounded-lg border border-amber-400 px-3 py-2 text-xs font-semibold">
                      Atualizar lista novamente
                    </button>
                    <button type="button" onClick={allowAmbiguousTicketResend} className="rounded-lg border border-amber-400 px-3 py-2 text-xs font-semibold">
                      Liberar reenvio mesmo assim
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </form>

          <div className="rounded-[2rem] border border-ruah-100 bg-white p-8 shadow-sm">
            <h2 className="text-lg font-bold text-ruah-950">Chamados recentes</h2>
            <div className="mt-6 space-y-4">
              {ticketsError ? (
                <p className="text-sm text-ruah-500">A lista de chamados está indisponível. Tente recarregar.</p>
              ) : tickets.length === 0 ? (
                <p className="text-sm text-ruah-500">Nenhum chamado aberto ainda.</p>
              ) : (
                tickets.map((ticket) => (
                  <div id={`support-ticket-${ticket.ticketId}`} key={ticket.ticketId} className="rounded-2xl border border-ruah-100 bg-ruah-50 p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-ruah-950">{ticket.subject}</p>
                        <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.1em] text-ruah-400">
                          {ticket.orderId} • {ticket.status}
                        </p>
                      </div>
                      <p className="text-[10px] text-ruah-400">
                        {new Date(ticket.updatedAt).toLocaleDateString('pt-BR')}
                      </p>
                    </div>
                    <ol aria-label={`Conversa do chamado ${ticket.ticketId}`} className="mt-4 space-y-3">
                      {ticket.messages.map((item) => (
                        <li key={item.id} className="rounded-xl bg-white p-3">
                          <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-ruah-400">
                            {item.actorRole === 'customer' ? 'Voce' : 'Equipe de suporte'}
                            {' - '}{new Date(item.createdAt).toLocaleString('pt-BR')}
                          </p>
                          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ruah-700">{item.message}</p>
                        </li>
                      ))}
                    </ol>
                    {ticket.status === 'resolved' ? (
                      <p className="mt-4 text-xs text-ruah-500">Se ainda estiver resolvido, sua resposta reabre o chamado automaticamente.</p>
                    ) : null}
                    <form onSubmit={(event) => void handleReply(event, ticket)} className="mt-4 space-y-3">
                      <label htmlFor={`ticket-reply-${ticket.ticketId}`} className="block text-xs font-semibold text-ruah-700">
                        Responder ao suporte
                      </label>
                      <textarea
                        id={`ticket-reply-${ticket.ticketId}`}
                        value={replyDrafts[ticket.ticketId] ?? ''}
                        onChange={(event) => setReplyDrafts((current) => ({ ...current, [ticket.ticketId]: event.target.value }))}
                        required
                        disabled={replyingTicketId !== null || Boolean(replyReconciliations[ticket.ticketId])}
                        className="min-h-24 w-full rounded-xl border border-ruah-200 bg-white px-3 py-2 text-sm text-ruah-950 disabled:opacity-60"
                        placeholder="Escreva uma resposta para o suporte."
                      />
                      <button
                        type="submit"
                        disabled={replyingTicketId !== null || Boolean(replyReconciliations[ticket.ticketId]) || !(replyDrafts[ticket.ticketId] ?? '').trim()}
                        aria-busy={replyingTicketId === ticket.ticketId}
                        className="rounded-xl bg-ruah-950 px-4 py-3 text-xs font-bold uppercase tracking-[0.1em] text-white disabled:opacity-50"
                      >
                        {replyingTicketId === ticket.ticketId ? 'Enviando resposta...' : 'Enviar resposta'}
                      </button>
                    </form>
                    {replyReconciliations[ticket.ticketId]?.refreshSucceeded ? (
                      <div role="status" className="mt-4 space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                        <p>A mensagem nao apareceu nesta atualizacao. Ela ainda pode ter sido gravada; reenviar pode duplicar a resposta.</p>
                        <button type="button" onClick={() => void retryLoad()} className="rounded-lg border border-amber-400 px-3 py-2 text-xs font-semibold">
                          Atualizar conversa novamente
                        </button>
                        <button type="button" onClick={() => allowAmbiguousReplyResend(ticket.ticketId)} className="ml-3 rounded-lg border border-amber-400 px-3 py-2 text-xs font-semibold">
                          Liberar reenvio mesmo assim
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
