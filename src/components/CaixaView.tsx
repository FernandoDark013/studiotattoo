import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Calculator, Download, Pencil, Search, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { CAIXA_CATEGORIES, CaixaItem, ToastType, UNIT_OPTIONS } from '../types/studio';
import {
  formatDate,
  formatMoney,
  formatMonthYear,
  getLocalDateString,
  parseMoney,
  roundMoney,
} from '../lib/format';
import { obterUltimoCaixa, recalcularTodosSaldosCaixa } from '../lib/caixa';
import { downloadCsv, formatCaixaDescricao, parseCaixaCategoria } from '../lib/studioTools';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  ConfirmDialog,
  EmptyState,
  Field,
  iconBtnCls,
  inputCls,
  Modal,
  Pagination,
  TableSkeleton,
} from './ui';

interface CaixaViewProps {
  onToast: (message: string, type?: ToastType) => void;
  onDataChange: () => void;
  refreshToken: number;
  openCreateSignal: number;
}

const PAGE_SIZE = 10;

export function CaixaView({
  onToast,
  onDataChange,
  refreshToken,
  openCreateSignal,
}: CaixaViewProps) {
  const [rows, setRows] = useState<CaixaItem[]>([]);
  const [resumoRows, setResumoRows] = useState<Pick<CaixaItem, 'id' | 'data' | 'entradas' | 'saidas' | 'saldo_final'>[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [searchInput, setSearchInput] = useState('');
  const [searchApplied, setSearchApplied] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [filtroInicio, setFiltroInicio] = useState('');
  const [filtroFim, setFiltroFim] = useState('');
  const [exportingCsv, setExportingCsv] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CaixaItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState(getLocalDateString());
  const [formSaldoInicial, setFormSaldoInicial] = useState('0');
  const [formEntradas, setFormEntradas] = useState('0');
  const [formSaidas, setFormSaidas] = useState('0');
  const [formCategoria, setFormCategoria] = useState('');
  const [formDescricao, setFormDescricao] = useState('');
  const [formQuantidade, setFormQuantidade] = useState('');
  const [formUnidade, setFormUnidade] = useState('');

  const [confirmState, setConfirmState] = useState<{
    message: string;
    destructive?: boolean;
    confirmLabel?: string;
    action: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearchApplied(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const offset = (page - 1) * PAGE_SIZE;
      let query = supabase.from('caixa').select('*', { count: 'exact' });
      if (filtroInicio) query = query.gte('data', filtroInicio);
      if (filtroFim) query = query.lte('data', filtroFim);
      if (filtroCategoria) query = query.ilike('descricao', `[${filtroCategoria}]%`);
      if (searchApplied) query = query.ilike('descricao', `%${searchApplied}%`);
      query = query
        .order('data', { ascending: false })
        .order('id', { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);

      const { data, error, count } = await query;
      if (error) throw error;
      setRows((data as CaixaItem[]) || []);
      setTotal(count ?? 0);

      let resumoQuery = supabase.from('caixa').select('id, data, entradas, saidas, saldo_final');
      if (filtroInicio) resumoQuery = resumoQuery.gte('data', filtroInicio);
      if (filtroFim) resumoQuery = resumoQuery.lte('data', filtroFim);
      if (filtroCategoria) resumoQuery = resumoQuery.ilike('descricao', `[${filtroCategoria}]%`);
      resumoQuery = resumoQuery.order('data', { ascending: false }).order('id', { ascending: false });
      const { data: rData, error: rError } = await resumoQuery;
      if (rError) throw rError;
      setResumoRows(rData || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao carregar caixa.', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, filtroInicio, filtroFim, filtroCategoria, searchApplied, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshToken]);

  const openNewModal = useCallback(async () => {
    setEditing(null);
    setFormData(getLocalDateString());
    setFormEntradas('0');
    setFormSaidas('0');
    setFormCategoria('');
    setFormDescricao('');
    setFormQuantidade('');
    setFormUnidade('');
    try {
      const ultimo = await obterUltimoCaixa();
      setFormSaldoInicial(String(ultimo ? parseMoney(ultimo.saldo_final) : 0));
    } catch {
      setFormSaldoInicial('0');
    }
    setModalOpen(true);
  }, []);

  useEffect(() => {
    if (openCreateSignal > 0) {
      openNewModal();
    }
  }, [openCreateSignal, openNewModal]);

  function openEditModal(item: CaixaItem) {
    const parsed = parseCaixaCategoria(item.descricao);
    setEditing(item);
    setFormData(item.data);
    setFormSaldoInicial(String(parseMoney(item.saldo_inicial)));
    setFormEntradas(String(parseMoney(item.entradas)));
    setFormSaidas(String(parseMoney(item.saidas)));
    setFormCategoria(parsed.categoria);
    setFormDescricao(parsed.texto);
    setFormQuantidade(item.quantidade !== null && item.quantidade !== undefined ? String(item.quantidade) : '');
    setFormUnidade(item.unidade || '');
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!formData) {
      onToast('Data é obrigatória.', 'error');
      return;
    }

    const entradas = roundMoney(formEntradas);
    const saidas = roundMoney(formSaidas);
    const quantidade = formQuantidade.trim() !== '' ? parseFloat(formQuantidade) : null;
    const unidade = formUnidade || null;
    const descricaoFinal = formatCaixaDescricao(formCategoria, formDescricao);

    if (!editing && entradas <= 0 && saidas <= 0) {
      onToast('Informe uma entrada ou saída maior que zero.', 'error');
      return;
    }
    if (entradas < 0 || saidas < 0) {
      onToast('Valores não podem ser negativos.', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        const { error } = await supabase
          .from('caixa')
          .update({
            descricao: descricaoFinal,
            quantidade: Number.isFinite(quantidade) ? quantidade : null,
            unidade,
          })
          .eq('id', editing.id);
        if (error) throw error;
        onToast('Lançamento atualizado.', 'success');
      } else {
        const ultimo = await obterUltimoCaixa();
        const saldoInicial = ultimo ? parseMoney(ultimo.saldo_final) : 0;
        const saldoFinal = roundMoney(saldoInicial + entradas - saidas);
        const { error } = await supabase.from('caixa').insert([
          {
            data: formData,
            saldo_inicial: saldoInicial,
            entradas,
            saidas,
            saldo_final: saldoFinal,
            descricao: descricaoFinal,
            quantidade: Number.isFinite(quantidade) ? quantidade : null,
            unidade,
          },
        ]);
        if (error) throw error;
        if (ultimo && formData < ultimo.data) {
          await recalcularTodosSaldosCaixa();
        }
        onToast('Lançamento salvo.', 'success');
      }

      setModalOpen(false);
      await loadData();
      onDataChange();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao salvar lançamento.', 'error');
    } finally {
      setSaving(false);
    }
  }

  function requestDelete(item: CaixaItem) {
    setConfirmState({
      message: `Excluir o lançamento de ${formatDate(item.data)}? Os saldos seguintes serão recalculados automaticamente.`,
      destructive: true,
      confirmLabel: 'Excluir',
      action: async () => {
        const { error } = await supabase.from('caixa').delete().eq('id', item.id);
        if (error) throw error;
        await recalcularTodosSaldosCaixa();
        onToast('Lançamento excluído e saldos recalculados.', 'success');
        setPage(1);
        await loadData();
        onDataChange();
      },
    });
  }

  function requestRecalculate() {
    setConfirmState({
      message: 'Recalcular saldo inicial e final de todos os lançamentos em ordem cronológica?',
      confirmLabel: 'Recalcular',
      action: async () => {
        const ajustados = await recalcularTodosSaldosCaixa();
        onToast(
          ajustados > 0
            ? `Saldos recalculados: ${ajustados} lançamento(s) atualizado(s).`
            : 'Todos os saldos já estavam corretos.',
          ajustados > 0 ? 'success' : 'info',
        );
        await loadData();
        onDataChange();
      },
    });
  }

  // resumoRows já chega ordenado por data DESC, id DESC:
  // o primeiro registro de cada mês é o saldo final real daquele mês.
  const resumoMensal = useMemo(() => {
    const map = new Map<string, { entradas: number; saidas: number; saldoFinal: number }>();
    for (const item of resumoRows) {
      if (!item.data) continue;
      const mes = item.data.slice(0, 7);
      const current = map.get(mes);
      if (!current) {
        map.set(mes, {
          entradas: parseMoney(item.entradas),
          saidas: parseMoney(item.saidas),
          saldoFinal: parseMoney(item.saldo_final),
        });
      } else {
        current.entradas += parseMoney(item.entradas);
        current.saidas += parseMoney(item.saidas);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [resumoRows]);

  async function handleExportCsv() {
    setExportingCsv(true);
    try {
      let query = supabase.from('caixa').select('*');
      if (filtroInicio) query = query.gte('data', filtroInicio);
      if (filtroFim) query = query.lte('data', filtroFim);
      if (filtroCategoria) query = query.ilike('descricao', `[${filtroCategoria}]%`);
      if (searchApplied) query = query.ilike('descricao', `%${searchApplied}%`);
      const { data, error } = await query
        .order('data', { ascending: false })
        .order('id', { ascending: false });
      if (error) throw error;
      const list = (data as CaixaItem[]) || [];
      downloadCsv(
        `caixa-dark013-${getLocalDateString()}.csv`,
        ['Data', 'Categoria', 'Descrição', 'Entradas', 'Saídas', 'Saldo inicial', 'Saldo final', 'Quantidade', 'Unidade'],
        list.map((i) => {
          const parsed = parseCaixaCategoria(i.descricao);
          return [
            formatDate(i.data),
            parsed.categoria || 'Sem categoria',
            parsed.texto,
            parseMoney(i.entradas).toFixed(2).replace('.', ','),
            parseMoney(i.saidas).toFixed(2).replace('.', ','),
            parseMoney(i.saldo_inicial).toFixed(2).replace('.', ','),
            parseMoney(i.saldo_final).toFixed(2).replace('.', ','),
            i.quantidade ?? '',
            i.unidade || '',
          ];
        }),
      );
      onToast(`CSV exportado (${list.length} lançamentos).`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao exportar CSV.', 'error');
    } finally {
      setExportingCsv(false);
    }
  }

  const temFiltro = Boolean(filtroInicio || filtroFim || filtroCategoria || searchApplied);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              placeholder="Buscar por descrição..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className={`${inputCls} pl-9`}
            />
          </div>
          <select
            aria-label="Filtrar por categoria"
            value={filtroCategoria}
            onChange={(e) => {
              setFiltroCategoria(e.target.value);
              setPage(1);
            }}
            className={`${inputCls} w-auto`}
          >
            <option value="">Categoria: Todas</option>
            {CAIXA_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Data inicial"
            value={dataInicio}
            onChange={(e) => setDataInicio(e.target.value)}
            className={`${inputCls} w-auto`}
          />
          <input
            type="date"
            aria-label="Data final"
            value={dataFim}
            onChange={(e) => setDataFim(e.target.value)}
            className={`${inputCls} w-auto`}
          />
          <button
            type="button"
            onClick={() => {
              setFiltroInicio(dataInicio);
              setFiltroFim(dataFim);
              setPage(1);
            }}
            className={btnSecondaryCls}
          >
            Filtrar
          </button>
          <button
            type="button"
            onClick={() => {
              setDataInicio('');
              setDataFim('');
              setFiltroInicio('');
              setFiltroFim('');
              setFiltroCategoria('');
              setSearchInput('');
              setSearchApplied('');
              setPage(1);
            }}
            className={btnSecondaryCls}
          >
            Limpar
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exportingCsv}
            className={btnSecondaryCls}
          >
            <Download className="h-4 w-4" />
            {exportingCsv ? 'Exportando...' : 'CSV'}
          </button>
          <button type="button" onClick={requestRecalculate} className={btnSecondaryCls}>
            <Calculator className="h-4 w-4" />
            Recalcular saldos
          </button>
        </div>
      </div>

      {/* Resumo mensal */}
      {resumoMensal.length > 0 && (
        <section>
          <div className="mb-3 flex items-baseline gap-2">
            <h2 className="font-display text-sm font-bold text-zinc-200">Resumo mensal</h2>
            {(filtroInicio || filtroFim) && (
              <span className="text-xs text-brass">Filtro de período ativo</span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {resumoMensal.map(([mes, info]) => (
              <div
                key={mes}
                className="rounded-xl border border-line bg-surface px-4 py-4 transition-colors hover:border-line-strong"
              >
                <p className="text-xs font-semibold capitalize text-zinc-200">
                  {formatMonthYear(mes)}
                </p>
                <div className="mt-3 space-y-1.5 font-mono text-xs tabular-nums">
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Entradas</span>
                    <span className="text-emerald-400">{formatMoney(info.entradas)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Saídas</span>
                    <span className="text-red-400">{formatMoney(info.saidas)}</span>
                  </div>
                  <div className="flex justify-between gap-2 border-t border-line pt-2 font-semibold">
                    <span className="text-zinc-300">Saldo final</span>
                    <span className={info.saldoFinal >= 0 ? 'text-brass' : 'text-red-400'}>
                      {formatMoney(info.saldoFinal)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tabela */}
      <section className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-[#0B0B0E] text-xs font-medium text-zinc-400">
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3 text-right">Entradas</th>
                <th className="px-4 py-3 text-right">Saídas</th>
                <th className="px-4 py-3 text-right">Saldo inicial</th>
                <th className="px-4 py-3 text-right">Saldo final</th>
                <th className="px-4 py-3 text-center">Qtd</th>
                <th className="px-4 py-3 text-center">Un.</th>
                <th className="px-4 py-3">Descrição</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeleton cols={9} />
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <EmptyState
                      title="Nenhum lançamento encontrado"
                      description={
                        temFiltro
                          ? 'Ajuste o período ou a busca para visualizar outros registros.'
                          : 'Registre a primeira entrada ou saída do fluxo de caixa.'
                      }
                      actionLabel={!temFiltro ? 'Novo lançamento' : undefined}
                      onAction={!temFiltro ? openNewModal : undefined}
                    />
                  </td>
                </tr>
              ) : (
                rows.map((item) => {
                  const ent = parseMoney(item.entradas);
                  const sai = parseMoney(item.saidas);
                  return (
                    <tr
                      key={item.id}
                      className="border-b border-line/70 transition-colors last:border-b-0 hover:bg-surface-raised"
                    >
                      <td className="px-4 py-3 font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                        {formatDate(item.data)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-medium text-emerald-400 tabular-nums whitespace-nowrap">
                        {ent > 0 ? `↑ ${formatMoney(ent)}` : formatMoney(0)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-medium text-red-400 tabular-nums whitespace-nowrap">
                        {sai > 0 ? `↓ ${formatMoney(sai)}` : formatMoney(0)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                        {formatMoney(item.saldo_inicial)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                          parseMoney(item.saldo_final) >= 0 ? 'text-zinc-100' : 'text-red-400'
                        }`}
                      >
                        {formatMoney(item.saldo_final)}
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-xs text-zinc-400 tabular-nums">
                        {item.quantidade ?? '-'}
                      </td>
                      <td className="px-4 py-3 text-center text-xs text-zinc-400">
                        {item.unidade || '-'}
                      </td>
                      <td
                        className="max-w-[260px] truncate px-4 py-3 text-xs text-zinc-300"
                        title={item.descricao || ''}
                      >
                        {(() => {
                          const parsed = parseCaixaCategoria(item.descricao);
                          if (!parsed.categoria) return parsed.texto || '-';
                          return (
                            <>
                              <span className="font-medium text-brass">{parsed.categoria}</span>
                              {parsed.texto ? (
                                <>
                                  <span className="mx-1.5 text-zinc-600">·</span>
                                  <span>{parsed.texto}</span>
                                </>
                              ) : null}
                            </>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            title="Editar descrição"
                            aria-label="Editar lançamento"
                            className={iconBtnCls}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDelete(item)}
                            title="Excluir"
                            aria-label="Excluir lançamento"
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
        <div className="px-4 pb-4">
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} />
        </div>
      </section>

      <Modal
        open={modalOpen}
        title={editing ? 'Editar lançamento' : 'Novo lançamento'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {editing && (
            <p className="rounded-lg border border-amber-800/60 bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-200">
              Apenas descrição, quantidade e unidade podem ser editadas. Para ajustar valores ou datas, crie um lançamento de ajuste.
            </p>
          )}
          <Field label="Data" htmlFor="caixa-data">
            <input
              id="caixa-data"
              type="date"
              value={formData}
              onChange={(e) => setFormData(e.target.value)}
              readOnly={Boolean(editing)}
              required
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Saldo inicial" htmlFor="caixa-saldo">
              <input
                id="caixa-saldo"
                type="number"
                step="0.01"
                value={formSaldoInicial}
                readOnly
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Entradas (R$)" htmlFor="caixa-entradas">
              <input
                id="caixa-entradas"
                type="number"
                step="0.01"
                min="0"
                value={formEntradas}
                onChange={(e) => setFormEntradas(e.target.value)}
                readOnly={Boolean(editing)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Saídas (R$)" htmlFor="caixa-saidas">
              <input
                id="caixa-saidas"
                type="number"
                step="0.01"
                min="0"
                value={formSaidas}
                onChange={(e) => setFormSaidas(e.target.value)}
                readOnly={Boolean(editing)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <Field label="Categoria" htmlFor="caixa-categoria">
                <select
                  id="caixa-categoria"
                  value={formCategoria}
                  onChange={(e) => setFormCategoria(e.target.value)}
                  className={inputCls}
                >
                  <option value="">Sem categoria</option>
                  {CAIXA_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="sm:col-span-7">
              <Field label="Descrição" htmlFor="caixa-descricao">
                <input
                  id="caixa-descricao"
                  type="text"
                  placeholder="Ex: Compra de insumos, conta de luz..."
                  value={formDescricao}
                  onChange={(e) => setFormDescricao(e.target.value)}
                  className={inputCls}
                />
              </Field>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Quantidade" htmlFor="caixa-qtd">
              <input
                id="caixa-qtd"
                type="number"
                step="0.001"
                min="0"
                placeholder="Ex: 2.5"
                value={formQuantidade}
                onChange={(e) => setFormQuantidade(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Unidade" htmlFor="caixa-unidade">
              <select
                id="caixa-unidade"
                value={formUnidade}
                onChange={(e) => setFormUnidade(e.target.value)}
                className={inputCls}
              >
                {UNIT_OPTIONS.map((opt) => (
                  <option key={opt.value || 'none'} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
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
        destructive={confirmState?.destructive}
        confirmLabel={confirmState?.confirmLabel}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          const current = confirmState;
          setConfirmState(null);
          if (!current) return;
          try {
            await current.action();
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'Falha na operação.', 'error');
          }
        }}
      />
    </div>
  );
}
