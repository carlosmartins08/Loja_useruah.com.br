'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, BarChart3, Box, CalendarClock, Megaphone, PackagePlus, ShieldAlert, Unlink2 } from 'lucide-react';
import { deleteJson, getJson, HttpRequestError, postJson } from '@/lib/http-client';
import { getCampaignEligibilityErrorMessage } from '@/lib/campaign-api-errors';
import { isCampaignPubliclyAvailable } from '@/lib/campaign-availability';
import { createLatestCampaignListLoader } from '@/lib/campaign-list-loader';
import { Header } from '@/components/navigation/Header';

type CampaignStatus = 'draft' | 'pending_review' | 'active' | 'paused' | 'closed' | 'rejected' | 'cancelled';

interface CampaignGovernanceSummary {
  reviewId: string;
  status: 'pending_review' | 'approved' | 'rejected';
  dueAt: string;
  updatedAt: string;
  decisionReason: string | null;
}

interface CampaignRecord {
  campaignId: string;
  organizationId: string;
  name: string;
  description: string;
  budget?: number;
  progressivePriceRule: string;
  startsAt?: string;
  endsAt?: string;
  status: CampaignStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  productCount: number;
  governance: CampaignGovernanceSummary | null;
}

interface CatalogItemOption {
  catalogItemId: string;
  name: string;
  price: number;
  displayPrice: number;
  image: string;
  category?: string;
  segment?: string;
  tags: string[];
}

interface CampaignProductLink {
  campaignProductId: string;
  campaignId: string;
  catalogItemId: string;
  linkedBy: string;
  createdAt: string;
  item: {
    catalogItemId: string;
    name: string;
    price: number;
    displayPrice: number;
    image: string;
    category?: string;
    segment?: string;
    publicationStatus: string;
  } | null;
}

const INITIAL_FORM = {
  organizationId: 'org-community-main',
  name: '',
  description: '',
  budget: 0,
  progressivePriceRule: 'baseline',
  startsAt: '',
  endsAt: '',
};

function formatCurrency(value: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(value);
}

function statusLabel(status: CampaignStatus) {
  switch (status) {
    case 'draft':
      return 'Rascunho';
    case 'pending_review':
      return 'Em revisao';
    case 'active':
      return 'Ativa';
    case 'paused':
      return 'Pausada';
    case 'closed':
      return 'Encerrada';
    case 'rejected':
      return 'Rejeitada';
    case 'cancelled':
      return 'Cancelada';
    default:
      return status;
  }
}

function canManageProducts(status: CampaignStatus) {
  return status === 'draft' || status === 'rejected' || status === 'paused';
}

function governanceLabel(governance: CampaignGovernanceSummary | null) {
  if (!governance) return 'Sem revisao registrada';
  switch (governance.status) {
    case 'pending_review':
      return 'Impact review pendente';
    case 'approved':
      return 'Impact review aprovada';
    case 'rejected':
      return 'Impact review rejeitada';
    default:
      return governance.status;
  }
}

