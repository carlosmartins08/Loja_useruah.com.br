'use client';

import React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, CheckCircle2, LifeBuoy, Send } from 'lucide-react';
import { getJson, HttpRequestError, postJson } from '@/lib/http-client';

interface SupportContextTicketMessage {
  at: string;
  actorRole: string;
  message: string;
}

interface SupportContextTicket {
  ticketId: string;
  subject: string;
  status: string;
  messages: SupportContextTicketMessage[];
}

interface SupportContextResponse {
  ok: boolean;
  order: {
    id: string;
    status: string;
  };
  production: { status: string } | null;
  shipment: { status: string; trackingCode: string; carrier: string } | null;
  tickets: SupportContextTicket[];
}

export default function SupportOrderContextPage() {
  const supportHomeHref = '/support';
  const params = useParams<{ orderId: string }>();
  const orderId = String(params?.orderId ?? '');
  const currentOrderId = React.useRef(orderId);
  const contextRequestGeneration = React.useRef(0);
  const [loading, setLoading] = React.useState(true);
  const [contextError, setContextError] = React.useState<{ orderId: string; message: string } | null>(null);
  const [contextState, setContextState] = React.useState<{ orderId: string; data: SupportContextResponse } | null>(null);
  const [replyError, setReplyError] = React.useState<{ orderId: string; ticketId: string; message: string } | null>(null);
  const [replyNotice, setReplyNotice] = React.useState<{ orderId: string; message: string } | null>(null);
  const [replyByTicket, setReplyByTicket] = React.useState<Record<string, string>>({});
  const [replyingTicketId, setReplyingTicketId] = React.useState<string | null>(null);
  const [replyNeedsReconciliation, setReplyNeedsReconciliation] = React.useState<Record<string, boolean>>({});
  const [replyNotFoundAfterRefresh, setReplyNotFoundAfterRefresh] = React.useState<Record<string, boolean>>({});
  const [ambiguousReply, setAmbiguousReply] = React.useState<Record<string, { message: string; baselineMessageCount: number }>>({});
  const context = contextState?.orderId === orderId ? contextState.data : null;
  const error = contextError?.orderId === orderId ? contextError.message : null;
  const statusMessage = replyNotice?.orderId === orderId ? replyNotice.message : null;
  const isLoading = loading || (!context && !error);

  React.useEffect(() => {
    currentOrderId.current = orderId;
  }, [orderId]);

  const loadContext = React.useCallback(async (): Promise<SupportContextResponse | null> => {
    if (!orderId) return null;
    const requestedOrderId = orderId;
    const generation = ++contextRequestGeneration.current;
    setLoading(true);
    setContextError(null);
    try {
      const data = await getJson<SupportContextResponse>(`/api/support/orders/${encodeURIComponent(requestedOrderId)}/context`);
      if (generation !== contextRequestGeneration.current || currentOrderId.current !== requestedOrderId) return null;
      setContextState({ orderId: requestedOrderId, data });
      return data;
    } catch (err) {
      if (generation !== contextRequestGeneration.current || currentOrderId.current !== requestedOrderId) return null;
      if (err instanceof HttpRequestError && err.status === 401) {
        setContextError({ orderId: requestedOrderId, message: 'Sua sessão expirou. Entre novamente para consultar o pedido.' });
      } else if (err instanceof HttpRequestError && err.status === 403) {
        setContextError({ orderId: requestedOrderId, message: 'Seu papel atual não tem permissão para consultar este pedido.' });
      } else if (err instanceof HttpRequestError && err.status === 404) {
        setContextError({ orderId: requestedOrderId, message: 'Pedido não encontrado para contexto operacional.' });
      } else {
        setContextError({ orderId: requestedOrderId, message: 'Falha ao carregar contexto operacional.' });
      }
      setContextState(null);
      return null;
    } finally {
      if (generation === contextRequestGeneration.current && currentOrderId.current === requestedOrderId) {
        setLoading(false);
      }
    }
  }, [orderId]);

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadContext();
    return () => {
      contextRequestGeneration.current += 1;
    };
  }, [loadContext]);

  const handleReply = async (ticketId: string) => {
    const submittedMessage = (replyByTicket[ticketId] ?? '').trim();
    if (!submittedMessage) return;
    const payloadBytes = new TextEncoder().encode(JSON.stringify({ message: submittedMessage })).byteLength;
    if (payloadBytes > 16 * 1024) {
      setReplyError({ orderId, ticketId, message: 'A resposta excede o limite de 16 KiB. Reduza o texto antes de enviar.' });
      return;
    }
    const submittedOrderId = orderId;
    const baselineMessageCount = context?.tickets.find((ticket) => ticket.ticketId === ticketId)?.messages.length ?? 0;
    setReplyingTicketId(ticketId);
    setReplyError(null);
    setReplyNotice(null);
    try {
      await postJson(`/api/tickets/${encodeURIComponent(ticketId)}/reply`, { message: submittedMessage });
      if (currentOrderId.current !== submittedOrderId) return;
      setReplyByTicket((prev) => ({ ...prev, [ticketId]: '' }));
      const refreshed = await loadContext();
      if (currentOrderId.current === submittedOrderId) {
        setReplyNotice({
          orderId: submittedOrderId,
          message: refreshed
            ? 'Resposta registrada e contexto atualizado.'
            : 'Resposta enviada. Não foi possível atualizar o contexto; tente carregar novamente para conferir.',
        });
      }
    } catch (err) {
      if (currentOrderId.current !== submittedOrderId) return;
      let message = 'Não foi possível registrar a resposta do ticket.';
      if (err instanceof HttpRequestError && err.status === 401) {
        message = 'Sua sessão expirou. Entre novamente para responder ao ticket.';
      } else if (err instanceof HttpRequestError && err.status === 403) {
        message = 'Seu papel atual não tem permissão para responder a este ticket.';
      } else if (err instanceof HttpRequestError && err.status === 413) {
        message = 'A resposta excede o limite de 16 KiB. Reduza o texto antes de enviar.';
      } else if (err instanceof HttpRequestError && err.status === 422) {
        message = 'A resposta não foi aceita. Confira o texto e tente novamente.';
      } else if (!(err instanceof HttpRequestError) || err.status >= 500) {
        setReplyNeedsReconciliation((prev) => ({ ...prev, [ticketId]: true }));
        setReplyNotFoundAfterRefresh((prev) => ({ ...prev, [ticketId]: false }));
        setAmbiguousReply((prev) => ({ ...prev, [ticketId]: { message: submittedMessage, baselineMessageCount } }));
        message = 'O envio pode ter sido registrado. Atualize a conversa e confira antes de tentar novamente.';
      }
      setReplyError({ orderId: submittedOrderId, ticketId, message });
    } finally {
      setReplyingTicketId(null);
    }
  };

  const reconcileReply = async (ticketId: string) => {
    const refreshed = await loadContext();
    if (!refreshed || currentOrderId.current !== orderId) return;
    setReplyError(null);
    const uncertain = ambiguousReply[ticketId];
    const refreshedMessages = refreshed.tickets.find((ticket) => ticket.ticketId === ticketId)?.messages ?? [];
    const matchingMessage = refreshedMessages
      .slice(uncertain?.baselineMessageCount ?? refreshedMessages.length)
      .some((message) => message.message === uncertain?.message);
    if (matchingMessage) {
      setReplyNeedsReconciliation((prev) => ({ ...prev, [ticketId]: false }));
      setReplyNotFoundAfterRefresh((prev) => ({ ...prev, [ticketId]: false }));
      setReplyByTicket((prev) => ({ ...prev, [ticketId]: '' }));
      setReplyNotice({ orderId, message: 'Uma resposta igual apareceu na conversa após a tentativa; o rascunho duplicado foi removido.' });
      return;
    }
    setReplyNotFoundAfterRefresh((prev) => ({ ...prev, [ticketId]: true }));
    setReplyNotice({ orderId, message: 'A mensagem não apareceu nesta atualização. Ela ainda pode ter sido gravada; atualize novamente ou confirme conscientemente o reenvio.' });
  };

  const allowAmbiguousResend = (ticketId: string) => {
    setReplyNeedsReconciliation((prev) => ({ ...prev, [ticketId]: false }));
    setReplyNotFoundAfterRefresh((prev) => ({ ...prev, [ticketId]: false }));
    setReplyNotice({ orderId, message: 'Reenvio liberado por decisão do operador; uma mensagem duplicada ainda é possível.' });
  };

  return (
    <main className='min-h-screen bg-ruah-25 p-6 md:p-10'>
      <div className='max-w-6xl mx-auto flex flex-col gap-6'>
        <header className='bg-white border border-ruah-100 rounded-3xl p-8'>
          <div className='flex items-center justify-between gap-4'>
            <div className='flex items-center gap-3'>
              <LifeBuoy size={20} className='text-accent-gold' />
              <div>
                <p className='text-xs font-semibold uppercase tracking-[0.1em] text-ruah-400'>Atendimento operacional</p>
                <h1 className='text-2xl font-serif italic uppercase text-ruah-950'>Pedido {orderId}</h1>
              </div>
            </div>
            <Link
              href={supportHomeHref}
              className='inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-ruah-500 hover:text-ruah-950 transition-colors'
            >
              <ArrowLeft size={14} />
              Voltar para busca
            </Link>
          </div>
        </header>

        {isLoading && <p role='status' aria-live='polite' className='text-xs text-ruah-400 uppercase tracking-widest'>Carregando contexto...</p>}

        {error && (
          <div role='alert' className='bg-white border border-red-200 rounded-2xl p-4 flex flex-col items-start gap-3 text-red-700 text-xs font-semibold uppercase tracking-[0.1em]'>
            <AlertCircle size={14} />
            {error}
            <button type='button' onClick={loadContext} className='rounded-xl border border-red-200 px-4 py-3 text-[10px] font-bold tracking-[0.1em] text-red-800'>
              Tentar carregar novamente
            </button>
          </div>
        )}

        {statusMessage ? <p role='status' aria-live='polite' className='text-xs font-semibold text-green-700'>{statusMessage}</p> : null}

        {!isLoading && !error && context && (
          <>
            <section className='bg-white border border-ruah-100 rounded-3xl p-6 grid grid-cols-1 md:grid-cols-3 gap-4'>
              <StatusCard label='Pedido' value={context.order.status} />
              <StatusCard label='Producao' value={context.production?.status ?? 'n/a'} />
              <StatusCard
                label='Envio'
                value={context.shipment ? `${context.shipment.status} · ${context.shipment.carrier} · ${context.shipment.trackingCode}` : 'n/a'}
              />
            </section>

            <section className='bg-white border border-ruah-100 rounded-3xl p-6 flex flex-col gap-4'>
              <h2 className='text-sm font-bold uppercase tracking-widest text-ruah-500'>Tickets do pedido</h2>
              {context.tickets.length === 0 ? (
                <p className='text-xs text-ruah-400 uppercase tracking-widest'>
                  Sem ticket para este pedido. Oriente o cliente a abrir chamado via conta.
                </p>
              ) : (
                context.tickets.map((ticket) => (
                  <article key={ticket.ticketId} className='border border-ruah-100 rounded-2xl p-4 flex flex-col gap-3'>
                    <div className='flex items-center justify-between gap-3'>
                      <div>
                        <p className='text-xs font-semibold uppercase tracking-[0.1em] text-accent-gold'>{ticket.ticketId}</p>
                        <p className='text-sm font-semibold text-ruah-950'>{ticket.subject}</p>
                      </div>
                      <p className='text-xs font-semibold uppercase tracking-[0.1em] text-ruah-500'>{ticket.status}</p>
                    </div>

                    <div className='flex flex-col gap-2'>
                      {ticket.messages.map((message, index) => (
                        <div key={`${ticket.ticketId}-${index}`} className='text-xs text-ruah-700 bg-ruah-25 rounded-xl p-3'>
                          <p className='font-semibold uppercase tracking-wide text-xs text-ruah-500'>
                            {message.actorRole} · {new Date(message.at).toLocaleString('pt-BR')}
                          </p>
                          <p className='mt-1'>{message.message}</p>
                        </div>
                      ))}
                    </div>

                    {replyError?.orderId === orderId && replyError.ticketId === ticket.ticketId ? (
                      <p role='alert' className='text-xs font-semibold text-red-700'>{replyError.message}</p>
                    ) : null}
                    {replyNeedsReconciliation[ticket.ticketId] ? (
                      <div className='flex flex-col items-start gap-2'>
                        <button
                          type='button'
                          onClick={() => reconcileReply(ticket.ticketId)}
                          disabled={isLoading}
                          className='rounded-xl border border-amber-300 px-4 py-3 text-[10px] font-bold tracking-[0.1em] text-amber-900 disabled:opacity-50'
                        >
                          Atualizar conversa e verificar resposta
                        </button>
                        {replyNotFoundAfterRefresh[ticket.ticketId] ? (
                          <button
                            type='button'
                            onClick={() => allowAmbiguousResend(ticket.ticketId)}
                            className='rounded-xl border border-red-300 px-4 py-3 text-[10px] font-bold tracking-[0.1em] text-red-800'
                          >
                            Não aparece; liberar reenvio mesmo com risco de duplicar
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                    <div className='flex flex-col md:flex-row gap-3'>
                      <input
                        value={replyByTicket[ticket.ticketId] ?? ''}
                        onChange={(event) => setReplyByTicket((prev) => ({ ...prev, [ticket.ticketId]: event.target.value }))}
                        aria-label={`Resposta para o ticket ${ticket.ticketId}`}
                        placeholder='Resposta operacional para o cliente'
                        className='flex-1 px-4 py-3 border border-ruah-100 rounded-xl text-sm outline-none focus:border-accent-gold'
                      />
                      <button
                        type='button'
                        onClick={() => handleReply(ticket.ticketId)}
                        disabled={replyingTicketId === ticket.ticketId || Boolean(replyNeedsReconciliation[ticket.ticketId])}
                        aria-busy={replyingTicketId === ticket.ticketId}
                        className='px-5 py-3 rounded-xl bg-ruah-950 text-white text-xs font-semibold uppercase tracking-[0.1em] hover:bg-accent-gold transition-all disabled:opacity-50'
                      >
                        <span className='inline-flex items-center gap-2'>
                          <Send size={14} />
                          {replyingTicketId === ticket.ticketId ? 'Enviando...' : 'Responder'}
                        </span>
                      </button>
                    </div>
                  </article>
                ))
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}

function StatusCard({ label, value }: { label: string; value: string }) {
  return (
    <div className='border border-ruah-100 rounded-2xl p-4 flex items-center gap-3'>
      <CheckCircle2 size={16} className='text-accent-gold' />
      <div>
        <p className='text-xs font-semibold uppercase tracking-[0.1em] text-ruah-400'>{label}</p>
        <p className='break-all text-sm font-semibold text-ruah-950 uppercase'>{value}</p>
      </div>
    </div>
  );
}


