'use client';

import React from 'react';

type CatalogStatus = 'draft' | 'pending_review' | 'ready' | 'published' | 'archived';

type CatalogRow = {
  catalogItemId: string;
  name: string;
  price: number;
  publicationStatus: CatalogStatus;
  productBaseId: string;
  artworkId: string;
  publishedAt?: string;
  updatedAt: string;
};

const CATALOG_STATUSES: CatalogStatus[] = ['draft', 'pending_review', 'ready', 'published', 'archived'];
const STATUS_FILTERS: Array<'all' | CatalogStatus> = ['all', ...CATALOG_STATUSES];

function isCatalogRow(value: unknown): value is CatalogRow {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<CatalogRow>;
  const isKnownStatus = typeof row.publicationStatus === 'string' && CATALOG_STATUSES.includes(row.publicationStatus as CatalogStatus);
  return (
    typeof row.catalogItemId === 'string' &&
    typeof row.name === 'string' &&
    typeof row.price === 'number' &&
    Number.isFinite(row.price) &&
    isKnownStatus &&
    typeof row.productBaseId === 'string' &&
    typeof row.artworkId === 'string' &&
    (row.publishedAt === undefined || typeof row.publishedAt === 'string') &&
    typeof row.updatedAt === 'string'
  );
}

export default function AdminCatalogPage({ allowSeed }: { allowSeed: boolean }) {
  const [rows, setRows] = React.useState<CatalogRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [statusFilter, setStatusFilter] = React.useState<(typeof STATUS_FILTERS)[number]>('all');
  const [actionLoading, setActionLoading] = React.useState<Record<string, boolean>>({});

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('publicationStatus', statusFilter);
      const response = await fetch(`/api/catalog-items?${params.toString()}`, { cache: 'no-store' });
      if (!response.ok) {
        setError('Nao foi possivel carregar o catalogo operacional.');
        return;
      }
      const payload = (await response.json()) as { items?: unknown };
      if (!Array.isArray(payload.items) || !payload.items.every(isCatalogRow)) {
        setError('A resposta do catalogo esta indisponivel. Tente atualizar novamente.');
        return;
      }
      setRows(payload.items);
    } catch {
      setError('Falha de comunicacao ao carregar o catalogo operacional. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  React.useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void load();
    }, 0);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [load]);

  async function runCatalogAction(
    catalogItemId: string,
    action: 'ready' | 'publish' | 'unpublish' | 'reopen',
    reason: string
  ) {
    // Catalog transitions stay explicit to avoid silent publication drift.
    setActionLoading((prev) => ({ ...prev, [catalogItemId]: true }));
    setError(null);
    try {
      const response = await fetch(`/api/catalog-items/${catalogItemId}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string; detail?: string } | null;
        const governanceMessage = payload?.detail === 'impact_review_pending'
          ? 'A revisao de impacto ainda esta pendente. Conclua a revisao antes de promover ou publicar este item.'
          : payload?.detail === 'impact_review_rejected'
            ? 'A revisao de impacto foi rejeitada. Consulte a devolutiva antes de continuar.'
            : null;
        setError(response.status >= 500
          ? 'Nao foi possivel confirmar a acao de catalogo. Atualize a lista antes de tentar novamente.'
          : governanceMessage ?? payload?.detail ?? payload?.error ?? 'Nao foi possivel executar a acao de catalogo.');
        return;
      }
      await load();
    } catch {
      setError('Nao foi possivel confirmar a acao. Atualize o catalogo para conferir o estado antes de tentar novamente.');
    } finally {
      setActionLoading((prev) => ({ ...prev, [catalogItemId]: false }));
    }
  }

  async function seedCatalog() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/catalog-items/bootstrap', { method: 'POST' });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string; detail?: string } | null;
        setError(response.status >= 500
          ? 'Nao foi possivel confirmar a preparacao do catalogo. Atualize a lista antes de repetir a acao.'
          : payload?.detail ?? payload?.error ?? 'Nao foi possivel preparar o catalogo seed.');
        return;
      }
      await load();
    } catch {
      setError('Nao foi possivel confirmar a preparacao do catalogo. Atualize a lista antes de repetir a acao.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-ruah-25 p-6 md:p-10">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-ruah-400">Fase 1</p>
            <h1 className="text-3xl font-serif italic text-ruah-950">Catalogo vendavel</h1>
            <p className="mt-2 max-w-2xl text-sm text-ruah-500">
              Aqui o admin master prepara, revisa e publica os itens que realmente podem entrar na vitrine.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => void load()}
              className="rounded-xl border border-ruah-200 px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em]"
            >
              Atualizar
            </button>
            {allowSeed ? (
              <button
                onClick={() => void seedCatalog()}
                className="rounded-xl bg-ruah-950 px-4 py-2 text-xs font-bold uppercase tracking-[0.1em] text-white"
              >
                Preparar seed
              </button>
            ) : null}
          </div>
        </div>

        <div role="group" aria-label="Filtrar catálogo por status" className="flex flex-wrap gap-2 rounded-2xl border border-ruah-100 bg-white p-4">
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter}
              type="button"
              aria-pressed={statusFilter === filter}
              onClick={() => setStatusFilter(filter)}
              className={`rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-[0.08em] ${
                statusFilter === filter ? 'bg-ruah-950 text-white' : 'bg-ruah-50 text-ruah-700'
              }`}
            >
              {filter}
            </button>
          ))}
        </div>

        {error ? <p className="text-xs font-semibold uppercase tracking-wider text-red-600">{error}</p> : null}
        {loading ? <p className="text-xs font-semibold uppercase tracking-wider text-ruah-400">Carregando...</p> : null}

        {!loading && (
          <div className="overflow-auto rounded-2xl border border-ruah-100 bg-white">
            <table className="w-full min-w-[980px]">
              <thead>
                <tr className="border-b border-ruah-100 bg-ruah-50 text-left">
                  <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Item</th>
                  <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Status</th>
                  <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Preco</th>
                  <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Base</th>
                  <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Artwork</th>
                  <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Publicado em</th>
                  <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Atualizado</th>
                  <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Acoes</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.catalogItemId} className="border-b border-ruah-100 align-top">
                    <td className="p-3">
                      <p className="text-sm font-semibold text-ruah-900">{row.name}</p>
                      <p className="text-[11px] uppercase tracking-wider text-ruah-400">{row.catalogItemId}</p>
                    </td>
                    <td className="p-3 text-xs font-bold uppercase text-ruah-700">{row.publicationStatus}</td>
                    <td className="p-3 text-xs text-ruah-500">
                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(row.price)}
                    </td>
                    <td className="p-3 text-xs text-ruah-500">{row.productBaseId}</td>
                    <td className="p-3 text-xs text-ruah-500">{row.artworkId}</td>
                    <td className="p-3 text-xs text-ruah-500">{row.publishedAt ? new Date(row.publishedAt).toLocaleString('pt-BR') : 'n/a'}</td>
                    <td className="p-3 text-xs text-ruah-500">{new Date(row.updatedAt).toLocaleString('pt-BR')}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          disabled={(row.publicationStatus !== 'draft' && row.publicationStatus !== 'pending_review') || Boolean(actionLoading[row.catalogItemId])}
                          onClick={() => void runCatalogAction(row.catalogItemId, 'ready', 'admin_master_catalog_ready')}
                          className="rounded-lg border border-ruah-200 px-2 py-1 text-[10px] font-bold uppercase disabled:opacity-40"
                        >
                          Ready
                        </button>
                        <button
                          disabled={row.publicationStatus !== 'ready' || Boolean(actionLoading[row.catalogItemId])}
                          onClick={() => void runCatalogAction(row.catalogItemId, 'publish', 'admin_master_catalog_publish')}
                          className="rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-bold uppercase text-white disabled:opacity-40"
                        >
                          Publicar
                        </button>
                        <button
                          disabled={row.publicationStatus !== 'published' || Boolean(actionLoading[row.catalogItemId])}
                          onClick={() => {
                            const reason = window.prompt('Informe a justificativa para arquivar este item:');
                            if (reason?.trim()) void runCatalogAction(row.catalogItemId, 'unpublish', reason.trim());
                          }}
                          className="rounded-lg bg-amber-600 px-2 py-1 text-[10px] font-bold uppercase text-white disabled:opacity-40"
                        >
                          Arquivar
                        </button>
                        <button
                          disabled={row.publicationStatus !== 'archived' || Boolean(actionLoading[row.catalogItemId])}
                          onClick={() => {
                            const reason = window.prompt('Informe a justificativa para reabrir este item:');
                            if (reason?.trim()) void runCatalogAction(row.catalogItemId, 'reopen', reason.trim());
                          }}
                          className="rounded-lg bg-blue-600 px-2 py-1 text-[10px] font-bold uppercase text-white disabled:opacity-40"
                        >
                          Reabrir
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-xs font-semibold uppercase tracking-wider text-ruah-400">
                      Nenhum item encontrado para o filtro atual.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
