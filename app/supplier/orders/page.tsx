'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Boxes, Factory, ShieldAlert } from 'lucide-react';
import { getJson, HttpRequestError, postJson } from '@/lib/http-client';

interface SupplierOrderItem {
  orderId: string;
  createdAt: string;
  status: string | null;
  hasSingleSupplierOwnership: boolean;
  productionStatus: string | null;
  shipmentStatus: string | null;
  items: Array<{
    orderItemId: string;
    productName: string;
    variantLabel: string;
    quantity: number;
    supplierId: string;
  }>;
}

export default function SupplierOrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = React.useState<SupplierOrderItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [creatingOrderId, setCreatingOrderId] = React.useState<string | null>(null);
  const [confirmedOrderIds, setConfirmedOrderIds] = React.useState<Set<string>>(() => new Set());
  const [unconfirmedOrderIds, setUnconfirmedOrderIds] = React.useState<Set<string>>(() => new Set());
  const [actionMessage, setActionMessage] = React.useState<{ text: string; kind: 'success' | 'error' } | null>(null);
  const actionButtonsRef = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const actionMessageRef = React.useRef<HTMLParagraphElement>(null);
  const focusAfterActionRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (creatingOrderId !== null || !focusAfterActionRef.current) return;
    const orderId = focusAfterActionRef.current;
    const button = actionButtonsRef.current[orderId];
    (button && !button.disabled ? button : actionMessageRef.current)?.focus();
    focusAfterActionRef.current = null;
  }, [creatingOrderId, confirmedOrderIds, orders, actionMessage]);

  React.useEffect(() => {
    let active = true;
    getJson<{ ok: true; orders: SupplierOrderItem[] }>('/api/orders')
      .then((data) => {
        if (active) setOrders(data.orders);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof HttpRequestError && err.status === 403) {
          setError('Este ambiente depende do papel supplier para listar a carteira operacional.');
          return;
        }
        setError('Nao foi possivel carregar os pedidos da carteira agora.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function createProduction(orderId: string) {
    if (creatingOrderId) return;
    focusAfterActionRef.current = orderId;
    setCreatingOrderId(orderId);
    setActionMessage(null);
    try {
      const result = await postJson<{ ok: true; created: boolean }>('/api/production-jobs', { orderId });
      setConfirmedOrderIds((current) => new Set(current).add(orderId));
      try {
        const data = await getJson<{ ok: true; orders: SupplierOrderItem[] }>('/api/orders');
        setOrders(data.orders);
        setActionMessage({
          kind: 'success',
          text: result.created ? `Fila de producao criada para o pedido ${orderId}.` : `Fila de producao ja existente para o pedido ${orderId}.`,
        });
      } catch {
        setActionMessage({ kind: 'error', text: `A fila do pedido ${orderId} foi confirmada, mas a carteira nao atualizou. Confira a fila de producao.` });
      }
    } catch (err) {
      if (err instanceof HttpRequestError && err.status === 409) {
        setActionMessage({ kind: 'error', text: `O pedido ${orderId} nao esta mais elegivel para criar a fila. Atualize a carteira.` });
      } else if (err instanceof HttpRequestError && err.body?.error === 'csrf_rejected') {
        setActionMessage({ kind: 'error', text: `A criacao da fila do pedido ${orderId} foi recusada pela verificacao de origem. Recarregue a pagina.` });
      } else if (err instanceof HttpRequestError && (err.status === 401 || err.status === 403)) {
        setActionMessage({ kind: 'error', text: `Sua sessao ou permissao nao permite criar a fila do pedido ${orderId}.` });
      } else {
        try {
          const data = await getJson<{ ok: true; orders: SupplierOrderItem[] }>('/api/orders');
          setOrders(data.orders);
          const refreshed = data.orders.find((order) => order.orderId === orderId);
          if (refreshed?.hasSingleSupplierOwnership && refreshed.productionStatus) {
            setConfirmedOrderIds((current) => new Set(current).add(orderId));
            setActionMessage({ kind: 'success', text: `Fila do pedido ${orderId} confirmada apos atualizar a carteira.` });
          } else {
            setActionMessage({ kind: 'error', text: `A carteira atualizada nao confirmou a fila do pedido ${orderId}. Confira o estado antes de tentar novamente.` });
          }
        } catch {
          setUnconfirmedOrderIds((current) => new Set(current).add(orderId));
          setActionMessage({ kind: 'error', text: `Nao foi possivel confirmar a fila do pedido ${orderId}. Recarregue a pagina antes de tentar novamente.` });
        }
      }
    } finally {
      setCreatingOrderId(null);
    }
  }

  return (
    <main className="min-h-screen bg-ruah-25 p-6 md:p-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <header className="rounded-[2rem] border border-ruah-100 bg-white p-8">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-accent-gold">Ambiente fornecedor</p>
          <h1 className="mt-3 text-3xl font-serif italic text-ruah-950">Pedidos em carteira</h1>
          <p className="mt-3 max-w-3xl text-sm text-ruah-500">
            Esta lista agora e propria do namespace supplier. Ela mostra a carteira operacional sem reaproveitar a jornada do
            cliente e evidencia quando o pedido ainda nao pode entrar na sua esteira exclusiva de producao.
          </p>
        </header>

        {loading ? <p className="text-sm text-ruah-500">Carregando carteira do fornecedor...</p> : null}
        {error ? <p className="text-sm text-ruah-500">{error}</p> : null}
        {actionMessage ? (
          <p ref={actionMessageRef} tabIndex={-1} role={actionMessage.kind === 'error' ? 'alert' : 'status'} className={actionMessage.kind === 'error' ? 'text-sm text-red-700' : 'text-sm text-ruah-700'}>
            {actionMessage.text}
          </p>
        ) : null}

        {!loading && !error ? (
          orders.length === 0 ? (
            <section className="rounded-[2rem] border border-ruah-100 bg-white p-8 shadow-sm">
              <p className="text-sm text-ruah-500">Nenhum pedido foi associado a este fornecedor no momento.</p>
            </section>
          ) : (
            <section className="grid grid-cols-1 gap-4">
              {orders.map((order) => {
                return (
                  <article key={order.orderId} className="rounded-[2rem] border border-ruah-100 bg-white p-6 shadow-sm">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent-gold">{order.orderId}</p>
                        <h2 className="mt-2 text-xl font-serif italic text-ruah-950">Carteira operacional do fornecedor</h2>
                        <p className="mt-2 text-sm text-ruah-500">
                          Criado em {new Date(order.createdAt).toLocaleString('pt-BR')}.
                        </p>
                      </div>
                      <div className="rounded-2xl border border-ruah-100 bg-ruah-50 px-4 py-3 text-right">
                        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ruah-400">Status atual</p>
                        <p className="mt-2 text-sm font-semibold uppercase text-ruah-950">
                          {order.hasSingleSupplierOwnership
                            ? order.shipmentStatus ?? order.productionStatus ?? order.status
                            : 'Status geral oculto para pedido compartilhado'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-3 lg:grid-cols-[1fr_auto]">
                      <div className="rounded-2xl border border-ruah-100 bg-ruah-50 p-4">
                        <div className="flex items-center gap-2 text-ruah-500">
                          <Boxes size={16} />
                          <span className="text-[11px] font-bold uppercase tracking-[0.12em]">Itens do pedido</span>
                        </div>
                        <div className="mt-3 space-y-2 text-sm text-ruah-700">
                          {order.items.map((item) => (
                            <p key={item.orderItemId}>
                              <span className="font-semibold text-ruah-950">{item.productName}</span> | {item.variantLabel} | Qtd {item.quantity}
                            </p>
                          ))}
                        </div>
                      </div>

                      <aside className="flex w-full max-w-sm flex-col gap-3">
                        <div className="rounded-2xl border border-ruah-100 bg-ruah-50 p-4">
                          <div className="flex items-center gap-2 text-ruah-500">
                            <Factory size={16} />
                            <span className="text-[11px] font-bold uppercase tracking-[0.12em]">Escopo de producao</span>
                          </div>
                          <p className="mt-2 text-sm text-ruah-700">
                            {order.hasSingleSupplierOwnership
                              ? 'Pedido elegivel para operacao supplier quando o ownership for univoco.'
                              : 'Pedido multi-supplier. A mutacao de producao fica restrita ao operador global.'}
                          </p>
                        </div>
                        {!order.hasSingleSupplierOwnership ? (
                          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                            <div className="flex items-center gap-2 font-semibold">
                              <ShieldAlert size={16} />
                              Escopo estrito aplicado
                            </div>
                            <p className="mt-2">Enquanto nao existir job parcial por fornecedor, este pedido nao entra na sua mutacao direta.</p>
                          </div>
                        ) : null}
                        {order.hasSingleSupplierOwnership && (confirmedOrderIds.has(order.orderId) || (order.status === 'paid' && !order.productionStatus)) ? (
                          <button
                            type="button"
                            ref={(node) => { actionButtonsRef.current[order.orderId] = node; }}
                            onClick={() => confirmedOrderIds.has(order.orderId)
                              ? router.push('/supplier/production')
                              : void createProduction(order.orderId)}
                            disabled={(creatingOrderId !== null && !confirmedOrderIds.has(order.orderId)) || unconfirmedOrderIds.has(order.orderId)}
                            aria-busy={creatingOrderId === order.orderId && !confirmedOrderIds.has(order.orderId)}
                            aria-label={`${confirmedOrderIds.has(order.orderId) ? 'Abrir fila de producao do' : 'Criar fila de producao para o'} pedido ${order.orderId}`}
                            className="rounded-2xl bg-ruah-950 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
                          >
                            {confirmedOrderIds.has(order.orderId)
                              ? 'Abrir fila de producao'
                              : creatingOrderId === order.orderId ? 'Criando fila...' : 'Criar fila de producao'}
                          </button>
                        ) : null}
                        {!confirmedOrderIds.has(order.orderId) ? (
                          <Link href="/supplier/production" className="rounded-2xl border border-ruah-100 px-4 py-3 text-sm font-semibold text-ruah-700 hover:bg-ruah-50">
                            Abrir fila de producao
                          </Link>
                        ) : null}
                      </aside>
                    </div>
                  </article>
                );
              })}
            </section>
          )
        ) : null}
      </div>
    </main>
  );
}
