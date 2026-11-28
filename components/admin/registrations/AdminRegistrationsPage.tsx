'use client';

import React from 'react';
import Link from 'next/link';
import { useFocusTrap } from '@/hooks/use-focus-trap';
import { useUser } from '@/context/UserContext';
import { resolveHomeByRole } from '@/lib/role-routing/access-routing';

type Row = {
  registrationId: string;
  userId: string;
  role: string;
  persona: string;
  status: string;
  fullName: string;
  email: string;
  updatedAt: string;
  createdAt: string;
  metadata?: {
    lastReminderAt?: string;
    lastReminderBy?: string;
    lastActionAt?: string;
    lastActionType?: string;
    lastActionReason?: string;
  };
};

type UncertainRegistrationAction = {
  userId: string;
  action: 'record_reminder' | 'set_status';
  status?: string;
  reason: string;
  previous: {
    lastReminderAt?: string;
    lastActionAt?: string;
    lastActionType?: string;
    lastActionReason?: string;
  };
};

function reflectsUncertainAction(row: Row, action: UncertainRegistrationAction) {
  const metadata = row.metadata;
  if (
    !metadata?.lastActionAt ||
    metadata.lastActionAt === action.previous.lastActionAt ||
    metadata.lastActionType !== action.action ||
    metadata.lastActionReason !== action.reason
  ) {
    return false;
  }

  if (action.action === 'set_status') return row.status === action.status;
  return Boolean(metadata.lastReminderAt && metadata.lastReminderAt !== action.previous.lastReminderAt);
}

const STATUS_OPTIONS = ['all', 'incomplete', 'pending_review', 'active', 'draft', 'blocked'] as const;
const ROLE_OPTIONS = ['customer'] as const;

