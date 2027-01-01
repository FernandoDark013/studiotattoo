import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Check, Pencil, TrendingDown, TrendingUp } from 'lucide-react';
import { AgendaItem, CaixaItem, SectionId, ServicoItem } from '../types/studio';
import {
  formatDate,
  formatDateTime,
  formatMoney,
  getLocalDateString,
  parseMoney,
  roundMoney,
} from '../lib/format';
import {
  loadStudioExtras,
  StudioExtrasState,
  subscribeStudioExtras,
  updateStudioExtras,
} from '../lib/studioStore';
import { btnPrimaryCls, btnSecondaryCls, inputCls } from './ui';
import heroAtelierImg from '../assets/images/studio_hero_atelier_1798739798539.jpg';

interface DashboardViewProps {
  servicos: ServicoItem[];
  caixa: CaixaItem[];
  proximosAgendamentos: AgendaItem[];
  repasseEstudioPct: number;
  loading: boolean;
  onNavigate: (section: SectionId) => void;
  artistScope?: string;
}

export function DashboardView({
  servicos,
  caixa,
  proximosAgendamentos,
  repasseEstudioPct,
  loading,
  onNavigate,
  artistScope,
}: DashboardViewProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [extras, setExtras] = useState<StudioExtrasState>(() => loadStudioExtras());
  const [editingMeta, setEditingMeta] = useState(false);
  const [metaInput, setMetaInput] = useState('');
  const repassePct = 100 - repasseEstudioPct;

  useEffect(() => {
    return subscribeStudioExtras(() => setExtras(loadStudioExtras()));
  }, []);

  const hojeLabel = useMemo(() => {
    const str = new Date().toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return str.charAt(0).toUpperCase() + str.slice(1);
  }, []);

  const stats = useMemo(() => {
    const saldoAtual = caixa.length > 0 ? parseMoney(caixa[0].saldo_final) : 0;
    const totalSaidas = caixa.reduce((sum, item) => sum + parseMoney(item.saidas), 0);
    const scoped = artistScope ? servicos.filter((s) => s.tatuador_nome === artistScope) : servicos;
    const faturamentoBruto = scoped.reduce((sum, sv) => sum + parseMoney(sv.valor_total), 0);

    const hoje = new Date();
    const curYm = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
    const prevDate = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
    const prevYm = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

    const mesAtualRows = scoped.filter((s) => s.data && s.data.startsWith(curYm));
    const mesAnteriorRows = scoped.filter((s) => s.data && s.data.startsWith(prevYm));
    const fatMesAtual = mesAtualRows.reduce((s, r) => s + parseMoney(r.valor_total), 0);
    const fatMesAnterior = mesAnteriorRows.reduce((s, r) => s + parseMoney(r.valor_total), 0);
    const variacaoPct =
      fatMesAnterior > 0
        ? ((fatMesAtual - fatMesAnterior) / fatMesAnterior) * 100
        : fatMesAtual > 0
          ? 100
          : 0;
    const ticketMedio = scoped.length > 0 ? faturamentoBruto / scoped.length : 0;

    let parteEstudio = 0;
    let repasseThalia = 0;
    for (const sv of scoped) {
      const val = parseMoney(sv.valor_total);
      if (sv.tatuador_nome === 'Thalia') {
        const pct = Number(sv.porcentagem_estudio ?? repasseEstudioPct);
        parteEstudio += val * (pct / 100);
        repasseThalia += val * (1 - pct / 100);
      } else {
        parteEstudio += val;
      }
    }

    return {
      saldoAtual,
      faturamentoBruto,
      parteEstudio,
      repasseThalia,
      totalSaidas,
      servicosRealizados: scoped.length,
      fatMesAtual,
      fatMesAnterior,
      variacaoPct,
      ticketMedio,
      scoped,
    };
  }, [caixa, servicos, repasseEstudioPct, artistScope]);

  const faturamentoMensal = useMemo(() => {
    const hoje = new Date();
    const out: { mes: string; total: number }[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
      const label = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
      const total = stats.scoped
        .filter((s) => {
          if (!s.data) return false;
          const [ano, mes] = s.data.split('-');
          return Number(mes) - 1 === d.getMonth() && Number(ano) === d.getFullYear();
        })
        .reduce((acc, sv) => acc + parseMoney(sv.valor_total), 0);
      out.push({ mes: label, total });
    }
    return out;
  }, [stats.scoped]);

  const distribuicaoTipos = useMemo(() => {
    const tatuagens = stats.scoped.filter((s) => s.tipo === 'Tatuagem').length;
    const piercings = stats.scoped.filter((s) => s.tipo === 'Piercing').length;
    return [
      { name: 'Tatuagens', value: tatuagens, color: '#D4B483' },
      { name: 'Piercings', value: piercings, color: '#52525E' },
    ];
  }, [stats.scoped]);

  const pendencias = useMemo(() => {
    const hojeYmd = getLocalDateString();
    const saldos: Array<{ servico: ServicoItem; valor: number }> = [];
    const retoques: Array<{ servico: ServicoItem; data: string }> = [];
    let totalPendente = 0;

    for (const s of stats.scoped) {
      const extra = extras.servicoExtras[String(s.id)];
      if (!extra) continue;
      if (extra.valorPendente > 0) {
        totalPendente += extra.valorPendente;
        saldos.push({ servico: s, valor: extra.valorPendente });
      }
      if (extra.retornoData && !extra.retornoConcluido) {
        retoques.push({ servico: s, data: extra.retornoData });
      }
    }

    retoques.sort((a, b) => a.data.localeCompare(b.data));
    const retoquesProximos = retoques.filter((r) => r.data >= hojeYmd || r.data < hojeYmd).slice(0, 4);
    return {
      totalPendente,
      saldos: saldos.slice(0, 4),
      retoques: retoquesProximos,
    };
  }, [stats.scoped, extras.servicoExtras]);

  const metaPct = extras.metaMensal > 0 ? Math.min(100, (stats.fatMesAtual / extras.metaMensal) * 100) : 0;

  function saveMeta() {
    const next = Math.max(0, roundMoney(metaInput));
    updateStudioExtras((curr) => ({ ...curr, metaMensal: next }));
    setEditingMeta(false);
  }

  const recentes = stats.scoped.slice(0, 5);

  const kpis = [
    { label: 'Faturamento bruto', value: formatMoney(stats.faturamentoBruto), tone: 'text-white' },
    { label: 'Parte do estúdio', value: formatMoney(stats.parteEstudio), tone: 'text-emerald-400' },
    { label: `Repasse Thalia (${repassePct}%)`, value: formatMoney(stats.repasseThalia), tone: 'text-brass' },
    { label: 'Total saídas', value: formatMoney(stats.totalSaidas), tone: 'text-red-400' },
    { label: 'Serviços realizados', value: String(stats.servicosRealizados), tone: 'text-white' },
  ];

  return (
    <div className="space-y-6">
      {/* Banner editorial do estúdio com âncora financeira */}
      <section className="relative overflow-hidden rounded-xl border border-line bg-surface">
        {heroImgFailed ? (
          <div className="absolute inset-0 bg-gradient-to-br from-[#191510] via-surface to-canvas" />
        ) : (
          <img
            src={heroAtelierImg}
            alt="Ambiente do estúdio DARK013TATTOO"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#070708]/95 via-[#070708]/82 to-[#070708]/60" />

        <div className="relative flex flex-col gap-6 px-6 py-7 sm:px-8 sm:py-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-zinc-400">{hojeLabel}</p>
            <h2 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl [text-wrap:balance]">
              Visão geral do estúdio
            </h2>
            <p className="mt-2 text-xs text-zinc-400 sm:text-sm">
              Estúdio {repasseEstudioPct}% · Thalia {repassePct}% · {proximosAgendamentos.length}{' '}
              {proximosAgendamentos.length === 1 ? 'agendamento futuro' : 'agendamentos futuros'}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('servicos')}
                className={btnPrimaryCls}
              >
                Registrar serviço
              </button>
              <button
                type="button"
                onClick={() => onNavigate('agenda')}
                className={btnSecondaryCls}
              >
                Ver agenda
              </button>
            </div>
          </div>

          <div className="lg:text-right">
            <p className="text-xs font-medium text-zinc-400">Saldo atual em caixa</p>
            {loading ? (
              <div className="mt-2 h-9 w-44 animate-pulse rounded bg-zinc-800/80 lg:ml-auto" />
            ) : (
              <p className="mt-1 font-mono text-3xl font-semibold tracking-tight text-brass tabular-nums sm:text-4xl">
                {formatMoney(stats.saldoAtual)}
              </p>
            )}
            <button
              type="button"
              onClick={() => onNavigate('caixa')}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-zinc-300 transition-colors hover:text-brass"
            >
              Abrir fluxo de caixa
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Meta mensal + comparação com mês anterior */}
      <section className="grid grid-cols-1 gap-4 rounded-xl border border-line bg-surface p-5 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-bold text-white">Meta mensal</h2>
              {!artistScope && !editingMeta && (
                <button
                  type="button"
                  onClick={() => {
                    setMetaInput(String(extras.metaMensal));
                    setEditingMeta(true);
                  }}
                  aria-label="Editar meta mensal"
                  className="rounded p-1 text-zinc-500 transition-colors hover:text-brass"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {editingMeta ? (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  step="100"
                  aria-label="Valor da meta mensal"
                  value={metaInput}
                  onChange={(e) => setMetaInput(e.target.value)}
                  className={`${inputCls} w-28 py-1 font-mono text-xs tabular-nums`}
                />
                <button
                  type="button"
                  onClick={saveMeta}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-brass text-[#0B0A08]"
                  aria-label="Salvar meta"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <span className="font-mono text-xs text-zinc-400 tabular-nums">
                {formatMoney(stats.fatMesAtual)} / {formatMoney(extras.metaMensal)} ({metaPct.toFixed(0)}%)
              </span>
            )}
          </div>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full bg-brass transition-all duration-300"
              style={{ width: `${metaPct}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-3 lg:col-span-6 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <div>
            <p className="text-[11px] text-zinc-500">Ticket médio</p>
            <p className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
              {formatMoney(stats.ticketMedio)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-500">Vs. mês anterior</p>
            <p
              className={`mt-1 inline-flex items-center gap-1 font-mono text-sm font-semibold tabular-nums ${
                stats.variacaoPct >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {stats.variacaoPct >= 0 ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" />
              )}
              {stats.variacaoPct >= 0 ? '+' : ''}
              {stats.variacaoPct.toFixed(1)}%
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <p className="text-[11px] text-zinc-500">Saldo a receber</p>
            <p
              className={`mt-1 font-mono text-sm font-semibold tabular-nums ${
                pendencias.totalPendente > 0 ? 'text-amber-400' : 'text-zinc-300'
              }`}
            >
              {formatMoney(pendencias.totalPendente)}
            </p>
          </div>
        </div>
      </section>

      {/* KPIs secundários em grade plana */}
      <section className="grid grid-cols-1 overflow-hidden rounded-xl border border-line bg-surface sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map((kpi, idx) => (
          <div
            key={kpi.label}
            className={`px-5 py-5 border-line ${
              idx < 4 ? 'lg:border-r max-sm:border-b' : ''
            } ${idx % 2 === 0 && idx < 4 ? 'sm:max-lg:border-r' : ''} ${
              idx < 4 ? 'sm:max-lg:border-b' : 'sm:max-lg:col-span-2'
            }`}
          >
            <p className="text-xs font-medium text-zinc-400">{kpi.label}</p>
            {loading ? (
              <div className="mt-2.5 h-6 w-28 animate-pulse rounded bg-zinc-800/80" />
            ) : (
              <p className={`mt-2 font-mono text-xl font-semibold tracking-tight tabular-nums ${kpi.tone}`}>
                {kpi.value}
              </p>
            )}
          </div>
        ))}
      </section>

      {/* Gráficos */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-line bg-surface p-6 lg:col-span-8">
          <div className="mb-5 flex items-baseline justify-between gap-4">
            <h2 className="font-display text-base font-bold text-white">Faturamento mensal</h2>
            <span className="text-xs text-zinc-500">Últimos 6 meses</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={faturamentoMensal} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#1B1B22" vertical={false} />
                <XAxis
                  dataKey="mes"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#A1A1AA', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={68}
                  tickFormatter={(v) => `R$ ${Number(v).toLocaleString('pt-BR')}`}
                  tick={{ fill: '#71717A', fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(212,180,131,0.06)' }}
                  contentStyle={{
                    backgroundColor: '#121216',
                    border: '1px solid #32323D',
                    borderRadius: '8px',
                    color: '#F4F3EF',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => [formatMoney(value), 'Faturamento']}
                />
                <Bar dataKey="total" fill="#D4B483" radius={[4, 4, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-6 lg:col-span-4">
          <div className="mb-5 flex items-baseline justify-between gap-4">
            <h2 className="font-display text-base font-bold text-white">Distribuição por tipo</h2>
            <span className="text-xs text-zinc-500">{stats.servicosRealizados} itens</span>
          </div>
          {stats.servicosRealizados === 0 ? (
            <div className="flex h-64 items-center justify-center text-xs text-zinc-500">
              Sem serviços registrados ainda.
            </div>
          ) : (
            <div className="flex h-64 flex-col justify-between">
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={distribuicaoTipos}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      stroke="#0E0E11"
                      strokeWidth={3}
                    >
                      {distribuicaoTipos.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#121216',
                        border: '1px solid #32323D',
                        borderRadius: '8px',
                        color: '#F4F3EF',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex items-center justify-center gap-6 text-xs text-zinc-300">
                {distribuicaoTipos.map((entry) => (
                  <div key={entry.name} className="flex items-center gap-2">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span>
                      {entry.name} <strong className="font-mono tabular-nums">{entry.value}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Listas recentes */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-6">
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-bold text-white">Últimos serviços</h2>
            <button
              type="button"
              onClick={() => onNavigate('servicos')}
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 transition-colors hover:text-brass whitespace-nowrap"
            >
              Ver todos
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {recentes.length === 0 ? (
            <p className="py-6 text-xs text-zinc-500">Nenhum serviço registrado até o momento.</p>
          ) : (
            <div className="divide-y divide-line">
              {recentes.map((sv) => (
                <div
                  key={sv.id}
                  className="-mx-2 flex items-center justify-between gap-4 rounded-lg px-2 py-3 transition-colors hover:bg-surface-raised/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-100">{sv.cliente}</p>
                    <p className="mt-0.5 truncate text-xs text-zinc-500">
                      {formatDate(sv.data)} · {sv.tipo} · {sv.tatuador_nome}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-medium text-zinc-100 tabular-nums whitespace-nowrap">
                    {formatMoney(sv.valor_total)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-line bg-surface p-6">
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-bold text-white">Próximos agendamentos</h2>
            <button
              type="button"
              onClick={() => onNavigate('agenda')}
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 transition-colors hover:text-brass whitespace-nowrap"
            >
              Abrir agenda
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {proximosAgendamentos.length === 0 ? (
            <p className="py-6 text-xs text-zinc-500">Nenhum agendamento futuro pendente.</p>
          ) : (
            <div className="divide-y divide-line">
              {proximosAgendamentos.map((ag) => (
                <div
                  key={ag.id}
                  className="-mx-2 flex items-center justify-between gap-4 rounded-lg px-2 py-3 transition-colors hover:bg-surface-raised/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-100">{ag.cliente}</p>
                    <p className="mt-0.5 truncate text-xs text-zinc-500">
                      {ag.tipo_servico} · {ag.tatuador_nome} · {ag.status}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-brass tabular-nums whitespace-nowrap">
                    {formatDateTime(ag.data_hora)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {(pendencias.retoques.length > 0 || pendencias.saldos.length > 0) && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface p-6">
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="font-display text-base font-bold text-white">Retoques e revisões</h2>
              <button
                type="button"
                onClick={() => onNavigate('servicos')}
                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-brass"
              >
                Abrir serviços
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {pendencias.retoques.length === 0 ? (
              <p className="py-4 text-xs text-zinc-500">Nenhum retoque pendente.</p>
            ) : (
              <div className="divide-y divide-line">
                {pendencias.retoques.map(({ servico, data }) => (
                  <div key={servico.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-100">{servico.cliente}</p>
                      <p className="truncate text-xs text-zinc-500">
                        {servico.tipo} · {servico.tatuador_nome}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-xs tabular-nums whitespace-nowrap ${
                        data < getLocalDateString() ? 'text-amber-400' : 'text-zinc-300'
                      }`}
                    >
                      {formatDate(data)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-line bg-surface p-6">
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="font-display text-base font-bold text-white">Saldos em aberto</h2>
              <button
                type="button"
                onClick={() => onNavigate('clientes')}
                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-brass"
              >
                Ver clientes
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {pendencias.saldos.length === 0 ? (
              <p className="py-4 text-xs text-zinc-500">Todos os serviços quitados.</p>
            ) : (
              <div className="divide-y divide-line">
                {pendencias.saldos.map(({ servico, valor }) => (
                  <div key={servico.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-100">{servico.cliente}</p>
                      <p className="truncate text-xs text-zinc-500">
                        {formatDate(servico.data)} · {servico.tipo}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-medium text-amber-400 tabular-nums whitespace-nowrap">
                      {formatMoney(valor)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
