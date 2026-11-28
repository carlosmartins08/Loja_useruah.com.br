'use client';

import React from 'react';
import Link from 'next/link';
import { AppImage } from '@/components/shared/AppImage';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ChevronRight, 
  ChevronLeft, 
  User, 
  Church, 
  Palette, 
  CheckCircle2, 
  Heart,
  ArrowRight,
  Sparkles,
  ShieldCheck
} from 'lucide-react';
import { HttpRequestError, patchJson, postJson } from '@/lib/http-client';
import {
  isValidEmail,
  isValidPortfolioUrl,
  MAX_REGISTRATION_FULL_NAME_LENGTH,
  MAX_REGISTRATION_PASSWORD_LENGTH,
} from '@/lib/registration-contract';
import { useUser } from '@/context/UserContext';
import {
  INITIAL_REGISTRATION_PROGRESS,
  parseRegistrationProgress,
  serializeRegistrationProgress,
  type RegistrationProgressPersona,
} from '@/lib/registration-draft-progress';

type Persona = RegistrationProgressPersona | null;
type PersonaKey = RegistrationProgressPersona;

type RegistrationDraft = {
  fullName: string;
  email: string;
  phone: string;
  cpf: string;
  interest: string;
  institutionName: string;
  cnpj: string;
  communitySize: string;
  leaderName: string;
  whatsapp: string;
  artisticName: string;
  creativeEmail: string;
  portfolioUrl: string;
  manifesto: string;
  password: string;
  termsAccepted: boolean;
};

type DraftErrors = Partial<Record<keyof RegistrationDraft, string>>;

const STORAGE_KEY = 'ruah_register_draft_v2';

const DEFAULT_DRAFT: RegistrationDraft = {
  fullName: '',
  email: '',
  phone: '',
  cpf: '',
  interest: 'Vestuário & Fé',
  institutionName: '',
  cnpj: '',
  communitySize: 'Até 50 pessoas',
  leaderName: '',
  whatsapp: '',
  artisticName: '',
  creativeEmail: '',
  portfolioUrl: '',
  manifesto: '',
  password: '',
  termsAccepted: false,
};

const REQUIRED_FIELDS: Record<PersonaKey, (keyof RegistrationDraft)[]> = {
  ALMA: ['fullName', 'email', 'phone', 'cpf', 'interest', 'password', 'termsAccepted'],
  FAROL: ['institutionName', 'email', 'leaderName', 'whatsapp', 'password', 'termsAccepted'],
  SOPRO: ['artisticName', 'creativeEmail', 'portfolioUrl', 'password', 'termsAccepted'],
};

function withoutPassword<T extends object>(value: T): Omit<T, 'password'> {
  const sanitized = { ...value } as T & { password?: unknown };
  delete sanitized.password;
  return sanitized as Omit<T, 'password'>;
}

