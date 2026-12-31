import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { FileDown, Pencil, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { MaterialItem, ToastType, UsoMaterialItem } from '../types/studio';
import {
  formatDateTime,
  formatMoney,
  getLocalDateString,
  parseMoney,
  roundMoney,
} from '../lib/format';
import { registrarSaidaCaixa } from '../lib/caixa';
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
  Pagination,
  TableSkeleton,
} from './ui';

interface MateriaisViewProps {
  onToast: (message: string, type?: ToastType) => void;
  onDataChange: () => void;
  refreshToken: number;
  openCreateSignal: number;
}

const PAGE_SIZE = 10;

export function MateriaisView({
  onToast,
  onDataChange,
  refreshToken,
  openCreateSignal,
}: MateriaisViewProps) {
  const [materiais, setMateriais] = useState<MaterialItem[]>([]);
  const [usos, setUsos] = useState<UsoMaterialItem[]>([]);
  const [usosTotal, setUsosTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [usoMaterialId, setUsoMaterialId] = useState('');
  const [usoQtd, setUsoQtd] = useState('1');
  const [usoObs, setUsoObs] = useState('');
  const [savingUso, setSavingUso] = useState(false);

  const [filtroMaterial, setFiltroMaterial] = useState('');
  const [filtroInicio, setFiltroInicio] = useState('');
  const [filtroFim, setFiltroFim] = useState('');
  const [appliedMaterial, setAppliedMaterial] = useState('');
  const [appliedInicio, setAppliedInicio] = useState('');
  const [appliedFim, setAppliedFim] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MaterialItem | null>(null);
  const [savingMat, setSavingMat] = useState(false);
  const [formNome, setFormNome] = useState('');
  const [formQtd, setFormQtd] = useState('0');
  const [formPreco, setFormPreco] = useState('0');
  const [formMinimo, setFormMinimo] = useState('5');
  const [extras, setExtras] = useState<StudioExtrasState>(() => loadStudioExtras());

  const [editingUso, setEditingUso] = useState<UsoMaterialItem | null>(null);
  const [editUsoQtd, setEditUsoQtd] = useState('1');
  const [editUsoObs, setEditUsoObs] = useState('');

  const [confirmState, setConfirmState] = useState<{
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    action: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    return subscribeStudioExtras(() => setExtras(loadStudioExtras()));
  }, []);

  const loadMateriais = useCallback(async () => {
    const { data, error } = await supabase
      .from('materiais_estoque')
      .select('*')
      .order('nome', { ascending: true });
    if (error) throw error;
    setMateriais((data as MaterialItem[]) || []);
  }, []);

  const loadUsos = useCallback(async () => {
    const offset = (page - 1) * PAGE_SIZE;
    let query = supabase
      .from('usos_materiais')
      .select('*, material:materiais_estoque(nome, valor_unitario)', { count: 'exact' });
    if (appliedMaterial) query = query.eq('material_id', appliedMaterial);
    if (appliedInicio) {
      query = query.gte('data', new Date(`${appliedInicio}T00:00:00`).toISOString());
    }
    if (appliedFim) {
      query = query.lte('data', new Date(`${appliedFim}T23:59:59.999`).toISOString());
    }
    query = query
      .order('data', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1);

    const { data, error, count } = await query;
    if (error) throw error;
    setUsos((data as UsoMaterialItem[]) || []);
    setUsosTotal(count ?? 0);
  }, [page, appliedMaterial, appliedInicio, appliedFim]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadMateriais(), loadUsos()]);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao carregar materiais.', 'error');
    } finally {
      setLoading(false);
    }
  }, [loadMateriais, loadUsos, onToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll, refreshToken]);

  const openNewModal = useCallback(() => {
    setEditing(null);
    setFormNome('');
    setFormQtd('0');
    setFormPreco('0');
    setFormMinimo('5');
    setModalOpen(true);
  }, []);

  useEffect(() => {
    if (openCreateSignal > 0) openNewModal();
  }, [openCreateSignal, openNewModal]);

  function openEditModal(item: MaterialItem) {
    setEditing(item);
    setFormNome(item.nome);
    setFormQtd(String(item.quantidade));
    setFormPreco(String(parseMoney(item.valor_unitario)));
    setFormMinimo(String(extras.minEstoqueMateriais[String(item.id)] ?? 5));
    setModalOpen(true);
  }

  async function handleSaveMaterial(e: FormEvent) {
    e.preventDefault();
    const nome = formNome.trim();
    const quantidade = parseInt(formQtd, 10);
    const valor_unitario = roundMoney(formPreco);
    const minimo = Math.max(0, parseInt(formMinimo, 10) || 0);

    if (!nome) {
      onToast('Nome é obrigatório.', 'error');
      return;
    }
    if (valor_unitario <= 0) {
      onToast('Valor unitário deve ser maior que zero.', 'error');
      return;
    }
    if (Number.isNaN(quantidade) || quantidade < 0) {
      onToast('Quantidade não pode ser negativa.', 'error');
      return;
    }

    setSavingMat(true);
    try {
      const dataHoje = getLocalDateString();
      let targetId: number | null = editing ? editing.id : null;
      if (editing) {
        const diff = quantidade - editing.quantidade;
        const { error } = await supabase
          .from('materiais_estoque')
          .update({ nome, quantidade, valor_unitario })
          .eq('id', editing.id);
        if (error) throw error;
        if (diff > 0) {
          await registrarSaidaCaixa(
            dataHoje,
            diff * valor_unitario,
            `Adição ao estoque: +${diff} un. de ${nome}`,
          );
        } else if (diff < 0) {
          onToast(`Estoque reduzido em ${-diff} un. sem lançamento financeiro.`, 'info');
        }
        onToast('Material atualizado.', 'success');
      } else {
        const { data: inserted, error } = await supabase
          .from('materiais_estoque')
          .insert([{ nome, quantidade, valor_unitario }])
          .select('id')
          .single();
        if (error) throw error;
        targetId = inserted?.id ?? null;
        if (quantidade * valor_unitario > 0) {
          await registrarSaidaCaixa(
            dataHoje,
            quantidade * valor_unitario,
            `Compra inicial: ${quantidade} un. de ${nome}`,
          );
        }
        onToast('Material adicionado.', 'success');
      }
      if (targetId !== null) {
        updateStudioExtras((curr) => ({
          ...curr,
          minEstoqueMateriais: {
            ...curr.minEstoqueMateriais,
            [String(targetId)]: minimo,
          },
        }));
      }
      setModalOpen(false);
      await loadAll();
      onDataChange();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao salvar material.', 'error');
    } finally {
      setSavingMat(false);
    }
  }

  async function handleRegistrarUso(e: FormEvent) {
    e.preventDefault();
    const qtd = parseInt(usoQtd, 10) || 0;
    if (!usoMaterialId) {
      onToast('Selecione um material.', 'error');
      return;
    }
    if (qtd <= 0) {
      onToast('Quantidade deve ser maior que zero.', 'error');
      return;
    }

    setSavingUso(true);
    try {
      const { data: material, error: fetchErr } = await supabase
        .from('materiais_estoque')
        .select('*')
        .eq('id', usoMaterialId)
        .single();
      if (fetchErr || !material) throw new Error('Material não encontrado.');
      if (material.quantidade < qtd) {
        throw new Error(`Estoque insuficiente. Disponível: ${material.quantidade} un.`);
      }

      const { error: updErr } = await supabase
        .from('materiais_estoque')
        .update({ quantidade: material.quantidade - qtd })
        .eq('id', usoMaterialId);
      if (updErr) throw updErr;

      const { error: insErr } = await supabase.from('usos_materiais').insert([
        {
          material_id: material.id,
          quantidade: qtd,
          observacao: usoObs.trim() || null,
          data: new Date().toISOString(),
        },
      ]);
      if (insErr) {
        await supabase
          .from('materiais_estoque')
          .update({ quantidade: material.quantidade })
          .eq('id', usoMaterialId);
        throw insErr;
      }

      setUsoQtd('1');
      setUsoObs('');
      onToast(`Uso de ${qtd} unidade(s) registrado.`, 'success');
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao registrar uso.', 'error');
    } finally {
      setSavingUso(false);
    }
  }

  async function handleSaveUsoEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingUso) return;
    const novaQtd = parseInt(editUsoQtd, 10);
    if (Number.isNaN(novaQtd) || novaQtd <= 0) {
      onToast('Quantidade inválida.', 'error');
      return;
    }
    try {
      const { data: material, error: fErr } = await supabase
        .from('materiais_estoque')
        .select('*')
        .eq('id', editingUso.material_id)
        .single();
      if (fErr || !material) throw new Error('Material não encontrado.');
      const diff = novaQtd - editingUso.quantidade;
      const novoEstoque = material.quantidade - diff;
      if (novoEstoque < 0) {
        throw new Error('Estoque ficaria negativo após esse ajuste.');
      }
      const { error: uErr } = await supabase
        .from('usos_materiais')
        .update({ quantidade: novaQtd, observacao: editUsoObs.trim() || null })
        .eq('id', editingUso.id);
      if (uErr) throw uErr;
      const { error: mErr } = await supabase
        .from('materiais_estoque')
        .update({ quantidade: novoEstoque })
        .eq('id', editingUso.material_id);
      if (mErr) throw mErr;

      setEditingUso(null);
      onToast('Registro de uso atualizado.', 'success');
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao atualizar uso.', 'error');
    }
  }

  function requestDeleteMaterial(item: MaterialItem) {
    setConfirmState({
      message: `Excluir "${item.nome}" do estoque?`,
      confirmLabel: 'Excluir',
      destructive: true,
      action: async () => {
        const { count, error: cErr } = await supabase
          .from('usos_materiais')
          .select('*', { count: 'exact', head: true })
          .eq('material_id', item.id);
        if (cErr) throw cErr;
        if ((count ?? 0) > 0) {
          throw new Error('Este material possui registros de uso e não pode ser excluído.');
        }
        const { error } = await supabase.from('materiais_estoque').delete().eq('id', item.id);
        if (error) throw error;
        onToast('Material excluído.', 'success');
        await loadAll();
      },
    });
  }

  function requestDeleteUso(uso: UsoMaterialItem) {
    setConfirmState({
      message: 'Excluir este registro de uso? A quantidade será devolvida ao estoque.',
      confirmLabel: 'Excluir',
      destructive: true,
      action: async () => {
        const { data: material, error: fErr } = await supabase
          .from('materiais_estoque')
          .select('*')
          .eq('id', uso.material_id)
          .single();
        if (fErr || !material) throw new Error('Material não encontrado.');
        const { error: mErr } = await supabase
          .from('materiais_estoque')
          .update({ quantidade: material.quantidade + uso.quantidade })
          .eq('id', uso.material_id);
        if (mErr) throw mErr;
        const { error: dErr } = await supabase.from('usos_materiais').delete().eq('id', uso.id);
        if (dErr) throw dErr;
        onToast('Uso excluído e estoque recomposto.', 'success');
        await loadAll();
      },
    });
  }

  function requestPopularExemplos() {
    setConfirmState({
      message: 'Adicionar os materiais de exemplo que ainda não existem no estoque?',
      confirmLabel: 'Adicionar',
      action: async () => {
        const exemplos = [
          { nome: 'Agulha 1207RL', quantidade: 50, valor_unitario: 2.5 },
          { nome: 'Tinta Preta Intenze', quantidade: 8, valor_unitario: 45 },
          { nome: 'Luvas Descartáveis M', quantidade: 100, valor_unitario: 0.8 },
        ];
        for (const item of exemplos) {
          const { data: ex } = await supabase
            .from('materiais_estoque')
            .select('id')
            .eq('nome', item.nome)
            .maybeSingle();
          if (!ex) {
            await supabase.from('materiais_estoque').insert([item]);
          }
        }
        onToast('Materiais de exemplo adicionados.', 'success');
        await loadAll();
      },
    });
  }

  const getMinimo = useCallback(
    (id: number) => extras.minEstoqueMateriais[String(id)] ?? 5,
    [extras.minEstoqueMateriais],
  );

  const disponiveis = useMemo(() => materiais.filter((m) => m.quantidade > 0), [materiais]);
  const itensRepor = useMemo(
    () =>
      materiais
        .filter((m) => m.quantidade <= getMinimo(m.id))
        .map((m) => {
          const min = getMinimo(m.id);
          return {
            categoria: 'Material',
            nome: m.nome,
            atual: m.quantidade,
            minimo: min,
            sugerido: Math.max(1, min * 2 - m.quantidade),
            custoUnit: parseMoney(m.valor_unitario),
          };
        }),
    [materiais, getMinimo],
  );

  const stockSummary = useMemo(() => {
    let totalUnidades = 0;
    let valorEstoque = 0;
    for (const m of materiais) {
      const q = Number(m.quantidade) || 0;
      totalUnidades += q;
      valorEstoque += q * parseMoney(m.valor_unitario);
    }
    return {
      totalItens: materiais.length,
      totalUnidades,
      valorEstoque,
      criticos: itensRepor.length,
    };
  }, [materiais, itensRepor.length]);

  async function handleExportListaCompras() {
    if (itensRepor.length === 0) {
      onToast('Nenhum material abaixo do estoque mínimo.', 'info');
      return;
    }
    try {
      await downloadListaComprasPdf(itensRepor);
      onToast('Lista de compras PDF gerada.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao gerar lista de compras.', 'error');
    }
  }
  const selectedMat = disponiveis.find((m) => String(m.id) === usoMaterialId);
  const custoUsoPreview = selectedMat
    ? parseMoney(selectedMat.valor_unitario) * Math.max(0, parseInt(usoQtd, 10) || 0)
    : 0;

  return (
    <div className="space-y-6">
      {/* Resumo de estoque */}
      <section className="grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-surface lg:grid-cols-4">
        <div className="border-b border-r border-line px-5 py-4 lg:border-b-0">
          <p className="text-xs text-zinc-400">Materiais cadastrados</p>
          <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
            {stockSummary.totalItens}
          </p>
        </div>
        <div className="border-b border-line px-5 py-4 lg:border-b-0 lg:border-r">
          <p className="text-xs text-zinc-400">Unidades em estoque</p>
          <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
            {stockSummary.totalUnidades}
          </p>
        </div>
        <div className="border-r border-line px-5 py-4">
          <p className="text-xs text-zinc-400">Valor em estoque</p>
          <p className="mt-1 font-mono text-xl font-semibold text-brass tabular-nums">
            {formatMoney(stockSummary.valorEstoque)}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-zinc-400">Estoque baixo ou zerado</p>
          <p
            className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
              stockSummary.criticos > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {stockSummary.criticos}
          </p>
        </div>
      </section>

      {/* Estoque */}
      <section className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="font-display text-base font-bold text-white">Estoque de materiais</h2>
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
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-[#0B0B0E] text-xs font-medium text-zinc-400">
                <th className="px-4 py-3">Nome</th>
                <th className="px-4 py-3 text-right">Quantidade</th>
                <th className="px-4 py-3 text-right">Mínimo</th>
                <th className="px-4 py-3 text-right">Valor unitário</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeleton cols={5} rows={4} />
              ) : materiais.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <EmptyState
                      title="Nenhum material cadastrado"
                      description="Adicione agulhas, tintas e descartáveis para acompanhar o consumo."
                      actionLabel="Adicionar material"
                      onAction={openNewModal}
                    />
                  </td>
                </tr>
              ) : (
                materiais.map((m) => {
                  const min = getMinimo(m.id);
                  const isLow = m.quantidade <= min && m.quantidade > 0;
                  return (
                    <tr
                      key={m.id}
                      className="border-b border-line/70 transition-colors last:border-b-0 hover:bg-surface-raised"
                    >
                      <td className="px-4 py-3 text-xs font-medium text-zinc-100">{m.nome}</td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-xs tabular-nums ${
                          m.quantidade === 0
                            ? 'text-red-400'
                            : isLow
                              ? 'text-amber-400'
                              : 'text-zinc-300'
                        }`}
                      >
                        {m.quantidade}
                        {m.quantidade === 0 ? (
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
                      <td className="px-4 py-3 text-right font-mono text-xs text-zinc-300 tabular-nums">
                        {formatMoney(m.valor_unitario)}
                      </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(m)}
                          aria-label="Editar material"
                          className={iconBtnCls}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDeleteMaterial(m)}
                          aria-label="Excluir material"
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

      {/* Registrar uso */}
      <form
        onSubmit={handleRegistrarUso}
        className="rounded-xl border border-line bg-surface p-6"
      >
        <h2 className="mb-4 font-display text-base font-bold text-white">Registrar uso</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-5">
            <Field label="Material" htmlFor="uso-material">
              <select
                id="uso-material"
                value={usoMaterialId}
                onChange={(e) => setUsoMaterialId(e.target.value)}
                className={inputCls}
              >
                <option value="">Selecione um material</option>
                {disponiveis.map((m) => (
                  <option key={m.id} value={String(m.id)}>
                    {m.nome} ({m.quantidade} un.) · {formatMoney(m.valor_unitario)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Quantidade" htmlFor="uso-qtd">
              <input
                id="uso-qtd"
                type="number"
                min="1"
                step="1"
                value={usoQtd}
                onChange={(e) => setUsoQtd(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>
          <div className="md:col-span-5">
            <Field label="Observação" htmlFor="uso-obs">
              <input
                id="uso-obs"
                type="text"
                placeholder="Ex: Tatuagem no braço do cliente"
                value={usoObs}
                onChange={(e) => setUsoObs(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
          <p className="text-sm text-zinc-400">
            Custo total do uso:{' '}
            <strong className="font-mono text-brass tabular-nums">
              {formatMoney(custoUsoPreview)}
            </strong>
          </p>
          <button type="submit" disabled={savingUso} className={btnPrimaryCls}>
            {savingUso ? 'Registrando...' : 'Usar material'}
          </button>
        </div>
      </form>

      {/* Histórico de usos */}
      <section className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="border-b border-line p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-white">Histórico de usos</h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar por material"
                value={filtroMaterial}
                onChange={(e) => setFiltroMaterial(e.target.value)}
                className={`${inputCls} w-auto py-2`}
              >
                <option value="">Todos os materiais</option>
                {materiais.map((m) => (
                  <option key={m.id} value={String(m.id)}>
                    {m.nome}
                  </option>
                ))}
              </select>
              <input
                type="date"
                aria-label="Data inicial"
                value={filtroInicio}
                onChange={(e) => setFiltroInicio(e.target.value)}
                className={`${inputCls} w-auto py-2`}
              />
              <input
                type="date"
                aria-label="Data final"
                value={filtroFim}
                onChange={(e) => setFiltroFim(e.target.value)}
                className={`${inputCls} w-auto py-2`}
              />
              <button
                type="button"
                onClick={() => {
                  setAppliedMaterial(filtroMaterial);
                  setAppliedInicio(filtroInicio);
                  setAppliedFim(filtroFim);
                  setPage(1);
                }}
                className={btnSecondaryCls}
              >
                Filtrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setFiltroMaterial('');
                  setFiltroInicio('');
                  setFiltroFim('');
                  setAppliedMaterial('');
                  setAppliedInicio('');
                  setAppliedFim('');
                  setPage(1);
                }}
                className={btnSecondaryCls}
              >
                Limpar
              </button>
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-[#0B0B0E] text-xs font-medium text-zinc-400">
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Material</th>
                <th className="px-4 py-3 text-right">Quantidade</th>
                <th className="px-4 py-3 text-right">Custo total</th>
                <th className="px-4 py-3">Observação</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeleton cols={6} rows={4} />
              ) : usos.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-zinc-500">
                    Nenhum uso registrado.
                  </td>
                </tr>
              ) : (
                usos.map((u) => {
                  const custo = parseMoney(u.material?.valor_unitario) * (Number(u.quantidade) || 0);
                  return (
                    <tr
                      key={u.id}
                      className="border-b border-line/70 transition-colors last:border-b-0 hover:bg-surface-raised"
                    >
                      <td className="px-4 py-3 font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                        {formatDateTime(u.data)}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-zinc-100">
                        {u.material?.nome || '-'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-zinc-300 tabular-nums">
                        {u.quantidade}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-zinc-200 tabular-nums">
                        {formatMoney(custo)}
                      </td>
                      <td
                        className="max-w-[220px] truncate px-4 py-3 text-xs text-zinc-400"
                        title={u.observacao || ''}
                      >
                        {u.observacao || '-'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUso(u);
                              setEditUsoQtd(String(u.quantidade));
                              setEditUsoObs(u.observacao || '');
                            }}
                            aria-label="Editar uso"
                            className={iconBtnCls}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDeleteUso(u)}
                            aria-label="Excluir uso"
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
          <Pagination page={page} pageSize={PAGE_SIZE} total={usosTotal} onChange={setPage} />
        </div>
      </section>

      <Modal
        open={modalOpen}
        title={editing ? 'Editar material' : 'Adicionar material'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveMaterial} className="space-y-4">
          <Field label="Nome" htmlFor="material-nome">
            <input
              id="material-nome"
              type="text"
              value={formNome}
              onChange={(e) => setFormNome(e.target.value)}
              required
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Quantidade" htmlFor="material-qtd">
              <input
                id="material-qtd"
                type="number"
                min="0"
                step="1"
                value={formQtd}
                onChange={(e) => setFormQtd(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Est. mínimo" htmlFor="material-min">
              <input
                id="material-min"
                type="number"
                min="0"
                step="1"
                value={formMinimo}
                onChange={(e) => setFormMinimo(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Valor unit. (R$)" htmlFor="material-preco">
              <input
                id="material-preco"
                type="number"
                min="0"
                step="0.01"
                value={formPreco}
                onChange={(e) => setFormPreco(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-3 border-t border-line pt-4">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={savingMat} className={btnPrimaryCls}>
              {savingMat ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingUso)}
        title="Editar uso de material"
        onClose={() => setEditingUso(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveUsoEdit} className="space-y-4">
          <Field label="Quantidade" htmlFor="edit-uso-qtd">
            <input
              id="edit-uso-qtd"
              type="number"
              min="1"
              step="1"
              value={editUsoQtd}
              onChange={(e) => setEditUsoQtd(e.target.value)}
              required
              className={`${inputCls} font-mono tabular-nums`}
            />
          </Field>
          <Field label="Observação" htmlFor="edit-uso-obs">
            <textarea
              id="edit-uso-obs"
              rows={3}
              value={editUsoObs}
              onChange={(e) => setEditUsoObs(e.target.value)}
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-3 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => setEditingUso(null)}
              className={btnSecondaryCls}
            >
              Cancelar
            </button>
            <button type="submit" className={btnPrimaryCls}>
              Salvar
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
