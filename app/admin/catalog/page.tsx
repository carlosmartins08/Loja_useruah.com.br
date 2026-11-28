import AdminCatalogPage from '@/components/admin/catalog/AdminCatalogPage';
import { isProductionLikeEnvironment, isVercelPreviewEnvironment } from '@/lib/runtime-environment';

export default function CatalogPage() {
  return <AdminCatalogPage allowSeed={!isProductionLikeEnvironment() && !isVercelPreviewEnvironment()} />;
}