export default function CommunityCampaignsPage() {
  const [campaigns, setCampaigns] = React.useState<CampaignRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [campaignsLoadError, setCampaignsLoadError] = React.useState(false);
  const [campaignsRefreshing, setCampaignsRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [mutationInProgress, setMutationInProgress] = React.useState(false);
  const mutationInProgressRef = React.useRef(false);
  const [actionByCampaign, setActionByCampaign] = React.useState<Record<string, boolean>>({});
  const [actionsNeedReconciliation, setActionsNeedReconciliation] = React.useState(false);
  const [reconciliationCampaignId, setReconciliationCampaignId] = React.useState<string | null>(null);
  const [reconciliationNeedsLinks, setReconciliationNeedsLinks] = React.useState(false);
  const [manualActionReleaseRequired, setManualActionReleaseRequired] = React.useState(false);
  const [reconciliationRefreshSucceeded, setReconciliationRefreshSucceeded] = React.useState(false);
  const [selectedCampaignId, setSelectedCampaignId] = React.useState<string | null>(null);
  const selectedCampaignIdRef = React.useRef<string | null>(null);
  const campaignLinksRequestIdRef = React.useRef(0);
  const campaignSelectionGenerationRef = React.useRef(0);
  const catalogOptionsRequestIdRef = React.useRef(0);
  const [campaignLinks, setCampaignLinks] = React.useState<CampaignProductLink[]>([]);
  const [campaignLinksLoading, setCampaignLinksLoading] = React.useState(false);
  const [catalogOptions, setCatalogOptions] = React.useState<CatalogItemOption[]>([]);
  const [catalogOptionsLoading, setCatalogOptionsLoading] = React.useState(false);
  const [selectedCatalogItemIdByCampaign, setSelectedCatalogItemIdByCampaign] = React.useState<Record<string, string>>({});
  const [form, setForm] = React.useState(INITIAL_FORM);
  const [createFieldErrors, setCreateFieldErrors] = React.useState<{
    organizationId?: string;
    name?: string;
    description?: string;
    progressivePriceRule?: string;
  }>({});

  const beginCampaignMutation = () => {
    if (mutationInProgressRef.current || actionsNeedReconciliation) return false;
    mutationInProgressRef.current = true;
    setMutationInProgress(true);
    return true;
  };

  const finishCampaignMutation = () => {
    mutationInProgressRef.current = false;
    setMutationInProgress(false);
  };

  const loadCampaigns = React.useMemo(
    () => createLatestCampaignListLoader<CampaignRecord>({
      getCampaigns: async () => {
        const response = await getJson<{ ok: true; campaigns: CampaignRecord[] }>('/api/campaigns');
        return response.campaigns;
      },
      onCampaigns: (nextCampaigns) => {
        setCampaigns([...nextCampaigns].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
        setCampaignsLoadError(false);
        setLoading(false);
      },
      onCurrentRequestError: () => {
        setCampaignsLoadError(true);
        setLoading(false);
      },
    }),
    []
  );

  const loadCatalogOptions = React.useCallback(async () => {
    const requestId = ++catalogOptionsRequestIdRef.current;
    setCatalogOptionsLoading(true);
    try {
      const response = await getJson<{ ok: true; items: CatalogItemOption[] }>('/api/catalog-items');
      if (requestId === catalogOptionsRequestIdRef.current) setCatalogOptions(response.items);
    } finally {
      if (requestId === catalogOptionsRequestIdRef.current) setCatalogOptionsLoading(false);
    }
  }, []);

  const loadCampaignLinks = React.useCallback(async (campaignId: string) => {
    if (selectedCampaignIdRef.current !== campaignId) return;
    const requestId = ++campaignLinksRequestIdRef.current;
    setCampaignLinksLoading(true);
    try {
      const response = await getJson<{ ok: true; links: CampaignProductLink[] }>(`/api/campaigns/${encodeURIComponent(campaignId)}/products`);
      if (requestId === campaignLinksRequestIdRef.current && selectedCampaignIdRef.current === campaignId) {
        setCampaignLinks(response.links);
      }
    } finally {
      if (requestId === campaignLinksRequestIdRef.current) setCampaignLinksLoading(false);
    }
  }, []);

  const reconcileCampaignMutation = async (
    campaignId: string | null,
    resultMessage: string,
    requireOperatorReview = false,
    refreshLinks = false
  ) => {
    setActionsNeedReconciliation(true);
    setReconciliationCampaignId(campaignId);
    setManualActionReleaseRequired(requireOperatorReview);
    setReconciliationRefreshSucceeded(false);
    setReconciliationNeedsLinks(refreshLinks);
    setCampaignsRefreshing(true);
    let refreshed = false;
    try {
      await loadCampaigns();
      if (campaignId && refreshLinks) {
        const linksResponse = await getJson<{ ok: true; links: CampaignProductLink[] }>(`/api/campaigns/${encodeURIComponent(campaignId)}/products`);
        if (linksResponse.ok !== true || !Array.isArray(linksResponse.links)) throw new Error('invalid_campaign_links_response');
        if (selectedCampaignIdRef.current === campaignId) {
          campaignLinksRequestIdRef.current += 1;
          setCampaignLinks(linksResponse.links);
          setCampaignLinksLoading(false);
        }
      }
      refreshed = true;
    } catch {
      setCampaignsLoadError(true);
    } finally {
      setCampaignsRefreshing(false);
    }

    if (refreshed && requireOperatorReview) {
      setReconciliationRefreshSucceeded(true);
      setError(`${resultMessage} A fila foi atualizada. Confira se a acao ja aparece antes de liberar novos envios.`);
      return true;
    }
    if (refreshed) {
      setActionsNeedReconciliation(false);
      setReconciliationCampaignId(null);
      setManualActionReleaseRequired(false);
      setReconciliationNeedsLinks(false);
      setError(`${resultMessage} Dados atualizados; confira o estado antes de tentar outra acao.`);
      return true;
    }
    setError(`${resultMessage} Nao foi possivel reconciliar a fila. As acoes continuam bloqueadas ate uma atualizacao bem-sucedida.`);
    return false;
  };

  const handleRefreshCampaigns = async () => {
    if (actionsNeedReconciliation) {
      await reconcileCampaignMutation(reconciliationCampaignId, 'Resultado anterior incerto.', manualActionReleaseRequired, reconciliationNeedsLinks);
      return;
    }
    if (mutationInProgressRef.current) return;
    setCampaignsRefreshing(true);
    setError(null);
    try {
      await loadCampaigns();
    } catch (err) {
      setCampaignsLoadError(true);
      if (err instanceof HttpRequestError && err.status === 401) {
        setError('Sessao obrigatoria para abrir a mesa de campanhas.');
      } else if (err instanceof HttpRequestError && err.status === 403) {
        setError('Seu papel atual nao permite consultar a fila de campanhas.');
      } else {
        setError('Nao foi possivel carregar as campanhas agora.');
      }
    } finally {
      setCampaignsRefreshing(false);
    }
  };

  const releaseReconciledActions = () => {
    if (!reconciliationRefreshSucceeded) return;
    setActionsNeedReconciliation(false);
    setReconciliationCampaignId(null);
    setReconciliationNeedsLinks(false);
    setManualActionReleaseRequired(false);
    setReconciliationRefreshSucceeded(false);
    setError('Acoes liberadas pelo operador apos revisar a fila atualizada; uma repeticao ainda pode duplicar o resultado.');
  };

  React.useEffect(() => {
    let active = true;
    const timeoutId = window.setTimeout(() => {
      if (!active) return;
      loadCampaigns()
        .then((isCurrentRequest) => {
          if (active && isCurrentRequest) setLoading(false);
        })
        .catch((err) => {
          if (!active) return;
          if (err instanceof HttpRequestError && err.status === 401) {
            setError('Sessao obrigatoria para abrir a mesa de campanhas.');
            setCampaignsLoadError(true);
            return;
          }
          if (err instanceof HttpRequestError && err.status === 403) {
            setError('Seu papel atual nao permite consultar a fila de campanhas.');
            setCampaignsLoadError(true);
            return;
          }
          setError('Nao foi possivel carregar as campanhas agora.');
          setCampaignsLoadError(true);
          setLoading(false);
        });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [loadCampaigns]);

  const handleCreateCampaign = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextFieldErrors = {
      organizationId: form.organizationId.trim() ? undefined : 'Informe o identificador da organização.',
      name: form.name.trim() ? undefined : 'Informe o nome da campanha.',
      description: form.description.trim() ? undefined : 'Informe o objetivo e a mensagem da campanha.',
      progressivePriceRule: form.progressivePriceRule.trim() ? undefined : 'Informe a regra progressiva.',
    };
    setCreateFieldErrors(nextFieldErrors);
    if (Object.values(nextFieldErrors).some(Boolean)) {
      setError(null);
      return;
    }
    if (!beginCampaignMutation()) return;
    setSubmitting(true);
    setError(null);
    try {
      try {
        await postJson('/api/campaigns', {
          organizationId: form.organizationId.trim(),
          name: form.name.trim(),
          description: form.description.trim(),
          budget: Number(form.budget),
          progressivePriceRule: form.progressivePriceRule.trim(),
          startsAt: form.startsAt || undefined,
          endsAt: form.endsAt || undefined,
        });
      } catch (err) {
        const eligibilityMessage = getCampaignEligibilityErrorMessage(err);
        if (eligibilityMessage) {
          setError(eligibilityMessage);
        } else if (err instanceof HttpRequestError && err.status === 422) {
          setError('Revise os campos da campanha. Faltou algum dado obrigatorio.');
        } else if (err instanceof HttpRequestError && err.status === 403) {
          setError('Seu papel atual nao pode criar campanha.');
        } else if (err instanceof HttpRequestError && err.status === 401) {
          setError('Sua sessao expirou antes de criar a campanha.');
        } else if (err instanceof HttpRequestError && err.status === 409) {
          await reconcileCampaignMutation(null, 'O estado mudou durante a criacao.');
        } else {
          await reconcileCampaignMutation(null, 'Nao foi possivel confirmar se a campanha foi criada.', true);
        }
        return;
      }

      setForm(INITIAL_FORM);
      setCreateFieldErrors({});
      await reconcileCampaignMutation(null, 'A campanha foi criada.');
    } finally {
      setSubmitting(false);
      finishCampaignMutation();
    }
  };

  const handleCloseCampaign = async (campaignId: string) => {
    if (!beginCampaignMutation()) return;
    setActionByCampaign((current) => ({ ...current, [`${campaignId}:close`]: true }));
    setError(null);
    try {
      try {
        await postJson(`/api/campaigns/${encodeURIComponent(campaignId)}/close`);
      } catch (err) {
        if (err instanceof HttpRequestError && err.status === 403) {
          setError('Esta campanha nao pertence ao seu escopo atual.');
        } else if (err instanceof HttpRequestError && err.status === 409) {
          await reconcileCampaignMutation(campaignId, 'O estado da campanha mudou.');
        } else if (err instanceof HttpRequestError && err.status === 401) {
          setError('Sua sessao expirou antes de encerrar a campanha.');
        } else {
          await reconcileCampaignMutation(campaignId, 'Nao foi possivel confirmar se a campanha foi encerrada.', true);
        }
        return;
      }
      await reconcileCampaignMutation(campaignId, 'A campanha foi encerrada.');
    } finally {
      setActionByCampaign((current) => ({ ...current, [`${campaignId}:close`]: false }));
      finishCampaignMutation();
    }
  };

  const handleOpenProducts = async (campaign: CampaignRecord) => {
    const nextCampaignId = selectedCampaignId === campaign.campaignId ? null : campaign.campaignId;
    const selectionGeneration = ++campaignSelectionGenerationRef.current;
    selectedCampaignIdRef.current = nextCampaignId;
    campaignLinksRequestIdRef.current += 1;
    setSelectedCampaignId(nextCampaignId);
    setCampaignLinks([]);
    setCampaignLinksLoading(false);
    setError(null);

    if (!nextCampaignId) {
      return;
    }

    const [linksResult, catalogResult] = await Promise.allSettled([
      loadCampaignLinks(nextCampaignId),
      catalogOptions.length === 0 ? loadCatalogOptions() : Promise.resolve(),
    ]);
    if (
      selectionGeneration !== campaignSelectionGenerationRef.current ||
      selectedCampaignIdRef.current !== nextCampaignId
    ) return;

    if (linksResult.status === 'rejected') {
      if (linksResult.reason instanceof HttpRequestError && linksResult.reason.status === 403) {
        setError('Seu papel atual nao pode abrir a vitrine desta campanha.');
      } else {
        setError('Nao foi possivel carregar a vitrine vinculada da campanha.');
      }
    } else if (catalogResult.status === 'rejected') {
      setError('A vitrine foi carregada, mas nao foi possivel carregar os itens do catalogo para novos vinculos.');
    }
  };

  const handleLinkProduct = async (campaign: CampaignRecord) => {
    const catalogItemId = selectedCatalogItemIdByCampaign[campaign.campaignId];
    if (!catalogItemId) {
      setError('Escolha um item publicado antes de vincular a campanha.');
      return;
    }

    if (!beginCampaignMutation()) return;
    setActionByCampaign((current) => ({ ...current, [`${campaign.campaignId}:link`] : true }));
    setError(null);
    try {
      try {
        await postJson(`/api/campaigns/${encodeURIComponent(campaign.campaignId)}/products`, { catalogItemId });
      } catch (err) {
        const eligibilityMessage = getCampaignEligibilityErrorMessage(err);
        if (eligibilityMessage) {
          setError(eligibilityMessage);
        } else if (err instanceof HttpRequestError && err.status === 403) {
          setError('Esta campanha nao pertence ao seu escopo atual.');
        } else if (err instanceof HttpRequestError && err.status === 409) {
          await reconcileCampaignMutation(campaign.campaignId, 'O estado da campanha ou do CatalogItem mudou.', false, true);
        } else if (err instanceof HttpRequestError && err.status === 422) {
          setError('Escolha um item valido antes de vincular a campanha.');
        } else if (err instanceof HttpRequestError && err.status === 401) {
          setError('Sua sessao expirou antes de vincular o item.');
        } else {
          await reconcileCampaignMutation(campaign.campaignId, 'Nao foi possivel confirmar se o produto foi vinculado.', true, true);
        }
        return;
      }
      await reconcileCampaignMutation(campaign.campaignId, 'O produto foi vinculado.', false, true);
    } finally {
      setActionByCampaign((current) => ({ ...current, [`${campaign.campaignId}:link`] : false }));
      finishCampaignMutation();
    }
  };

  const handleUnlinkProduct = async (campaign: CampaignRecord, catalogItemId: string) => {
    if (!beginCampaignMutation()) return;
    setActionByCampaign((current) => ({ ...current, [`${campaign.campaignId}:unlink:${catalogItemId}`]: true }));
    setError(null);
    try {
      try {
        await deleteJson(`/api/campaigns/${encodeURIComponent(campaign.campaignId)}/products`, { catalogItemId });
      } catch (err) {
        if (err instanceof HttpRequestError && err.status === 403) {
          setError('Esta campanha nao pertence ao seu escopo atual.');
        } else if (err instanceof HttpRequestError && err.status === 409) {
          await reconcileCampaignMutation(campaign.campaignId, 'O estado da campanha mudou.', false, true);
        } else if (err instanceof HttpRequestError && err.status === 401) {
          setError('Sua sessao expirou antes de remover o item.');
        } else {
          await reconcileCampaignMutation(campaign.campaignId, 'Nao foi possivel confirmar se o produto foi removido.', true, true);
        }
        return;
      }
      await reconcileCampaignMutation(campaign.campaignId, 'O produto foi removido.', false, true);
    } finally {
      setActionByCampaign((current) => ({ ...current, [`${campaign.campaignId}:unlink:${catalogItemId}`]: false }));
      finishCampaignMutation();
    }
  };

  const totals = campaigns.reduce(
    (acc, campaign) => {
      acc.total += 1;
      acc.byStatus[campaign.status] = (acc.byStatus[campaign.status] ?? 0) + 1;
      if (typeof campaign.budget === 'number' && Number.isFinite(campaign.budget)) {
        acc.totalBudget += campaign.budget;
      }
      acc.totalLinkedProducts += campaign.productCount;
      return acc;
    },
    {
      total: 0,
      totalBudget: 0,
      totalLinkedProducts: 0,
      byStatus: {} as Partial<Record<CampaignStatus, number>>,
    }
  );

  const selectedCampaign = selectedCampaignId ? campaigns.find((campaign) => campaign.campaignId === selectedCampaignId) ?? null : null;
  const linkedCatalogItemIds = new Set(campaignLinks.map((link) => link.catalogItemId));
  const availableCatalogOptions = catalogOptions.filter((item) => !linkedCatalogItemIds.has(item.catalogItemId));

  return (
    <>
      <Header />
      <main className="min-h-screen bg-ruah-50 page-header-offset">
      <section className="section-space bg-white border-b border-ruah-100">
        <div className="section-container flex flex-col gap-4">
          <span className="tech-label text-accent-gold">Community Workspace</span>
          <h1 className="ur-type-display-md italic uppercase text-ruah-950">Campanhas</h1>
          <p className="text-sm text-ruah-500 max-w-2xl">
            Agora a campanha nao e so status. Voce monta a vitrine real com `CatalogItem` publicado, acompanha o recorte e leva esse contexto ate a loja.
          </p>
        </div>
      </section>

      <section className="section-space">
        <div className="section-container grid grid-cols-1 gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <article className="bg-white border border-ruah-100 rounded-3xl p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h2 className="text-lg font-semibold text-ruah-950 inline-flex items-center gap-2">
                <Megaphone size={18} className="text-accent-gold" /> Fila real de campanhas
              </h2>
              <Link href="/community" className="text-xs font-bold uppercase tracking-[0.1em] text-accent-gold inline-flex items-center gap-2">
                Voltar <ArrowRight size={12} />
              </Link>
            </div>

            {loading ? <p className="text-sm text-ruah-500">Carregando fila...</p> : null}
            {error ? <div role="alert" className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div> : null}
            {!loading && (campaignsLoadError || actionsNeedReconciliation) ? (
              <button type="button" onClick={() => void handleRefreshCampaigns()} disabled={campaignsRefreshing || mutationInProgress} className="mb-4 rounded-2xl border border-ruah-200 px-4 py-3 text-xs font-bold uppercase tracking-[0.1em] text-ruah-950 disabled:opacity-50">
                {campaignsRefreshing ? 'Atualizando...' : actionsNeedReconciliation ? 'Atualizar dados antes de tentar novamente' : 'Tentar carregar campanhas novamente'}
              </button>
            ) : null}
            {actionsNeedReconciliation ? (
              <p role="alert" className="mb-4 text-sm font-semibold text-amber-800">
                O resultado de uma acao ainda nao foi confirmado. Novas alteracoes ficam bloqueadas ate a fila e, quando aplicavel, a vitrine vinculada serem atualizadas.
              </p>
            ) : null}
            {manualActionReleaseRequired && reconciliationRefreshSucceeded ? (
              <button
                type="button"
                onClick={releaseReconciledActions}
                className="mb-4 rounded-2xl border border-amber-300 px-4 py-3 text-xs font-bold uppercase tracking-[0.1em] text-amber-900"
              >
                Revise a fila e libere ações mesmo com risco de duplicação
              </button>
            ) : null}

            {!loading ? (
              campaignsLoadError && campaigns.length === 0 ? null : campaigns.length === 0 ? (
                <p className="text-sm text-ruah-500">Nenhuma campanha criada ainda para este ambiente.</p>
              ) : (
                <div className="space-y-4">
                  {campaigns.map((campaign) => {
                    const productsMutable = canManageProducts(campaign.status);
                    const isSelected = selectedCampaignId === campaign.campaignId;
                    const canClose = campaign.status === 'active' || campaign.status === 'paused';
                    const isPubliclyAvailable = isCampaignPubliclyAvailable(campaign);

                    return (
                      <article key={campaign.campaignId} className="rounded-3xl border border-ruah-100 bg-ruah-50/60 p-5">
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent-gold">{campaign.campaignId}</p>
                            <h3 className="mt-2 text-lg font-semibold text-ruah-950">{campaign.name}</h3>
                            <p className="mt-2 text-sm text-ruah-500">{campaign.description}</p>
                          </div>
                          <div className="rounded-2xl border border-ruah-100 bg-white px-4 py-3 text-right">
                            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ruah-400">Status</p>
                            <p className="mt-2 text-sm font-semibold uppercase text-ruah-950">{statusLabel(campaign.status)}</p>
                          </div>
                        </div>

                        <div className={`mt-4 grid grid-cols-1 gap-3 ${typeof campaign.budget === 'number' && Number.isFinite(campaign.budget) ? 'md:grid-cols-5' : 'md:grid-cols-4'}`}>
                          <div className="rounded-2xl border border-ruah-100 bg-white p-4">
                            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ruah-400">Organizacao</p>
                            <p className="mt-2 text-sm font-semibold text-ruah-950">{campaign.organizationId}</p>
                          </div>
                          {typeof campaign.budget === 'number' && Number.isFinite(campaign.budget) ? (
                            <div className="rounded-2xl border border-ruah-100 bg-white p-4">
                              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ruah-400">Budget</p>
                              <p className="mt-2 text-sm font-semibold text-ruah-950">{formatCurrency(campaign.budget)}</p>
                            </div>
                          ) : null}
                          <div className="rounded-2xl border border-ruah-100 bg-white p-4">
                            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ruah-400">Regra</p>
                            <p className="mt-2 text-sm font-semibold text-ruah-950">{campaign.progressivePriceRule}</p>
                          </div>
                          <div className="rounded-2xl border border-ruah-100 bg-white p-4">
                            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ruah-400">Vitrine</p>
                            <p className="mt-2 text-sm font-semibold text-ruah-950">{campaign.productCount} item(ns)</p>
                          </div>
                          <div className="rounded-2xl border border-ruah-100 bg-white p-4">
                            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ruah-400">Atualizado</p>
                            <p className="mt-2 text-sm font-semibold text-ruah-950">{new Date(campaign.updatedAt).toLocaleDateString('pt-BR')}</p>
                          </div>
                        </div>

                        {campaign.governance ? (
                          <div className="mt-4 rounded-2xl border border-ruah-100 bg-white p-4">
                            <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                              <div>
                                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ruah-400">Governanca</p>
                                <p className="mt-2 text-sm font-semibold text-ruah-950">{governanceLabel(campaign.governance)}</p>
                                <p className="mt-2 text-xs text-ruah-500">
                                  Review {campaign.governance.reviewId} atualizado em{' '}
                                  {new Date(campaign.governance.updatedAt).toLocaleString('pt-BR')}
                                </p>
                              </div>
                              <div className="text-xs font-semibold uppercase tracking-[0.1em] text-ruah-500">
                                {campaign.governance.status === 'pending_review'
                                  ? `SLA ate ${new Date(campaign.governance.dueAt).toLocaleString('pt-BR')}`
                                  : 'Decisao registrada'}
                              </div>
                            </div>
                            {campaign.governance.decisionReason ? (
                              <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                                {campaign.governance.decisionReason}
                              </p>
                            ) : null}
                          </div>
                        ) : null}

                        <div className="mt-4 flex flex-wrap items-center gap-3">
                          <Link
                            href={`/community/campaigns/${campaign.campaignId}`}
                            className="rounded-2xl border border-ruah-200 bg-white px-4 py-3 text-[10px] font-bold uppercase tracking-[0.12em] text-ruah-950"
                          >
                            <span className="inline-flex items-center gap-2">
                              <ArrowRight size={14} />
                              Abrir detalhe
                            </span>
                          </Link>

                          {canClose ? (
                            <button
                              type="button"
                              onClick={() => void handleCloseCampaign(campaign.campaignId)}
                              disabled={Boolean(actionByCampaign[`${campaign.campaignId}:close`]) || actionsNeedReconciliation || mutationInProgress}
                              className="rounded-2xl border border-ruah-200 bg-white px-4 py-3 text-[10px] font-bold uppercase tracking-[0.12em] text-ruah-950 disabled:opacity-50"
                            >
                              <span className="inline-flex items-center gap-2">
                                <ShieldAlert size={14} />
                                {actionByCampaign[`${campaign.campaignId}:close`] ? 'Encerrando...' : 'Encerrar campanha'}
                              </span>
                            </button>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => void handleOpenProducts(campaign)}
                            className="rounded-2xl border border-ruah-200 bg-white px-4 py-3 text-[10px] font-bold uppercase tracking-[0.12em] text-ruah-950"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Box size={14} />
                              {isSelected ? 'Fechar vitrine' : 'Gerir vitrine'}
                            </span>
                          </button>

                          <span className="text-xs font-semibold uppercase tracking-[0.1em] text-ruah-500">
                            {isPubliclyAvailable ? `Rota publica /c/${campaign.campaignId}` : 'Rota publica indisponivel enquanto inativa ou fora do periodo configurado'}
                          </span>
                          <span className="text-xs font-semibold uppercase tracking-[0.1em] text-ruah-500">
                            {productsMutable ? 'Vitrine editavel neste estado' : 'Vitrine congelada neste estado'}
                          </span>
                          {campaign.status === 'rejected' && campaign.governance?.decisionReason ? (
                            <span className="text-xs font-semibold uppercase tracking-[0.1em] text-amber-700">
                              Corrija a regra ou a vitrine e reenvie para revisao
                            </span>
                          ) : null}
                        </div>

                        {isSelected ? (
                          <div className="mt-5 rounded-3xl border border-ruah-100 bg-white p-5">
                            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                              <div>
                                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent-gold">Vitrine vinculada</p>
                                <h4 className="mt-2 text-base font-semibold text-ruah-950">{campaign.name}</h4>
                                <p className="mt-2 text-sm text-ruah-500">
                                  O link publico da campanha agora aponta para uma vitrine filtrada. No checkout com contexto de campanha, so entram itens vinculados aqui.
                                </p>
                              </div>
                              {isPubliclyAvailable ? (
                                <Link
                                  href={`/c/${campaign.campaignId}`}
                                  className="text-xs font-bold uppercase tracking-[0.1em] text-accent-gold inline-flex items-center gap-2"
                                >
                                  Abrir rota publica <ArrowRight size={12} />
                                </Link>
                              ) : null}
                            </div>

                            <div className="mt-5 rounded-2xl border border-ruah-100 bg-ruah-50/70 p-4">
                              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ruah-400">Itens vinculados</p>
                              {campaignLinksLoading ? <p className="mt-3 text-sm text-ruah-500">Carregando vitrine...</p> : null}
                              {!campaignLinksLoading && campaignLinks.length === 0 ? (
                                <p className="mt-3 text-sm text-ruah-500">Nenhum `CatalogItem` vinculado ainda. Sem isso, a campanha ativa nao tem recorte real de vitrine.</p>
                              ) : null}
                              {!campaignLinksLoading && campaignLinks.length > 0 ? (
                                <div className="mt-4 grid grid-cols-1 gap-3">
                                  {campaignLinks.map((link) => (
                                    <article key={link.campaignProductId} className="rounded-2xl border border-ruah-100 bg-white p-4">
                                      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                                        <div className="min-w-0">
                                          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-accent-gold">{link.catalogItemId}</p>
                                          <h5 className="mt-2 text-sm font-semibold text-ruah-950">{link.item?.name ?? 'Item indisponivel'}</h5>
                                          <p className="mt-2 text-xs text-ruah-500">
                                            {link.item ? `${formatCurrency(link.item.displayPrice)} • ${link.item.publicationStatus}` : 'O catálogo foi removido ou deixou de existir.'}
                                          </p>
                                        </div>
                                        {productsMutable ? (
                                          <button
                                            type="button"
                                            onClick={() => void handleUnlinkProduct(campaign, link.catalogItemId)}
                                            disabled={Boolean(actionByCampaign[`${campaign.campaignId}:unlink:${link.catalogItemId}`]) || actionsNeedReconciliation || mutationInProgress}
                                            className="rounded-2xl border border-ruah-200 px-4 py-3 text-[10px] font-bold uppercase tracking-[0.12em] text-ruah-950 disabled:opacity-50"
                                          >
                                            <span className="inline-flex items-center gap-2">
                                              <Unlink2 size={14} />
                                              {actionByCampaign[`${campaign.campaignId}:unlink:${link.catalogItemId}`] ? 'Removendo...' : 'Remover'}
                                            </span>
                                          </button>
                                        ) : null}
                                      </div>
                                    </article>
                                  ))}
                                </div>
                              ) : null}
                            </div>

                            <div className="mt-4 rounded-2xl border border-ruah-100 bg-ruah-50/70 p-4">
                              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ruah-400">Adicionar item publicado</p>
                              <p className="mt-2 text-sm text-ruah-500">
                                {productsMutable
                                  ? 'Escolha um item ja publicado para a campanha apontar para oferta real, sem produto paralelo.'
                                  : 'Campanhas ativas, encerradas ou em revisao ficam congeladas aqui para nao virar vitrine mutavel sem controle.'}
                              </p>

                              <div className="mt-4 flex flex-col gap-3 md:flex-row">
                                <select
                                  value={selectedCatalogItemIdByCampaign[campaign.campaignId] ?? ''}
                                  onChange={(event) =>
                                    setSelectedCatalogItemIdByCampaign((current) => ({
                                      ...current,
                                      [campaign.campaignId]: event.target.value,
                                    }))
                                  }
                                  disabled={!productsMutable || catalogOptionsLoading}
                                  className="w-full rounded-2xl border border-ruah-100 bg-white px-4 py-3 text-sm outline-none focus:border-accent-gold disabled:opacity-60"
                                >
                                  <option value="">{catalogOptionsLoading ? 'Carregando catálogo...' : 'Selecione um CatalogItem publicado'}</option>
                                  {availableCatalogOptions.map((item) => (
                                    <option key={item.catalogItemId} value={item.catalogItemId}>
                                      {item.name} • {formatCurrency(item.displayPrice)}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => void handleLinkProduct(campaign)}
                                  disabled={!productsMutable || !selectedCatalogItemIdByCampaign[campaign.campaignId] || Boolean(actionByCampaign[`${campaign.campaignId}:link`]) || actionsNeedReconciliation || mutationInProgress}
                                  className="rounded-2xl bg-ruah-950 px-4 py-3 text-[10px] font-bold uppercase tracking-[0.12em] text-white disabled:opacity-50"
                                >
                                  <span className="inline-flex items-center gap-2">
                                    <PackagePlus size={14} />
                                    {actionByCampaign[`${campaign.campaignId}:link`] ? 'Vinculando...' : 'Vincular item'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              )
            ) : null}
          </article>

          <aside className="space-y-6">
            <article className="bg-white border border-ruah-100 rounded-3xl p-6">
              <h2 className="text-base font-semibold text-ruah-950 inline-flex items-center gap-2">
                <BarChart3 size={16} className="text-accent-gold" /> Leitura operacional
              </h2>
              <ul className="mt-4 space-y-3 text-sm text-ruah-600">
                <li className="flex items-center justify-between"><span>Total de campanhas</span><strong className="text-ruah-950">{totals.total}</strong></li>
                <li className="flex items-center justify-between"><span>Em revisao</span><strong className="text-ruah-950">{totals.byStatus.pending_review ?? 0}</strong></li>
                <li className="flex items-center justify-between"><span>Ativas</span><strong className="text-ruah-950">{totals.byStatus.active ?? 0}</strong></li>
                <li className="flex items-center justify-between"><span>Itens em vitrines</span><strong className="text-ruah-950">{totals.totalLinkedProducts}</strong></li>
                {campaigns.length > 0 && campaigns.every((campaign) => typeof campaign.budget === 'number' && Number.isFinite(campaign.budget)) ? (
                  <li className="flex items-center justify-between"><span>Budget agregado</span><strong className="text-ruah-950">{formatCurrency(totals.totalBudget)}</strong></li>
                ) : null}
              </ul>
            </article>

            <article className="bg-white border border-ruah-100 rounded-3xl p-6">
              <h2 className="text-base font-semibold text-ruah-950 inline-flex items-center gap-2">
                <CalendarClock size={16} className="text-accent-gold" /> Nova campanha
              </h2>
              <form className="mt-4 space-y-3" onSubmit={handleCreateCampaign}>
                <input
                  value={form.organizationId}
                  required
                  onChange={(event) => {
                    setForm((current) => ({ ...current, organizationId: event.target.value }));
                    setCreateFieldErrors((current) => ({ ...current, organizationId: undefined }));
                  }}
                  aria-label="Identificador da organização"
                  aria-invalid={Boolean(createFieldErrors.organizationId)}
                  aria-describedby={createFieldErrors.organizationId ? 'campaign-create-organization-error' : undefined}
                  placeholder="organizationId"
                  className="w-full rounded-2xl border border-ruah-100 px-4 py-3 text-sm outline-none focus:border-accent-gold"
                />
                {createFieldErrors.organizationId ? <p id="campaign-create-organization-error" role="alert" className="text-xs text-red-700">{createFieldErrors.organizationId}</p> : null}
                <input
                  value={form.name}
                  required
                  onChange={(event) => {
                    setForm((current) => ({ ...current, name: event.target.value }));
                    setCreateFieldErrors((current) => ({ ...current, name: undefined }));
                  }}
                  aria-label="Nome da campanha"
                  aria-invalid={Boolean(createFieldErrors.name)}
                  aria-describedby={createFieldErrors.name ? 'campaign-create-name-error' : undefined}
                  placeholder="Nome da campanha"
                  className="w-full rounded-2xl border border-ruah-100 px-4 py-3 text-sm outline-none focus:border-accent-gold"
                />
                {createFieldErrors.name ? <p id="campaign-create-name-error" role="alert" className="text-xs text-red-700">{createFieldErrors.name}</p> : null}
                <textarea
                  value={form.description}
                  required
                  onChange={(event) => {
                    setForm((current) => ({ ...current, description: event.target.value }));
                    setCreateFieldErrors((current) => ({ ...current, description: undefined }));
                  }}
                  aria-label="Objetivo e mensagem da campanha"
                  aria-invalid={Boolean(createFieldErrors.description)}
                  aria-describedby={createFieldErrors.description ? 'campaign-create-description-error' : undefined}
                  placeholder="Objetivo e mensagem"
                  rows={4}
                  className="w-full rounded-2xl border border-ruah-100 px-4 py-3 text-sm outline-none focus:border-accent-gold"
                />
                {createFieldErrors.description ? <p id="campaign-create-description-error" role="alert" className="text-xs text-red-700">{createFieldErrors.description}</p> : null}
                <p id="campaign-date-window-help" className="text-xs text-ruah-500">
                  A vitrine publica fica disponivel durante todo o periodo, incluindo as datas inicial e final, no fuso operacional da UseRuah.
                </p>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <input
                    value={form.budget}
                    onChange={(event) => setForm((current) => ({ ...current, budget: Number(event.target.value) }))}
                    type="number"
                    min={0}
                    placeholder="Budget"
                    className="w-full rounded-2xl border border-ruah-100 px-4 py-3 text-sm outline-none focus:border-accent-gold"
                  />
                  <input
                    value={form.progressivePriceRule}
                    required
                    onChange={(event) => {
                      setForm((current) => ({ ...current, progressivePriceRule: event.target.value }));
                      setCreateFieldErrors((current) => ({ ...current, progressivePriceRule: undefined }));
                    }}
                    aria-label="Regra progressiva de preço"
                    aria-invalid={Boolean(createFieldErrors.progressivePriceRule)}
                    aria-describedby={createFieldErrors.progressivePriceRule ? 'campaign-create-price-rule-error' : undefined}
                    placeholder="Regra progressiva"
                    className="w-full rounded-2xl border border-ruah-100 px-4 py-3 text-sm outline-none focus:border-accent-gold"
                  />
                  {createFieldErrors.progressivePriceRule ? <p id="campaign-create-price-rule-error" role="alert" className="text-xs text-red-700">{createFieldErrors.progressivePriceRule}</p> : null}
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <label htmlFor="campaign-starts-at" className="flex flex-col gap-2 text-xs font-semibold text-ruah-600">
                    Início da campanha
                    <input
                      id="campaign-starts-at"
                      aria-describedby="campaign-date-window-help"
                      value={form.startsAt}
                      onChange={(event) => setForm((current) => ({ ...current, startsAt: event.target.value }))}
                      type="date"
                      className="w-full rounded-2xl border border-ruah-100 px-4 py-3 text-sm outline-none focus:border-accent-gold"
                    />
                  </label>
                  <label htmlFor="campaign-ends-at" className="flex flex-col gap-2 text-xs font-semibold text-ruah-600">
                    Último dia da campanha
                    <input
                      id="campaign-ends-at"
                      aria-describedby="campaign-date-window-help"
                      value={form.endsAt}
                      onChange={(event) => setForm((current) => ({ ...current, endsAt: event.target.value }))}
                      type="date"
                      className="w-full rounded-2xl border border-ruah-100 px-4 py-3 text-sm outline-none focus:border-accent-gold"
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={submitting || actionsNeedReconciliation || mutationInProgress}
                  className="w-full rounded-2xl bg-ruah-950 px-4 py-3 text-[10px] font-bold uppercase tracking-[0.12em] text-white disabled:opacity-50"
                >
                  {submitting ? 'Criando...' : 'Criar rascunho'}
                </button>
              </form>
            </article>

            <article className="bg-white border border-ruah-100 rounded-3xl p-6 space-y-3">
              <h2 className="text-base font-semibold text-ruah-950 inline-flex items-center gap-2">
                <ShieldAlert size={16} className="text-accent-gold" /> Governanca
              </h2>
              <p className="text-sm text-ruah-500">
                Campanha sai daqui em rascunho, pode ganhar vitrine vinculada com `CatalogItem` publicado e depois segue para `pending_review`. A ativacao final continua condicionada a moderacao e impacto sensivel.
              </p>
              {selectedCampaign ? (
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ruah-500">
                  {selectedCampaign.status === 'active'
                    ? 'Campanha ativa fica com vitrine congelada para evitar mudanca silenciosa de oferta.'
                    : 'Vitrine so e editavel em rascunho, rejeicao ou pausa.'}
                </p>
              ) : null}
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ruah-500">
                A decisao final acontece na governanca cross-role. Aqui o owner acompanha status, devolutiva e proximo reenvio sem depender da rota administrativa.
              </p>
            </article>
          </aside>
        </div>
      </section>
      </main>
    </>
  );
}
