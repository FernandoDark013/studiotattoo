import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  MessageCircle,
  Pencil,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  ARTISTS,
  PAYMENT_METHODS,
  PaymentMethod,
  PrefillServicoFromAgenda,
  SERVICE_TYPES,
  ServicoItem,
  ToastType,
} from '../types/studio';
import {
  formatDate,
  formatMoney,
  getLocalDateString,
  parseMoney,
  roundMoney,
} from '../lib/format';
import {
  encontrarLancamentoServico,
  recalcularTodosSaldosCaixa,
  registrarEntradaCaixa,
} from '../lib/caixa';
import { downloadServicoReceiptPdf } from '../lib/pdf';
import {
  findClientePhone,
  loadStudioExtras,
  StudioExtrasState,
  subscribeStudioExtras,
  updateStudioExtras,
} from '../lib/studioStore';
import { addDaysToLocalDate, buildWhatsAppUrl, downloadCsv } from '../lib/studioTools';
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

interface ServicosViewProps {
  repasseEstudioPct: number;
  onToast: (message: string, type?: ToastType) => void;
  onDataChange: () => void;
  refreshToken: number;
  openCreateSignal: number;
  prefillFromAgenda: PrefillServicoFromAgenda | null;
  onClearPrefill: () => void;
  artistScope?: string;
}

const PAGE_SIZE = 10;

