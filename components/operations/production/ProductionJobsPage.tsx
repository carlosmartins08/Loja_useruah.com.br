'use client';

import React from 'react';
import { Factory, Search, CheckCircle2, AlertCircle } from 'lucide-react';
import { getJson, HttpRequestError, postJson } from '@/lib/http-client';

interface ProductionJob {
  productionJobId: string;
  orderId: string;
  status: 'queued' | 'in_progress' | 'ready_to_ship' | 'shipped' | 'issue_reported' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}

interface EligibleOrder {
  orderId: string;
  createdAt: string;
  itemCount: number;
}

const STATUS_LABEL: Record<ProductionJob['status'], string> = {
  queued: 'Na fila',
  in_progress: 'Em producao',
  ready_to_ship: 'Pronto para envio',
  shipped: 'Enviado',
  issue_reported: 'Com problema',
  cancelled: 'Cancelado',
};

function getProductionLoadErrorMessage(err: unknown) {
  if (err instanceof HttpRequestError && err.status === 401) {
    return 'Sua sessao expirou. Entre novamente para consultar a fila de producao.';
  }
  if (err instanceof HttpRequestError && err.status === 403) {
    return 'Seu papel atual nao tem acesso a fila de producao.';
  }
  return 'Nao foi possivel carregar a fila de producao.';
}

