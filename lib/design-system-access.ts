/** A local launcher must opt in. No request header alone can enable the page. */
export function designSystemAccess(host: string | null) {
  if (process.env.NODE_ENV !== 'development' || process.env.USERUAH_04A !== undefined) return null;
  const mode = process.env.USERUAH_DS;
  if (mode !== undefined) {
    const sha = process.env.USERUAH_DS_SHA;
    if (host !== '127.0.0.1:3312' || (mode !== 'start' && mode !== 'work') ||
        process.env.USERUAH_C2 !== undefined || process.env.USERUAH_K !== undefined ||
        process.env.USERUAH_VISUAL !== undefined || process.env.USERUAH_DESIGN_VISUAL !== undefined ||
        process.env.DATABASE_URL !== undefined || process.env.AUTH_SESSION_SECRET !== undefined ||
        !sha || !/^[a-f0-9]{40}$/.test(sha)) return null;
    return { sha, working: mode === 'work', profile: 'preview' as const };
  }
  const sha = process.env.USERUAH_VISUAL_SHA;
  if (host !== '127.0.0.1:3311' || process.env.USERUAH_DESIGN_VISUAL !== '1' ||
      process.env.USERUAH_VISUAL !== '1' || process.env.USERUAH_C2 !== '1' || process.env.USERUAH_K !== '1' ||
      !sha || !/^[a-f0-9]{40}$/.test(sha)) return null;
  return { sha, working: false, profile: 'visual' as const };
}
