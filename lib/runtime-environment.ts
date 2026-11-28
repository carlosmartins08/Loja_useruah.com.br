function normalizeEnvironment(value: string | undefined) {
  return value?.trim().toLowerCase() ?? '';
}

export function isVercelPreviewEnvironment() {
  return normalizeEnvironment(process.env.VERCEL_ENV) === 'preview';
}

function isExternalBaseUrl(value: string | undefined) {
  if (!value?.trim()) return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && !['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  } catch {
    return false;
  }
}

export function isProductionLikeEnvironment() {
  const markedEnvironment = [
    process.env.NODE_ENV,
    process.env.APP_ENV,
    process.env.APP_ENVIRONMENT,
    process.env.DEPLOY_ENV,
    process.env.VERCEL_ENV,
  ].some((value) => {
    const normalized = normalizeEnvironment(value);
    return ['production', 'prod', 'hml', 'homolog', 'homologacao', 'staging', 'stage'].includes(normalized);
  });

  const externalBaseConfigured = [process.env.HML_BASE_URL, process.env.APP_BASE_URL, process.env.PUBLIC_APP_URL].some((value) =>
    isExternalBaseUrl(value)
  );

  return markedEnvironment || externalBaseConfigured;
}

export function isProductionLikeSessionEnvironment() {
  return isProductionLikeEnvironment() || isVercelPreviewEnvironment();
}
