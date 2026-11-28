'use client';

import React from 'react';
import Link from 'next/link';
import { AlertTriangle, BrushCleaning, GalleryVerticalEnd, Send, ShieldCheck } from 'lucide-react';
import { Header } from '@/components/navigation/Header';
import { getJson, HttpRequestError } from '@/lib/http-client';
import { parseHttpsArtworkAssetUrl } from '@/lib/artwork-asset-url';

type ArtworkStatus = 'submitted' | 'under_review' | 'approved' | 'rejected';

interface ArtworkRecord {
  artworkId: string;
  authorId: string;
  status: ArtworkStatus;
  sourceAsset: string;
  metadata: {
    theme: string;
    category: string;
    tags: string[];
  };
  submittedAt: string;
  reviewedAt?: string;
  reviewReason?: string;
}

interface SessionResponse {
  ok: true;
  authenticated: boolean;
  session: {
    userId: string;
    activeRole: string;
  } | null;
}

const INITIAL_FORM = {
  sourceAsset: '',
  theme: '',
  category: '',
  tags: '',
};

const SOURCE_ASSET_ERROR = 'Use uma URL HTTPS com domínio completo; credenciais, endereços IP e nomes locais não são aceitos.';

function statusLabel(status: ArtworkStatus) {
  switch (status) {
    case 'submitted':
      return 'Submetida';
    case 'under_review':
      return 'Em revisao';
    case 'approved':
      return 'Aprovada';
    case 'rejected':
      return 'Rejeitada';
    default:
      return status;
  }
}

