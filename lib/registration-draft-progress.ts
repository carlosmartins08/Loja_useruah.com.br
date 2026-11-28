import type { RegistrationPersona } from '@/lib/registration-persona';

export type RegistrationProgressPersona = RegistrationPersona;

export interface RegistrationProgress {
  step: number;
  persona: RegistrationProgressPersona | null;
}

export const INITIAL_REGISTRATION_PROGRESS: RegistrationProgress = {
  step: 1,
  persona: null,
};

export function parseRegistrationProgress(raw: string | null): RegistrationProgress {
  if (!raw) return INITIAL_REGISTRATION_PROGRESS;

  try {
    const parsed = JSON.parse(raw) as { step?: unknown; persona?: unknown };
    const persona = parsed.persona === 'ALMA' || parsed.persona === 'FAROL' || parsed.persona === 'SOPRO'
      ? parsed.persona
      : null;
    if (parsed.step === 2 && !persona) return INITIAL_REGISTRATION_PROGRESS;
    return { step: parsed.step === 2 ? 2 : 1, persona };
  } catch {
    return INITIAL_REGISTRATION_PROGRESS;
  }
}

export function serializeRegistrationProgress(progress: RegistrationProgress): string | null {
  if (progress.step !== 1 && progress.step !== 2) return null;
  return JSON.stringify(progress);
}
