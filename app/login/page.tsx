'use client';

import React from 'react';
import Link from 'next/link';
import { AppImage } from '@/components/shared/AppImage';
import { motion } from 'motion/react';
import { Mail, Lock, ArrowRight } from 'lucide-react';
import { useUser } from '@/context/UserContext';
import { HttpRequestError, postJson } from '@/lib/http-client';
import type { UserRole } from '@/lib/auth-session';
import { resolveHomeByRole } from '@/lib/role-routing/access-routing';
import { isSafeInternalPath } from '@/lib/internal-path';

function getPostLoginDestination(role: UserRole) {
  const requestedPath = new URLSearchParams(window.location.search).get('returnTo');
  const isAccountPath = requestedPath === '/account' || requestedPath?.startsWith('/account/');
  return requestedPath && isAccountPath && isSafeInternalPath(requestedPath)
    ? requestedPath
    : resolveHomeByRole(role);
}

export default function LoginPage() {
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [isLoggingIn, setIsLoggingIn] = React.useState(false);
  const [logoutError, setLogoutError] = React.useState(false);
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);
  const [loginError, setLoginError] = React.useState<string | null>(null);
  const { refreshSession, isAuthenticated, userRole, userName, userEmail, logout } = useUser();

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      await postJson('/api/auth/login', { email, password });
      const confirmedRole = await refreshSession();
      if (!confirmedRole) {
        setLoginError('Nao foi possivel confirmar a sessao. Tente novamente.');
        setIsLoggingIn(false);
        return;
      }
      window.location.href = getPostLoginDestination(confirmedRole);
    } catch (error) {
      console.error(error);
      if (error instanceof HttpRequestError && error.status === 401) {
        setLoginError('E-mail ou senha invalidos. Revise os dados e tente novamente.');
      } else {
        setLoginError('Nao foi possivel entrar agora. Tente novamente em instantes.');
      }
      setIsLoggingIn(false);
    }
  };

  if (isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex flex-col">
        <header className="px-8 py-10 flex justify-center items-center border-b border-ruah-100 bg-white">
          <Link href="/" aria-label="UseRuah">
            <AppImage context="content-banner" src="/brand/SVG/logo-wordmark-dark.svg" alt="UseRuah" width={180} height={48} className="h-auto w-[180px]" priority />
          </Link>
        </header>
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white p-10 rounded-[3rem] border border-ruah-100 shadow-fancy flex flex-col gap-6">
            <h1 className="text-3xl font-serif italic text-ruah-950">Sessao ja ativa.</h1>
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ruah-400">
              Voce esta conectado como {userName} ({userEmail}).
            </p>
            <div className="flex flex-col gap-3">
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => {
                  window.location.href = getPostLoginDestination(userRole);
                }}
                className="w-full bg-ruah-950 text-white py-4 rounded-2xl font-bold uppercase text-[10px] tracking-[0.2em] hover:bg-accent-gold transition-all"
              >
                Continuar com esta conta
              </button>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={async () => {
                  setIsLoggingOut(true);
                  setLogoutError(false);
                  const didLogout = await logout();
                  if (!didLogout) {
                    setLogoutError(true);
                    setIsLoggingOut(false);
                  }
                }}
                className="w-full border border-ruah-200 text-ruah-700 py-4 rounded-2xl font-bold uppercase text-[10px] tracking-[0.2em] hover:bg-ruah-50 transition-all"
              >
                {isLoggingOut ? 'Encerrando sessao...' : 'Entrar com outra conta'}
              </button>
              {logoutError ? (
                <p role="alert" className="text-xs font-semibold text-red-700">
                  Nao foi possivel confirmar a saida. Sua sessao pode continuar ativa; tente novamente.
                </p>
              ) : null}
              <Link href="/register" className="text-center text-[10px] font-bold uppercase tracking-widest text-accent-gold">
                Quero me cadastrar
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col">
      <header className="px-8 py-10 flex justify-center items-center border-b border-ruah-100 bg-white">
        <Link href="/" aria-label="UseRuah">
          <AppImage context="content-banner" src="/brand/SVG/logo-wordmark-dark.svg" alt="UseRuah" width={180} height={48} className="h-auto w-[180px]" priority />
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          <div className="text-center mb-12">
            <h1 className="text-4xl font-serif italic text-ruah-950 mb-4">Entrar na conta.</h1>
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-ruah-300">
              Acesso real por e-mail e senha.
            </p>
          </div>

          <form onSubmit={handleLogin} aria-busy={isLoggingIn} className="bg-white p-10 rounded-[3rem] border border-ruah-100 shadow-fancy flex flex-col gap-6">
            <div className="rounded-[2rem] border border-ruah-100 bg-ruah-50 p-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] leading-relaxed text-ruah-500">
                Esta etapa nao oferece login social nem atalhos externos. O acesso publico atual acontece pelo cadastro e autenticacao nativos da loja.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="login-email" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">E-mail</label>
              <div className="relative">
                <Mail size={14} className="absolute left-5 top-1/2 -translate-y-1/2 text-ruah-200" />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  placeholder="seu@email.com"
                  className="w-full bg-ruah-50 border border-ruah-100 rounded-2xl pl-12 pr-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex justify-between items-center">
                <label htmlFor="login-password" className="text-[9px] font-bold uppercase tracking-widest text-ruah-300">Senha</label>
                <Link href="/help-center" className="text-[8px] font-bold uppercase tracking-widest text-accent-gold">
                  Preciso de ajuda
                </Link>
              </div>
              <div className="relative">
                <Lock size={14} className="absolute left-5 top-1/2 -translate-y-1/2 text-ruah-200" />
                <input
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  minLength={4}
                  maxLength={1024}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  placeholder="********"
                  className="w-full bg-ruah-50 border border-ruah-100 rounded-2xl pl-12 pr-6 py-4 text-xs font-bold outline-none focus:border-accent-gold transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full bg-ruah-950 text-white py-6 rounded-2xl font-bold uppercase text-[10px] tracking-[0.3em] hover:bg-accent-gold transition-all flex items-center justify-center gap-4 shadow-xl"
            >
              {isLoggingIn ? 'ENTRANDO...' : 'ENTRAR NA CONTA'} <ArrowRight size={16} />
            </button>
            {loginError && <p role="alert" className="text-[10px] font-bold uppercase tracking-widest text-red-600">{loginError}</p>}
          </form>

          <p className="mt-10 text-center text-[10px] font-bold uppercase tracking-widest text-ruah-400">
            Ainda nao tem acesso?{' '}
            <Link href="/register" className="text-accent-gold border-b border-accent-gold pb-0.5">
              Criar cadastro
            </Link>
          </p>
        </motion.div>
      </main>

      <footer className="p-12 text-center">
        <p className="text-[9px] font-bold uppercase tracking-[0.3em] text-ruah-300">UseRuah &copy; 2026</p>
      </footer>
    </div>
  );
}
