import {
  FormEvent,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BarChart3,
  Boxes,
  CalendarDays,
  Database,
  Gem,
  LayoutDashboard,
  LogOut,
  Menu,
  Paintbrush,
  Plus,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import {
  AgendaItem,
  CaixaItem,
  PrefillServicoFromAgenda,
  SectionId,
  ServicoItem,
  ToastMessage,
  ToastType,
} from './types/studio';
import {
  getUserRole,
  loadStudioExtras,
  StudioExtrasState,
  subscribeStudioExtras,
} from './lib/studioStore';
import { AuthView } from './components/AuthView';
import { DashboardView } from './components/DashboardView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  ConfirmDialog,
  Field,
  inputCls,
  Modal,
  StudioMark,
  ToastContainer,
  ViewLoadingFallback,
} from './components/ui';

const CaixaView = lazy(() =>
  import('./components/CaixaView').then((m) => ({ default: m.CaixaView })),
);
const ServicosView = lazy(() =>
  import('./components/ServicosView').then((m) => ({ default: m.ServicosView })),
);
const AgendaView = lazy(() =>
  import('./components/AgendaView').then((m) => ({ default: m.AgendaView })),
);
const ClientesView = lazy(() =>
  import('./components/ClientesView').then((m) => ({ default: m.ClientesView })),
);
const PiercingView = lazy(() =>
  import('./components/PiercingView').then((m) => ({ default: m.PiercingView })),
);
const MateriaisView = lazy(() =>
  import('./components/MateriaisView').then((m) => ({ default: m.MateriaisView })),
);
const RelatoriosView = lazy(() =>
  import('./components/RelatoriosBackupViews').then((m) => ({ default: m.RelatoriosView })),
);
const BackupView = lazy(() =>
  import('./components/RelatoriosBackupViews').then((m) => ({ default: m.BackupView })),
);
const AutorizacoesModal = lazy(() =>
  import('./components/AutorizacoesModal').then((m) => ({ default: m.AutorizacoesModal })),
);

