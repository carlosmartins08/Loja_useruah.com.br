const DIMONA_DEFAULT_BASE_URL = 'https://admin.camisadimona.com.br';
const DIMONA_ALLOWED_HOSTNAME = 'admin.camisadimona.com.br';
const DIMONA_REQUEST_TIMEOUT_MS = 15_000;

export interface DimonaCreateOrderItem {
  name: string;
  sku: string;
  qty: number;
  dimona_sku_id: string;
  designs: string[];
  mocks?: string[];
}

export interface DimonaCreateOrderPayload {
  shipping_speed: 'pac' | 'sedex';
  order_id: string;
  customer_name: string;
  customer_email: string;
  items: DimonaCreateOrderItem[];
  webhook_url?: string;
  address?: {
    street: string;
    number: string;
    complement?: string;
    city: string;
    state: string;
    zipcode: string;
    neighborhood?: string;
    phone?: string;
    country: string;
  };
}

function getBaseUrl() {
  const base = process.env.DIMONA_API_BASE_URL?.trim();
  const resolvedBase = new URL(base && base.length > 0 ? base : DIMONA_DEFAULT_BASE_URL);

  if (resolvedBase.protocol !== 'https:') throw new Error('dimona_base_url_must_use_https');
  if (resolvedBase.hostname !== DIMONA_ALLOWED_HOSTNAME) throw new Error('dimona_base_url_host_not_allowed');
  if (resolvedBase.port) throw new Error('dimona_base_url_port_not_allowed');
  if (resolvedBase.username || resolvedBase.password || resolvedBase.search || resolvedBase.hash) {
    throw new Error('dimona_base_url_must_not_include_credentials_or_query');
  }

  return resolvedBase.toString().replace(/\/+$/, '');
}

function getApiKey() {
  const key = process.env.DIMONA_API_KEY?.trim();
  if (!key) throw new Error('dimona_api_key_missing');
  return key;
}

async function dimonaRequest(path: string, init?: RequestInit) {
  const apiKey = getApiKey();
  let response: Response;
  try {
    response = await fetch(`${getBaseUrl()}${path}`, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.timeout(DIMONA_REQUEST_TIMEOUT_MS),
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'api-key': apiKey,
        ...(init?.headers ?? {}),
      },
    });
  } catch (error) {
    const message = error instanceof Error && error.name === 'TimeoutError' ? 'provider_timeout' : 'provider_unavailable';
    return { ok: false, status: 0, payload: { message } };
  }

  const payload = await response
    .json()
    .catch(() => ({ message: 'invalid_json_response' })) as unknown;

  return { ok: response.ok, status: response.status, payload };
}

export async function dimonaCreateOrder(input: DimonaCreateOrderPayload) {
  return dimonaRequest('/api/v2/order', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function dimonaGetOrder(orderId: string) {
  return dimonaRequest(`/api/v2/order/${encodeURIComponent(orderId)}`, {
    method: 'GET',
  });
}

export async function dimonaGetOrderTracking(orderId: string) {
  return dimonaRequest(`/api/v2/order/${encodeURIComponent(orderId)}/tracking`, {
    method: 'GET',
  });
}

export async function dimonaPing() {
  return dimonaRequest('/api/v2/orders', { method: 'GET' });
}