export default function ArtistPortfolioPage() {
  const [artworks, setArtworks] = React.useState<ArtworkRecord[]>([]);
  const [userId, setUserId] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [profileRequirementsMissing, setProfileRequirementsMissing] = React.useState(false);
  const [artworkSubmitting, setArtworkSubmitting] = React.useState(false);
  const [form, setForm] = React.useState(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = React.useState<{ sourceAsset?: string; theme?: string; category?: string }>({});

  async function fetchPortfolio() {
    const [session, artworkResponse] = await Promise.all([
      getJson<SessionResponse>('/api/auth/session'),
      getJson<{ ok: true; artworks: ArtworkRecord[] }>('/api/artworks'),
    ]);
    return { session, artworks: artworkResponse.artworks };
  }

  React.useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await fetchPortfolio();
        if (!active) return;
        setUserId(response.session.session?.userId ?? null);
        setArtworks(response.artworks.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)));
      } catch (err) {
        if (!active) return;
        if (err instanceof HttpRequestError && err.status === 401) {
          setLoadError('Sessao obrigatoria para abrir o portfolio autoral.');
          return;
        }
        if (err instanceof HttpRequestError && err.status === 403) {
          setLoadError('Seu papel atual nao pode operar o portfolio de artista.');
          return;
        }
        setLoadError('Nao foi possivel carregar o portfolio agora.');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const summary = artworks.reduce(
    (acc, artwork) => {
      acc.total += 1;
      acc[artwork.status] += 1;
      return acc;
    },
    { total: 0, submitted: 0, under_review: 0, approved: 0, rejected: 0 }
  );

  const portfolioSignals = [
    {
      title: 'Obras submetidas',
      value: String(summary.total),
      detail: 'Fila autoral real do seu proprio runtime.',
      icon: BrushCleaning,
    },
    {
      title: 'Obras aprovadas',
      value: String(summary.approved),
      detail: 'Itens ja liberados para curadoria/catalogo.',
      icon: GalleryVerticalEnd,
    },
    {
      title: 'Em revisao',
      value: String(summary.under_review),
      detail: 'Pecas aguardando decisao editorial.',
      icon: ShieldCheck,
    },
  ] as const;

  const submitArtwork = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextFieldErrors = {
      theme: form.theme.trim() ? undefined : 'Informe o tema da obra.',
      category: form.category.trim() ? undefined : 'Informe a categoria da obra.',
    };
    setFieldErrors(nextFieldErrors);
    if (nextFieldErrors.theme || nextFieldErrors.category) {
      setError(null);
      setProfileRequirementsMissing(false);
      return;
    }
    const sourceAsset = parseHttpsArtworkAssetUrl(form.sourceAsset);
    if (!sourceAsset) {
      setFieldErrors({ ...nextFieldErrors, sourceAsset: SOURCE_ASSET_ERROR });
      setError(null);
      setProfileRequirementsMissing(false);
      return;
    }
    setArtworkSubmitting(true);
    setError(null);
    setProfileRequirementsMissing(false);
    try {
      const response = await fetch('/api/artworks', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          sourceAsset: sourceAsset.toString(),
          metadata: {
            theme: form.theme.trim(),
            category: form.category.trim(),
            tags: form.tags
              .split(',')
              .map((tag) => tag.trim())
              .filter(Boolean),
          },
        }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as {
          error?: string;
          missingFields?: string[];
        } | null;
        if (response.status === 403 && payload?.error === 'term_not_published') {
          setError('O envio de novas obras está suspenso até a publicação do termo de artista versionado.');
        } else if (response.status === 403 && payload?.error === 'terms_not_accepted') {
          setError('Aceite a versão vigente do termo base antes de submeter nova obra.');
        } else if (
          payload?.error === 'registration_action_requirements_incomplete' ||
          payload?.error === 'registration_required'
        ) {
          const fieldLabels: Record<string, string> = {
            displayName: 'nome artístico',
            bio: 'manifesto de estilo',
          };
          const missing = (payload.missingFields ?? []).map((field) => fieldLabels[field] ?? field);
          setError(`Complete seu perfil de artista antes de enviar a obra${missing.length ? `: ${missing.join(' e ')}` : ''}. Acesse o cadastro para corrigir esses dados.`);
          setProfileRequirementsMissing(true);
        } else if (response.status === 422) {
          setError('Revise asset, tema, categoria e tags.');
        } else {
          setError('Nao foi possivel submeter a obra agora.');
        }
        setArtworkSubmitting(false);
        return;
      }
    } catch {
      setError('Nao foi possivel submeter a obra agora.');
      setArtworkSubmitting(false);
      return;
    }

    setForm(INITIAL_FORM);
    setFieldErrors({});
    try {
      const response = await fetchPortfolio();
      setUserId(response.session.session?.userId ?? null);
      setArtworks(response.artworks.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)));
    } catch {
      setError('Obra submetida, mas nao foi possivel atualizar a fila. Recarregue para conferir.');
    } finally {
      setArtworkSubmitting(false);
    }
  };

  return (
    <>
      <Header />
      <main className="min-h-screen bg-ruah-25 page-header-offset">
      <section className="section-space bg-white border-b border-ruah-100">
        <div className="section-container flex flex-col gap-4">
          <span className="tech-label text-accent-gold">Ambiente artista</span>
          <h1 className="ur-type-display-md italic uppercase text-ruah-950">Portfolio e curadoria</h1>
          <p className="max-w-3xl text-sm text-ruah-500">
            O portfolio registra a referencia informada para uma obra e acompanha a fila editorial do proprio autor. Esta tela nao faz upload nem verifica o arquivo; a curadoria deve validar o asset antes da aprovacao.
          </p>
        </div>
      </section>

      <section className="section-space">
        <div className="section-container grid grid-cols-1 gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <article className="space-y-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {portfolioSignals.map((item) => (
                <article key={item.title} className="rounded-[2rem] border border-ruah-100 bg-white p-6 shadow-sm">
                  <div className="flex items-center gap-3 text-accent-gold">
                    <item.icon size={18} />
                    <span className="text-[11px] font-bold uppercase tracking-[0.12em]">{item.title}</span>
                  </div>
                  <p className="mt-4 text-3xl font-black text-ruah-950">{item.value}</p>
                  <p className="mt-2 text-sm text-ruah-500">{item.detail}</p>
                </article>
              ))}
            </div>

            <section className="rounded-[2rem] border border-ruah-100 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-ruah-950">Fila autoral</h2>
              </div>

              <p role="status" className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                O termo específico para artistas ainda não está publicado em uma versão para leitura. O aceite está suspenso; o envio de novas obras ficará disponível quando o texto versionado for publicado.
              </p>

              {loading ? <p role="status" className="mt-4 text-sm text-ruah-500">Carregando portfolio...</p> : null}
              {loadError ? <div role="alert" className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{loadError}</div> : null}
              {error ? (
                <div role="alert" className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  <p>{error}</p>
                  {profileRequirementsMissing ? (
                    <Link href="/register" className="mt-2 inline-block font-semibold underline">
                      Abrir cadastro de artista
                    </Link>
                  ) : null}
                </div>
              ) : null}

              {!loading && !loadError ? (
                artworks.length === 0 ? (
                  <p className="mt-4 text-sm text-ruah-500">Nenhuma obra submetida ainda para este perfil.</p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {artworks.map((artwork) => (
                      <article key={artwork.artworkId} className="rounded-2xl border border-ruah-100 bg-ruah-50 p-4">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent-gold">{artwork.artworkId}</p>
                            <h3 className="mt-2 text-base font-semibold text-ruah-950">{artwork.metadata.theme}</h3>
                            <p className="mt-1 text-sm text-ruah-500">
                              Categoria {artwork.metadata.category} · Tags {artwork.metadata.tags.join(', ')}
                            </p>
                          </div>
                          <div className="rounded-2xl border border-ruah-100 bg-white px-4 py-3 text-right">
                            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ruah-400">Status</p>
                            <p className="mt-2 text-sm font-semibold uppercase text-ruah-950">{statusLabel(artwork.status)}</p>
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-4 text-xs text-ruah-600">
                          <span>Asset: <strong className="text-ruah-950">{artwork.sourceAsset}</strong></span>
                          <span>Submetida em <strong className="text-ruah-950">{new Date(artwork.submittedAt).toLocaleString('pt-BR')}</strong></span>
                          {artwork.reviewReason ? (
                            <span className="inline-flex items-center gap-1">
                              <AlertTriangle size={12} className="text-accent-gold" />
                              Motivo: <strong className="text-ruah-950">{artwork.reviewReason}</strong>
                            </span>
                          ) : null}
                        </div>
                      </article>
                    ))}
                  </div>
                )
              ) : null}
            </section>
          </article>

          <aside className="space-y-6">
            <section className="rounded-[2rem] border border-ruah-100 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-ruah-950">Nova obra</h2>
              <form className="mt-4 space-y-3" onSubmit={submitArtwork}>
                <input
                  type="url"
                  maxLength={2048}
                  required
                  value={form.sourceAsset}
                  onChange={(event) => {
                    setForm((current) => ({ ...current, sourceAsset: event.target.value }));
                    setFieldErrors((current) => ({ ...current, sourceAsset: undefined }));
                  }}
                  aria-label="Link HTTPS da obra hospedada"
                  aria-invalid={Boolean(fieldErrors.sourceAsset)}
                  aria-describedby={fieldErrors.sourceAsset
                    ? 'artist-artwork-source-asset-help artist-artwork-source-asset-error'
                    : 'artist-artwork-source-asset-help'}
                  placeholder="https://.../obra.png"
                  className="w-full rounded-2xl border border-ruah-100 px-4 py-3 text-sm outline-none focus:border-accent-gold"
                />
                <p id="artist-artwork-source-asset-help" className="text-xs text-ruah-500">A referência deve usar HTTPS com domínio completo. Credenciais, endereços IP e nomes locais não são aceitos. O arquivo não é enviado nem verificado automaticamente; a curadoria poderá abrir o link informado.</p>
                {fieldErrors.sourceAsset ? <p id="artist-artwork-source-asset-error" role="alert" className="text-xs text-red-700">{fieldErrors.sourceAsset}</p> : null}
                <input
                  required
                  value={form.theme}
                  onChange={(event) => {
                    setForm((current) => ({ ...current, theme: event.target.value }));
                    setFieldErrors((current) => ({ ...current, theme: undefined }));
                  }}
                  aria-label="Tema da obra"
                  aria-invalid={Boolean(fieldErrors.theme)}
                  aria-describedby={fieldErrors.theme ? 'artist-artwork-theme-error' : undefined}
                  placeholder="Tema"
                  className="w-full rounded-2xl border border-ruah-100 px-4 py-3 text-sm outline-none focus:border-accent-gold"
                />
                {fieldErrors.theme ? <p id="artist-artwork-theme-error" role="alert" className="text-xs text-red-700">{fieldErrors.theme}</p> : null}
                <input
                  required
                  value={form.category}
                  onChange={(event) => {
                    setForm((current) => ({ ...current, category: event.target.value }));
                    setFieldErrors((current) => ({ ...current, category: undefined }));
                  }}
                  aria-label="Categoria da obra"
                  aria-invalid={Boolean(fieldErrors.category)}
                  aria-describedby={fieldErrors.category ? 'artist-artwork-category-error' : undefined}
                  placeholder="Categoria"
                  className="w-full rounded-2xl border border-ruah-100 px-4 py-3 text-sm outline-none focus:border-accent-gold"
                />
                {fieldErrors.category ? <p id="artist-artwork-category-error" role="alert" className="text-xs text-red-700">{fieldErrors.category}</p> : null}
                <input
                  value={form.tags}
                  onChange={(event) => setForm((current) => ({ ...current, tags: event.target.value }))}
                  aria-label="Tags da obra, separadas por vírgula"
                  placeholder="tags, separadas, por, virgula"
                  className="w-full rounded-2xl border border-ruah-100 px-4 py-3 text-sm outline-none focus:border-accent-gold"
                />
                <button
                  type="submit"
                  disabled={artworkSubmitting}
                  className="w-full rounded-2xl bg-ruah-950 px-4 py-3 text-[10px] font-bold uppercase tracking-[0.12em] text-white disabled:opacity-50"
                >
                  <span className="inline-flex items-center gap-2">
                    <Send size={14} />
                    {artworkSubmitting ? 'Submetendo...' : 'Submeter obra'}
                  </span>
                </button>
              </form>
            </section>

            <section className="rounded-[2rem] border border-ruah-100 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-ruah-950">Proximos movimentos</h2>
              <div className="mt-4 flex flex-col gap-3 text-sm">
                <Link href="/artist/commissions" className="rounded-2xl border border-ruah-100 px-4 py-3 text-ruah-700 hover:bg-ruah-50">
                  Abrir saldo e payouts
                </Link>
                <Link href="/artist/orders" className="rounded-2xl border border-ruah-100 px-4 py-3 text-ruah-700 hover:bg-ruah-50">
                  Ver pedidos vinculados
                </Link>
              </div>
            </section>
          </aside>
        </div>
      </section>
      </main>
    </>
  );
}
