'use client';

import React from 'react';
import { AppImage } from '@/components/shared/AppImage';
import { ProductArtworkFallback } from '@/components/shared/ProductArtworkFallback';
import { isProductMockupPlaceholder } from '@/lib/product-artwork';
import { getProductStageTone } from '@/lib/product-stage';
import { Plus, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import { composeCampaignPrice } from '@/lib/campaign-pricing';
import { offerPrice, useOfferClock } from '@/lib/use-offer-clock';
import type { ExperimentalGrid } from '@/lib/storefront-view-models';
import type { ShopCampaignContext } from '@/lib/shop-products';

interface ProductCardProps {
  id: string;
  name: string;
  productionDays?: number;
  category: string;
  price: number;
  basePrice?: number;
  image: string;
  hoverImage?: string;
  badge?: string;
  variantId?: string;
  variantLabel?: string;
  purchaseEnabled: boolean;
  experimentalGrid?: ExperimentalGrid;
  pricingPolicyMinPrice?: number;
  campaignContext?: ShopCampaignContext | null;
}

export function ProductCard({
  id,
  name,
  productionDays,
  category,
  price,
  basePrice,
  image,
  hoverImage,
  badge,
  variantId,
  variantLabel,
  purchaseEnabled: enabled,
  experimentalGrid,
  pricingPolicyMinPrice,
  campaignContext,
}: ProductCardProps) {
  const { addToCart } = useCart();
  const purchaseEnabled = enabled && !experimentalGrid;
  const now = useOfferClock(experimentalGrid);
  const current = experimentalGrid?.variants.filter(row => now < row.expiresAtMs);
  const available = current?.find(row => row.inStock);
  const [isAdded, setIsAdded] = React.useState(false);
  const [imageFailed, setImageFailed] = React.useState(false);
  const stage = getProductStageTone(image);
  const useEditorialArtwork = isProductMockupPlaceholder(image) || isProductMockupPlaceholder(hoverImage ?? image);
  const resolvedBasePrice = basePrice ?? price;
  const resolvedVariantId = variantId ?? 'default';
  const resolvedVariantLabel = variantLabel ?? 'Padrão';
  const linePrice = composeCampaignPrice({
    baseUnitPrice: resolvedBasePrice,
    quantity: 1,
    progressivePriceRule: campaignContext?.progressivePriceRule,
    minUnitPrice: pricingPolicyMinPrice,
  });
  const detailHref = campaignContext ? `/product/${id}?campaignId=${campaignContext.campaignId}` : `/product/${id}`;

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!purchaseEnabled) return;
    
    addToCart({
      id,
      variantId: resolvedVariantId,
      variantLabel: resolvedVariantLabel,
      name,
      price: linePrice.effectiveUnitPrice,
      basePrice: resolvedBasePrice,
      image,
      quantity: 1,
      category,
      productionDays,
      productionDaysOrigin: productionDays === undefined ? undefined : 'merchandising',
      pricingPolicyMinPrice,
      campaignId: campaignContext?.campaignId,
      campaignName: campaignContext?.campaignName,
      campaignProgressivePriceRule: campaignContext?.progressivePriceRule,
      organizationId: campaignContext?.organizationId,
      customSpecs: {
        variantId: resolvedVariantId,
        variantLabel: resolvedVariantLabel,
      },
    });
    
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 2000);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className="group"
    >
      <Link
        href={detailHref}
        aria-label={`Ver detalhes de ${name}`}
        className={`block relative aspect-[3/4] rounded-[2.5rem] overflow-hidden mb-6 border shadow-subtle group-hover:shadow-xl transition-all duration-700 ${stage.frameClassName}`}
        style={{ position: 'relative' }}
      >
        {badge && (
          <div className="absolute top-6 left-6 z-20">
            <span className="px-4 py-1.5 bg-accent-gold text-white text-xs font-semibold uppercase tracking-[0.1em] rounded-full shadow-lg">
              {badge}
            </span>
          </div>
        )}
        <div className={`absolute inset-0 ${stage.glowClassName}`} />
        <div className={`absolute inset-[7%] rounded-[2rem] ${stage.surfaceClassName}`} />
        {useEditorialArtwork || imageFailed ? <ProductArtworkFallback title={name} subtitle={category} src={image} compact /> : null}
        {!useEditorialArtwork ? (
          <>
            <AppImage context="content-banner"
              src={image}
              alt={name}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
              className={`${imageFailed ? 'hidden ' : ''}${stage.imageClassName} transition-all duration-1000 group-hover:scale-110 group-hover:opacity-0`}
              onError={() => setImageFailed(true)}
            />
            <AppImage context="content-banner"
              src={hoverImage ?? image}
              alt={`${name} detail`}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
              className={`${imageFailed ? 'hidden ' : ''}${stage.imageClassName} transition-all duration-1000 scale-110 opacity-0 group-hover:opacity-100 group-hover:scale-100`}
              onError={() => setImageFailed(true)}
            />
          </>
        ) : null}
        
        <div className="absolute bottom-6 left-6 z-10">
          <span className="px-4 py-2 bg-white/90 backdrop-blur-md text-xs font-semibold uppercase tracking-[0.08em] text-ruah-950 rounded-full border border-white/20">
            Ver Detalhes
          </span>
        </div>
      </Link>

      <div className="px-2">
        <div className="flex justify-between items-start mb-4 uppercase">
          <Link href={detailHref} className="block">
            <h3 className="font-bold text-base text-ruah-950 group-hover:text-accent-gold transition-colors tracking-tight">
              {name}
            </h3>
          </Link>
        </div>
        {experimentalGrid ? (
          <div className="flex flex-col gap-2 text-sm text-ruah-950">
            <p>{[...new Set(experimentalGrid.variants.map(row => row.color))].join(' · ')}</p>
            <p role="status" className="font-semibold">
              {available ? offerPrice(available.unitPriceCents) : current?.length ? 'Esgotado' : 'Oferta expirada'}
            </p>
            <p>Compra pausada</p>
          </div>
        ) : (
        <div className="flex items-center justify-between gap-4">
           <div className="flex items-center gap-4">
             <span className="font-mono text-sm font-bold text-accent-gold">R$ {linePrice.effectiveUnitPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
             {linePrice.perUnitDelta > 0 && (
               <span className="text-xs text-ruah-400 font-semibold tracking-[0.08em] line-through">
                 R$ {resolvedBasePrice.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
               </span>
             )}
           </div>
           
           <motion.button
             type="button"
             disabled={!purchaseEnabled}
             onClick={handleAddToCart}
             aria-label={purchaseEnabled ? `Adicionar ${name} à sacola` : `Compra de ${name} indisponível até o mapeamento de SKU`}
             whileTap={purchaseEnabled ? { scale: 0.95 } : undefined}
             className={`px-4 py-2 rounded-full text-xs font-semibold uppercase tracking-[0.08em] transition-all flex items-center gap-2 ${
               isAdded 
               ? 'bg-green-500 text-white' 
               : purchaseEnabled
                 ? 'bg-ruah-25 text-ruah-950 hover:bg-ruah-950 hover:text-white border border-ruah-100'
                 : 'bg-ruah-25 text-ruah-400 border border-ruah-100 cursor-not-allowed opacity-60'
             }`}
           >
             <AnimatePresence mode="wait">
               {isAdded ? (
                 <motion.div 
                   key="added" 
                   initial={{ opacity: 0, x: 5 }} 
                   animate={{ opacity: 1, x: 0 }} 
                   exit={{ opacity: 0, x: -5 }}
                   className="flex items-center gap-2"
                 >
                   <Check size={12} />
                   <span>Adicionado</span>
                 </motion.div>
               ) : (
                 <motion.div 
                   key="add"
                   initial={{ opacity: 0, x: -5 }} 
                   animate={{ opacity: 1, x: 0 }} 
                   exit={{ opacity: 0, x: 5 }}
                   className="flex items-center gap-2"
                 >
                   {purchaseEnabled ? <Plus size={12} /> : null}
                   <span>{purchaseEnabled ? 'Adicionar à sacola' : 'Compra pausada'}</span>
                 </motion.div>
               )}
             </AnimatePresence>
           </motion.button>
        </div>
        )}
      </div>
    </motion.div>
  );
}




