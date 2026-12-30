import { isKRuntime } from '@/lib/k-runtime';
import { RetryCatalog } from '@/components/shop/RetryCatalog';

export function isVisualRuntime() {
  return process.env.USERUAH_VISUAL === '1' && process.env.USERUAH_04A === undefined && isKRuntime();
}

export function catalogFailure(error: unknown) {
  if (!isVisualRuntime()) throw error;
  // Keep database diagnostics out of the development overlay and response.
  console.error('visual_catalog_read_failed');
  return null;
}

export function CatalogUnavailable() {
  return (
    <main className="section-container space-y-4 py-12 text-ruah-950">
      <h1 className="font-serif text-4xl italic">Catálogo indisponível</h1>
      <p role="alert">Não foi possível consultar o catálogo. Confira se o MySQL local está ativo e tente novamente.</p>
      <RetryCatalog />
    </main>
  );
}
