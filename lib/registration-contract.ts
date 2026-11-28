import type { RegistrationPersona } from '@/lib/registration-persona';
import { hasOnlyKeys } from '@/lib/object-validation';

export const MAX_REGISTRATION_BODY_BYTES = 16 * 1024;
export const MAX_REGISTRATION_FULL_NAME_LENGTH = 200;
export const MAX_REGISTRATION_PASSWORD_LENGTH = 1024;

export const REGISTRATION_DRAFT_TEXT_FIELDS = [
  'fullName', 'email', 'phone', 'cpf', 'interest', 'institutionName', 'cnpj', 'communitySize',
  'leaderName', 'whatsapp', 'artisticName', 'creativeEmail', 'portfolioUrl', 'manifesto',
] as const;

const REGISTRATION_DRAFT_TEXT_FIELD_SET = new Set<string>(REGISTRATION_DRAFT_TEXT_FIELDS);
const REGISTRATION_DRAFT_FORMATTED_MAX_LENGTHS: Record<string, number> = {
  email: 254,
  creativeEmail: 254,
  phone: 15,
  whatsapp: 15,
  cpf: 14,
  cnpj: 18,
};
const REGISTRATION_FIELDS = ['persona', 'fullName', 'email', 'termsAccepted', 'draft'] as const;

function onlyDigits(value: string) {
  return value.replace(/\D/g, '');
}

function isOptionalEmail(value: string) {
  return value.trim().length === 0 || (value.trim().length <= 254 && isValidEmail(value));
}

function isOptionalPhone(value: string) {
  if (value.trim().length === 0) return true;
  const digitCount = onlyDigits(value).length;
  return /^[\d()\s-]+$/.test(value) && digitCount >= 10 && digitCount <= 11;
}

function isOptionalCpf(value: string) {
  if (value.trim().length === 0) return true;
  return /^[\d.\-\s]+$/.test(value) && onlyDigits(value).length === 11;
}

function isOptionalCnpj(value: string) {
  if (value.trim().length === 0) return true;
  return /^[\d./\-\s]+$/.test(value) && onlyDigits(value).length === 14;
}

function isOptionalUrl(value: string) {
  if (value.trim().length === 0) return true;
  return isValidPortfolioUrl(value);
}

export function isValidPortfolioUrl(value: string) {
  try {
    const url = new URL(value.trim());
    return (
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      url.hostname.length > 0 &&
      url.username.length === 0 &&
      url.password.length === 0
    );
  } catch {
    return false;
  }
}

function hasValidPersonaDraftFormats(persona: RegistrationPersona, draft: Record<string, unknown>) {
  const text = (field: string) => typeof draft[field] === 'string' ? draft[field] as string : '';

  if (persona === 'ALMA') {
    return isOptionalEmail(text('email')) && isOptionalPhone(text('phone')) && isOptionalCpf(text('cpf'));
  }
  if (persona === 'FAROL') {
    return isOptionalEmail(text('email')) && isOptionalPhone(text('whatsapp')) && isOptionalCnpj(text('cnpj'));
  }
  return isOptionalEmail(text('creativeEmail')) && isOptionalUrl(text('portfolioUrl'));
}

export interface RegistrationPayload {
  persona: RegistrationPersona;
  fullName: string;
  email: string;
  password: string;
  termsAccepted: boolean;
  draft: Record<string, unknown>;
}

export interface RegistrationUpdatePayload {
  persona: RegistrationPersona;
  fullName: string;
  email: string;
  termsAccepted: boolean;
  draft: Record<string, unknown>;
}

export function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function canonicalizeRegistrationDraft(draft: Record<string, unknown>, termsAccepted: boolean) {
  return { ...draft, termsAccepted };
}

export function isValidRegistrationPayload(payload: unknown): payload is RegistrationPayload {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  const body = payload as Record<string, unknown>;
  if (!hasOnlyKeys(body, [...REGISTRATION_FIELDS, 'password'])) return false;
  if (!isValidRegistrationFields(body)) return false;
  if (typeof body.password !== 'string' || body.password.length < 6 || body.password.length > MAX_REGISTRATION_PASSWORD_LENGTH) return false;
  return true;
}

export function isValidRegistrationUpdatePayload(payload: unknown): payload is RegistrationUpdatePayload {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  const body = payload as Record<string, unknown>;
  if (!hasOnlyKeys(body, REGISTRATION_FIELDS)) return false;
  return isValidRegistrationFields(body);
}

function isValidRegistrationFields(body: Record<string, unknown>) {
  if (body.persona !== 'ALMA' && body.persona !== 'FAROL' && body.persona !== 'SOPRO') return false;
  if (
    typeof body.fullName !== 'string' ||
    body.fullName.trim().length < 3 ||
    body.fullName.trim().length > MAX_REGISTRATION_FULL_NAME_LENGTH
  ) return false;
  if (typeof body.email !== 'string' || body.email.trim().length > 254 || !isValidEmail(body.email)) return false;
  if (typeof body.termsAccepted !== 'boolean') return false;
  if (typeof body.draft !== 'object' || body.draft === null || Array.isArray(body.draft)) return false;

  const hasValidDraftShape = Object.entries(body.draft).every(([key, value]) => {
    if (key === 'termsAccepted') return typeof value === 'boolean';
    if (!REGISTRATION_DRAFT_TEXT_FIELD_SET.has(key) || typeof value !== 'string') return false;
    const isNameField = key === 'fullName' || key === 'leaderName' || key === 'artisticName';
    const maxLength = isNameField ? MAX_REGISTRATION_FULL_NAME_LENGTH : REGISTRATION_DRAFT_FORMATTED_MAX_LENGTHS[key];
    return maxLength === undefined || value.length <= maxLength;
  });
  return hasValidDraftShape && hasValidPersonaDraftFormats(body.persona, body.draft as Record<string, unknown>);
}
