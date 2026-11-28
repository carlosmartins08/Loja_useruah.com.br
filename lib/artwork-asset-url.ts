export function parseHttpsArtworkAssetUrl(value: unknown): URL | null {
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > 2048) return null;

  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null;

    const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
    const localHost =
      hostname === 'localhost' ||
      ['.localhost', '.local', '.internal', '.lan', '.home', '.corp'].some((suffix) => hostname.endsWith(suffix));
    const ipLiteral = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) || (hostname.startsWith('[') && hostname.endsWith(']'));
    if (!hostname.includes('.') || localHost || ipLiteral) return null;

    return url;
  } catch {
    return null;
  }
}