const NAV_ITEMS: {
  id: SectionId;
  label: string;
  Icon: typeof LayoutDashboard;
  cta?: string;
  adminOnly?: boolean;
}[] = [
  { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { id: 'caixa', label: 'Caixa', Icon: Wallet, cta: 'Novo lançamento', adminOnly: true },
  { id: 'servicos', label: 'Serviços', Icon: Paintbrush, cta: 'Novo serviço' },
  { id: 'agenda', label: 'Agenda', Icon: CalendarDays, cta: 'Novo agendamento' },
  { id: 'clientes', label: 'Clientes', Icon: Users, cta: 'Novo cliente' },
  { id: 'piercing', label: 'Piercing', Icon: Gem, cta: 'Adicionar estoque', adminOnly: true },
  { id: 'materiais', label: 'Materiais', Icon: Boxes, cta: 'Adicionar material', adminOnly: true },
  { id: 'relatorios', label: 'Relatórios', Icon: BarChart3 },
  { id: 'backup', label: 'Backup', Icon: Database, adminOnly: true },
];

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(() => {
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    return hash.includes('type=recovery') || search.includes('type=recovery');
  });

  const [section, setSection] = useState<SectionId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [repasseEstudioPct, setRepasseEstudioPct] = useState(30);
  const [repasseModalOpen, setRepasseModalOpen] = useState(false);
  const [autorizacoesOpen, setAutorizacoesOpen] = useState(false);
  const [repasseInput, setRepasseInput] = useState('30');
  const [savingRepasse, setSavingRepasse] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const [allServicos, setAllServicos] = useState<ServicoItem[]>([]);
  const [allCaixa, setAllCaixa] = useState<CaixaItem[]>([]);
  const [allAgenda, setAllAgenda] = useState<AgendaItem[]>([]);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [extras, setExtras] = useState<StudioExtrasState>(() => loadStudioExtras());

  const [createSignals, setCreateSignals] = useState<Record<SectionId, number>>({
    dashboard: 0,
    caixa: 0,
    servicos: 0,
    agenda: 0,
    clientes: 0,
    piercing: 0,
    materiais: 0,
    relatorios: 0,
    backup: 0,
  });

  const [prefillServico, setPrefillServico] = useState<PrefillServicoFromAgenda | null>(null);

  const toastIdRef = useRef(1);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
      }
      setSession(nextSession ?? null);
      setAuthReady(true);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const loadConfig = useCallback(async () => {
    const { data } = await supabase
      .from('studio_config')
      .select('repasse_porcentagem_estudio')
      .eq('id', 1)
      .maybeSingle();
    if (
      data &&
      data.repasse_porcentagem_estudio !== null &&
      data.repasse_porcentagem_estudio !== undefined
    ) {
      setRepasseEstudioPct(Number(data.repasse_porcentagem_estudio));
    }
  }, []);

  useEffect(() => {
    return subscribeStudioExtras(() => setExtras(loadStudioExtras()));
  }, []);

  const userRole = getUserRole(extras, session?.user?.email);
  const isAdmin = userRole === 'admin';
  const artistScope = isAdmin ? undefined : userRole;

  const visibleNavItems = useMemo(
    () => (isAdmin ? NAV_ITEMS : NAV_ITEMS.filter((item) => !item.adminOnly)),
    [isAdmin],
  );

  useEffect(() => {
    if (!isAdmin && NAV_ITEMS.find((i) => i.id === section)?.adminOnly) {
      setSection('dashboard');
    }
  }, [isAdmin, section]);

  const proximosAgendamentos = useMemo(() => {
    const agoraMs = Date.now();
    return allAgenda
      .filter((a) => {
        if (artistScope && a.tatuador_nome !== artistScope) return false;
        if (a.status === 'Cancelado' || a.status === 'Concluído') return false;
        const ms = new Date(a.data_hora).getTime();
        return !Number.isNaN(ms) && ms >= agoraMs;
      })
      .sort((a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime())
      .slice(0, 5);
  }, [allAgenda, artistScope]);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const [srvRes, cxRes, agRes] = await Promise.all([
        supabase
          .from('servicos')
          .select('*')
          .order('data', { ascending: false })
          .order('id', { ascending: false }),
        supabase
          .from('caixa')
          .select('*')
          .order('data', { ascending: false })
          .order('id', { ascending: false }),
        supabase
          .from('agenda')
          .select('*')
          .order('data_hora', { ascending: false })
          .limit(500),
      ]);
      if (srvRes.error) throw srvRes.error;
      if (cxRes.error) throw cxRes.error;
      if (agRes.error) throw agRes.error;
      setAllServicos((srvRes.data as ServicoItem[]) || []);
      setAllCaixa((cxRes.data as CaixaItem[]) || []);
      setAllAgenda((agRes.data as AgendaItem[]) || []);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Erro ao sincronizar dados.', 'error');
    } finally {
      setOverviewLoading(false);
    }
  }, [pushToast]);

  const handleGlobalRefresh = useCallback(async () => {
    await loadOverview();
    setRefreshToken((n) => n + 1);
  }, [loadOverview]);

  useEffect(() => {
    if (!session || isPasswordRecovery) return;
    loadConfig();
    loadOverview();
  }, [session, isPasswordRecovery, loadConfig, loadOverview]);

  async function handleSaveRepasse(e: FormEvent) {
    e.preventDefault();
    const val = parseInt(repasseInput, 10);
    if (Number.isNaN(val) || val < 0 || val > 100) {
      pushToast('Informe uma porcentagem entre 0 e 100.', 'error');
      return;
    }
    setSavingRepasse(true);
    try {
      const { error } = await supabase
        .from('studio_config')
        .update({ repasse_porcentagem_estudio: val })
        .eq('id', 1);
      if (error) throw error;
      setRepasseEstudioPct(val);
      setRepasseModalOpen(false);
      pushToast('Porcentagem padrão de repasse atualizada.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Erro ao salvar configuração.', 'error');
    } finally {
      setSavingRepasse(false);
    }
  }

  async function handleLogout() {
    setLogoutConfirmOpen(false);
    await supabase.auth.signOut();
    setSection('dashboard');
    setAllServicos([]);
    setAllCaixa([]);
    setAllAgenda([]);
  }

  const clearPrefill = useCallback(() => setPrefillServico(null), []);

  const triggerPrimaryAction = useCallback(() => {
    setCreateSignals((prev) => ({ ...prev, [section]: prev[section] + 1 }));
  }, [section]);

  const handleConvertAgenda = useCallback((prefill: PrefillServicoFromAgenda) => {
    setPrefillServico(prefill);
    setSection('servicos');
  }, []);

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-zinc-400">
        Verificando sessão...
      </div>
    );
  }

  if (!session || isPasswordRecovery) {
    return (
      <>
        <AuthView
          onToast={pushToast}
          recoveryMode={isPasswordRecovery}
          onRecoveryDone={() => {
            setIsPasswordRecovery(false);
            window.history.replaceState(null, '', window.location.pathname);
          }}
          onCancelRecovery={async () => {
            setIsPasswordRecovery(false);
            window.history.replaceState(null, '', window.location.pathname);
            await supabase.auth.signOut();
          }}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const activeNav = visibleNavItems.find((i) => i.id === section) ?? visibleNavItems[0];

  return (
    <div className="min-h-screen bg-canvas text-zinc-100">
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <OfflineIndicator />

      {/* Mobile backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/70 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-line bg-[#0A0A0D] transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-line px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <StudioMark className="h-5 w-5 shrink-0 text-brass" />
            <span className="font-display text-[15px] font-extrabold tracking-[0.06em] text-white whitespace-nowrap">
              DARK013TATTOO
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Fechar menu"
            className="rounded p-1 text-zinc-400 hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5" aria-label="Navegação principal">
          <p className="mb-2 px-3 text-[11px] font-medium tracking-wider text-zinc-500">
            Estúdio
          </p>
          {visibleNavItems.map(({ id, label, Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSection(id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-brass/30 bg-brass-soft text-brass'
                    : 'border-transparent text-zinc-400 hover:bg-surface-raised hover:text-zinc-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-line p-4 space-y-3">
          <div className="rounded-lg border border-line bg-surface px-3 py-2.5">
            <p className="truncate text-xs font-medium text-zinc-200" title={session.user.email || ''}>
              {session.user.email}
            </p>
            <p className="mt-0.5 text-[10px] text-brass">
              {isAdmin ? 'Administrador' : `Perfil · ${userRole}`}
            </p>
            <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-zinc-400 tabular-nums">
              <span>Estúdio {repasseEstudioPct}%</span>
              <span className="text-brass">Thalia {100 - repasseEstudioPct}%</span>
            </div>
            <div className="mt-1.5 flex h-1 overflow-hidden rounded-full bg-zinc-800">
              <div
                className="bg-zinc-300 transition-all"
                style={{ width: `${Math.max(0, Math.min(100, repasseEstudioPct))}%` }}
              />
              <div
                className="bg-brass transition-all"
                style={{ width: `${Math.max(0, Math.min(100, 100 - repasseEstudioPct))}%` }}
              />
            </div>
          </div>
          <PWAInstallButton />
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setAutorizacoesOpen(true);
                setMobileMenuOpen(false);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-brass/40 hover:text-brass"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Autorizações e perfis
            </button>
          )}
          <div className={`grid gap-2 ${isAdmin ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setRepasseInput(String(repasseEstudioPct));
                  setRepasseModalOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-line-strong hover:text-white"
              >
                <Settings className="h-3.5 w-3.5" />
                Repasse
              </button>
            )}
            <button
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-red-900 hover:text-red-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-line bg-canvas/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line text-zinc-300 hover:text-white lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-zinc-500 sm:inline whitespace-nowrap">DARK013TATTOO</span>
              <span className="hidden text-zinc-700 sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-display text-base font-bold text-white whitespace-nowrap">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeNav.cta && (
              <button type="button" onClick={triggerPrimaryAction} className={btnPrimaryCls}>
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">{activeNav.cta}</span>
                <span className="sm:hidden">Novo</span>
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div key={section} className="view-enter">
            {section === 'dashboard' && (
              <DashboardView
                servicos={allServicos}
                caixa={allCaixa}
                proximosAgendamentos={proximosAgendamentos}
                repasseEstudioPct={repasseEstudioPct}
                loading={overviewLoading}
                onNavigate={setSection}
                artistScope={artistScope}
              />
            )}

            {section !== 'dashboard' && (
              <Suspense fallback={<ViewLoadingFallback />}>
                {section === 'caixa' && isAdmin && (
                  <CaixaView
                    onToast={pushToast}
                    onDataChange={loadOverview}
                    refreshToken={refreshToken}
                    openCreateSignal={createSignals.caixa}
                  />
                )}

                {section === 'servicos' && (
                  <ServicosView
                    repasseEstudioPct={repasseEstudioPct}
                    onToast={pushToast}
                    onDataChange={loadOverview}
                    refreshToken={refreshToken}
                    openCreateSignal={createSignals.servicos}
                    prefillFromAgenda={prefillServico}
                    onClearPrefill={clearPrefill}
                    artistScope={artistScope}
                  />
                )}

                {section === 'agenda' && (
                  <AgendaView
                    onToast={pushToast}
                    onDataChange={loadOverview}
                    refreshToken={refreshToken}
                    openCreateSignal={createSignals.agenda}
                    onConvertToServico={handleConvertAgenda}
                    artistScope={artistScope}
                  />
                )}

                {section === 'clientes' && (
                  <ClientesView
                    servicos={artistScope ? allServicos.filter((s) => s.tatuador_nome === artistScope) : allServicos}
                    agenda={artistScope ? allAgenda.filter((a) => a.tatuador_nome === artistScope) : allAgenda}
                    onToast={pushToast}
                    openCreateSignal={createSignals.clientes}
                  />
                )}

                {section === 'piercing' && isAdmin && (
                  <PiercingView
                    onToast={pushToast}
                    onDataChange={loadOverview}
                    refreshToken={refreshToken}
                    openCreateSignal={createSignals.piercing}
                  />
                )}

                {section === 'materiais' && isAdmin && (
                  <MateriaisView
                    onToast={pushToast}
                    onDataChange={loadOverview}
                    refreshToken={refreshToken}
                    openCreateSignal={createSignals.materiais}
                  />
                )}

                {section === 'relatorios' && (
                  <RelatoriosView
                    servicos={allServicos}
                    caixa={allCaixa}
                    repasseEstudioPct={repasseEstudioPct}
                    onToast={pushToast}
                    onDataChange={loadOverview}
                    artistScope={artistScope}
                  />
                )}

                {section === 'backup' && isAdmin && (
                  <BackupView onToast={pushToast} onSyncAll={handleGlobalRefresh} />
                )}
              </Suspense>
            )}
          </div>
        </main>

        <footer className="border-t border-line px-6 py-5 text-center text-xs text-zinc-500">
          DARK013TATTOO · Gestão de estúdio · {new Date().getFullYear()}
        </footer>
      </div>

      {/* Modal Repasse */}
      <Modal
        open={repasseModalOpen}
        title="Configurar repasse — Thalia"
        onClose={() => setRepasseModalOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveRepasse} className="space-y-4">
          <Field
            label="Porcentagem do estúdio (%)"
            htmlFor="config-repasse"
            hint="O repasse para Thalia será automaticamente 100% menos este valor."
          >
            <input
              id="config-repasse"
              type="number"
              min="0"
              max="100"
              step="1"
              value={repasseInput}
              onChange={(e) => setRepasseInput(e.target.value)}
              required
              className={`${inputCls} font-mono tabular-nums`}
            />
          </Field>
          <div className="flex justify-end gap-3 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => setRepasseModalOpen(false)}
              className={btnSecondaryCls}
            >
              Cancelar
            </button>
            <button type="submit" disabled={savingRepasse} className={btnPrimaryCls}>
              {savingRepasse ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </Modal>

      {autorizacoesOpen && (
        <Suspense fallback={null}>
          <AutorizacoesModal
            open={autorizacoesOpen}
            onClose={() => setAutorizacoesOpen(false)}
            currentUserEmail={session.user.email ?? null}
            onToast={pushToast}
          />
        </Suspense>
      )}

      <ConfirmDialog
        open={logoutConfirmOpen}
        title="Sair da conta"
        message="Deseja encerrar sua sessão atual?"
        confirmLabel="Sair"
        destructive
        onCancel={() => setLogoutConfirmOpen(false)}
        onConfirm={handleLogout}
      />
    </div>
  );
}
