import { catalogFailure, CatalogUnavailable } from '@/components/shop/VisualCatalog';
import { ShopPageView } from '@/components/shop/ShopPageView';
import { getPublishedShopProducts } from '@/lib/shop-products';
import { createPublicPageMetadata } from '@/lib/seo/metadata';

export const metadata = createPublicPageMetadata({
  title: 'Loja de moda autoral cristã',
  description: 'Explore o catálogo publicado da UseRuah, com peças autorais, campanhas, fardamento e acessórios.',
  path: '/shop',
});

export const dynamic = 'force-dynamic';

export default async function ShopPage(props: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = (await props.searchParams) ?? {};
  const rawCampaignId = searchParams.campaignId;
  const campaignId = Array.isArray(rawCampaignId) ? rawCampaignId[0] : rawCampaignId;
  const catalog = await getPublishedShopProducts({ campaignId }).catch(catalogFailure);
  if (!catalog) return <CatalogUnavailable />;
  const { products, campaignContext, campaignSummary, storefrontState, message, requestedCampaignId } = catalog;

  return (
    <ShopPageView
      experimental={process.env.USERUAH_C2 === '1'}
      products={products}
      campaignContext={campaignContext}
      campaignSummary={campaignSummary}
      storefrontState={storefrontState}
      storefrontMessage={message}
      requestedCampaignId={requestedCampaignId}
    />
  );
}
