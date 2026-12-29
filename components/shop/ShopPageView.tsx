'use client';

import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Header } from '@/components/navigation/Header';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { ProductCard } from '@/components/commerce/ProductCard';
import { LayoutGrid, List, SlidersHorizontal } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { SHOP_CATEGORIES, SHOP_SEGMENTS, ShopCategory, ShopSegment } from '@/components/shop/shop-data';
import type { ShopProduct } from '@/lib/storefront-view-models';
import type { ShopCampaignContext, ShopCampaignSummary, ShopStorefrontState } from '@/lib/shop-products';

interface ShopPageViewProps {
  experimental?: boolean;
  products: ShopProduct[];
  campaignContext?: ShopCampaignContext | null;
  campaignSummary?: ShopCampaignSummary | null;
  storefrontState: ShopStorefrontState;
  storefrontMessage?: string | null;
  requestedCampaignId?: string;
}

export function ShopPageView({
  experimental = false,
  products,
  campaignContext,
  campaignSummary,
  storefrontState,
  storefrontMessage,
  requestedCampaignId,
}: ShopPageViewProps) {
  const searchParams = useSearchParams();
  const requestedCategory = searchParams.get('category');
  const requestedSegment = searchParams.get('segment');
  const activeCategory: ShopCategory = SHOP_CATEGORIES.includes(requestedCategory as ShopCategory)
    ? (requestedCategory as ShopCategory)
    : 'All';
  const activeSegment: ShopSegment = SHOP_SEGMENTS.some((segment) => segment.id === requestedSegment)
    ? (requestedSegment as ShopSegment)
    : 'All';
  const [showFilters, setShowFilters] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const campaignDisplay = campaignSummary ?? (campaignContext ? { ...campaignContext, isActive: true } : null);
  const hasExplicitCampaignIssue = storefrontState === 'inactive' || storefrontState === 'not_found';
  const hasCampaignEmptyState = storefrontState === 'empty';
  const showCatalogControls = !experimental && (storefrontState === 'default' || storefrontState === 'active' || storefrontState === 'empty');
  const heroEyebrow =
    storefrontState === 'inactive'
      ? 'Vitrine indisponível'
      : storefrontState === 'not_found'
      ? `Campanha não encontrada ${requestedCampaignId ?? ''}`.trim()
      : campaignDisplay
        ? `${campaignDisplay.isActive ? 'Campanha ativa' : 'Campanha indisponível'} ${campaignDisplay.campaignId}`
        : 'Coleção UseRuah 2026';
  const heroTitle =
    storefrontState === 'inactive' || storefrontState === 'not_found'
      ? 'CAMPANHA\nINDISPONÍVEL.'
      : campaignDisplay
        ? `${campaignDisplay.campaignName}\nEM CONTEXTO.`
        : 'O SOPRO \nDA ARTE.';
  const heroDescription =
    storefrontState === 'not_found'
      ? storefrontMessage ?? 'A campanha pedida não foi encontrada. Você pode seguir pelo catálogo geral.'
      : storefrontState === 'inactive'
        ? storefrontMessage ?? 'Esta vitrine está indisponível no momento. O catálogo geral continua acessível.'
        : campaignDisplay
          ? storefrontMessage ??
            `Esta vitrine mostra apenas os itens realmente vinculados a ${campaignDisplay.campaignName}. A regra ativa da campanha no momento é ${campaignDisplay.progressivePriceRule}.`
          : 'Produtos publicados para compra imediata, organizados pelas linhas e categorias realmente ativas no catálogo.';
  const manifestoTitle =
    storefrontState === 'inactive'
      ? 'Vitrine indisponível.'
      : storefrontState === 'not_found'
      ? 'Contexto perdido.'
      : campaignDisplay
        ? storefrontState === 'empty'
          ? 'Campanha sem vitrine publicada.'
          : 'Campanha com vitrine vinculada.'
        : 'Peças para vestir fé com forma.';
  const manifestoDescription =
    storefrontState === 'not_found'
      ? 'Quando a URL pública não encontra campanha real, a loja não deve fingir contexto. O caminho honesto é voltar ao catálogo.'
      : storefrontState === 'inactive'
        ? 'Esta vitrine está indisponível no momento. O catálogo geral continua acessível.'
        : campaignDisplay
          ? storefrontState === 'empty'
            ? 'A campanha está ativa, mas ainda não tem itens publicados vinculados. O visitante precisa ver estado vazio, não produto aleatório.'
            : 'Quando a campanha existe de verdade, a vitrine precisa respeitar o vínculo com o catálogo. Aqui não entra item solto fora do recorte aprovado.'
          : 'A loja precisa parecer coleção, não planilha. Esta vitrine equilibra volume, narrativa e descoberta para deixar o catálogo mais desejável.';

  const filteredProducts = useMemo(() => {
    let list = products;
    if (activeCategory !== 'All') list = list.filter((p) => p.category === activeCategory);
    if (activeSegment !== 'All') list = list.filter((p) => p.segment === activeSegment);
    return list;
  }, [activeCategory, activeSegment, products]);
  const availableCategoryCount = useMemo(
    () => new Set(filteredProducts.map((product) => product.category)).size,
    [filteredProducts]
  );
  const availableSegmentCount = useMemo(
    () => new Set(filteredProducts.map((product) => product.segment)).size,
    [filteredProducts]
  );
  const hasActiveFilters = activeCategory !== 'All' || activeSegment !== 'All';

  const updateFilters = (category: ShopCategory, segment: ShopSegment) => {
    const url = new URL(window.location.href);
    if (category === 'All') url.searchParams.delete('category');
    else url.searchParams.set('category', category);
    if (segment === 'All') url.searchParams.delete('segment');
    else url.searchParams.set('segment', segment);

    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    if (nextUrl !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.pushState(null, '', nextUrl);
    }
  };

  const clearFilters = () => {
    updateFilters('All', 'All');
  };

  return (
    <>
      {!experimental && <Header />}
      <main className={experimental ? "bg-white" : "bg-white min-h-screen page-header-offset"}>

      {experimental ? (
        <section className="bg-ruah-50 py-8 border-b border-ruah-100">
          <div className="section-container text-ruah-950">
            <h1 className="font-serif text-4xl italic">Vitrine experimental</h1>
            <p className="mt-3 text-sm">Abra a peça para consultar cores e tamanhos. Preços e estoque simulados, sem venda.</p>
          </div>
        </section>
      ) : (
      <section className="pt-12 pb-20 bg-white relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_12%_18%,rgba(197,160,89,0.12),transparent_32%),radial-gradient(circle_at_82%_12%,rgba(23,44,54,0.08),transparent_28%)]" />
        <div className="section-container relative z-10">
          <Breadcrumbs
            items={campaignDisplay ? [{ label: 'Coleção' }, { label: campaignDisplay.campaignName }] : [{ label: 'Coleção' }]}
            className="mb-12 text-accent-gold"
          />

          <div className="flex flex-col gap-16">
            <div className="layout-grid-media gap-12 lg:gap-16 items-end">
              <div className="lg:col-span-7">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-gold mb-6 block">
                  {heroEyebrow}
                </span>
                <h1 className="ur-type-display-xl leading-[0.88] uppercase mb-6 italic font-black text-ruah-950 opacity-95">
                  {heroTitle.split('\n').map((line, index) => (
                    <React.Fragment key={line}>
                      {line}
                      {index < heroTitle.split('\n').length - 1 ? <br /> : null}
                    </React.Fragment>
                  ))}
                </h1>
                <p className="text-sm font-medium text-ruah-500 max-w-xl leading-relaxed">
                  {heroDescription}
                </p>
                <div className="mt-10 flex flex-wrap gap-4">
                  <span className="rounded-full border border-ruah-100 bg-white/80 px-5 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-ruah-500 shadow-sm">Curadoria editorial</span>
                  <span className="rounded-full border border-ruah-100 bg-white/80 px-5 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-ruah-500 shadow-sm">
                    {campaignDisplay ? 'Coleção de campanha' : 'Compra imediata'}
                  </span>
                  <span className="rounded-full border border-ruah-100 bg-white/80 px-5 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-ruah-500 shadow-sm">Informações por produto</span>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="rounded-[3rem] border border-ruah-100 bg-white/90 p-8 lg:p-10 shadow-fancy backdrop-blur-sm">
                  <div className="flex flex-col gap-5">
                    <span className="tech-label text-accent-gold">Manifesto da coleção</span>
                    <h2 className="text-3xl font-serif italic uppercase leading-none text-ruah-950">{manifestoTitle}</h2>
                    <p className="text-sm font-medium leading-relaxed text-ruah-500">
                      {manifestoDescription}
                    </p>
                  </div>
                  <div className="mt-8 grid grid-cols-3 gap-4 border-t border-ruah-100 pt-6">
                    <div className="flex flex-col gap-2">
                      <span className="text-2xl font-serif italic font-black text-ruah-950">{filteredProducts.length}</span>
                      <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-ruah-400">Itens visíveis</span>
                    </div>
                    <div className="flex flex-col gap-2">
                      <span className="text-2xl font-serif italic font-black text-ruah-950">{availableCategoryCount}</span>
                      <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-ruah-400">Categorias ativas</span>
                    </div>
                    <div className="flex flex-col gap-2">
                      <span className="text-2xl font-serif italic font-black text-ruah-950">{availableSegmentCount}</span>
                      <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-ruah-400">Linhas ativas</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {SHOP_SEGMENTS.map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  aria-pressed={activeSegment === seg.id}
                  onClick={() => {
                    updateFilters(activeCategory, seg.id);
                  }}
                  className={`group p-8 rounded-[2.25rem] border-2 transition-all text-left flex flex-col gap-3 ${
                    activeSegment === seg.id ? 'border-ruah-950 bg-ruah-950 text-white shadow-fancy translate-y-[-4px]' : 'border-ruah-100 bg-white/85 shadow-sm hover:border-accent-gold hover:bg-ruah-50'
                  }`}
                >
                  <span className={`text-xs font-semibold uppercase tracking-[0.12em] ${activeSegment === seg.id ? 'text-accent-gold' : 'text-ruah-300'}`}>
                    {seg.id === 'All' ? 'Catálogo completo' : seg.id === 'Base' ? 'Linha essencial' : 'Linha autoral'}
                  </span>
                  <h3 className="text-xl font-serif italic uppercase leading-none">{seg.label}</h3>
                  <p className={`text-sm font-medium leading-relaxed ${activeSegment === seg.id ? 'text-white/70' : 'text-ruah-500'}`}>{seg.detail}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="absolute top-1/2 -right-[6vw] -translate-y-1/2 rotate-90 pointer-events-none opacity-[0.03]">
          <span className="text-[18vw] font-serif uppercase whitespace-nowrap text-ruah-950">Coleção</span>
        </div>
      </section>
      )}

      {showCatalogControls ? (
        <div className="bg-ruah-50/50 border-y border-ruah-100 py-6">
          <div className="section-container">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ruah-400 mb-3 md:hidden">Deslize para ver mais categorias</p>
            <div className="flex flex-nowrap md:flex-wrap gap-4 overflow-x-auto pb-4 md:pb-0 scrollbar-hide snap-x">
              {SHOP_CATEGORIES.map((cat) => (
                <button
                  type="button"
                  aria-pressed={activeCategory === cat}
                  key={cat}
                  onClick={() => updateFilters(cat, activeSegment)}
                  className={`px-8 py-3 rounded-full text-xs font-semibold uppercase tracking-[0.1em] transition-all whitespace-nowrap snap-start ${
                    activeCategory === cat ? 'bg-accent-gold text-white shadow-lg' : 'bg-white text-ruah-400 border border-ruah-100 hover:border-accent-gold hover:text-accent-gold'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {showCatalogControls ? (
        <div className="sticky top-[64px] z-sticky bg-white/95 backdrop-blur-md border-b border-ruah-100 py-3 shadow-sm transition-all duration-300">
          <div className="section-container flex justify-between items-center">
            <div className="flex items-center gap-8">
              <button type="button" aria-expanded={showFilters} aria-controls="shop-filter-panel" onClick={() => setShowFilters(!showFilters)} className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.1em] hover:text-accent-gold transition-colors text-ruah-950">
                <SlidersHorizontal size={14} className="text-accent-gold" />
                Filtros do catálogo
              </button>
              <div className="h-4 w-px bg-ruah-100 hidden sm:block" />
              <span className="text-xs font-mono text-ruah-500 hidden sm:block">{filteredProducts.length} produtos encontrados</span>
            </div>

            <div className="flex items-center gap-6">
              <div className="hidden md:flex items-center gap-2 border-r border-ruah-100 pr-6">
                <button type="button" aria-label="Visualizar em grade" aria-pressed={viewMode === 'grid'} onClick={() => setViewMode('grid')} className={`p-2 transition-colors rounded-lg ${viewMode === 'grid' ? 'bg-ruah-50 text-accent-gold' : 'text-ruah-300 hover:text-ruah-950 hover:bg-ruah-50'}`}>
                  <LayoutGrid size={16} />
                </button>
                <button type="button" aria-label="Visualizar em lista" aria-pressed={viewMode === 'list'} onClick={() => setViewMode('list')} className={`p-2 transition-colors rounded-lg ${viewMode === 'list' ? 'bg-ruah-50 text-accent-gold' : 'text-ruah-300 hover:text-ruah-950 hover:bg-ruah-50'}`}>
                  <List size={16} />
                </button>
              </div>
            </div>
          </div>
          <AnimatePresence>
            {showFilters && (
              <motion.div
                id="shop-filter-panel"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="section-container mt-3 pb-3"
              >
                <div className="rounded-2xl border border-ruah-100 bg-ruah-50/70 p-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div className="flex flex-wrap gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-ruah-400">Filtros ativos:</span>
                    <span className="px-3 py-1 rounded-full bg-white border border-ruah-100 text-[10px] font-bold uppercase tracking-[0.1em] text-ruah-700">Linha: {activeSegment}</span>
                    <span className="px-3 py-1 rounded-full bg-white border border-ruah-100 text-[10px] font-bold uppercase tracking-[0.1em] text-ruah-700">Categoria: {activeCategory}</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={clearFilters}
                      disabled={!hasActiveFilters}
                      className="px-4 py-2 rounded-xl border border-ruah-100 bg-white text-[10px] font-bold uppercase tracking-[0.1em] text-ruah-600 disabled:opacity-50 disabled:cursor-not-allowed hover:border-accent-gold hover:text-accent-gold transition-colors"
                    >
                      Limpar filtros
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : null}

      <section className={experimental ? 'py-8' : 'py-20'}>
        <div className="section-container">
          {hasExplicitCampaignIssue ? (
            <div className="rounded-[2rem] border border-ruah-100 bg-ruah-50/60 p-10 text-center flex flex-col items-center gap-5">
              <h2 className="text-2xl font-serif italic uppercase text-ruah-950">
                {storefrontState === 'not_found' ? 'Campanha não encontrada.' : 'Campanha indisponível.'}
              </h2>
              <p className="text-sm font-medium text-ruah-500 max-w-xl">{storefrontMessage}</p>
              <div className="flex gap-3">
                <a
                  href="/shop"
                  className="px-6 py-3 rounded-xl bg-ruah-950 text-white text-xs font-bold uppercase tracking-[0.1em] hover:bg-accent-gold transition-colors"
                >
                  Ver catálogo geral
                </a>
              </div>
            </div>
          ) : experimental && products.length === 0 ? (
            <p className="text-center">Nenhuma peça publicada nesta vitrine.</p>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-[2rem] border border-ruah-100 bg-ruah-50/60 p-10 text-center flex flex-col items-center gap-5">
              <h2 className="text-2xl font-serif italic uppercase text-ruah-950">Nenhum produto encontrado.</h2>
              <p className="text-sm font-medium text-ruah-500 max-w-xl">
                {storefrontMessage ??
                  (hasCampaignEmptyState
                    ? 'Esta campanha ainda não tem itens publicados vinculados.'
                    : campaignContext
                      ? 'Os filtros atuais esvaziaram o recorte desta campanha.'
                      : 'Tente outra combinação de filtros ou volte para o catálogo completo.')}
              </p>
              <div className="flex gap-3">
                <button
                  onClick={clearFilters}
                  className="px-6 py-3 rounded-xl bg-ruah-950 text-white text-xs font-bold uppercase tracking-[0.1em] hover:bg-accent-gold transition-colors"
                >
                  Limpar filtros
                </button>
              </div>
            </div>
          ) : (
            <div className={experimental ? 'grid gap-8 max-w-sm mx-auto' : viewMode === 'grid' ? 'layout-grid-catalog gap-y-16' : 'grid grid-cols-1 gap-y-16'}>
              <AnimatePresence mode="popLayout">
                {filteredProducts.map((product) => (
                  <motion.div key={product.id} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.4 }}>
                    <ProductCard {...product} campaignContext={campaignContext} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}

        </div>
      </section>
      </main>
    </>
  );
}


