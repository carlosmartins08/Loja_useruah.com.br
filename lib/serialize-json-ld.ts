/** Serialize JSON-LD safely inside an HTML script element. */
export function serializeJsonLd(value: unknown): string {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) return 'null';

  return serialized.replace(/</g, `${String.fromCharCode(92)}u003c`);
}
