import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FileDown, Pencil, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { PiercingItem, ToastType, VendaPiercingItem } from '../types/studio';
import {
  formatDate,
  formatMoney,
  getLocalDateString,
  parseMoney,
  roundMoney,
  toLocalYearMonth,
} from '../lib/format';
import { registrarEntradaCaixa, registrarSaidaCaixa } from '../lib/caixa';
import { downloadListaComprasPdf } from '../lib/pdfExtras';
import {
  loadStudioExtras,
  StudioExtrasState,
  subscribeStudioExtras,
  updateStudioExtras,
} from '../lib/studioStore';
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
import piercingBannerImg from '../assets/images/studio_piercing_slate_1798739798869.jpg';

interface PiercingViewProps {
  onToast: (message: string, type?: ToastType) => void;
  onDataChange: () => void;
  refreshToken: number;
  openCreateSignal: number;
}

export function PiercingView({
  onToast,
  onDataChange,
  refreshToken,
  openCreateSignal,
}: PiercingViewProps) {
  const [estoque, setEstoque] = useState<PiercingItem[]>([]);
  const [vendas, setVendas] = useState<VendaPiercingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [bannerImgFailed, setBannerImgFailed] = useState(false);

  const [vendaPiercingId, setVendaPiercingId] = useState('');
  const [vendaQtd, setVendaQtd] = useState('1');
  const [vendaCliente, setVendaCliente] = useState('');
  const [selling, setSelling] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PiercingItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formNome, setFormNome] = useState('');
  const [formQtd, setFormQtd] = useState('0');
  const [formPreco, setFormPreco] = useState('0');
  const [formCusto, setFormCusto] = useState('0');
  const [formMinimo, setFormMinimo] = useState('3');
  const [extras, setExtras] = useState<StudioExtrasState>(() => loadStudioExtras());

  const [confirmState, setConfirmState] = useState<{
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    action: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    return subscribeStudioExtras(() => setExtras(loadStudioExtras()));
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: est, error: e1 }, { data: vnd, error: e2 }] = await Promise.all([
        supabase.from('piercings_estoque').select('*').order('nome', { ascending: true }),
        supabase
          .from('vendas_piercing')
          .select('*, piercing:piercings_estoque(nome, custo_unitario)')
          .order('data', { ascending: false })
          .limit(1000),
      ]);
      if (e1) throw e1;
      if (e2) throw e2;
      setEstoque((est as PiercingItem[]) || []);
      setVendas((vnd as VendaPiercingItem[]) || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao carregar piercings.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshToken]);

  const openNewModal = useCallback(() => {
    setEditing(null);
    setFormNome('');
    setFormQtd('0');
    setFormPreco('0');
    setFormCusto('0');
    setFormMinimo('3');
    setModalOpen(true);
  }, []);

  useEffect(() => {
    if (openCreateSignal > 0) openNewModal();
  }, [openCreateSignal, openNewModal]);

  function openEditModal(item: PiercingItem) {
    setEditing(item);
    setFormNome(item.nome);
    setFormQtd(String(item.quantidade));
    setFormPreco(String(parseMoney(item.preco_venda)));
    setFormCusto(String(parseMoney(item.custo_unitario)));
    setFormMinimo(String(extras.minEstoquePiercings[String(item.id)] ?? 3));
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const nome = formNome.trim();
    const quantidade = parseInt(formQtd, 10);
    const preco_venda = roundMoney(formPreco);
    const custo_unitario = roundMoney(formCusto);
    const minimo = Math.max(0, parseInt(formMinimo, 10) || 0);

    if (!nome) {
      onToast('Nome é obrigatório.', 'error');
      return;
    }
    if (Number.isNaN(quantidade) || quantidade < 0) {
      onToast('Quantidade inválida.', 'error');
      return;
    }
    if (!editing && custo_unitario <= 0) {
      onToast('Para novo piercing, o custo unitário é obrigatório.', 'error');
      return;
    }

    setSaving(true);
    try {
      const dataHoje = getLocalDateString();
      let targetId: number | null = editing ? editing.id : null;
      if (editing) {
        const diff = quantidade - editing.quantidade;
        const { error } = await supabase
          .from('piercings_estoque')
          .update({ nome, quantidade, preco_venda, custo_unitario })
          .eq('id', editing.id);
        if (error) throw error;
        if (diff > 0 && diff * custo_unitario > 0) {
          await registrarSaidaCaixa(
            dataHoje,
            diff * custo_unitario,
            `Adição ao estoque: +${diff} un. de ${nome}`,
          );
        }
        onToast('Piercing atualizado.', 'success');
      } else {
        const { data: inserted, error } = await supabase
          .from('piercings_estoque')
          .insert([{ nome, quantidade, preco_venda, custo_unitario }])
          .select('id')
          .single();
        if (error) throw error;
        targetId = inserted?.id ?? null;
        if (quantidade * custo_unitario > 0) {
          await registrarSaidaCaixa(
            dataHoje,
            quantidade * custo_unitario,
            `Compra: ${quantidade} un. de ${nome}`,
          );
        }
        onToast('Piercing adicionado ao estoque.', 'success');
      }
      if (targetId !== null) {
        updateStudioExtras((curr) => ({
          ...curr,
          minEstoquePiercings: {
            ...curr.minEstoquePiercings,
            [String(targetId)]: minimo,
          },
        }));
      }
      setModalOpen(false);
      await loadData();
      onDataChange();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao salvar piercing.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleVenda(e: FormEvent) {
    e.preventDefault();
    const qtd = parseInt(vendaQtd, 10) || 0;
    if (!vendaPiercingId) {
      onToast('Selecione um piercing.', 'error');
      return;
    }
    if (qtd <= 0) {
      onToast('Quantidade deve ser maior que zero.', 'error');
      return;
    }

    setSelling(true);
    try {
      const { data: piercing, error: fetchErr } = await supabase
        .from('piercings_estoque')
        .select('*')
        .eq('id', vendaPiercingId)
        .single();
      if (fetchErr || !piercing || piercing.quantidade < qtd) {
        throw new Error('Estoque insuficiente para esta venda.');
      }
      const valorTotal = roundMoney(qtd * parseMoney(piercing.preco_venda));

      const { error: updErr } = await supabase
        .from('piercings_estoque')
        .update({ quantidade: piercing.quantidade - qtd })
        .eq('id', vendaPiercingId);
      if (updErr) throw updErr;

      const clienteClean = vendaCliente.trim();
      const { error: insErr } = await supabase.from('vendas_piercing').insert([
        {
          piercing_id: piercing.id,
          quantidade: qtd,
          valor_total: valorTotal,
          cliente: clienteClean || null,
          data: getLocalDateString(),
        },
      ]);
      if (insErr) {
        await supabase
          .from('piercings_estoque')
          .update({ quantidade: piercing.quantidade })
          .eq('id', vendaPiercingId);
        throw insErr;
      }

      if (valorTotal > 0) {
        await registrarEntradaCaixa(
          getLocalDateString(),
          valorTotal,
          `Venda: ${qtd} un. de ${piercing.nome}${clienteClean ? ` - ${clienteClean}` : ''}`,
        );
      }

      setVendaQtd('1');
      setVendaCliente('');
      onToast(`Venda registrada: ${formatMoney(valorTotal)}`, 'success');
      await loadData();
      onDataChange();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao registrar venda.', 'error');
    } finally {
      setSelling(false);
    }
  }

  function requestPopularExemplos() {
    setConfirmState({
      message: 'Adicionar os piercings de exemplo que ainda não estão no estoque?',
      confirmLabel: 'Adicionar',
      action: async () => {
        const exemplos = [
          { nome: 'Piercing Nariz Cristal', quantidade: 10, preco_venda: 80, custo_unitario: 25 },
          { nome: 'Piercing Septo Aço', quantidade: 8, preco_venda: 120, custo_unitario: 35 },
          { nome: 'Piercing Lábio Argola', quantidade: 5, preco_venda: 70, custo_unitario: 20 },
        ];
        for (const item of exemplos) {
          const { data: ex } = await supabase
            .from('piercings_estoque')
            .select('id')
            .eq('nome', item.nome)
            .maybeSingle();
          if (!ex) {
            await supabase.from('piercings_estoque').insert([item]);
          }
        }
        onToast('Exemplos adicionados.', 'success');
        await loadData();
      },
    });
  }

  const analise = useMemo(() => {
    const totalVendas = vendas.reduce((s, v) => s + parseMoney(v.valor_total), 0);
    const totalCusto = vendas.reduce(
      (s, v) => s + parseMoney(v.piercing?.custo_unitario) * (Number(v.quantidade) || 0),
      0,
    );
    const lucro = totalVendas - totalCusto;
    const margem = totalVendas > 0 ? ((lucro / totalVendas) * 100).toFixed(1) : '0.0';
    const counts = new Map<string, number>();
    for (const v of vendas) {
      const nome = v.piercing?.nome || 'Desconhecido';
      counts.set(nome, (counts.get(nome) || 0) + (Number(v.quantidade) || 0));
    }
    const top = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0] || null;
    return { totalVendas, totalCusto, lucro, margem, top };
  }, [vendas]);

  const chartData = useMemo(() => {
    const hoje = new Date();
    const out: { mes: string; total: number }[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
      const ym = toLocalYearMonth(d);
      out.push({
        mes: d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', ''),
        total: vendas
          .filter((v) => v.data && String(v.data).startsWith(ym))
          .reduce((s, v) => s + parseMoney(v.valor_total), 0),
      });
    }
    return out;
  }, [vendas]);

  const disponiveis = estoque.filter((p) => p.quantidade > 0);
  const selectedPiercing = disponiveis.find((p) => String(p.id) === vendaPiercingId);
  const totalVendaPreview = selectedPiercing
    ? parseMoney(selectedPiercing.preco_venda) * (parseInt(vendaQtd, 10) || 0)
    : 0;

  const getMinimo = useCallback(
    (id: number) => extras.minEstoquePiercings[String(id)] ?? 3,
    [extras.minEstoquePiercings],
  );

  const itensRepor = useMemo(
    () =>
      estoque
        .filter((p) => p.quantidade <= getMinimo(p.id))
        .map((p) => {
          const min = getMinimo(p.id);
          return {
            categoria: 'Piercing',
            nome: p.nome,
            atual: p.quantidade,
            minimo: min,
            sugerido: Math.max(1, min * 2 - p.quantidade),
            custoUnit: parseMoney(p.custo_unitario),
          };
        }),
    [estoque, getMinimo],
  );

  async function handleExportListaCompras() {
    if (itensRepor.length === 0) {
      onToast('Todas as joias estão acima do estoque mínimo.', 'info');
      return;
    }
    try {
      await downloadListaComprasPdf(itensRepor);
      onToast('Lista de reposição PDF gerada.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao gerar PDF.', 'error');
    }
  }

  const { totalUnidades, valorEstoque } = useMemo(
    () => ({
      totalUnidades: estoque.reduce((sum, item) => sum + (Number(item.quantidade) || 0), 0),
      valorEstoque: estoque.reduce(
        (sum, item) => sum + parseMoney(item.preco_venda) * (Number(item.quantidade) || 0),
        0,
      ),
    }),
    [estoque],
  );

  return (
    <div className="space-y-6">
      {/* Vitrine editorial */}
      <section className="relative overflow-hidden rounded-xl border border-line bg-surface">
        {bannerImgFailed ? (
          <div className="absolute inset-0 bg-gradient-to-br from-[#191510] via-surface to-canvas" />
        ) : (
          <img
            src={piercingBannerImg}
            alt="Joias de body piercing em titânio e ouro escovado sobre ardósia"
            referrerPolicy="no-referrer"
            onError={() => setBannerImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-50"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#070708]/95 via-[#070708]/80 to-[#070708]/55" />
        <div className="relative flex flex-col gap-4 px-6 py-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium text-zinc-400">Body Piercing &amp; Joalheria</p>
            <h2 className="mt-1 font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              Vitrine e estoque de joias
            </h2>
            <p className="mt-1.5 font-mono text-xs text-zinc-400 tabular-nums">
              {estoque.length} modelos · {totalUnidades} unidades disponíveis
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-xs text-zinc-400">Potencial em estoque</p>
            <p className="mt-0.5 font-mono text-2xl font-semibold text-brass tabular-nums">
              {formatMoney(valorEstoque)}
            </p>
          </div>
        </div>
      </section>

      {/* Resumo de vendas */}
      <section className="grid grid-cols-1 overflow-hidden rounded-xl border border-line bg-surface sm:grid-cols-2 lg:grid-cols-4">
        <div className="border-b border-line px-5 py-4 sm:border-r lg:border-b-0">
          <p className="text-xs text-zinc-400">Vendas totais</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums">
            {formatMoney(analise.totalVendas)}
          </p>
        </div>
        <div className="border-b border-line px-5 py-4 lg:border-b-0 lg:border-r">
          <p className="text-xs text-zinc-400">Custo total</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-red-400 tabular-nums">
            {formatMoney(analise.totalCusto)}
          </p>
        </div>
        <div className="border-b border-line px-5 py-4 sm:border-b-0 sm:border-r">
          <p className="text-xs text-zinc-400">Lucro · Margem {analise.margem}%</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-emerald-400 tabular-nums">
            {formatMoney(analise.lucro)}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-zinc-400">Mais vendido</p>
          <p className="mt-1.5 truncate text-base font-semibold text-zinc-100">
            {analise.top ? analise.top[0] : '-'}
          </p>
          {analise.top && (
            <p className="font-mono text-xs text-zinc-500 tabular-nums">{analise.top[1]} un.</p>
          )}
        </div>
      </section>

      {/* Gráfico + Venda rápida */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-line bg-surface p-6 lg:col-span-7">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-display text-base font-bold text-white">Vendas de piercings</h2>
            <span className="text-xs text-zinc-500">Últimos 6 meses</span>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke="#1E1E24" vertical={false} />
                <XAxis
                  dataKey="mes"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#A1A1AA', fontSize: 11 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={62}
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
                  formatter={(value: unknown) => [formatMoney(value), 'Vendas']}
                />
                <Bar dataKey="total" fill="#D4B483" radius={[4, 4, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <form
          onSubmit={handleVenda}
          className="flex flex-col justify-between rounded-xl border border-line bg-surface p-6 lg:col-span-5"
        >
          <div className="space-y-4">
            <h2 className="font-display text-base font-bold text-white">Registrar venda</h2>
            <Field label="Piercing" htmlFor="venda-piercing">
              <select
                id="venda-piercing"
                value={vendaPiercingId}
                onChange={(e) => setVendaPiercingId(e.target.value)}
                className={inputCls}
              >
                <option value="">Selecione um item em estoque</option>
                {disponiveis.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.nome} · {formatMoney(p.preco_venda)} ({p.quantidade} un.)
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Quantidade" htmlFor="venda-qtd">
                <input
                  id="venda-qtd"
                  type="number"
                  min="1"
                  step="1"
                  value={vendaQtd}
                  onChange={(e) => setVendaQtd(e.target.value)}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </Field>
              <Field label="Cliente (opcional)" htmlFor="venda-cliente">
                <input
                  id="venda-cliente"
                  type="text"
                  placeholder="Nome"
                  value={vendaCliente}
                  onChange={(e) => setVendaCliente(e.target.value)}
                  className={inputCls}
                />
              </Field>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between gap-4 border-t border-line pt-4">
            <div>
              <p className="text-xs text-zinc-500">Total da venda</p>
              <p className="font-mono text-lg font-semibold text-brass tabular-nums">
                {formatMoney(totalVendaPreview)}
              </p>
            </div>
            <button type="submit" disabled={selling} className={btnPrimaryCls}>
              {selling ? 'Registrando...' : 'Finalizar venda'}
            </button>
          </div>
        </form>
      </section>

      {/* Estoque */}
      <section className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="font-display text-base font-bold text-white">Estoque de piercings</h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportListaCompras}
              className={btnSecondaryCls}
            >
              <FileDown className="h-4 w-4" />
              Lista de compras{itensRepor.length > 0 ? ` (${itensRepor.length})` : ''}
            </button>
            <button type="button" onClick={requestPopularExemplos} className={btnSecondaryCls}>
              Popular exemplos
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[660px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-[#0B0B0E] text-xs font-medium text-zinc-400">
                <th className="px-4 py-3">Nome</th>
                <th className="px-4 py-3 text-right">Quantidade</th>
                <th className="px-4 py-3 text-right">Mínimo</th>
                <th className="px-4 py-3 text-right">Preço venda</th>
                <th className="px-4 py-3 text-right">Custo unitário</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeleton cols={6} rows={4} />
              ) : estoque.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyState
                      title="Estoque vazio"
                      description="Adicione joias ou use os exemplos iniciais para começar a vender."
                      actionLabel="Adicionar piercing"
                      onAction={openNewModal}
                    />
                  </td>
                </tr>
              ) : (
                estoque.map((p) => {
                  const min = getMinimo(p.id);
                  const isLow = p.quantidade <= min && p.quantidade > 0;
                  return (
                    <tr
                      key={p.id}
                      className="border-b border-line/70 transition-colors last:border-b-0 hover:bg-surface-raised"
                    >
                      <td className="px-4 py-3 text-xs font-medium text-zinc-100">{p.nome}</td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-xs tabular-nums ${
                          p.quantidade === 0
                            ? 'text-red-400'
                            : isLow
                              ? 'text-amber-400'
                              : 'text-zinc-300'
                        }`}
                      >
                        {p.quantidade}
                        {p.quantidade === 0 ? (
                          <span className="ml-1.5 font-sans text-[11px] text-red-400">
                            · Esgotado
                          </span>
                        ) : isLow ? (
                          <span className="ml-1.5 font-sans text-[11px] text-amber-400">
                            · Repor
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-zinc-500 tabular-nums">
                        {min}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-zinc-100 tabular-nums">
                        {formatMoney(p.preco_venda)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-zinc-400 tabular-nums">
                        {formatMoney(p.custo_unitario)}
                      </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          aria-label="Editar piercing"
                          className={iconBtnCls}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              message: `Excluir "${p.nome}" do estoque?`,
                              confirmLabel: 'Excluir',
                              destructive: true,
                              action: async () => {
                                const { error } = await supabase
                                  .from('piercings_estoque')
                                  .delete()
                                  .eq('id', p.id);
                                if (error) throw error;
                                onToast('Piercing excluído.', 'success');
                                await loadData();
                              },
                            })
                          }
                          aria-label="Excluir piercing"
                          className={`${iconBtnCls} hover:text-red-400`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Histórico de vendas */}
      <section className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-base font-bold text-white">Histórico de vendas</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-[#0B0B0E] text-xs font-medium text-zinc-400">
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Piercing</th>
                <th className="px-4 py-3 text-right">Qtd</th>
                <th className="px-4 py-3 text-right">Valor total</th>
                <th className="px-4 py-3">Cliente</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeleton cols={5} rows={4} />
              ) : vendas.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-zinc-500">
                    Nenhuma venda registrada.
                  </td>
                </tr>
              ) : (
                vendas.slice(0, 100).map((v) => (
                  <tr
                    key={v.id}
                    className="border-b border-line/70 transition-colors last:border-b-0 hover:bg-surface-raised"
                  >
                    <td className="px-4 py-3 font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                      {formatDate(v.data)}
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-100">
                      {v.piercing?.nome || '-'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-zinc-300 tabular-nums">
                      {v.quantidade}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-medium text-emerald-400 tabular-nums">
                      {formatMoney(v.valor_total)}
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-400">{v.cliente || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={modalOpen}
        title={editing ? 'Editar piercing' : 'Adicionar piercing'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Nome" htmlFor="piercing-nome">
            <input
              id="piercing-nome"
              type="text"
              value={formNome}
              onChange={(e) => setFormNome(e.target.value)}
              required
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Quantidade" htmlFor="piercing-qtd">
              <input
                id="piercing-qtd"
                type="number"
                min="0"
                step="1"
                value={formQtd}
                onChange={(e) => setFormQtd(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Preço venda (R$)" htmlFor="piercing-preco">
              <input
                id="piercing-preco"
                type="number"
                min="0"
                step="0.01"
                value={formPreco}
                onChange={(e) => setFormPreco(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Custo unitário (R$)" htmlFor="piercing-custo">
              <input
                id="piercing-custo"
                type="number"
                min="0"
                step="0.01"
                value={formCusto}
                onChange={(e) => setFormCusto(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>
          <Field label="Estoque mínimo (alerta de reposição)" htmlFor="piercing-min">
            <input
              id="piercing-min"
              type="number"
              min="0"
              step="1"
              value={formMinimo}
              onChange={(e) => setFormMinimo(e.target.value)}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </Field>
          <div className="flex justify-end gap-3 border-t border-line pt-4">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmState)}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel}
        destructive={confirmState?.destructive}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          const cur = confirmState;
          setConfirmState(null);
          if (!cur) return;
          try {
            await cur.action();
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'Erro na operação.', 'error');
          }
        }}
      />
    </div>
  );
}
