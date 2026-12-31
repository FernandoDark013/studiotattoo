import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Ban, Check, Copy, Plus, Trash2, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { ConviteAcesso, ToastType, UserProfileRole } from '../types/studio';
import {
  CONVITES_SETUP_SQL,
  generateInviteCode,
  isTableMissingError,
} from '../lib/authInvites';
import {
  loadStudioExtras,
  StudioExtrasState,
  subscribeStudioExtras,
  updateStudioExtras,
} from '../lib/studioStore';
import { formatDateTime } from '../lib/format';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  ConfirmDialog,
  EmptyState,
  Field,
  iconBtnCls,
  inputCls,
  Modal,
  TableSkeleton,
} from './ui';

interface AutorizacoesModalProps {
  open: boolean;
  onClose: () => void;
  currentUserEmail: string | null;
  onToast: (message: string, type?: ToastType) => void;
}

const EXPIRY_OPTIONS = [
  { value: '24', label: '24 horas' },
  { value: '168', label: '7 dias' },
  { value: '720', label: '30 dias' },
  { value: '0', label: 'Sem expiração' },
] as const;

export function AutorizacoesModal({
  open,
  onClose,
  currentUserEmail,
  onToast,
}: AutorizacoesModalProps) {
  const [tab, setTab] = useState<'codigos' | 'perfis'>('codigos');
  const [convites, setConvites] = useState<ConviteAcesso[]>([]);
  const [loading, setLoading] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [emailRestrito, setEmailRestrito] = useState('');
  const [expiryHours, setExpiryHours] = useState('168');
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [extras, setExtras] = useState<StudioExtrasState>(() => loadStudioExtras());
  const [perfilEmail, setPerfilEmail] = useState('');
  const [perfilRole, setPerfilRole] = useState<UserProfileRole>('Thalia');

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    action: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    return subscribeStudioExtras(() => setExtras(loadStudioExtras()));
  }, []);

  const loadConvites = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('convites_acesso')
        .select('*')
        .order('criado_em', { ascending: false });

      if (error) {
        if (isTableMissingError(error)) {
          setNeedsSetup(true);
          setConvites([]);
          return;
        }
        throw error;
      }

      setNeedsSetup(false);
      setConvites((data as ConviteAcesso[]) || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao carregar autorizações.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    if (open) {
      loadConvites();
    }
  }, [open, loadConvites]);

  async function copyText(text: string, marker: string, successLabel: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(marker);
      onToast(successLabel, 'success');
      setTimeout(() => {
        setCopiedId((curr) => (curr === marker ? null : curr));
      }, 2000);
    } catch {
      onToast('Não foi possível copiar automaticamente.', 'warning');
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const cleanEmail = emailRestrito.trim().toLowerCase();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      onToast('Informe um e-mail válido ou deixe em branco.', 'error');
      return;
    }

    const hours = Number(expiryHours);
    const expiraEm =
      hours > 0 ? new Date(Date.now() + hours * 60 * 60 * 1000).toISOString() : null;
    const codigo = generateInviteCode();

    setCreating(true);
    try {
      const { error } = await supabase.from('convites_acesso').insert([
        {
          codigo,
          email_autorizado: cleanEmail || null,
          ativo: true,
          criado_por: currentUserEmail,
          expira_em: expiraEm,
        },
      ]);
      if (error) throw error;

      setEmailRestrito('');
      await loadConvites();
      await copyText(codigo, `new-${codigo}`, `Código ${codigo} criado e copiado.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao gerar autorização.', 'error');
    } finally {
      setCreating(false);
    }
  }

  function requestRevoke(item: ConviteAcesso) {
    setConfirmState({
      title: 'Revogar autorização',
      message: `O código ${item.codigo} deixará de funcionar imediatamente.`,
      confirmLabel: 'Revogar',
      action: async () => {
        const { error } = await supabase
          .from('convites_acesso')
          .update({ ativo: false })
          .eq('id', item.id);
        if (error) throw error;
        onToast('Código revogado.', 'success');
        await loadConvites();
      },
    });
  }

  function requestDelete(item: ConviteAcesso) {
    setConfirmState({
      title: 'Excluir registro',
      message: `Deseja remover o código ${item.codigo} da lista?`,
      confirmLabel: 'Excluir',
      action: async () => {
        const { error } = await supabase.from('convites_acesso').delete().eq('id', item.id);
        if (error) throw error;
        onToast('Registro removido.', 'success');
        await loadConvites();
      },
    });
  }

  function getStatusLabel(item: ConviteAcesso): { label: string; cls: string } {
    if (item.usado_em) {
      return { label: 'Usado', cls: 'text-zinc-400' };
    }
    if (!item.ativo) {
      return { label: 'Revogado', cls: 'text-red-400' };
    }
    if (item.expira_em && new Date(item.expira_em).getTime() <= Date.now()) {
      return { label: 'Expirado', cls: 'text-amber-400' };
    }
    return { label: 'Ativo', cls: 'text-emerald-400' };
  }

  function handleSavePerfil(e: FormEvent) {
    e.preventDefault();
    const clean = perfilEmail.trim().toLowerCase();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      onToast('Informe um e-mail válido.', 'error');
      return;
    }
    updateStudioExtras((curr) => ({
      ...curr,
      perfis: {
        ...curr.perfis,
        [clean]: perfilRole,
      },
    }));
    setPerfilEmail('');
    onToast(`Perfil "${perfilRole}" vinculado a ${clean}.`, 'success');
  }

  function handleRemovePerfil(email: string) {
    updateStudioExtras((curr) => {
      const next = { ...curr.perfis };
      delete next[email];
      return { ...curr, perfis: next };
    });
    onToast('Perfil removido (volta ao padrão admin neste dispositivo).', 'info');
  }

  const perfilEntries = Object.entries(extras.perfis);

  return (
    <>
      <Modal
        open={open}
        title="Autorizações e perfis de acesso"
        onClose={onClose}
        maxWidth="max-w-2xl"
      >
        <div className="mb-5 flex items-center gap-1 rounded-lg border border-line bg-[#09090C] p-1">
          <button
            type="button"
            onClick={() => setTab('codigos')}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'codigos'
                ? 'bg-brass font-semibold text-[#0B0A08]'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Códigos de convite
          </button>
          <button
            type="button"
            onClick={() => setTab('perfis')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'perfis'
                ? 'bg-brass font-semibold text-[#0B0A08]'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Perfis de acesso ({perfilEntries.length})
          </button>
        </div>

        {tab === 'perfis' ? (
          <div className="space-y-5">
            <form
              onSubmit={handleSavePerfil}
              className="grid grid-cols-1 gap-3 border-b border-line pb-5 sm:grid-cols-12"
            >
              <div className="sm:col-span-6">
                <Field label="E-mail da conta" htmlFor="perfil-email">
                  <input
                    id="perfil-email"
                    type="email"
                    required
                    placeholder="thalia@dark013tattoo.com"
                    value={perfilEmail}
                    onChange={(e) => setPerfilEmail(e.target.value)}
                    className={inputCls}
                  />
                </Field>
              </div>
              <div className="sm:col-span-3">
                <Field label="Perfil" htmlFor="perfil-role">
                  <select
                    id="perfil-role"
                    value={perfilRole}
                    onChange={(e) => setPerfilRole(e.target.value as UserProfileRole)}
                    className={inputCls}
                  >
                    <option value="admin">Admin (Total)</option>
                    <option value="Fernando Dark">Fernando Dark</option>
                    <option value="Thalia">Thalia</option>
                  </select>
                </Field>
              </div>
              <div className="flex items-end sm:col-span-3">
                <button type="submit" className={`${btnPrimaryCls} w-full`}>
                  Vincular
                </button>
              </div>
            </form>

            {perfilEntries.length === 0 ? (
              <EmptyState
                title="Nenhum perfil restrito"
                description="Sem vínculo, a conta entra com visão total de administrador."
              />
            ) : (
              <div className="divide-y divide-line rounded-lg border border-line bg-canvas">
                {perfilEntries.map(([email, role]) => (
                  <div key={email} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-zinc-100">{email}</p>
                      <p className="text-[11px] text-brass">
                        {role === 'admin' ? 'Administrador (acesso completo)' : `Artista · ${role}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemovePerfil(email)}
                      title="Remover vínculo"
                      className={`${iconBtnCls} hover:text-red-400`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <p className="text-[11px] leading-relaxed text-zinc-500">
              Este controle oculta menus de administração e filtra automaticamente os registros exibidos para cada artista. Para isolamento rígido no banco de dados entre usuários distintos, configure também políticas RLS no painel do Supabase.
            </p>
            <div className="flex justify-end border-t border-line pt-4">
              <button type="button" onClick={onClose} className={btnSecondaryCls}>
                Fechar
              </button>
            </div>
          </div>
        ) : needsSetup ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-zinc-300">
              O cadastro aberto já está bloqueado no aplicativo. Para gerar códigos de autorização diretamente por aqui, execute o SQL abaixo uma única vez no{' '}
              <span className="font-semibold text-white">SQL Editor do Supabase</span>.
            </p>
            <div className="rounded-lg border border-line bg-canvas p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs text-zinc-400">Script de ativação no Supabase</span>
                <button
                  type="button"
                  onClick={() =>
                    copyText(CONVITES_SETUP_SQL, 'sql-setup', 'SQL de ativação copiado.')
                  }
                  className={`${btnSecondaryCls} px-2.5 py-1.5 text-xs`}
                >
                  {copiedId === 'sql-setup' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar SQL
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-56 overflow-auto rounded bg-[#050507] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                {CONVITES_SETUP_SQL}
              </pre>
            </div>
            <p className="text-xs leading-relaxed text-zinc-500">
              Depois de executar, clique em Atualizar. Se preferir criar acessos apenas por convite de e-mail, desative o cadastro público em Authentication → Sign In / Providers → Email no painel do Supabase.
            </p>
            <div className="flex justify-end gap-3 border-t border-line pt-4">
              <button type="button" onClick={onClose} className={btnSecondaryCls}>
                Fechar
              </button>
              <button type="button" onClick={loadConvites} className={btnPrimaryCls}>
                Atualizar status
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <form
              onSubmit={handleCreate}
              className="grid grid-cols-1 gap-3 border-b border-line pb-5 sm:grid-cols-12"
            >
              <div className="sm:col-span-6">
                <Field
                  label="Restringir a um e-mail (opcional)"
                  htmlFor="convite-email"
                  hint="Deixe vazio para liberar o primeiro uso."
                >
                  <input
                    id="convite-email"
                    type="email"
                    placeholder="novo.tatuador@email.com"
                    value={emailRestrito}
                    onChange={(e) => setEmailRestrito(e.target.value)}
                    className={inputCls}
                  />
                </Field>
              </div>
              <div className="sm:col-span-3">
                <Field label="Validade" htmlFor="convite-expiry">
                  <select
                    id="convite-expiry"
                    value={expiryHours}
                    onChange={(e) => setExpiryHours(e.target.value)}
                    className={inputCls}
                  >
                    {EXPIRY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="flex items-end sm:col-span-3">
                <button
                  type="submit"
                  disabled={creating}
                  className={`${btnPrimaryCls} w-full`}
                >
                  <Plus className="h-4 w-4" />
                  {creating ? 'Gerando...' : 'Gerar código'}
                </button>
              </div>
            </form>

            <div>
              <h3 className="mb-3 text-xs font-medium text-zinc-400">
                Códigos emitidos ({convites.length})
              </h3>
              {loading ? (
                <TableSkeleton rows={3} cols={4} />
              ) : convites.length === 0 ? (
                <EmptyState
                  title="Nenhum código gerado"
                  description="Gere um código acima para autorizar a criação de uma nova conta."
                />
              ) : (
                <div className="max-h-72 overflow-y-auto divide-y divide-line rounded-lg border border-line bg-canvas">
                  {convites.map((item) => {
                    const status = getStatusLabel(item);
                    const isActive = status.label === 'Ativo';
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold tracking-wider text-white">
                              {item.codigo}
                            </span>
                            <span className="text-zinc-700" aria-hidden="true">
                              ·
                            </span>
                            <span className={`text-xs font-medium ${status.cls}`}>
                              {status.label}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-zinc-500">
                            {item.usado_por_email
                              ? `Usado por ${item.usado_por_email}`
                              : item.email_autorizado
                                ? `Reservado para ${item.email_autorizado}`
                                : 'Qualquer e-mail'}
                            {item.expira_em && !item.usado_em
                              ? ` · Expira em ${formatDateTime(item.expira_em)}`
                              : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {isActive && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  copyText(item.codigo, `row-${item.id}`, 'Código copiado.')
                                }
                                title="Copiar código"
                                className={iconBtnCls}
                              >
                                {copiedId === `row-${item.id}` ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => requestRevoke(item)}
                                title="Revogar código"
                                className={`${iconBtnCls} hover:text-amber-300`}
                              >
                                <Ban className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => requestDelete(item)}
                            title="Excluir registro"
                            className={`${iconBtnCls} hover:text-red-300`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-line pt-4">
              <p className="text-[11px] text-zinc-500">
                Cada código só pode ser utilizado uma vez.
              </p>
              <button type="button" onClick={onClose} className={btnSecondaryCls}>
                Fechar
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!confirmState}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirmar'}
        destructive
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          if (!confirmState) return;
          try {
            await confirmState.action();
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'Erro na operação.', 'error');
          } finally {
            setConfirmState(null);
          }
        }}
      />
    </>
  );
}
