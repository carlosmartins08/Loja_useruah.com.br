import Link from 'next/link';
import { ProductCard } from '@/components/commerce/ProductCard';
import { isVisualRuntime, catalogFailure, CatalogUnavailable } from '@/components/shop/VisualCatalog';
import { getCategorySlug } from '@/components/category/category-data';
import { HomePage } from '@/components/home/HomePage';
import { getPublishedShopProducts } from '@/lib/shop-products';

// The storefront reads live published catalog data; never freeze an empty CI catalog into a static homepage.
export const dynamic = 'force-dynamic';

export default async function Page() {
  const catalog = await getPublishedShopProducts().catch(catalogFailure);
  if (!catalog) return <CatalogUnavailable />;
  const { products } = catalog;
  if (isVisualRuntime()) {
    return (
      <main className="bg-ruah-50 text-ruah-950">
        <div className="section-container grid items-center gap-8 py-10 md:grid-cols-2 md:py-16">
          <div className="space-y-5">
            <h1 className="font-serif text-4xl italic md:text-6xl">Moda cristã com propósito</h1>
            <p>Explore as cores e os tamanhos da coleção. Preços e estoque simulados, sem venda.</p>
            <Link href="/shop" className="inline-flex min-h-11 items-center rounded-xl bg-ruah-950 px-5 text-white">
              Ver vitrine
            </Link>
          </div>
          <div className="mx-auto w-full max-w-sm">
            {products.length ? <ProductCard {...products[0]} /> : <p>Nenhuma peça publicada nesta vitrine.</p>}
          </div>
        </div>
      </main>
    );
  }
  const featuredProducts = products.slice(0, 4);
  const categoryMap = new Map<string, { name: string; image: string; link: string }>();

  for (const product of products) {
    if (categoryMap.has(product.category)) continue;
    categoryMap.set(product.category, {
      name: product.category,
      image: product.image,
      link: `/category/${getCategorySlug(product.category)}`,
    });
    if (categoryMap.size >= 3) break;
  }

  return <HomePage featuredCategories={Array.from(categoryMap.values())} featuredProducts={featuredProducts} />;
}
