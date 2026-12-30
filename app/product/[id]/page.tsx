import { isVisualRuntime, catalogFailure, CatalogUnavailable } from '@/components/shop/VisualCatalog';
import { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ProductPageView } from '@/components/product/ProductPageView';
import { getProductPageQuery, getPublishedProductPageData } from '@/lib/product-page-query';
import { createPublicPageMetadata } from '@/lib/seo/metadata';

interface ProductPageParams {
  id: string;
}

export async function generateMetadata({ params }: { params: Promise<ProductPageParams> }): Promise<Metadata> {
  if (isVisualRuntime()) return { title: 'Produto experimental' };
  const { id } = await params;
  const current = await getPublishedProductPageData(id);
  if (!current) {
    return {
      title: 'Produto não encontrado',
      description: 'Este produto não está publicado no catálogo.',
    };
  }

  return createPublicPageMetadata({
    title: current.product.name,
    description: `Descubra ${current.product.name} no catálogo UseRuah.`,
    path: `/product/${encodeURIComponent(id)}`,
    image: current.product.image,
  });
}

export default async function ProductPage(props: {
  params: Promise<ProductPageParams>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = (await props.searchParams) ?? {};
  const rawCampaignId = searchParams.campaignId;
  const campaignId = Array.isArray(rawCampaignId) ? rawCampaignId[0] : rawCampaignId;
  const { id } = await props.params;
  const result = await getProductPageQuery(id, campaignId).catch(catalogFailure);
  if (!result) return <CatalogUnavailable />;
  if (result.kind === 'not_found') notFound();
  if (result.kind === 'campaign_redirect') redirect(result.location);

  return (
    <ProductPageView
      product={result.product}
      jsonLd={result.jsonLd}
      recommendations={result.recommendations}
      campaignContext={result.campaignContext}
    />
  );
}