function readStoredRegistrationProgress() {
  if (typeof window === 'undefined') return INITIAL_REGISTRATION_PROGRESS;
  try {
    return parseRegistrationProgress(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return INITIAL_REGISTRATION_PROGRESS;
  }
}

function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

function maskCpf(value: string): string {
  const digits = onlyDigits(value).slice(0, 11);
  return digits
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2');
}

function maskCnpj(value: string): string {
  const digits = onlyDigits(value).slice(0, 14);
  return digits
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

function maskPhone(value: string): string {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 10) {
    return digits.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
  }
  return digits.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
}

export default function RegisterPage() {
  const { isAuthenticated, userEmail, refreshRegistration, refreshSession } = useUser();
  const [step, setStep] = React.useState(INITIAL_REGISTRATION_PROGRESS.step);
  const [persona, setPersona] = React.useState<Persona>(INITIAL_REGISTRATION_PROGRESS.persona);
  const [hasRestoredRegistrationProgress, setHasRestoredRegistrationProgress] = React.useState(false);
  const [hasExistingRegistration, setHasExistingRegistration] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [registrationHydration, setRegistrationHydration] = React.useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [emailAlreadyExists, setEmailAlreadyExists] = React.useState(false);
  const [sessionSyncFailed, setSessionSyncFailed] = React.useState(false);
  const [draft, setDraft] = React.useState<RegistrationDraft>(DEFAULT_DRAFT);
  const [errors, setErrors] = React.useState<DraftErrors>({});
  const [touched, setTouched] = React.useState<Partial<Record<keyof RegistrationDraft, boolean>>>({});
  const shouldFocusStepHeading = React.useRef(false);
  const currentStepRef = React.useRef(INITIAL_REGISTRATION_PROGRESS.step);
  const stepHeadingElementRef = React.useRef<{ step: number; node: HTMLHeadingElement } | null>(null);
  const bindStepHeading = React.useCallback((stepNumber: number, node: HTMLHeadingElement | null) => {
    if (!node) {
      if (stepHeadingElementRef.current?.step === stepNumber) stepHeadingElementRef.current = null;
      return;
    }
    stepHeadingElementRef.current = { step: stepNumber, node };
    if (shouldFocusStepHeading.current && currentStepRef.current === stepNumber) {
      shouldFocusStepHeading.current = false;
      node.focus();
    }
  }, []);
  const stepOneHeadingRef = React.useCallback((node: HTMLHeadingElement | null) => bindStepHeading(1, node), [bindStepHeading]);
  const stepTwoHeadingRef = React.useCallback((node: HTMLHeadingElement | null) => bindStepHeading(2, node), [bindStepHeading]);
  const stepThreeHeadingRef = React.useCallback((node: HTMLHeadingElement | null) => bindStepHeading(3, node), [bindStepHeading]);
  const navigateToStep = React.useCallback((nextStep: number, focusWhenUnchanged = false) => {
    const stepChanged = currentStepRef.current !== nextStep;
    currentStepRef.current = nextStep;
    if (stepChanged) {
      shouldFocusStepHeading.current = true;
    } else if (focusWhenUnchanged) {
      const heading = stepHeadingElementRef.current;
      if (heading?.step === nextStep) heading.node.focus();
      else shouldFocusStepHeading.current = true;
    }
    setStep(nextStep);
  }, []);

  React.useEffect(() => {
    const storedProgress = readStoredRegistrationProgress();
    currentStepRef.current = storedProgress.step;
    // Restore browser-only progress after the server and initial client render have matched.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStep(storedProgress.step);
    setPersona(storedProgress.persona);
    setHasRestoredRegistrationProgress(true);
  }, []);

  const personas = [
    {
      id: 'ALMA' as Persona,
      title: 'Cliente Alma Ruah',
      subtitle: 'Cliente / Comprador',
      description: 'Quero comprar peças exclusivas para meu testemunho e estilo de vida.',
      icon: User,
      color: 'bg-accent-gold/10 text-accent-gold',
    },
    {
      id: 'FAROL' as Persona,
      title: 'Conexão Farol',
      subtitle: 'Igrejas / Ministérios',
      description: 'Represento uma comunidade e quero organizar compras ou interesse coletivo com atendimento orientado, sem depender de personalização self-service.',
      icon: Church,
      color: 'bg-ruah-950/10 text-ruah-950',
    },
    {
      id: 'SOPRO' as Persona,
      title: 'Curadoria Sopro',
      subtitle: 'Artistas / Co-criadores',
      description: 'Sou artista e quero conectar minha arte ao movimento Ruah através de colaborações.',
      icon: Palette,
      color: 'bg-ruah-300/10 text-ruah-300',
    },
  ];

  React.useEffect(() => {
    if (!hasRestoredRegistrationProgress) return;
    try {
      const serializedProgress = serializeRegistrationProgress({ persona, step });
      if (serializedProgress) localStorage.setItem(STORAGE_KEY, serializedProgress);
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Progress restoration is best-effort; the in-memory form remains usable.
    }
  }, [hasRestoredRegistrationProgress, persona, step]);

  const hydrateFromBackend = React.useCallback(async (focusCurrentStep = false) => {
    if (!isAuthenticated) {
      setHasExistingRegistration(false);
      setRegistrationHydration('ready');
      return;
    }
    setRegistrationHydration('loading');
    setDraft((prev) => ({
      ...prev,
      email: userEmail || prev.email,
      creativeEmail: userEmail || prev.creativeEmail,
    }));
    try {
      const response = await fetch('/api/auth/registration/me', { cache: 'no-store' });
      if (!response.ok) throw new Error('registration_load_failed');
      const payload = (await response.json()) as {
        authenticated: boolean;
        registration: null | {
          persona: PersonaKey;
          status: string;
          fullName: string;
          email: string;
          metadata?: Record<string, unknown>;
        };
      };
      if (!payload.authenticated) throw new Error('registration_authentication_changed');
      if (payload.registration) {
        const registration = payload.registration;
        setHasExistingRegistration(true);
        setPersona(registration.persona);
        navigateToStep(2, focusCurrentStep);
        setDraft((prev) => ({
          ...prev,
          ...withoutPassword(registration.metadata ?? {}),
          fullName: registration.fullName || prev.fullName,
          email: userEmail || registration.email || prev.email,
          creativeEmail: userEmail || registration.email || prev.creativeEmail,
        }));
      } else {
        setHasExistingRegistration(false);
      }
      setRegistrationHydration('ready');
    } catch {
      setRegistrationHydration('error');
    }
  }, [isAuthenticated, navigateToStep, userEmail]);

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void hydrateFromBackend();
  }, [hydrateFromBackend]);

  const validateField = React.useCallback((field: keyof RegistrationDraft, value: string | boolean): string => {
    if (field === 'termsAccepted') return value ? '' : 'Aceite os termos para prosseguir.';
    if (field === 'email' || field === 'creativeEmail') {
      const email = String(value).trim();
      return email.length <= 254 && isValidEmail(email) ? '' : 'E-mail inválido.';
    }
    if (field === 'fullName' || field === 'leaderName' || field === 'artisticName') {
      const name = String(value).trim();
      return name.length >= 3 && name.length <= MAX_REGISTRATION_FULL_NAME_LENGTH
        ? ''
        : `Informe um nome entre 3 e ${MAX_REGISTRATION_FULL_NAME_LENGTH} caracteres.`;
    }
    if (field === 'portfolioUrl') {
      return isValidPortfolioUrl(String(value)) ? '' : 'Informe uma URL iniciada por http:// ou https://.';
    }
    if (field === 'phone') {
      const digitCount = onlyDigits(String(value)).length;
      return digitCount >= 10 && digitCount <= 11 ? '' : 'Telefone inválido.';
    }
    if (field === 'cpf') return onlyDigits(String(value)).length === 11 ? '' : 'CPF deve ter 11 dígitos.';
    if (field === 'cnpj' && String(value).trim().length > 0) return onlyDigits(String(value)).length === 14 ? '' : 'CNPJ deve ter 14 dígitos.';
    if (field === 'whatsapp') {
      const digitCount = onlyDigits(String(value)).length;
      return digitCount >= 10 && digitCount <= 11 ? '' : 'Telefone inválido.';
    }
    if (field === 'password') {
      const length = String(value).length;
      return length >= 6 && length <= MAX_REGISTRATION_PASSWORD_LENGTH
        ? ''
        : `Senha deve ter entre 6 e ${MAX_REGISTRATION_PASSWORD_LENGTH} caracteres.`;
    }
    if (typeof value === 'string' && value.trim().length === 0) return 'Campo obrigatório.';
    return '';
  }, []);

  const validateCurrentPersona = React.useCallback((): DraftErrors => {
    if (!persona) return {};
    const nextErrors: DraftErrors = {};
    const requiredFields = isAuthenticated
      ? REQUIRED_FIELDS[persona].filter((field) => field !== 'password')
      : REQUIRED_FIELDS[persona];
    for (const field of requiredFields) {
      const message = validateField(field, draft[field]);
      if (message) nextErrors[field] = message;
    }
    if (persona === 'FAROL' && draft.cnpj.trim().length > 0) {
      const cnpjError = validateField('cnpj', draft.cnpj);
      if (cnpjError) nextErrors.cnpj = cnpjError;
    }
    return nextErrors;
  }, [draft, isAuthenticated, persona, validateField]);

  const completion = React.useMemo(() => {
    if (!persona) return { completed: 0, total: 1, percentage: 0 };
    const required = isAuthenticated
      ? REQUIRED_FIELDS[persona].filter((field) => field !== 'password')
      : REQUIRED_FIELDS[persona];
    const completed = required.filter((field) => validateField(field, draft[field]) === '').length;
    return { completed, total: required.length, percentage: Math.round((completed / required.length) * 100) };
  }, [draft, isAuthenticated, persona, validateField]);

  const handleFieldChange = (field: keyof RegistrationDraft, value: string | boolean) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    if (touched[field]) {
      const message = validateField(field, value);
      setErrors((prev) => ({ ...prev, [field]: message || undefined }));
    }
  };

  const handleFieldBlur = (field: keyof RegistrationDraft) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const message = validateField(field, draft[field]);
    setErrors((prev) => ({ ...prev, [field]: message || undefined }));
  };

  const handleNext = () => navigateToStep(step + 1);
  const handleBack = () => navigateToStep(step - 1);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAuthenticated && registrationHydration !== 'ready') {
      setSubmitError('Carregue os dados atuais do cadastro antes de salvar.');
      return;
    }
    setSubmitError(null);
    setEmailAlreadyExists(false);
    if (!persona) return;
    const nextErrors = validateCurrentPersona();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      const payload = {
        persona,
        fullName: draft.fullName || draft.artisticName || draft.leaderName || 'Novo Usuário',
        email: (persona === 'SOPRO' ? draft.creativeEmail : draft.email).trim(),
        termsAccepted: draft.termsAccepted,
        draft: withoutPassword(draft),
      };
      if (isAuthenticated) {
        await patchJson<{ ok: true; registration: { status: string } }>('/api/auth/registration/me', payload);
        await refreshRegistration();
      } else {
        await postJson<{ ok: true; status: string; session: { userRole: string; activeRole?: string } }>('/api/auth/register', {
          ...payload,
          password: draft.password,
        });
        setSessionSyncFailed((await refreshSession()) === null);
      }
      navigateToStep(3);
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Successful registration must not depend on clearing optional progress storage.
      }
    } catch (error) {
      if (error instanceof HttpRequestError && error.status === 422) {
        setSubmitError('Revise os dados obrigatórios antes de concluir.');
      } else if (error instanceof HttpRequestError && error.status === 403 && error.body?.error === 'forbidden_role_context') {
        setSubmitError('Este cadastro pertence a outro papel ativo. Selecione o papel correspondente antes de salvar.');
      } else if (error instanceof HttpRequestError && error.status === 409 && isAuthenticated) {
        setSubmitError('Para alterar o e-mail de acesso, use o fluxo de troca de e-mail com verificação.');
      } else if (error instanceof HttpRequestError && error.status === 409) {
        setEmailAlreadyExists(true);
        setSubmitError('Já existe um cadastro com este e-mail. Entre na sua conta para continuar.');
      } else {
        setSubmitError('Não foi possível concluir o cadastro agora. Tente novamente.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col">
      {/* Header */}
      <header className="px-8 py-10 flex justify-between items-center border-b border-ruah-100 bg-white">
        <Link href="/" aria-label="UseRuah">
          <AppImage context="content-banner" src="/brand/SVG/logo-wordmark-dark.svg" alt="UseRuah" width={180} height={48} className="h-auto w-[180px]" priority />
        </Link>
        <Link href="/login" className="text-[10px] font-bold uppercase tracking-widest text-ruah-400 hover:text-ruah-950 transition-colors">
          Já tenho acesso
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-6 md:p-12">
        <div className="w-full max-w-4xl">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div 
                key="step1"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.02 }}
                className="flex flex-col gap-12"
              >
                <div className="text-center md:text-left">
                  <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-accent-gold mb-4 block font-bold">Início da Jornada</span>
                  <h1 ref={stepOneHeadingRef} tabIndex={-1} className="text-4xl md:text-6xl font-serif italic text-ruah-950 leading-tight">Escolha como sua fé <br/>quer se expressar.</h1>
                  <p className="text-sm text-ruah-400 mt-6 max-w-md md:mx-0 mx-auto">
                    A UseRuah organiza perfis de compra, comunidade e colaboração para liberar a jornada adequada sem prometer automação que ainda não existe.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {personas.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPersona(p.id)}
                      aria-pressed={persona === p.id}
                      className={`group relative p-10 rounded-[2.5rem] border-2 transition-all flex flex-col gap-6 text-left ${
                        persona === p.id 
                          ? 'border-accent-gold bg-white shadow-2xl scale-[1.02]' 
                          : 'border-ruah-50 bg-white hover:border-ruah-100'
                      }`}
                    >
                      <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110 ${p.color}`}>
                        <p.icon size={24} />
                      </div>
                      <div className="flex flex-col gap-1">
                        <h3 className="text-xl font-serif italic text-ruah-950 uppercase">{p.title}</h3>
                        <span className="text-[9px] font-bold tracking-widest text-ruah-300 uppercase">{p.subtitle}</span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-ruah-400 font-medium">
                        {p.description}
                      </p>
                      {persona === p.id && (
                        <div className="absolute top-6 right-6 text-accent-gold">
                          <CheckCircle2 size={24} />
                        </div>
                      )}
                    </button>
                  ))}
                </div>

                <div className="flex justify-center md:justify-end mt-4">
                  <button
                    type="button"
                    disabled={!persona}
                    onClick={handleNext}
                    className="group bg-ruah-950 text-white px-12 py-6 rounded-2xl font-bold uppercase text-[10px] tracking-[0.3em] flex items-center gap-4 transition-all hover:bg-accent-gold disabled:opacity-30 disabled:cursor-not-allowed shadow-fancy"
                  >
                    Prosseguir <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                  </button>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div 
                key="step2"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="max-w-2xl mx-auto"
              >
                <div className="flex items-center gap-4 mb-12">
                  {!hasExistingRegistration ? (
                      <button type="button" onClick={handleBack} className="p-3 hover:bg-ruah-50 rounded-full transition-colors text-ruah-300 hover:text-ruah-950">
                      <ChevronLeft />
                    </button>
                  ) : null}
                   <div>
                     <span className="text-[9px] font-bold uppercase tracking-widest text-accent-gold">
                       {isAuthenticated && hasExistingRegistration ? 'Edição do cadastro' : 'Cadastro'} {persona === 'ALMA' ? 'Cliente' : persona === 'FAROL' ? 'Comunitário' : 'Consultivo'}
                     </span>
                      <h2 ref={stepTwoHeadingRef} tabIndex={-1} className="text-3xl font-serif italic text-ruah-950">{isAuthenticated && hasExistingRegistration ? 'Dados do seu perfil' : 'Sopro de Identidade'}</h2>
                     {isAuthenticated && hasExistingRegistration ? (
                       <p className="mt-2 text-sm text-ruah-500">Esta tela atualiza os dados do perfil atual. A troca de papel exige um fluxo próprio.</p>
                     ) : null}
                   </div>
                </div>

                <div className="mb-8">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">Completude do cadastro</span>
                    <span className="text-[9px] font-bold uppercase tracking-widest text-ruah-950">{completion.percentage}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-ruah-100 overflow-hidden">
                    <div className="h-full bg-accent-gold transition-all" style={{ width: `${completion.percentage}%` }} />
                  </div>
                  <p className="text-[10px] mt-2 text-ruah-400 uppercase tracking-wider">
                    {completion.completed} de {completion.total} requisitos prontos para liberar o acesso inicial.
                  </p>
                </div>

                <form onSubmit={handleSubmit} aria-busy={isSubmitting} className="bg-white p-12 rounded-[3.5rem] border border-ruah-100 shadow-subtle flex flex-col gap-8">
                  {isAuthenticated && registrationHydration !== 'ready' && (
                    <div role={registrationHydration === 'error' ? 'alert' : 'status'} className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                      {registrationHydration === 'error'
                        ? 'Nao foi possivel carregar o cadastro atual. Tente novamente antes de salvar.'
                        : 'Carregando cadastro atual...'}
                      {registrationHydration === 'error' && (
                        <button type="button" onClick={() => void hydrateFromBackend(true)} className="ml-3 font-bold underline">
                          Tentar novamente
                        </button>
                      )}
                    </div>
                  )}
                  {persona === 'ALMA' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="flex flex-col gap-2">
                        <label htmlFor="register-fullName" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">Respiro do Nome</label>
                        <input aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? "register-fullName-error" : undefined} id="register-fullName" value={draft.fullName} onChange={(e) => handleFieldChange('fullName', e.target.value)} onBlur={() => handleFieldBlur('fullName')} required maxLength={MAX_REGISTRATION_FULL_NAME_LENGTH} type="text" placeholder="Nome Completo" className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all" />
                        {errors.fullName && <p id="register-fullName-error" role="alert" className="text-[10px] text-red-600 font-semibold">{errors.fullName}</p>}
                      </div>
                      <div className="flex flex-col gap-2">
                        <label htmlFor="register-email" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">{isAuthenticated ? 'E-mail de acesso' : 'Cetro Digital (Email)'}</label>
                        <input aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "register-email-error" : undefined} id="register-email" value={draft.email} onChange={(e) => handleFieldChange('email', e.target.value)} onBlur={() => handleFieldBlur('email')} readOnly={isAuthenticated} required maxLength={254} type="email" autoComplete="email" placeholder="seu@email.com" className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all read-only:opacity-70" />
                        {isAuthenticated && <p className="text-[10px] text-ruah-400">Este é o e-mail de acesso. Para alterá-lo, será necessária uma verificação separada.</p>}
                        {errors.email && <p id="register-email-error" role="alert" className="text-[10px] text-red-600 font-semibold">{errors.email}</p>}
                      </div>
                      <div className="flex flex-col gap-2">
                        <label htmlFor="register-cpf" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">CPF</label>
                        <input aria-invalid={Boolean(errors.cpf)} aria-describedby={errors.cpf ? "register-cpf-error" : undefined} id="register-cpf" value={draft.cpf} onChange={(e) => handleFieldChange('cpf', maskCpf(e.target.value))} onBlur={() => handleFieldBlur('cpf')} required type="text" inputMode="numeric" placeholder="000.000.000-00" className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all" />
                        {errors.cpf && <p id="register-cpf-error" role="alert" className="text-[10px] text-red-600 font-semibold">{errors.cpf}</p>}
                      </div>
                      <div className="flex flex-col gap-2">
                        <label htmlFor="register-phone" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">Telefone / WhatsApp</label>
                        <input aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? "register-phone-error" : undefined} id="register-phone" value={draft.phone} onChange={(e) => handleFieldChange('phone', maskPhone(e.target.value))} onBlur={() => handleFieldBlur('phone')} required type="text" inputMode="tel" placeholder="(00) 00000-0000" className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all" />
                        {errors.phone && <p id="register-phone-error" role="alert" className="text-[10px] text-red-600 font-semibold">{errors.phone}</p>}
                      </div>
                      <div className="flex flex-col gap-2">
                        <label htmlFor="register-interest" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">Interesse Principal</label>
                        <select id="register-interest" value={draft.interest} onChange={(e) => handleFieldChange('interest', e.target.value)} className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all appearance-none cursor-pointer">
                          <option>Vestuário & Fé</option>
                          <option>Arte & Curadoria</option>
                          <option>Lifestyle Cristão</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {persona === 'FAROL' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="flex flex-col gap-2 md:col-span-2">
                        <label htmlFor="register-email-farol" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">E-mail de acesso</label>
                        <input
                          aria-invalid={Boolean(errors.email)}
                          aria-describedby={errors.email ? 'register-email-farol-error' : undefined}
                          id="register-email-farol"
                          value={draft.email}
                          onChange={(event) => handleFieldChange('email', event.target.value)}
                          onBlur={() => handleFieldBlur('email')}
                          readOnly={isAuthenticated}
                          required
                          maxLength={254}
                          type="email"
                          autoComplete="email"
                          placeholder="seu@email.com"
                          className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all read-only:opacity-70"
                        />
                        {isAuthenticated ? <p className="text-[10px] text-ruah-400">Este é o e-mail de acesso. Para alterá-lo, será necessária uma verificação separada.</p> : null}
                        {errors.email ? <p id="register-email-farol-error" role="alert" className="text-[10px] text-red-600 font-semibold">{errors.email}</p> : null}
                      </div>
                      <div className="flex flex-col gap-2 md:col-span-2">
                        <label htmlFor="register-institutionName" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">Nome da Instituição / Paróquia / Ministério</label>
                        <input aria-invalid={Boolean(errors.institutionName)} aria-describedby={errors.institutionName ? "register-institutionName-error" : undefined} id="register-institutionName" value={draft.institutionName} onChange={(e) => handleFieldChange('institutionName', e.target.value)} onBlur={() => handleFieldBlur('institutionName')} required type="text" placeholder="Ex: Paróquia São Lucas" className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all" />
                        {errors.institutionName && <p id="register-institutionName-error" role="alert" className="text-[10px] text-red-600 font-semibold">{errors.institutionName}</p>}
                      </div>
                      <div className="flex flex-col gap-2">
                        <label htmlFor="register-cnpj" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">CNPJ (Opcional)</label>
                        <input aria-invalid={Boolean(errors.cnpj)} aria-describedby={errors.cnpj ? "register-cnpj-error" : undefined} id="register-cnpj" value={draft.cnpj} onChange={(e) => handleFieldChange('cnpj', maskCnpj(e.target.value))} onBlur={() => handleFieldBlur('cnpj')} type="text" inputMode="numeric" placeholder="00.000.000/0000-00" className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all" />
                        {errors.cnpj && <p id="register-cnpj-error" role="alert" className="text-[10px] text-red-600 font-semibold">{errors.cnpj}</p>}
                      </div>
                      <div className="flex flex-col gap-2">
                        <label htmlFor="register-communitySize" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">Tamanho da Comunidade</label>
                        <select id="register-communitySize" value={draft.communitySize} onChange={(e) => handleFieldChange('communitySize', e.target.value)} className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all appearance-none cursor-pointer">
                          <option>Até 50 pessoas</option>
                          <option>50 - 200 pessoas</option>
                          <option>200 - 1000 pessoas</option>
                          <option>Acima de 1000</option>
                        </select>
                      </div>
                      <div className="flex flex-col gap-2">
                        <label htmlFor="register-leaderName" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">Nome do Líder Responsável</label>
                        <input aria-invalid={Boolean(errors.leaderName)} aria-describedby={errors.leaderName ? "register-leaderName-error" : undefined} id="register-leaderName" value={draft.leaderName} onChange={(e) => handleFieldChange('leaderName', e.target.value)} onBlur={() => handleFieldBlur('leaderName')} required maxLength={MAX_REGISTRATION_FULL_NAME_LENGTH} type="text" placeholder="Nome do representante" className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all" />
                        {errors.leaderName && <p id="register-leaderName-error" role="alert" className="text-[10px] text-red-600 font-semibold">{errors.leaderName}</p>}
                      </div>
                      <div className="flex flex-col gap-2">
                        <label htmlFor="register-whatsapp" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">WhatsApp de Contato</label>
                        <input aria-invalid={Boolean(errors.whatsapp)} aria-describedby={errors.whatsapp ? "register-whatsapp-error" : undefined} id="register-whatsapp" value={draft.whatsapp} onChange={(e) => handleFieldChange('whatsapp', maskPhone(e.target.value))} onBlur={() => handleFieldBlur('whatsapp')} required type="text" inputMode="tel" placeholder="(00) 00000-0000" className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all" />
                        {errors.whatsapp && <p id="register-whatsapp-error" role="alert" className="text-[10px] text-red-600 font-semibold">{errors.whatsapp}</p>}
                      </div>
                    </div>
                  )}

                  {persona === 'SOPRO' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="flex flex-col gap-2">
                        <label htmlFor="register-artisticName" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">Assinatura Artística (Nome)</label>
                        <input aria-invalid={Boolean(errors.artisticName)} aria-describedby={errors.artisticName ? "register-artisticName-error" : undefined} id="register-artisticName" value={draft.artisticName} onChange={(e) => handleFieldChange('artisticName', e.target.value)} onBlur={() => handleFieldBlur('artisticName')} required maxLength={MAX_REGISTRATION_FULL_NAME_LENGTH} type="text" placeholder="Como você é conhecido(a)" className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all" />
                        {errors.artisticName && <p id="register-artisticName-error" role="alert" className="text-[10px] text-red-600 font-semibold">{errors.artisticName}</p>}
                      </div>
                      <div className="flex flex-col gap-2">
                        <label htmlFor="register-creativeEmail" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">{isAuthenticated ? 'E-mail de acesso' : 'Email Criativo'}</label>
                        <input aria-invalid={Boolean(errors.creativeEmail)} aria-describedby={errors.creativeEmail ? "register-creativeEmail-error" : undefined} id="register-creativeEmail" value={draft.creativeEmail} onChange={(e) => handleFieldChange('creativeEmail', e.target.value)} onBlur={() => handleFieldBlur('creativeEmail')} readOnly={isAuthenticated} required maxLength={254} type="email" autoComplete="email" placeholder="seu@email.com" className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all read-only:opacity-70" />
                        {isAuthenticated && <p className="text-[10px] text-ruah-400">Este é o e-mail de acesso. Para alterá-lo, será necessária uma verificação separada.</p>}
                        {errors.creativeEmail && <p id="register-creativeEmail-error" role="alert" className="text-[10px] text-red-600 font-semibold">{errors.creativeEmail}</p>}
                      </div>
                      <div className="flex flex-col gap-2 md:col-span-2">
                        <label htmlFor="register-portfolioUrl" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">Vitrine Digital (Portfolio / Instagram)</label>
                        <input aria-invalid={Boolean(errors.portfolioUrl)} aria-describedby={errors.portfolioUrl ? "register-portfolioUrl-error" : undefined} id="register-portfolioUrl" value={draft.portfolioUrl} onChange={(e) => handleFieldChange('portfolioUrl', e.target.value)} onBlur={() => handleFieldBlur('portfolioUrl')} required type="url" placeholder="https://instagram.com/seuusuario" className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all" />
                        {errors.portfolioUrl && <p id="register-portfolioUrl-error" role="alert" className="text-[10px] text-red-600 font-semibold">{errors.portfolioUrl}</p>}
                      </div>
                      <div className="flex flex-col gap-2 md:col-span-2">
                        <label htmlFor="register-manifesto" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">Breve Manifesto de Estilo</label>
                        <p id="register-manifesto-help" className="text-[10px] text-ruah-400">Opcional no cadastro; necessário para enviar obras ao portfólio.</p>
                        <textarea id="register-manifesto" aria-describedby="register-manifesto-help" value={draft.manifesto} onChange={(e) => handleFieldChange('manifesto', e.target.value)} placeholder="Conte-nos como sua arte respira e se conecta com a fé..." className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all h-32 resize-none" />
                      </div>
                    </div>
                  )}

                  {!isAuthenticated ? (
                    <div className="flex flex-col gap-2">
                      <label htmlFor="register-password" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">Definir Senha de Acesso</label>
                       <input aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "register-password-error" : undefined} id="register-password" name="password" autoComplete="new-password" value={draft.password} onChange={(e) => handleFieldChange('password', e.target.value)} onBlur={() => handleFieldBlur('password')} required maxLength={MAX_REGISTRATION_PASSWORD_LENGTH} type="password" placeholder="********" className="bg-ruah-50 border border-ruah-100 rounded-2xl px-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all" />
                      <p className="text-[10px] text-ruah-400">Use pelo menos 6 caracteres.</p>
                      {errors.password && <p id="register-password-error" role="alert" className="text-[10px] text-red-600 font-semibold">{errors.password}</p>}
                    </div>
                  ) : (
                    <p className="text-xs text-ruah-500">A senha de acesso não é alterada nesta edição de perfil.</p>
                  )}

                  <div className="flex items-start gap-4 p-6 bg-ruah-50/50 rounded-2xl border border-ruah-100">
                     <input aria-label="Aceito as regras da loja e a politica publica vigente da UseRuah" aria-invalid={Boolean(errors.termsAccepted)} aria-describedby={errors.termsAccepted ? 'register-termsAccepted-error' : undefined} checked={draft.termsAccepted} onChange={(e) => handleFieldChange('termsAccepted', e.target.checked)} onBlur={() => handleFieldBlur('termsAccepted')} type="checkbox" required className="mt-1 w-4 h-4 rounded border-ruah-200 text-accent-gold focus:ring-accent-gold" />
                     <p className="text-[10px] text-ruah-400 font-medium leading-relaxed uppercase tracking-widest">
                        Aceito as{' '}
                        <Link href="/policies" className="text-ruah-950 font-bold decoration-accent-gold underline decoration-2">
                          regras da loja
                        </Link>{' '}
                        e a{' '}
                        <Link href="/policies" className="text-ruah-950 font-bold decoration-accent-gold underline decoration-2">
                          politica publica vigente
                        </Link>{' '}
                        da UseRuah.
                     </p>
                  </div>
                  <p role="status" className="text-xs text-amber-800">
                    O cadastro registra seu aceite das regras gerais da loja. O termo específico de {persona === 'SOPRO' ? 'artista' : persona === 'FAROL' ? 'gestor comunitário' : 'cliente'} ainda não foi publicado em versão para leitura. {persona === 'SOPRO' ? 'O envio de obras permanece suspenso até a publicação e o aceite dessa versão.' : persona === 'FAROL' ? 'As ações de campanha permanecem suspensas até a publicação e o aceite dessa versão.' : 'O aceite específico está indisponível; quando exigido para uma compra, dependerá de uma versão publicada para leitura.'}
                  </p>
                  {errors.termsAccepted && <p id="register-termsAccepted-error" role="alert" className="text-[10px] text-red-600 font-semibold">{errors.termsAccepted}</p>}
                  {submitError ? (
                    <p role="alert" className="text-[10px] text-red-600 font-semibold uppercase tracking-widest">
                      {submitError}{emailAlreadyExists ? <> <Link href="/login" className="underline underline-offset-2">Entrar na conta</Link></> : null}
                    </p>
                  ) : null}

                  <button 
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full bg-ruah-950 text-white py-6 rounded-2xl font-bold uppercase text-[10px] tracking-[0.3em] hover:bg-accent-gold transition-all flex items-center justify-center gap-4 relative overflow-hidden"
                  >
                    {isSubmitting ? (
                      <span className="flex items-center gap-2">
                         <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                         MANIFESTANDO...
                      </span>
                    ) : (
                      <>CONCLUIR MANIFESTO <Sparkles size={16} /></>
                    )}
                  </button>
                </form>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div 
                key="step3"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-white rounded-[4rem] p-16 md:p-24 shadow-2xl border border-ruah-100 text-center flex flex-col items-center gap-10 max-w-2xl mx-auto"
              >
                <div className="w-24 h-24 bg-green-50 rounded-full flex items-center justify-center text-green-500">
                  <CheckCircle2 size={48} />
                </div>
                
                <div className="flex flex-col gap-4">
                  <h2 ref={stepThreeHeadingRef} tabIndex={-1} className="text-4xl md:text-5xl font-serif italic text-ruah-950">Cadastro recebido.</h2>
                  <p className="text-sm font-medium uppercase tracking-[0.2em] text-ruah-400 max-w-sm">
                    Seus dados como <span className="text-ruah-950 font-bold">{persona === 'ALMA' ? 'Cliente Alma Ruah' : persona === 'FAROL' ? 'Conexão Farol' : 'Curadoria Sopro'}</span> foram registrados.
                  </p>
                </div>

                <div className="bg-ruah-50 p-8 rounded-3xl border border-ruah-100 flex flex-col gap-4 w-full">
                   <div className="flex items-center gap-3 justify-center text-accent-gold">
                      <ShieldCheck size={18} />
                      <span className="text-[10px] font-bold uppercase tracking-widest">Status do cadastro</span>
                   </div>
                   <p className="text-[10px] text-ruah-400 font-medium uppercase leading-relaxed tracking-widest">
                      O status de acesso depende da validação dos dados obrigatórios. As próximas etapas mostrarão apenas o que estiver disponível para este cadastro.
                   </p>
                </div>

                {sessionSyncFailed && (
                  <div role="alert" className="w-full rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
                    <p>Seu cadastro foi recebido, mas não conseguimos atualizar sua sessão neste momento.</p>
                    <button type="button" onClick={() => window.location.reload()} className="mt-3 font-bold underline underline-offset-4">
                      Atualizar a página para continuar
                    </button>
                  </div>
                )}

                <Link 
                  href="/shop" 
                  className="bg-ruah-950 text-white px-12 py-6 rounded-2xl font-bold uppercase text-[10px] tracking-[0.3em] hover:bg-accent-gold transition-all shadow-fancy"
                >
                  Entrar na Coleção
                </Link>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Footer */}
      <footer className="p-12 border-t border-ruah-100 text-center bg-white">
        <p className="text-[9px] font-bold uppercase tracking-[0.3em] text-ruah-300">
          UseRuah &copy; 2026 | CONECTANDO FÉ & ARTE | TODOS OS DIREITOS RESERVADOS
        </p>
      </footer>
    </div>
  );
}


