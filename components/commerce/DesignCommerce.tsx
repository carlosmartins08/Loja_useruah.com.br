'use client';

import React from 'react';
import Link from 'next/link';
import type { ExperimentalGrid } from '@/lib/storefront-view-models';
import { resolveProductVariant, type VariantResolution } from '@/lib/product-variant-resolution';
import { offerPrice } from '@/lib/use-offer-clock';
import { AppImage } from '@/components/shared/AppImage';
import { ProductArtworkFallback } from '@/components/shared/ProductArtworkFallback';
import { isProductMockupPlaceholder } from '@/lib/product-artwork';
import { getProductStageTone } from '@/lib/product-stage';

export { CartSummary, QuantityControls } from '@/components/commerce/KCart';

export const COLOR_SWATCHES: Record<string, string> = {
  'Off White': 'bg-[#F5F5F0]',
  'Preto Ruah': 'bg-[#1A1A1A]',
  'Terra Cota': 'bg-[#A45C40]',
  Areia: 'bg-[#D8C2A8]',
  Branco: 'bg-[#FAFAFA]',
  Preto: 'bg-[#1A1A1A]',
  Preta: 'bg-[#222326]',
};

export function VariantControls({
  grid, id = grid.catalogItemId, colors = [...new Set(grid.variants.map(row => row.color))],
  color, sizeId, onColorChange, onSizeChange, renderActions,
}: {
  grid: ExperimentalGrid;
  id?: string;
  colors?: string[];
  color: string;
  sizeId: string | null;
  onColorChange: (color: string) => void;
  onSizeChange: (size: string) => void;
  renderActions?: (selection: VariantResolution | undefined, expired: boolean) => React.ReactNode;
}) {
  const now = grid.nowMs;
  const soldOutId = `sold-out-size-${id}`;
  const rows = grid.variants.filter(row => row.color === color);
  const row = rows.find(option => option.sizeId === sizeId) ?? rows[0];
  const selection = row && resolveProductVariant(grid, {
    catalogItemId: id, colorId: row.colorId, sizeId: row.sizeId,
  });
  const soldOut = rows.filter(option => !option.inStock && now < option.expiresAtMs).map(option => option.size);
  const buttonClass = (pressed: boolean) =>
    'min-w-12 min-h-12 flex items-center justify-center gap-2 px-3 rounded-xl border text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 ' +
    (pressed ? 'bg-ruah-950 text-white border-ruah-950 shadow-lg' : 'bg-white text-ruah-950 border-ruah-100 hover:border-accent-gold');

  return (
    <div className="commerce-variants lg:col-span-3 min-w-0 flex flex-col gap-4 lg:gap-6 text-ruah-950">
      <fieldset>
        <legend className="mb-3 text-xs font-semibold uppercase tracking-[0.12em]">Cor</legend>
        <div className="flex flex-wrap gap-3">
          {colors.map(option => (
            <button key={option} type="button" aria-pressed={color === option} onClick={() => onColorChange(option)}
              className={buttonClass(color === option)}>
              <span className={`w-3 h-3 rounded-full border border-current ${COLOR_SWATCHES[option]}`} />
              {option}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-3 text-xs font-semibold uppercase tracking-[0.12em]">Tamanho</legend>
        <div className="flex flex-wrap gap-3">
          {rows.map(option => (
            <button key={option.sizeId} type="button" aria-pressed={row.sizeId === option.sizeId}
              aria-describedby={option.inStock || now >= option.expiresAtMs ? undefined : soldOutId}
              className={buttonClass(row.sizeId === option.sizeId)} onClick={() => onSizeChange(option.sizeId)}>
              {option.size}
            </button>
          ))}
        </div>
        {soldOut.length > 0 && (
          <p id={soldOutId} className="mt-2 text-sm text-ruah-700">Sem estoque em {color} · {soldOut.join(', ')}</p>
        )}
      </fieldset>
      {selection && selection.status !== 'rejected' ? (
        <div role="status" aria-atomic="true" data-variant-id={selection.variantId} data-sku={selection.sku}
          className="rounded-3xl border border-ruah-100 bg-white p-5">
          <p className="text-sm font-semibold">{color} · {row.size}</p>
          <p className="mt-1 font-mono text-xs break-all">SKU {selection.sku}</p>
          <p className="mt-4 text-lg font-semibold">
            {now >= row.expiresAtMs ? 'Oferta expirada' : selection.status === 'sold_out' ? 'Esgotado' : 'Disponível'}
          </p>
          {now < row.expiresAtMs && selection.status === 'available' && (
            <p className="font-serif text-3xl">{offerPrice(row.unitPriceCents)}</p>
          )}
        </div>
      ) : <p role="status">Seleção indisponível</p>}
      {renderActions?.(selection, !row || now >= row.expiresAtMs)}
    </div>
  );
}

interface CardProps {
  name: string;
  image: string;
  href?: string;
  category?: string;
  badge?: string;
  hoverImage?: string;
  grid?: ExperimentalGrid;
  children?: React.ReactNode;
}

export function Card({ name, image, href, category, badge, hoverImage, grid, children }: CardProps) {
  const now = grid?.nowMs ?? 0;
  const current = grid?.variants.filter(row => now < row.expiresAtMs);
  const available = current?.find(row => row.inStock);
  const [imageFailed, setImageFailed] = React.useState(false);
  const stage = getProductStageTone(image);
  const useEditorialArtwork = isProductMockupPlaceholder(image) || isProductMockupPlaceholder(hoverImage ?? image);
  const title = (
    <h3 className="font-bold text-base text-ruah-950 group-hover:text-accent-gold transition-colors tracking-tight">
      {name}
    </h3>
  );
  const frameClass = `commerce-card-frame block relative aspect-[3/4] rounded-[2.5rem] overflow-hidden mb-6 border shadow-subtle group-hover:shadow-xl transition-all duration-700 ${stage.frameClassName}`;
  const media = (
    <>
      {badge && (
        <div className="absolute top-6 left-6 z-20">
          <span className="px-4 py-1.5 bg-accent-gold text-white text-xs font-semibold uppercase tracking-[0.1em] rounded-full shadow-lg">
            {badge}
          </span>
        </div>
      )}
      <div className={`absolute inset-0 ${stage.glowClassName}`} />
      <div className={`absolute inset-[7%] rounded-[2rem] ${stage.surfaceClassName}`} />
      {useEditorialArtwork || imageFailed ? <ProductArtworkFallback title={name} subtitle={category ?? ""} src={image} compact /> : null}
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
    </>
  );
  return (
    <div className="commerce-card group">
      {href ? (
        <Link href={href} aria-label={`Ver detalhes de ${name}`} className={frameClass} style={{ position: 'relative' }}>
          {media}
          <div className="absolute bottom-6 left-6 z-10">
            <span className="px-4 py-2 bg-white/90 backdrop-blur-md text-xs font-semibold uppercase tracking-[0.08em] text-ruah-950 rounded-full border border-white/20">
              Ver Detalhes
            </span>
          </div>
        </Link>
      ) : <div className={frameClass}>{media}</div>}
      <div className="px-2">
        <div className="flex justify-between items-start mb-4 uppercase">
          {href ? <Link href={href} className="block">{title}</Link> : title}
        </div>
        {grid ? (
          <div className="flex flex-col gap-2 text-sm text-ruah-950">
            <p>{[...new Set(grid.variants.map(row => row.color))].join(' · ')}</p>
            <p role="status" className="font-semibold">
              {available ? offerPrice(available.unitPriceCents) : current?.length ? 'Esgotado' : 'Oferta expirada'}
            </p>
            <p>Compra pausada</p>
          </div>
        ) : children}
      </div>
    </div>
  );
}
