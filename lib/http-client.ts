export class HttpRequestError extends Error {
  status: number;
  url: string;
  method: string;
  body: HttpErrorBody | null;

  constructor(method: string, url: string, status: number, body: HttpErrorBody | null = null) {
    super(`${method} ${url} failed with ${status}`);
    this.status = status;
    this.url = url;
    this.method = method;
    this.body = body;
  }
}

export interface HttpErrorBody {
  error?: string;
  detail?: string;
  currentStatus?: string;
  missingFields?: string[];
}

async function createHttpRequestError(response: Response, method: string, url: string) {
  let body: HttpErrorBody | null = null;
  try {
    const value: unknown = await response.json();
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const row = value as Record<string, unknown>;
      body = {
        ...(typeof row.error === 'string' ? { error: row.error } : {}),
        ...(typeof row.detail === 'string' ? { detail: row.detail } : {}),
        ...(typeof row.currentStatus === 'string' ? { currentStatus: row.currentStatus } : {}),
        ...(Array.isArray(row.missingFields) && row.missingFields.every((field) => typeof field === 'string')
          ? { missingFields: row.missingFields }
          : {}),
      };
    }
  } catch {
    // Error responses may be empty or non-JSON; status handling remains available.
  }
  return new HttpRequestError(method, url, response.status, body);
}

export async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, method: 'GET' });
  if (!response.ok) {
    throw await createHttpRequestError(response, 'GET', url);
  }
  return (await response.json()) as T;
}

export async function postJson<T>(url: string, body?: unknown, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(init?.headers ?? {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw await createHttpRequestError(response, 'POST', url);
  }
  return (await response.json()) as T;
}

export async function patchJson<T>(url: string, body?: unknown, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    method: 'PATCH',
    headers: {
      'content-type': 'application/json',
      ...(init?.headers ?? {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw await createHttpRequestError(response, 'PATCH', url);
  }
  return (await response.json()) as T;
}

export async function deleteJson<T>(url: string, body?: unknown, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    method: 'DELETE',
    headers: {
      'content-type': 'application/json',
      ...(init?.headers ?? {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw await createHttpRequestError(response, 'DELETE', url);
  }
  return (await response.json()) as T;
}