export default function AdminRegistrationsPage() {
  const { userRole } = useUser();
  const canManageStatuses = userRole === 'platform_admin';
  const [rows, setRows] = React.useState<Row[]>([]);
  const [status, setStatus] = React.useState<(typeof STATUS_OPTIONS)[number]>('all');
  const [role] = React.useState<(typeof ROLE_OPTIONS)[number]>('customer');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [actionLoading, setActionLoading] = React.useState<Record<string, boolean>>({});
  const [uncertainAction, setUncertainAction] = React.useState<UncertainRegistrationAction | null>(null);
  const [quickFilter, setQuickFilter] = React.useState<'all' | 'critical'>('all');
  const [referenceNow, setReferenceNow] = React.useState<number>(0);
  const [actionModal, setActionModal] = React.useState<null | {
    userId: string;
    action: 'record_reminder' | 'set_status';
    status?: string;
    label: string;
  }>(null);
  const [actionReason, setActionReason] = React.useState('');
  const [actionReasonError, setActionReasonError] = React.useState<string | null>(null);
  const actionModalRef = React.useRef<HTMLDivElement>(null);
  const actionReasonRef = React.useRef<HTMLTextAreaElement>(null);
  const actionInFlightRef = React.useRef(false);
  const uncertainActionRef = React.useRef<UncertainRegistrationAction | null>(null);
  const [offset, setOffset] = React.useState(0);
  const [limit] = React.useState(40);
  const loadRequestGeneration = React.useRef(0);
  const [pagination, setPagination] = React.useState<{ total: number; hasNext: boolean; hasPrev: boolean }>({
    total: 0,
    hasNext: false,
    hasPrev: false,
  });

  const closeActionModal = React.useCallback(() => {
    setActionModal(null);
    setActionReason('');
    setActionReasonError(null);
  }, []);

  useFocusTrap({ active: Boolean(actionModal), containerRef: actionModalRef, onEscape: closeActionModal });

  const load = React.useCallback(async () => {
    const requestGeneration = ++loadRequestGeneration.current;
    const uncertainActionAtRequestStart = uncertainActionRef.current;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (status !== 'all') params.set('status', status);
    params.set('role', role);
    try {
      const res = await fetch(`/api/admin/registrations?${params.toString()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('registration_queue_request_failed');
      const payload = (await res.json()) as {
        registrations?: unknown;
        pagination?: { total?: unknown; hasNext?: unknown; hasPrev?: unknown };
      };
      if (
        !Array.isArray(payload?.registrations) ||
        !payload.pagination ||
        typeof payload.pagination.total !== 'number' ||
        typeof payload.pagination.hasNext !== 'boolean' ||
        typeof payload.pagination.hasPrev !== 'boolean'
      ) {
        throw new Error('registration_queue_response_invalid');
      }
      if (requestGeneration !== loadRequestGeneration.current) return;
      const nextRows = payload.registrations as Row[];
      setRows(nextRows);
      setPagination({
        total: payload.pagination.total,
        hasNext: payload.pagination.hasNext,
        hasPrev: payload.pagination.hasPrev,
      });
      setReferenceNow(Date.now());
      if (uncertainActionAtRequestStart && uncertainActionRef.current === uncertainActionAtRequestStart) {
        const actionRow = nextRows.find((row) => row.userId === uncertainActionAtRequestStart.userId);
        if (actionRow && reflectsUncertainAction(actionRow, uncertainActionAtRequestStart)) {
          uncertainActionRef.current = null;
          setUncertainAction(null);
          setNotice('A fila confirma a acao registrada. Nao envie essa acao novamente.');
        } else {
          setNotice('A fila foi atualizada, mas ainda nao confirma a acao. Mantenha o bloqueio e localize o cadastro para conferir o status e a ultima acao.');
        }
      }
      return true;
    } catch {
      if (requestGeneration === loadRequestGeneration.current) {
        setError('Nao foi possivel carregar a fila de cadastros. Tente atualizar a lista.');
      }
      return false;
    } finally {
      if (requestGeneration === loadRequestGeneration.current) setLoading(false);
    }
  }, [limit, offset, role, status]);

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    return () => {
      loadRequestGeneration.current += 1;
    };
  }, [load]);

  async function runAction() {
    // Every manual decision requires an auditable reason before state mutation.
    if (!actionModal) return;
    if (actionInFlightRef.current || uncertainActionRef.current) return;
    if (actionReason.trim().length < 5) {
      setActionReasonError('Informe um motivo com pelo menos 5 caracteres.');
      actionReasonRef.current?.focus();
      return;
    }
    const action = actionModal;
    const reason = actionReason.trim();
    const previousRow = rows.find((row) => row.userId === action.userId);
    const uncertainActionDetails: UncertainRegistrationAction = {
      userId: action.userId,
      action: action.action,
      status: action.status,
      reason,
      previous: {
        lastReminderAt: previousRow?.metadata?.lastReminderAt,
        lastActionAt: previousRow?.metadata?.lastActionAt,
        lastActionType: previousRow?.metadata?.lastActionType,
        lastActionReason: previousRow?.metadata?.lastActionReason,
      },
    };
    actionInFlightRef.current = true;
    setActionReasonError(null);
    setActionLoading((prev) => ({ ...prev, [action.userId]: true }));
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/registrations/${encodeURIComponent(action.userId)}/actions`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          action.action === 'set_status'
            ? { action: action.action, status: action.status, reason }
            : { action: action.action, reason }
        ),
      });
      if (!res.ok) {
        if (res.status === 404 || res.status === 408 || res.status >= 500) {
          uncertainActionRef.current = uncertainActionDetails;
          setUncertainAction(uncertainActionDetails);
          setError('O resultado da acao nao foi confirmado. Atualize a fila e confira o ultimo registro antes de tentar novamente.');
        } else {
          setError('O servidor rejeitou a acao deste cadastro. Revise os dados e tente novamente.');
        }
        return;
      }
      setActionModal(null);
      setActionReason('');
      setNotice('Acao registrada. Atualizando a fila...');
      const refreshed = await load();
      if (refreshed) setNotice('Acao registrada e fila atualizada.');
      else setNotice('Acao registrada, mas a fila nao atualizou. Atualize a lista para conferir os dados atuais.');
    } catch {
      uncertainActionRef.current = uncertainActionDetails;
      setUncertainAction(uncertainActionDetails);
      setError('Nao foi possivel confirmar o resultado da acao. Atualize a fila e confira o ultimo registro antes de tentar novamente.');
    } finally {
      actionInFlightRef.current = false;
      setActionLoading((prev) => ({ ...prev, [action.userId]: false }));
    }
  }

  const actionRequestInProgress = Object.values(actionLoading).some(Boolean);

  const visibleRows = React.useMemo(() => {
    if (quickFilter === 'all') return rows;
    return rows.filter((row) => row.status === 'incomplete' && referenceNow - new Date(row.updatedAt).getTime() >= 24 * 60 * 60 * 1000);
  }, [quickFilter, referenceNow, rows]);

  const summary = React.useMemo(() => {
    const incomplete = rows.filter((row) => row.status === 'incomplete').length;
    const blocked = rows.filter((row) => row.status === 'blocked').length;
    const critical24h = rows.filter((row) => row.status === 'incomplete' && referenceNow - new Date(row.updatedAt).getTime() >= 24 * 60 * 60 * 1000).length;
    return { total: rows.length, incomplete, blocked, critical24h };
  }, [referenceNow, rows]);

  return (
    <main className="min-h-screen bg-ruah-25 p-6 md:p-10">
      <div className="max-w-7xl mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-ruah-400">Clientes</p>
            <h1 className="text-3xl font-serif italic text-ruah-950">Fila de Cadastros da Fase 1</h1>
          </div>
          <Link href={resolveHomeByRole(userRole)} className="px-4 py-2 rounded-xl border border-ruah-200 text-xs font-semibold uppercase tracking-[0.1em]">
            Voltar ao painel
          </Link>
        </div>

        <div className="bg-white border border-ruah-100 rounded-2xl p-4 flex gap-3 flex-wrap">
          <select aria-label="Filtrar cadastros por status" value={status} onChange={(e) => { setStatus(e.target.value as (typeof STATUS_OPTIONS)[number]); setOffset(0); }} className="px-3 py-2 rounded-lg border border-ruah-200 text-xs font-semibold uppercase tracking-wider">
            {STATUS_OPTIONS.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
          <div className="px-3 py-2 rounded-lg border border-ruah-200 text-xs font-semibold uppercase tracking-wider bg-ruah-50 text-ruah-700">
            role: customer
          </div>
          <button onClick={() => void load()} disabled={loading || actionRequestInProgress} className="px-4 py-2 rounded-lg bg-ruah-950 text-white text-xs font-bold uppercase tracking-[0.1em] disabled:opacity-50">
            Atualizar
          </button>
          <button
            onClick={() => {
              const params = new URLSearchParams({ limit: '1200' });
              if (status !== 'all') params.set('status', status);
              params.set('role', role);
              if (quickFilter === 'critical') params.set('quick', 'critical');
              window.open(`/api/admin/registrations/export?${params.toString()}`, '_blank', 'noopener,noreferrer');
            }}
            className="px-4 py-2 rounded-lg border border-ruah-200 text-xs font-bold uppercase tracking-[0.1em]"
          >
            Exportar CSV
          </button>
          <button onClick={() => { setQuickFilter('all'); setOffset(0); }} className={`px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-[0.1em] ${quickFilter === 'all' ? 'bg-ruah-950 text-white' : 'bg-ruah-50 text-ruah-700'}`}>
            Todos
          </button>
          <button onClick={() => { setQuickFilter('critical'); setOffset(0); }} className={`px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-[0.1em] ${quickFilter === 'critical' ? 'bg-red-600 text-white' : 'bg-red-50 text-red-700'}`}>
            Criticos 24h+
          </button>
        </div>

        <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-ruah-100 bg-white p-4 text-xs">Total <b>{summary.total}</b></div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs">Incompletos <b>{summary.incomplete}</b></div>
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs">Críticos 24h+ <b>{summary.critical24h}</b></div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">Bloqueados <b>{summary.blocked}</b></div>
        </section>

        {error && <p role="alert" className="text-xs font-semibold uppercase tracking-wider text-red-600">{error}</p>}
        {notice && <p role="status" className="text-xs font-semibold uppercase tracking-wider text-emerald-700">{notice}</p>}
        {loading ? <p className="text-xs font-semibold uppercase tracking-wider text-ruah-400">Carregando...</p> : null}
        {!loading && (
          <div className="flex items-center justify-between text-xs text-ruah-500">
            <span>
              Exibindo {rows.length} de {pagination.total} registros
            </span>
            <div className="flex gap-2">
              <button
                disabled={!pagination.hasPrev}
                onClick={() => setOffset((prev) => Math.max(0, prev - limit))}
                className="px-3 py-1 rounded border border-ruah-200 disabled:opacity-40"
              >
                Anterior
              </button>
              <button
                disabled={!pagination.hasNext}
                onClick={() => setOffset((prev) => prev + limit)}
                className="px-3 py-1 rounded border border-ruah-200 disabled:opacity-40"
              >
                Proxima
              </button>
            </div>
          </div>
        )}

        <div className="bg-white border border-ruah-100 rounded-2xl overflow-auto">
          <table className="w-full min-w-[980px]">
            <thead>
              <tr className="border-b border-ruah-100 bg-ruah-50 text-left">
                <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Nome</th>
                <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Email</th>
                <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Papel</th>
                <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Persona</th>
                <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Status</th>
                <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Ultimo contato registrado</th>
                <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Ultima acao</th>
                <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Ultimo motivo</th>
                <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Atualizado</th>
                <th className="p-3 text-[10px] font-bold uppercase tracking-widest text-ruah-400">Acoes</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.registrationId} className="border-b border-ruah-100">
                  <td className="p-3 text-sm font-semibold text-ruah-900">{row.fullName}</td>
                  <td className="p-3 text-xs text-ruah-500">{row.email}</td>
                  <td className="p-3 text-xs font-semibold uppercase">{row.role}</td>
                  <td className="p-3 text-xs font-semibold uppercase">{row.persona}</td>
                  <td className="p-3 text-xs font-bold uppercase">{row.status}</td>
                  <td className="p-3 text-xs text-ruah-500">
                    {row.metadata?.lastReminderAt ? (
                      <div>
                        <p>{new Date(row.metadata.lastReminderAt).toLocaleString('pt-BR')}</p>
                        <p className="text-[10px] uppercase tracking-wider">{row.metadata.lastReminderBy ?? 'system'}</p>
                      </div>
                    ) : (
                      <span className="text-ruah-300">nunca</span>
                    )}
                  </td>
                  <td className="p-3 text-xs text-ruah-500 uppercase">{row.metadata?.lastActionType ?? 'n/a'}</td>
                  <td className="p-3 text-xs text-ruah-500">{row.metadata?.lastActionReason ?? 'n/a'}</td>
                  <td className="p-3 text-xs text-ruah-500">{new Date(row.updatedAt).toLocaleString('pt-BR')}</td>
                  <td className="p-3 text-xs">
                    <div className="flex gap-2">
                      <button
                        disabled={actionRequestInProgress || uncertainAction !== null}
                        onClick={() => {
                          setActionModal({ userId: row.userId, action: 'record_reminder', label: 'Registrar contato manual' });
                          setActionReason('');
                        }}
                        className="px-2 py-1 rounded bg-blue-600 text-white text-[10px] font-bold uppercase disabled:opacity-50"
                      >
                        Registrar contato
                      </button>
                      {canManageStatuses && <button
                        disabled={actionRequestInProgress || uncertainAction !== null}
                        onClick={() => {
                          setActionModal({ userId: row.userId, action: 'set_status', status: 'blocked', label: 'Bloquear cadastro' });
                          setActionReason('');
                        }}
                        className="px-2 py-1 rounded bg-red-600 text-white text-[10px] font-bold uppercase disabled:opacity-50"
                      >
                        Bloquear
                      </button>}
                      {canManageStatuses && <button
                        disabled={actionRequestInProgress || uncertainAction !== null}
                        onClick={() => {
                          setActionModal({ userId: row.userId, action: 'set_status', status: 'active', label: 'Reativar cadastro' });
                          setActionReason('');
                        }}
                        className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold uppercase disabled:opacity-50"
                      >
                        Reativar
                      </button>}
                    </div>
                  </td>
                </tr>
              ))}
              {visibleRows.length === 0 && !loading ? (
                <tr>
                  <td colSpan={10} className="p-6 text-center text-xs font-semibold uppercase tracking-wider text-ruah-400">
                    Nenhum cadastro encontrado para os filtros atuais.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
      {actionModal && (
        <div className="fixed inset-0 z-modal bg-black/40 flex items-center justify-center p-4">
          <div
            ref={actionModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="registration-action-title"
            tabIndex={-1}
            className="w-full max-w-md bg-white rounded-2xl border border-ruah-100 p-6 flex flex-col gap-4"
          >
            <h2 id="registration-action-title" className="text-lg font-serif italic text-ruah-950">{actionModal.label}</h2>
            <p id="registration-action-reason-help" className="text-xs text-ruah-500 uppercase tracking-wider">Informe um motivo com pelo menos 5 caracteres para auditoria.</p>
            <textarea
              ref={actionReasonRef}
              aria-label="Motivo da ação administrativa"
              aria-required="true"
              aria-invalid={Boolean(actionReasonError)}
              aria-describedby={`registration-action-reason-help${actionReasonError ? ' registration-action-reason-error' : ''}`}
              value={actionReason}
              onChange={(e) => {
                setActionReason(e.target.value);
                if (e.target.value.trim().length >= 5) setActionReasonError(null);
              }}
              className="w-full h-28 rounded-xl border border-ruah-200 p-3 text-sm"
              placeholder="Ex: contato ativo sem retorno ha 7 dias."
            />
            {actionReasonError && <p id="registration-action-reason-error" role="alert" className="text-xs font-semibold text-red-600">{actionReasonError}</p>}
            {uncertainAction?.userId === actionModal.userId && (
              <p role="alert" className="text-xs font-semibold text-amber-700">
                O resultado continua incerto. Feche esta janela, atualize a fila e confira a ultima acao antes de qualquer nova tentativa.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={actionRequestInProgress}
                onClick={closeActionModal}
                className="px-4 py-2 rounded-lg border border-ruah-200 text-xs font-semibold uppercase tracking-wider disabled:opacity-50"
              >
                Cancelar
              </button>
              <button type="button" disabled={actionRequestInProgress || uncertainAction !== null} onClick={() => void runAction()} className="px-4 py-2 rounded-lg bg-ruah-950 text-white text-xs font-bold uppercase tracking-wider disabled:opacity-50">
                {actionRequestInProgress ? 'Salvando...' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
