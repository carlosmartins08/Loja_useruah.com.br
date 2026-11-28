export function isSafeInternalPath(value: string): boolean {
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return false;

  try {
    return new URL(value, 'https://internal.invalid').origin === 'https://internal.invalid';
  } catch {
    return false;
  }
}