export function ServicosView({
  repasseEstudioPct,
  onToast,
  onDataChange,
  refreshToken,
  openCreateSignal,
  prefillFromAgenda,
  onClearPrefill,
  artistScope,
}: ServicosViewProps) {
  const [rows, setRows] = useState<ServicoItem[]>([]);
  const [totals, setTotals] = useState({ valor: 0, estudio: 0, repasse: 0 });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [extras, setExtras] = useState<StudioExtrasState>(() => loadStudioExtras());

  const [filtroTatuador, setFiltroTatuador] = useState(artistScope || '');
  const [filtroTipo, setFiltroTipo] = useState('');
  const [filtroPagamento, setFiltroPagamento] = useState('');
  const [filtroData, setFiltroData] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchApplied, setSearchApplied] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServicoItem | null>(null);
  const [pendingAgendaId, setPendingAgendaId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState(getLocalDateString());
  const [formTatuador, setFormTatuador] = useState<string>(artistScope || 'Fernando Dark');
  const [formCliente, setFormCliente] = useState('');
  const [formTelefone, setFormTelefone] = useState('');
  const [formTipo, setFormTipo] = useState<string>('Tatuagem');
  const [formDescricao, setFormDescricao] = useState('');
  const [formPag1, setFormPag1] = useState<PaymentMethod>('PIX');
  const [formVal1, setFormVal1] = useState('0');
  const [formPag2, setFormPag2] = useState<string>('');
  const [formVal2, setFormVal2] = useState('0');
  const [formSinalDescontado, setFormSinalDescontado] = useState('0');
  const [formValorPendente, setFormValorPendente] = useState('0');
  const [formRetornoData, setFormRetornoData] = useState(() =>
    addDaysToLocalDate(getLocalDateString(), 30),
  );
  const [formRetornoConcluido, setFormRetornoConcluido] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ServicoItem | null>(null);

  useEffect(() => {
    return subscribeStudioExtras(() => setExtras(loadStudioExtras()));
  }, []);

  useEffect(() => {
    if (artistScope) {
      setFiltroTatuador(artistScope);
    }
  }, [artistScope]);

  const effectiveTatuador = artistScope || filtroTatuador;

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
      const validPayment =
        filtroPagamento && PAYMENT_METHODS.includes(filtroPagamento as PaymentMethod)
          ? filtroPagamento
          : '';

      let listQuery = supabase.from('servicos').select('*', { count: 'exact' });
      let totalsQuery = supabase
        .from('servicos')
        .select('valor_total, tatuador_nome, porcentagem_estudio');

      if (effectiveTatuador) {
        listQuery = listQuery.eq('tatuador_nome', effectiveTatuador);
        totalsQuery = totalsQuery.eq('tatuador_nome', effectiveTatuador);
      }
      if (filtroTipo) {
        listQuery = listQuery.eq('tipo', filtroTipo);
        totalsQuery = totalsQuery.eq('tipo', filtroTipo);
      }
      if (validPayment) {
        const orExpr = `forma_pagamento_1.eq.${validPayment},forma_pagamento_2.eq.${validPayment}`;
        listQuery = listQuery.or(orExpr);
        totalsQuery = totalsQuery.or(orExpr);
      }
      if (filtroData) {
        listQuery = listQuery.eq('data', filtroData);
        totalsQuery = totalsQuery.eq('data', filtroData);
      }
      if (searchApplied) {
        const pattern = `%${searchApplied}%`;
        listQuery = listQuery.ilike('cliente', pattern);
        totalsQuery = totalsQuery.ilike('cliente', pattern);
      }

      const [{ data, error, count }, { data: allFiltered, error: totErr }] = await Promise.all([
        listQuery
          .order('data', { ascending: false })
          .order('id', { ascending: false })
          .range(offset, offset + PAGE_SIZE - 1),
        totalsQuery,
      ]);

      if (error) throw error;
      if (totErr) throw totErr;

      setRows((data as ServicoItem[]) || []);
      setTotal(count ?? 0);

      let tValor = 0;
      let tEstudio = 0;
      let tRepasse = 0;
      const filteredTotals = (allFiltered ?? []) as Array<{
        valor_total: number | string;
        tatuador_nome: string;
        porcentagem_estudio: number | string | null;
      }>;
      for (const s of filteredTotals) {
        const val = parseMoney(s.valor_total);
        const isThalia = s.tatuador_nome === 'Thalia';
        const pct = isThalia ? Number(s.porcentagem_estudio ?? repasseEstudioPct) : 100;
        tValor += val;
        tEstudio += isThalia ? val * (pct / 100) : val;
        tRepasse += isThalia ? val * (1 - pct / 100) : 0;
      }
      setTotals({ valor: tValor, estudio: tEstudio, repasse: tRepasse });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao carregar serviços.', 'error');
    } finally {
      setLoading(false);
    }
  }, [
    page,
    effectiveTatuador,
    filtroTipo,
    filtroPagamento,
    filtroData,
    searchApplied,
    repasseEstudioPct,
    onToast,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshToken]);

  const openNewModal = useCallback(() => {
    const hoje = getLocalDateString();
    setEditing(null);
    setPendingAgendaId(null);
    setFormData(hoje);
    setFormTatuador(artistScope || 'Fernando Dark');
    setFormCliente('');
    setFormTelefone('');
    setFormTipo('Tatuagem');
    setFormDescricao('');
    setFormPag1('PIX');
    setFormVal1('0');
    setFormPag2('');
    setFormVal2('0');
    setFormSinalDescontado('0');
    setFormValorPendente('0');
    setFormRetornoData(addDaysToLocalDate(hoje, 30));
    setFormRetornoConcluido(false);
    setModalOpen(true);
  }, [artistScope]);

  useEffect(() => {
    if (openCreateSignal > 0) {
      openNewModal();
    }
  }, [openCreateSignal, openNewModal]);

  useEffect(() => {
    if (!prefillFromAgenda) return;
    const baseDate = prefillFromAgenda.data || getLocalDateString();
    const sinal = roundMoney(prefillFromAgenda.sinalValor ?? 0);
    const est = roundMoney(prefillFromAgenda.valorEstimado ?? 0);
    const remaining = est > 0 ? Math.max(0, roundMoney(est - sinal)) : 0;
    const agExtra = extras.agendaExtras[String(prefillFromAgenda.agendaId)];
    setEditing(null);
    setPendingAgendaId(prefillFromAgenda.agendaId);
    setFormData(baseDate);
    setFormCliente(prefillFromAgenda.cliente);
    setFormTelefone(agExtra?.telefone || findClientePhone(extras, prefillFromAgenda.cliente));
    setFormTatuador(artistScope || prefillFromAgenda.tatuador_nome || 'Fernando Dark');
    setFormTipo(prefillFromAgenda.tipo || 'Tatuagem');
    setFormDescricao(prefillFromAgenda.descricao || '');
    setFormPag1('PIX');
    setFormVal1(String(remaining > 0 ? remaining : est));
    setFormPag2('');
    setFormVal2('0');
    setFormSinalDescontado(String(sinal));
    setFormValorPendente('0');
    setFormRetornoData(addDaysToLocalDate(baseDate, 30));
    setFormRetornoConcluido(false);
    setModalOpen(true);
    onClearPrefill();
  }, [prefillFromAgenda, onClearPrefill, artistScope, extras]);

  function openEditModal(item: ServicoItem) {
    const itemExtra = extras.servicoExtras[String(item.id)];
    setEditing(item);
    setPendingAgendaId(null);
    setFormData(item.data);
    setFormTatuador(item.tatuador_nome);
    setFormCliente(item.cliente);
    setFormTelefone(itemExtra?.telefone || findClientePhone(extras, item.cliente));
    setFormTipo(item.tipo);
    setFormDescricao(item.descricao || '');
    setFormPag1((item.forma_pagamento_1 as PaymentMethod) || 'PIX');
    setFormVal1(String(parseMoney(item.valor_pagamento_1 ?? item.valor_total)));
    setFormPag2(item.forma_pagamento_2 || '');
    setFormVal2(String(parseMoney(item.valor_pagamento_2 ?? 0)));
    setFormSinalDescontado(String(parseMoney(itemExtra?.sinalDescontado ?? 0)));
    setFormValorPendente(String(parseMoney(itemExtra?.valorPendente ?? 0)));
    setFormRetornoData(itemExtra?.retornoData || addDaysToLocalDate(item.data, 30));
    setFormRetornoConcluido(Boolean(itemExtra?.retornoConcluido));
    setModalOpen(true);
  }

  const val1Num = roundMoney(formVal1);
  const val2RawNum = roundMoney(formVal2);
  const val2Effective = formPag2 ? val2RawNum : 0;
  const valorTotal = roundMoney(val1Num + val2Effective);
  const isThaliaForm = formTatuador === 'Thalia';
  const studioPreview = isThaliaForm ? valorTotal * (repasseEstudioPct / 100) : valorTotal;
  const repassePreview = isThaliaForm ? valorTotal - studioPreview : 0;

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const clienteClean = formCliente.trim();
    if (!formData || !clienteClean) {
      onToast('Preencha data e cliente.', 'error');
      return;
    }
    if (val1Num < 0 || val2RawNum < 0) {
      onToast('Os valores de pagamento não podem ser negativos.', 'error');
      return;
    }
    if (val2RawNum > 0 && !formPag2) {
      onToast('Selecione a Forma de pagamento 2 ou zere o segundo valor.', 'error');
      return;
    }
    if (valorTotal <= 0) {
      onToast('O valor total deve ser maior que zero.', 'error');
      return;
    }

    const record = {
      data: formData,
      cliente: clienteClean,
      tatuador_nome: formTatuador,
      tipo: formTipo,
      descricao: formDescricao.trim(),
      valor_total: valorTotal,
      forma_pagamento_1: formPag1,
      valor_pagamento_1: val1Num,
      forma_pagamento_2: formPag2 || null,
      valor_pagamento_2: formPag2 && val2Effective > 0 ? val2Effective : null,
      forma_pagamento: formPag2 ? `${formPag1}+${formPag2}` : formPag1,
      porcentagem_estudio: isThaliaForm ? repasseEstudioPct : null,
    };

    setSaving(true);
    try {
      let targetServicoId: number | null = editing ? editing.id : null;
      if (editing) {
        const { error: updErr } = await supabase
          .from('servicos')
          .update(record)
          .eq('id', editing.id);
        if (updErr) throw updErr;

        const valorMudou =
          Math.abs(parseMoney(editing.valor_total) - record.valor_total) > 0.005;
        const dataMudou = editing.data !== record.data;
        if (valorMudou || dataMudou) {
          const lanc = await encontrarLancamentoServico(editing);
          if (lanc) {
            const { error: delErr } = await supabase.from('caixa').delete().eq('id', lanc.id);
            if (delErr) throw delErr;
            await registrarEntradaCaixa(
              record.data,
              record.valor_total,
              `Serviço #${editing.id}: ${record.cliente} - ${record.tipo} (${record.tatuador_nome})`,
            );
            await recalcularTodosSaldosCaixa();
            onToast('Serviço atualizado e caixa recalculado.', 'success');
          } else {
            onToast(
              'Serviço atualizado, mas o lançamento original no caixa não foi encontrado.',
              'warning',
            );
          }
        } else {
          onToast('Serviço atualizado.', 'success');
        }
      } else {
        const { data: inserted, error: insErr } = await supabase
          .from('servicos')
          .insert([record])
          .select('id')
          .single();
        if (insErr) throw insErr;
        targetServicoId = inserted.id;

        await registrarEntradaCaixa(
          record.data,
          record.valor_total,
          `Serviço #${inserted.id}: ${record.cliente} - ${record.tipo} (${record.tatuador_nome})`,
        );

        if (pendingAgendaId) {
          const { error: agErr } = await supabase
            .from('agenda')
            .update({ status: 'Concluído' })
            .eq('id', pendingAgendaId);
          if (agErr) throw agErr;
          setPendingAgendaId(null);
          onToast('Serviço registrado e agendamento concluído.', 'success');
        } else {
          onToast('Serviço registrado e lançado no caixa.', 'success');
        }
      }

      if (targetServicoId !== null) {
        updateStudioExtras((curr) => ({
          ...curr,
          servicoExtras: {
            ...curr.servicoExtras,
            [String(targetServicoId)]: {
              servicoId: targetServicoId as number,
              sinalDescontado: Math.max(0, roundMoney(formSinalDescontado)),
              valorPendente: Math.max(0, roundMoney(formValorPendente)),
              retornoData: formRetornoData,
              retornoConcluido: formRetornoConcluido,
              telefone: formTelefone.trim(),
            },
          },
        }));
      }

      setModalOpen(false);
      await loadData();
      onDataChange();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Falha ao salvar serviço.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    try {
      const { error } = await supabase.from('servicos').delete().eq('id', id);
      if (error) throw error;
      onToast('Serviço excluído.', 'success');
      await loadData();
      onDataChange();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao excluir serviço.', 'error');
    }
  }

  async function handleReceipt(item: ServicoItem) {
    try {
      await downloadServicoReceiptPdf(item, repasseEstudioPct);
      onToast('Comprovante PDF gerado.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao gerar comprovante.', 'error');
    }
  }

  function handleToggleRetorno(s: ServicoItem) {
    const cur = extras.servicoExtras[String(s.id)];
    const nextDone = !(cur?.retornoConcluido ?? false);
    updateStudioExtras((prev) => ({
      ...prev,
      servicoExtras: {
        ...prev.servicoExtras,
        [String(s.id)]: {
          servicoId: s.id,
          sinalDescontado: cur?.sinalDescontado ?? 0,
          valorPendente: cur?.valorPendente ?? 0,
          retornoData: cur?.retornoData || addDaysToLocalDate(s.data, 30),
          retornoConcluido: nextDone,
          telefone: cur?.telefone,
        },
      },
    }));
    onToast(nextDone ? 'Retoque marcado como concluído.' : 'Retoque reaberto.', 'success');
  }

  function getWhatsAppServicoHref(s: ServicoItem): string {
    const extra = extras.servicoExtras[String(s.id)];
    const phone = extra?.telefone || findClientePhone(extras, s.cliente);
    const retornoTxt = extra?.retornoData
      ? ` Previsão de revisão/retoque: ${formatDate(extra.retornoData)}.`
      : '';
    const pendTxt =
      extra && extra.valorPendente > 0
        ? ` Saldo em aberto: ${formatMoney(extra.valorPendente)}.`
        : '';
    const care =
      s.tipo === 'Piercing'
        ? 'Lembre-se de higienizar com soro fisiológico 2x ao dia e evitar atrito.'
        : 'Lembre-se de lavar com sabonete neutro, hidratar com pomada recomendada e evitar sol/piscina nos primeiros dias.';
    const msg = `Olá, ${s.cliente}! Obrigado por escolher a DARK013TATTOO (${s.tipo} em ${formatDate(s.data)} - ${formatMoney(s.valor_total)}). ${care}${retornoTxt}${pendTxt}`;
    return buildWhatsAppUrl(phone, msg);
  }

  async function handleExportCsv() {
    setExportingCsv(true);
    try {
      let query = supabase.from('servicos').select('*');
      if (effectiveTatuador) query = query.eq('tatuador_nome', effectiveTatuador);
      if (filtroTipo) query = query.eq('tipo', filtroTipo);
      if (filtroPagamento && PAYMENT_METHODS.includes(filtroPagamento as PaymentMethod)) {
        query = query.or(`forma_pagamento_1.eq.${filtroPagamento},forma_pagamento_2.eq.${filtroPagamento}`);
      }
      if (filtroData) query = query.eq('data', filtroData);
      if (searchApplied) query = query.ilike('cliente', `%${searchApplied}%`);
      const { data, error } = await query
        .order('data', { ascending: false })
        .order('id', { ascending: false });
      if (error) throw error;
      const list = (data as ServicoItem[]) || [];
      downloadCsv(
        `servicos-dark013-${getLocalDateString()}.csv`,
        ['Data', 'Cliente', 'Tatuador', 'Tipo', 'Descrição', 'Valor', 'Estúdio', 'Repasse', 'Pagamento', 'Pendente', 'Retorno'],
        list.map((s) => {
          const val = parseMoney(s.valor_total);
          const isThalia = s.tatuador_nome === 'Thalia';
          const pct = isThalia ? Number(s.porcentagem_estudio ?? repasseEstudioPct) : 100;
          const est = isThalia ? val * (pct / 100) : val;
          const rep = isThalia ? val - est : 0;
          const extra = extras.servicoExtras[String(s.id)];
          return [
            formatDate(s.data),
            s.cliente,
            s.tatuador_nome,
            s.tipo,
            s.descricao || '',
            val.toFixed(2).replace('.', ','),
            est.toFixed(2).replace('.', ','),
            rep.toFixed(2).replace('.', ','),
            s.forma_pagamento_2 ? `${s.forma_pagamento_1} + ${s.forma_pagamento_2}` : s.forma_pagamento_1 || '',
            extra && extra.valorPendente > 0 ? extra.valorPendente.toFixed(2).replace('.', ',') : '0,00',
            extra?.retornoData ? formatDate(extra.retornoData) : '',
          ];
        }),
      );
      onToast(`CSV exportado (${list.length} serviços).`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao exportar CSV.', 'error');
    } finally {
      setExportingCsv(false);
    }
  }

  const temFiltro = Boolean(
    (!artistScope && filtroTatuador) || filtroTipo || filtroPagamento || filtroData || searchApplied,
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              placeholder="Buscar por cliente..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className={`${inputCls} pl-9`}
            />
          </div>
          {!artistScope && (
            <select
              aria-label="Filtrar por tatuador"
              value={filtroTatuador}
              onChange={(e) => {
                setFiltroTatuador(e.target.value);
                setPage(1);
              }}
              className={`${inputCls} w-auto`}
            >
              <option value="">Tatuador: Todos</option>
              {ARTISTS.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          )}
          <select
            aria-label="Filtrar por tipo"
            value={filtroTipo}
            onChange={(e) => {
              setFiltroTipo(e.target.value);
              setPage(1);
            }}
            className={`${inputCls} w-auto`}
          >
            <option value="">Tipo: Todos</option>
            {SERVICE_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select
            aria-label="Filtrar por pagamento"
            value={filtroPagamento}
            onChange={(e) => {
              setFiltroPagamento(e.target.value);
              setPage(1);
            }}
            className={`${inputCls} w-auto`}
          >
            <option value="">Pagamento: Todos</option>
            {PAYMENT_METHODS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Filtrar por data"
            value={filtroData}
            onChange={(e) => {
              setFiltroData(e.target.value);
              setPage(1);
            }}
            className={`${inputCls} w-auto`}
          />
          <button
            type="button"
            onClick={() => {
              if (!artistScope) setFiltroTatuador('');
              setFiltroTipo('');
              setFiltroPagamento('');
              setFiltroData('');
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
        </div>
      </div>

      {/* Resumo rápido dos resultados filtrados */}
      <section className="grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-surface lg:grid-cols-4">
        <div className="border-b border-r border-line px-5 py-4 lg:border-b-0">
          <p className="text-xs text-zinc-400">
            {temFiltro ? 'Serviços filtrados' : 'Serviços registrados'}
          </p>
          <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">{total}</p>
        </div>
        <div className="border-b border-line px-5 py-4 lg:border-b-0 lg:border-r">
          <p className="text-xs text-zinc-400">Faturamento</p>
          <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
            {formatMoney(totals.valor)}
          </p>
        </div>
        <div className="border-r border-line px-5 py-4">
          <p className="text-xs text-zinc-400">Parte do estúdio</p>
          <p className="mt-1 font-mono text-xl font-semibold text-emerald-400 tabular-nums">
            {formatMoney(totals.estudio)}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-zinc-400">Repasse Thalia</p>
          <p className="mt-1 font-mono text-xl font-semibold text-brass tabular-nums">
            {formatMoney(totals.repasse)}
          </p>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-[#0B0B0E] text-xs font-medium text-zinc-400">
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Tatuador</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Descrição</th>
                <th className="px-4 py-3 text-right">Valor</th>
                <th className="px-4 py-3 text-right">Estúdio ({repasseEstudioPct}%)</th>
                <th className="px-4 py-3 text-right">Repasse</th>
                <th className="px-4 py-3">Pagamento</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeleton cols={10} />
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={10}>
                    <EmptyState
                      title="Nenhum serviço encontrado"
                      description={
                        temFiltro
                          ? 'Nenhum serviço corresponde aos filtros aplicados.'
                          : 'Registre o primeiro atendimento para alimentar o faturamento e o caixa.'
                      }
                      actionLabel={!temFiltro ? 'Novo serviço' : undefined}
                      onAction={!temFiltro ? openNewModal : undefined}
                    />
                  </td>
                </tr>
              ) : (
                rows.map((s) => {
                  const val = parseMoney(s.valor_total);
                  const isThalia = s.tatuador_nome === 'Thalia';
                  const pct = isThalia ? Number(s.porcentagem_estudio ?? repasseEstudioPct) : 100;
                  const estudio = isThalia ? val * (pct / 100) : val;
                  const repasse = isThalia ? val * (1 - pct / 100) : 0;
                  const pagStr = s.forma_pagamento_2
                    ? `${s.forma_pagamento_1 || ''} + ${s.forma_pagamento_2}`
                    : s.forma_pagamento_1 || '-';
                  return (
                    <tr
                      key={s.id}
                      className="border-b border-line/70 transition-colors last:border-b-0 hover:bg-surface-raised"
                    >
                      <td className="px-4 py-3 font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                        {formatDate(s.data)}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-zinc-100 whitespace-nowrap">
                        <div>{s.cliente}</div>
                        {(() => {
                          const extra = extras.servicoExtras[String(s.id)];
                          if (!extra) return null;
                          const hasPend = extra.valorPendente > 0;
                          const hasRet = Boolean(extra.retornoData && !extra.retornoConcluido);
                          if (!hasPend && !hasRet) return null;
                          return (
                            <p className="mt-0.5 font-mono text-[10px] font-normal tabular-nums">
                              {hasPend && (
                                <span className="text-amber-400">
                                  Pend. {formatMoney(extra.valorPendente)}
                                </span>
                              )}
                              {hasPend && hasRet && <span className="mx-1 text-zinc-600">·</span>}
                              {hasRet && (
                                <span className="text-zinc-400">
                                  Ret. {formatDate(extra.retornoData)}
                                </span>
                              )}
                            </p>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-300 whitespace-nowrap">
                        {s.tatuador_nome}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-400 whitespace-nowrap">
                        {s.tipo}
                      </td>
                      <td
                        className="max-w-[180px] truncate px-4 py-3 text-xs text-zinc-400"
                        title={s.descricao || ''}
                      >
                        {s.descricao || '-'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-white tabular-nums whitespace-nowrap">
                        {formatMoney(val)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                        {formatMoney(estudio)}
                        {isThalia ? <span className="ml-1 text-zinc-500">({pct}%)</span> : null}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-brass tabular-nums whitespace-nowrap">
                        {formatMoney(repasse)}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-300 whitespace-nowrap">
                        {pagStr}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <a
                            href={getWhatsAppServicoHref(s)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Enviar recibo e cuidados no WhatsApp"
                            aria-label="WhatsApp pós-atendimento"
                            className={`${iconBtnCls} hover:text-emerald-400`}
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleToggleRetorno(s)}
                            title={
                              extras.servicoExtras[String(s.id)]?.retornoConcluido
                                ? 'Retoque concluído (clique para reabrir)'
                                : 'Marcar retoque concluído'
                            }
                            aria-label="Alternar retoque"
                            className={`${iconBtnCls} ${
                              extras.servicoExtras[String(s.id)]?.retornoConcluido
                                ? 'text-emerald-400'
                                : 'hover:text-emerald-400'
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            title="Editar"
                            aria-label="Editar serviço"
                            className={iconBtnCls}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReceipt(s)}
                            title="Comprovante PDF"
                            aria-label="Gerar comprovante em PDF"
                            className={iconBtnCls}
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(s)}
                            title="Excluir"
                            aria-label="Excluir serviço"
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
            <tfoot>
              <tr className="border-t border-line-strong bg-[#0D0D11] text-xs font-semibold">
                <td colSpan={5} className="px-4 py-3 text-zinc-400">
                  Totais filtrados ({total})
                </td>
                <td className="px-4 py-3 text-right font-mono text-white tabular-nums whitespace-nowrap">
                  {formatMoney(totals.valor)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-emerald-400 tabular-nums whitespace-nowrap">
                  {formatMoney(totals.estudio)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-brass tabular-nums whitespace-nowrap">
                  {formatMoney(totals.repasse)}
                </td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="px-4 pb-4">
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} />
        </div>
      </section>

      <Modal
        open={modalOpen}
        title={
          editing
            ? 'Editar serviço'
            : pendingAgendaId
              ? 'Concluir agendamento como serviço'
              : 'Novo serviço'
        }
        onClose={() => {
          setModalOpen(false);
          setPendingAgendaId(null);
        }}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Data" htmlFor="servico-data">
              <input
                id="servico-data"
                type="date"
                value={formData}
                onChange={(e) => setFormData(e.target.value)}
                required
                className={inputCls}
              />
            </Field>
            <Field label="Tatuador" htmlFor="servico-tatuador">
              <select
                id="servico-tatuador"
                value={formTatuador}
                onChange={(e) => setFormTatuador(e.target.value)}
                className={inputCls}
              >
                {ARTISTS.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Cliente" htmlFor="servico-cliente">
              <input
                id="servico-cliente"
                type="text"
                placeholder="Nome do cliente"
                value={formCliente}
                onChange={(e) => setFormCliente(e.target.value)}
                required
                className={inputCls}
              />
            </Field>
            <Field label="Tipo" htmlFor="servico-tipo">
              <select
                id="servico-tipo"
                value={formTipo}
                onChange={(e) => setFormTipo(e.target.value)}
                className={inputCls}
              >
                {SERVICE_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Descrição" htmlFor="servico-descricao">
            <input
              id="servico-descricao"
              type="text"
              placeholder="Ex: Tatuagem no antebraço"
              value={formDescricao}
              onChange={(e) => setFormDescricao(e.target.value)}
              className={inputCls}
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Forma de pagamento 1" htmlFor="servico-pag1">
              <select
                id="servico-pag1"
                value={formPag1}
                onChange={(e) => setFormPag1(e.target.value as PaymentMethod)}
                className={inputCls}
              >
                {PAYMENT_METHODS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </Field>
            <Field label="Valor 1 (R$)" htmlFor="servico-val1">
              <input
                id="servico-val1"
                type="number"
                step="0.01"
                min="0"
                value={formVal1}
                onChange={(e) => setFormVal1(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Forma de pagamento 2 (opcional)" htmlFor="servico-pag2">
              <select
                id="servico-pag2"
                value={formPag2}
                onChange={(e) => setFormPag2(e.target.value)}
                className={inputCls}
              >
                <option value="">Nenhuma</option>
                {PAYMENT_METHODS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </Field>
            <Field label="Valor 2 (R$)" htmlFor="servico-val2">
              <input
                id="servico-val2"
                type="number"
                step="0.01"
                min="0"
                disabled={!formPag2}
                value={formVal2}
                onChange={(e) => setFormVal2(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-3">
            <Field label="WhatsApp (opcional)" htmlFor="servico-tel">
              <input
                id="servico-tel"
                type="tel"
                placeholder="(13) 99999-9999"
                value={formTelefone}
                onChange={(e) => setFormTelefone(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Sinal abatido (R$)" htmlFor="servico-sinal">
              <input
                id="servico-sinal"
                type="number"
                step="0.01"
                min="0"
                value={formSinalDescontado}
                onChange={(e) => setFormSinalDescontado(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Saldo pendente (R$)" htmlFor="servico-pendente">
              <input
                id="servico-pendente"
                type="number"
                step="0.01"
                min="0"
                value={formValorPendente}
                onChange={(e) => setFormValorPendente(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Lembrete de retoque (+30 dias)" htmlFor="servico-retorno">
              <input
                id="servico-retorno"
                type="date"
                value={formRetornoData}
                onChange={(e) => setFormRetornoData(e.target.value)}
                className={inputCls}
              />
            </Field>
            <div className="flex items-end pb-2.5">
              <label className="flex items-center gap-2 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  checked={formRetornoConcluido}
                  onChange={(e) => setFormRetornoConcluido(e.target.checked)}
                  className="h-4 w-4 rounded border-line bg-canvas accent-[#D4B483]"
                />
                Retoque / revisão já realizada
              </label>
            </div>
          </div>

          <div className="rounded-lg border border-line bg-surface-raised p-4">
            <div className="flex items-baseline justify-between gap-4 border-b border-line pb-2.5">
              <span className="text-xs font-medium text-zinc-400">Valor total calculado</span>
              <span className="font-mono text-lg font-bold text-white tabular-nums">
                {formatMoney(valorTotal)}
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-zinc-500">
                  Estúdio ({isThaliaForm ? `${repasseEstudioPct}%` : '100%'})
                </span>
                <p className="mt-0.5 font-mono font-medium text-emerald-400 tabular-nums">
                  {formatMoney(studioPreview)}
                </p>
              </div>
              <div>
                <span className="text-zinc-500">
                  Repasse {isThaliaForm ? `(${100 - repasseEstudioPct}% Thalia)` : '(não aplicável)'}
                </span>
                <p className="mt-0.5 font-mono font-medium text-amber-400 tabular-nums">
                  {formatMoney(repassePreview)}
                </p>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setPendingAgendaId(null);
              }}
              className={btnSecondaryCls}
            >
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Salvar serviço'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Excluir serviço"
        message={
          deleteTarget
            ? `Excluir o serviço de ${deleteTarget.cliente}? Esta ação não remove o lançamento correspondente no caixa.`
            : ''
        }
        destructive
        confirmLabel="Excluir"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