export default function ProductionJobsPage() {
  const successRef = React.useRef<HTMLParagraphElement>(null);
  const [jobs, setJobs] = React.useState<ProductionJob[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [searchTerm, setSearchTerm] = React.useState('');
  const [actionLoading, setActionLoading] = React.useState<Record<string, boolean>>({});
  const [shippingDrafts, setShippingDrafts] = React.useState<Record<string, { trackingCode: string; carrier: string }>>({});
  const [eligibleOrders, setEligibleOrders] = React.useState<EligibleOrder[]>([]);
  const [eligibleLoading, setEligibleLoading] = React.useState(true);
  const [eligibleError, setEligibleError] = React.useState<string | null>(null);
  const [creatingOrderId, setCreatingOrderId] = React.useState<string | null>(null);
  const [createError, setCreateError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setError(null);
    const data = await getJson<{ ok: true; jobs: ProductionJob[] }>('/api/production-jobs');
    setJobs(data.jobs);
  }, []);

  const loadEligible = React.useCallback(async () => {
    const data = await getJson<{ ok: true; orders: EligibleOrder[] }>('/api/production-jobs/eligible-orders');
    setEligibleOrders(data.orders);
    setEligibleError(null);
  }, []);

  const retryEligibleLoad = React.useCallback(async () => {
    setEligibleLoading(true);
    try {
      await loadEligible();
      setCreateError(null);
    } catch {
      setEligibleError('Nao foi possivel carregar os pedidos prontos para producao.');
    } finally {
      setEligibleLoading(false);
    }
  }, [loadEligible]);

  const retryLoad = async () => {
    setLoading(true);
    setError(null);
    try {
      await load();
    } catch (err) {
      setError(getProductionLoadErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    let active = true;
    const timeoutId = window.setTimeout(() => {
      if (!active) return;
      load()
        .catch((err) => {
          if (!active) return;
          setError(getProductionLoadErrorMessage(err));
        })
        .finally(() => {
          if (!active) return;
          setLoading(false);
        });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [load]);

  React.useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void retryEligibleLoad();
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [retryEligibleLoad]);

  React.useEffect(() => {
    if (success) successRef.current?.focus();
  }, [success]);

  async function createProduction(orderId: string) {
    if (creatingOrderId) return;
    setCreatingOrderId(orderId);
    setCreateError(null);
    setSuccess(null);
    try {
      const result = await postJson<{ ok: true; created: boolean }>('/api/production-jobs', { orderId });
      setEligibleOrders((current) => current.filter((order) => order.orderId !== orderId));
      setSuccess(result.created ? `Fila criada para o pedido ${orderId}.` : `Fila do pedido ${orderId} ja existia.`);
      try {
        await load();
      } catch {
        setCreateError('A fila foi confirmada, mas nao pode ser atualizada agora. Recarregue a pagina para conferir o job.');
      }
    } catch (err) {
      if (err instanceof HttpRequestError && err.status === 409) {
        setCreateError(`O pedido ${orderId} nao esta mais elegivel. Atualize a lista de pedidos.`);
      } else if (err instanceof HttpRequestError && (err.status === 401 || err.status === 403)) {
        setCreateError('Sua sessao ou permissao nao permite criar esta fila.');
      } else {
        try {
          const data = await getJson<{ ok: true; jobs: ProductionJob[] }>('/api/production-jobs');
          setJobs(data.jobs);
          if (data.jobs.some((job) => job.orderId === orderId)) {
            setEligibleOrders((current) => current.filter((order) => order.orderId !== orderId));
            setSuccess(`Fila do pedido ${orderId} confirmada apos atualizar a fila.`);
          } else {
            setCreateError(`Nao foi possivel confirmar a fila do pedido ${orderId}. Confira a lista antes de tentar novamente.`);
          }
        } catch {
          setCreateError(`Nao foi possivel confirmar a fila do pedido ${orderId}. Recarregue a pagina antes de tentar novamente.`);
        }
      }
      try {
        await loadEligible();
      } catch {
        setEligibleError('Nao foi possivel atualizar os pedidos prontos para producao.');
      }
    } finally {
      setCreatingOrderId(null);
    }
  }

  async function startProduction(jobId: string) {
    setActionLoading((prev) => ({ ...prev, [jobId]: true }));
    setError(null);
    setSuccess(null);
    try {
      try {
        await postJson(`/api/production-jobs/${jobId}/start`);
      } catch (err) {
        if (err instanceof HttpRequestError && err.status === 401) {
          setError('Sua sessao expirou. Entre novamente antes de iniciar a producao.');
        } else if (err instanceof HttpRequestError && err.status === 403 && err.body?.error === 'csrf_rejected') {
          setError('Nao foi possivel validar a solicitacao. Atualize a pagina antes de tentar novamente.');
        } else if (err instanceof HttpRequestError && err.status === 403) {
          setError('Seu papel atual nao pode iniciar este job.');
        } else if (err instanceof HttpRequestError && err.status === 409) {
          setError('Este job nao pode ser iniciado no estado atual.');
        } else if (err instanceof HttpRequestError && err.status === 502 && err.body?.error === 'supplier_dispatch_failed') {
          setError('O despacho ao fornecedor falhou. O job nao avancou para producao; confira o estado do envio antes de tentar novamente.');
        } else {
          setError('Nao foi possivel confirmar se a producao foi iniciada. Atualize a fila antes de tentar novamente.');
        }
        return;
      }

      setSuccess('Producao iniciada.');
      try {
        await load();
      } catch {
        setError('A producao foi iniciada, mas a fila nao pode ser atualizada agora. Recarregue para conferir o estado atual.');
      }
    } finally {
      setActionLoading((prev) => ({ ...prev, [jobId]: false }));
    }
  }

  async function shipProduction(jobId: string) {
    const draft = shippingDrafts[jobId];
    if (!draft?.trackingCode?.trim() || !draft?.carrier?.trim()) {
      setError('Informe transportadora e codigo de rastreio para registrar o envio.');
      return;
    }

    setActionLoading((prev) => ({ ...prev, [jobId]: true }));
    setError(null);
    setSuccess(null);
    try {
      try {
        await postJson(`/api/production-jobs/${jobId}/ship`, {
          trackingCode: draft.trackingCode.trim(),
          carrier: draft.carrier.trim(),
        });
      } catch (err) {
        if (err instanceof HttpRequestError && err.status === 401) {
          setError('Sua sessao expirou. Entre novamente antes de registrar o envio.');
        } else if (err instanceof HttpRequestError && err.status === 403 && err.body?.error === 'csrf_rejected') {
          setError('Nao foi possivel validar a solicitacao. Atualize a pagina antes de tentar novamente.');
        } else if (err instanceof HttpRequestError && err.status === 403) {
          setError('Seu papel atual nao pode registrar o envio deste job.');
        } else if (err instanceof HttpRequestError && err.status === 422) {
          setError('Confira a transportadora e o codigo de rastreio.');
        } else if (err instanceof HttpRequestError && err.status === 409) {
          setError('Este job nao pode ser enviado no estado atual.');
        } else {
          setError('Nao foi possivel confirmar se o envio foi registrado. Confira o estado atual antes de tentar novamente.');
        }
        return;
      }

      setSuccess('Envio registrado.');
      try {
        await load();
      } catch {
        setError('O envio foi registrado, mas a fila nao pode ser atualizada agora. Recarregue para conferir o estado atual.');
      }
    } finally {
      setActionLoading((prev) => ({ ...prev, [jobId]: false }));
    }
  }

  const inProgress = jobs.filter((job) => job.status === 'in_progress').length;
  const queued = jobs.filter((job) => job.status === 'queued').length;
  const issues = jobs.filter((job) => job.status === 'issue_reported').length;
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('pt-BR');
  const visibleJobs = normalizedSearch
    ? jobs.filter((job) =>
        `${job.productionJobId} ${job.orderId} ${STATUS_LABEL[job.status]}`
          .toLocaleLowerCase('pt-BR')
          .includes(normalizedSearch),
      )
    : jobs;
  const searchStatus = loading || error
    ? ''
    : normalizedSearch
      ? `${visibleJobs.length} ${visibleJobs.length === 1 ? 'resultado' : 'resultados'} para a busca.`
      : `${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'} na fila.`;

  return (
    <main className='min-h-screen bg-ruah-25 pb-40 font-sans'>
      <div className='max-w-7xl mx-auto px-6 pt-20'>
        <div className='flex flex-col md:flex-row justify-between items-end gap-8 mb-16'>
          <div className='flex flex-col gap-6'>
            <h1 className='text-5xl lg:text-7xl font-serif uppercase italic leading-none font-black text-ruah-950'>
              FILA DE <span className='text-accent-gold'>producao.</span>
            </h1>
            <p className='text-xs font-bold text-ruah-400 uppercase tracking-[0.2em] leading-loose max-w-xl'>
              Visao operacional baseada na fila real de producao.
            </p>
          </div>
          <div className='flex gap-4'>
            <div className='relative'>
              <Search size={18} className='absolute left-4 top-1/2 -translate-y-1/2 text-ruah-300' />
              <input
                type='search'
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder='Buscar pedido, job ou status'
                aria-label='Buscar na fila de produção'
                aria-describedby='production-search-status'
                className='pl-12 pr-6 py-4 bg-white border border-ruah-100 rounded-2xl text-xs font-medium outline-none w-64 shadow-sm'
              />
            </div>
            <p id='production-search-status' role='status' aria-live='polite' aria-atomic='true' className='sr-only'>
              {searchStatus}
            </p>
          </div>
        </div>

        {success ? (
          <p ref={successRef} tabIndex={-1} role='status' aria-live='polite' aria-atomic='true' className='text-sm font-semibold text-emerald-700'>
            {success}
          </p>
        ) : null}

        <section aria-labelledby='eligible-orders-title' className='mb-10 rounded-[2.5rem] border border-ruah-100 bg-white p-6 md:p-8'>
          <div className='flex flex-wrap items-center justify-between gap-4'>
            <div>
              <h2 id='eligible-orders-title' className='text-2xl font-serif italic text-ruah-950'>Pedidos prontos para producao</h2>
              <p className='mt-2 text-sm text-ruah-500'>Crie a fila a partir de pedidos elegiveis. A operacao sera conferida novamente pelo servidor.</p>
            </div>
            <button type='button' onClick={() => void retryEligibleLoad()} disabled={eligibleLoading || Boolean(creatingOrderId)} className='rounded-xl border border-ruah-200 px-4 py-3 text-xs font-bold text-ruah-700 disabled:opacity-50'>Atualizar pedidos</button>
          </div>
          {createError ? <p role='alert' className='mt-4 text-sm font-semibold text-red-700'>{createError}</p> : null}
          {eligibleLoading ? <p className='mt-5 text-sm text-ruah-500'>Carregando pedidos elegiveis...</p> : null}
          {eligibleError ? <p role='alert' className='mt-5 text-sm text-red-700'>{eligibleError}</p> : null}
          {!eligibleLoading && !eligibleError && eligibleOrders.length === 0 ? <p className='mt-5 text-sm text-ruah-500'>Nenhum pedido aguardando criacao de fila.</p> : null}
          {!eligibleLoading && !eligibleError && eligibleOrders.length > 0 ? (
            <ul className='mt-6 grid gap-3'>
              {eligibleOrders.map((order) => (
                <li key={order.orderId} className='flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-ruah-100 p-4'>
                  <div>
                    <p className='text-sm font-bold text-ruah-950'>{order.orderId}</p>
                    <p className='mt-1 text-xs text-ruah-500'>{new Date(order.createdAt).toLocaleString('pt-BR')} · {order.itemCount} {order.itemCount === 1 ? 'item' : 'itens'}</p>
                  </div>
                  <button type='button' disabled={loading || Boolean(error) || Boolean(creatingOrderId)} onClick={() => void createProduction(order.orderId)} className='rounded-xl bg-ruah-950 px-4 py-3 text-xs font-bold text-white disabled:opacity-50'>
                    {creatingOrderId === order.orderId ? 'Criando fila...' : 'Criar fila de producao'}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <div className='grid grid-cols-1 lg:grid-cols-3 gap-10'>
          <div className='lg:col-span-1 flex flex-col gap-6'>
            <div className='bg-ruah-950 text-white p-10 rounded-[3rem] shadow-2xl'>
              <div className='flex flex-col gap-8'>
                <div className='flex flex-col gap-2'>
                  <span className='text-xs font-semibold text-accent-gold uppercase tracking-[0.2em]'>Jobs em produção</span>
                  <h2 className='text-6xl font-serif italic font-black'>{inProgress}</h2>
                </div>
              </div>
            </div>

            <div className='bg-white border border-ruah-50 p-8 rounded-[2.5rem] flex flex-col gap-3 shadow-sm'>
              <h3 className='text-xs font-semibold uppercase tracking-[0.4em] text-ruah-300'>Resumo da fila</h3>
              <div className='flex items-center gap-4 p-5 bg-red-50 rounded-2xl border border-red-100'>
                <AlertCircle size={18} className='text-red-500' />
                <span className='text-xs font-semibold text-red-700 uppercase tracking-widest'>{issues} Jobs com problema</span>
              </div>
              <div className='flex items-center gap-4 p-5 bg-green-50 rounded-2xl border border-green-100'>
                <CheckCircle2 size={18} className='text-green-600' />
                <span className='text-xs font-semibold text-green-700 uppercase tracking-widest'>{queued} Jobs aguardando fila</span>
              </div>
            </div>
          </div>

          <div className='lg:col-span-2 flex flex-col gap-6'>
            <div className='flex justify-between items-center px-4'>
              <h3 className='text-xs font-semibold uppercase tracking-[0.4em] text-ruah-300'>Fila de producao</h3>
              <span className='text-xs font-semibold text-accent-gold uppercase tracking-widest bg-accent-gold/10 px-2 py-1 rounded'>Dados Reais</span>
            </div>

            {loading ? (
              <div className='text-xs text-ruah-400 uppercase tracking-widest px-4'>Carregando fila...</div>
            ) : error ? (
              <div role='alert' className='flex flex-wrap items-center gap-4 px-4 text-xs text-red-600 uppercase tracking-widest'>
                <span>{error}</span>
                <button type='button' onClick={() => void retryLoad()} disabled={loading} className='rounded-xl border border-red-200 px-3 py-2 font-bold disabled:opacity-50'>
                  Tentar novamente
                </button>
              </div>
            ) : jobs.length === 0 ? (
              <div className='text-xs text-ruah-400 uppercase tracking-widest px-4'>Nenhum job na fila.</div>
            ) : visibleJobs.length === 0 ? (
              <div className='text-xs text-ruah-400 uppercase tracking-widest px-4'>Nenhum job corresponde à busca.</div>
            ) : (
              <div className='flex flex-col gap-6'>
                {visibleJobs.map((job) => (
                  <div key={job.productionJobId} className='bg-white border border-ruah-50 p-8 rounded-[2.5rem]'>
                    <div className='flex flex-col md:flex-row justify-between gap-8'>
                      <div className='flex gap-6'>
                        <div className='w-20 h-20 bg-ruah-25 rounded-2xl flex items-center justify-center text-ruah-200'>
                          <Factory size={32} />
                        </div>
                        <div className='flex flex-col justify-center gap-1'>
                          <span className='text-xs font-semibold text-accent-gold uppercase tracking-[0.2em]'>{job.productionJobId}</span>
                          <h4 className='text-2xl font-serif uppercase italic font-black leading-tight text-ruah-950'>{job.orderId}</h4>
                          <p className='text-xs font-semibold text-ruah-400 uppercase tracking-widest'>{STATUS_LABEL[job.status]}</p>
                        </div>
                      </div>
                      <div className='text-right'>
                        <span className='text-xs font-semibold text-ruah-300 uppercase block mb-1'>Atualizado</span>
                        <span className='text-sm font-mono text-ruah-950'>{new Date(job.updatedAt).toLocaleString('pt-BR')}</span>
                      </div>
                    </div>
                    <div className='mt-6 border-t border-ruah-100 pt-6'>
                      {job.status === 'queued' ? (
                        <button
                          type='button'
                          disabled={Boolean(actionLoading[job.productionJobId])}
                          onClick={() => void startProduction(job.productionJobId)}
                          className='rounded-xl bg-ruah-950 px-4 py-3 text-[10px] font-bold uppercase tracking-[0.1em] text-white disabled:opacity-50'
                        >
                          Iniciar producao
                        </button>
                      ) : null}

                      {job.status === 'in_progress' ? (
                        <div className='grid grid-cols-1 gap-3 md:grid-cols-[1fr_1fr_auto]'>
                          <input
                            type='text'
                            aria-label={`Transportadora do pedido ${job.orderId}`}
                            value={shippingDrafts[job.productionJobId]?.carrier ?? ''}
                            onChange={(event) =>
                              setShippingDrafts((prev) => ({
                                ...prev,
                                [job.productionJobId]: {
                                  trackingCode: prev[job.productionJobId]?.trackingCode ?? '',
                                  carrier: event.target.value,
                                },
                              }))
                            }
                            placeholder='Transportadora'
                            className='rounded-xl border border-ruah-200 px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em]'
                          />
                          <input
                            type='text'
                            aria-label={`Código de rastreio do pedido ${job.orderId}`}
                            value={shippingDrafts[job.productionJobId]?.trackingCode ?? ''}
                            onChange={(event) =>
                              setShippingDrafts((prev) => ({
                                ...prev,
                                [job.productionJobId]: {
                                  trackingCode: event.target.value,
                                  carrier: prev[job.productionJobId]?.carrier ?? '',
                                },
                              }))
                            }
                            placeholder='Codigo de rastreio'
                            className='rounded-xl border border-ruah-200 px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em]'
                          />
                          <button
                            type='button'
                            disabled={Boolean(actionLoading[job.productionJobId])}
                            onClick={() => void shipProduction(job.productionJobId)}
                            className='rounded-xl bg-emerald-600 px-4 py-3 text-[10px] font-bold uppercase tracking-[0.1em] text-white disabled:opacity-50'
                          >
                            Registrar envio
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
