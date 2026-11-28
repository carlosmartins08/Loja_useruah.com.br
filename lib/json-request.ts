export type JsonRequestBody =
  | { ok: true; value: unknown }
  | { ok: false; reason: 'invalid_json' | 'payload_too_large' };

interface JsonRequestOptions {
  allowEmptyBody?: boolean;
}

export async function readJsonRequest(
  request: Request,
  maxBytes: number,
  options: JsonRequestOptions = {}
): Promise<JsonRequestBody> {
  const contentLength = request.headers.get('content-length');
  if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > maxBytes) {
    await request.body?.cancel().catch(() => undefined);
    return { ok: false, reason: 'payload_too_large' };
  }

  const reader = request.body?.getReader();
  if (!reader) {
    return options.allowEmptyBody ? { ok: true, value: undefined } : { ok: false, reason: 'invalid_json' };
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, reason: 'payload_too_large' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: 'invalid_json' };
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  if (totalBytes === 0 && options.allowEmptyBody) return { ok: true, value: undefined };

  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }
}

export function jsonRequestErrorResponse(reason: 'invalid_json' | 'payload_too_large') {
  return {
    error: reason === 'payload_too_large' ? 'payload_too_large' : 'validation_error',
    status: reason === 'payload_too_large' ? 413 : 422,
  } as const;
}
