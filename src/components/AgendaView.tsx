import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Ban, CalendarPlus, CheckCircle2, Pencil, Printer, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  AGENDA_STATUSES,
  AgendaItem,
  ARTISTS,
  PrefillServicoFromAgenda,
  SERVICE_TYPES,
  ToastType,
} from '../types/studio';
import { getLocalDateString, toLocalDateInput, toLocalTimeInput } from '../lib/format';
import { downloadAgendaReceiptPdf } from '../lib/pdf';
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

interface AgendaViewProps {
  onToast: (message: string, type?: ToastType) => void;
  onDataChange: () => void;
  onConvertToServico: (prefill: PrefillServicoFromAgenda) => void;
  refreshToken: number;
  openCreateSignal: number;
}

const PAGE_SIZE = 10;

const STATUS_TEXT_COLOR: Record<string, string> = {
  Agendado: 'text-amber-400',
  Confirmado: 'text-sky-300',
  Concluído: 'text-emerald-400',
  Cancelado: 'text-red-400',
};

export function AgendaView({
  onToast,
  onDataChange,
  onConvertToServico,
  refreshToken,
  openCreateSignal,
}: AgendaViewProps) {
  const [rows, setRows] = useState<AgendaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [filtroTatuador, setFiltroTatuador] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('');
  const [filtroData, setFiltroData] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AgendaItem | null>(null);
  const [isReagendamento, setIsReagendamento] = useState(false);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState(getLocalDateString());
  const [formHora, setFormHora] = useState('14:00');
  const [formCliente, setFormCliente] = useState('');
  const [formTatuador, setFormTatuador] = useState<string>('Fernando Dark');
  const [formTipo, setFormTipo] = useState<string>('Tatuagem');
  const [formStatus, setFormStatus] = useState<string>('Agendado');
  const [formObs, setFormObs] = useState('');

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    action: () => Promise<void>;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const offset = (page - 1) * PAGE_SIZE;
      let query = supabase.from('agenda').select('*', { count: 'exact' });
      if (filtroTatuador) query = query.eq('tatuador_nome', filtroTatuador);
      if (filtroStatus) query = query.eq('status', filtroStatus);
      if (filtroData) {
        const inicio = new Date(`${filtroData}T00:00:00`).toISOString();
        const fim = new Date(`${filtroData}T23:59:59.999`).toISOString();
        query = query.gte('data_hora', inicio).lte('data_hora', fim);
      }
      query = query
        .order('data_hora', { ascending: false })
        .order('id', { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);

      const { data, error, count } = await query;
      if (error) throw error;
      setRows((data as AgendaItem[]) || []);
      setTotal(count ?? 0);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao carregar agenda.', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, filtroTatuador, filtroStatus, filtroData, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshToken]);

  const openNewModal = useCallback(() => {
    setEditing(null);
    setIsReagendamento(false);
    setFormData(getLocalDateString());
    setFormHora('14:00');
    setFormCliente('');
    setFormTatuador('Fernando Dark');
    setFormTipo('Tatuagem');
    setFormStatus('Agendado');
    setFormObs('');
    setModalOpen(true);
  }, []);

  useEffect(() => {
    if (openCreateSignal > 0) openNewModal();
  }, [openCreateSignal, openNewModal]);

  function openEditModal(item: AgendaItem, reagendar = false) {
    setEditing(item);
    setIsReagendamento(reagendar);
    setFormData(toLocalDateInput(item.data_hora) || getLocalDateString());
    setFormHora(toLocalTimeInput(item.data_hora) || '14:00');
    setFormCliente(item.cliente);
    setFormTatuador(item.tatuador_nome);
    setFormTipo(item.tipo_servico);
    setFormStatus(reagendar ? 'Agendado' : item.status);
    setFormObs(item.observacoes || '');
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const clienteClean = formCliente.trim();
    if (!formData || !formHora || !clienteClean) {
      onToast('Data, horário e cliente são obrigatórios.', 'error');
      return;
    }

    const dtLocal = new Date(`${formData}T${formHora}:00`);
    if (Number.isNaN(dtLocal.getTime())) {
      onToast('Data ou horário inválido.', 'error');
      return;
    }

    let observacoes = formObs.trim();
    if (isReagendamento) {
      const agora = new Date();
      const nota = `[Reagendado em ${agora.toLocaleDateString('pt-BR')} às ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}]`;
      observacoes = observacoes ? `${observacoes} ${nota}` : nota;
    }

    const record = {
      data_hora: dtLocal.toISOString(),
      cliente: clienteClean,
      tatuador_nome: formTatuador,
      tipo_servico: formTipo,
      valor_estimado: 0,
      forma_pagamento: null,
      status: isReagendamento ? 'Agendado' : formStatus,
      observacoes,
    };

    setSaving(true);
    try {
      if (editing) {
        const { error } = await supabase.from('agenda').update(record).eq('id', editing.id);
        if (error) throw error;
        onToast(
          isReagendamento ? 'Agendamento reagendado.' : 'Agendamento atualizado.',
          'success',
        );
      } else {
        const { error } = await supabase.from('agenda').insert([record]);
        if (error) throw error;
        onToast('Agendamento criado.', 'success');
      }

      setModalOpen(false);
      await loadData();
      onDataChange();

      try {
        await downloadAgendaReceiptPdf({
          ...record,
          data_hora: dtLocal,
          reagendado: isReagendamento,
        });
      } catch (pdfErr) {
        onToast(
          pdfErr instanceof Error ? pdfErr.message : 'Salvo, mas falhou ao gerar PDF.',
          'warning',
        );
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao salvar agendamento.', 'error');
    } finally {
      setSaving(false);
    }
  }

  function requestCancel(item: AgendaItem) {
    setConfirmState({
      title: 'Cancelar agendamento',
      message: `Deseja cancelar o agendamento de ${item.cliente}?`,
      confirmLabel: 'Cancelar horário',
      destructive: true,
      action: async () => {
        const { error } = await supabase
          .from('agenda')
          .update({ status: 'Cancelado' })
          .eq('id', item.id);
        if (error) throw error;
        onToast('Agendamento cancelado.', 'success');
        await loadData();
        onDataChange();
      },
    });
  }

  function requestDelete(item: AgendaItem) {
    setConfirmState({
      title: 'Excluir agendamento',
      message: `Excluir permanentemente o agendamento de ${item.cliente}?`,
      confirmLabel: 'Excluir',
      destructive: true,
      action: async () => {
        const { error } = await supabase.from('agenda').delete().eq('id', item.id);
        if (error) throw error;
        onToast('Agendamento excluído.', 'success');
        await loadData();
        onDataChange();
      },
    });
  }

  async function handleReceipt(item: AgendaItem) {
    try {
      await downloadAgendaReceiptPdf(item);
      onToast('Comprovante PDF gerado.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao gerar comprovante.', 'error');
    }
  }

  const temFiltro = Boolean(filtroTatuador || filtroStatus || filtroData);

  return (
    <div className="space-y-6">
      <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-line bg-[#09090C] p-1">
            {(['', ...AGENDA_STATUSES] as const).map((statusVal) => {
              const active = filtroStatus === statusVal;
              return (
                <button
                  key={statusVal || 'todos'}
                  type="button"
                  onClick={() => {
                    setFiltroStatus(statusVal);
                    setPage(1);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-brass font-semibold text-[#0B0A08]'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {statusVal || 'Todos'}
                </button>
              );
            })}
          </div>
          <div className="flex-1" />
          <select
            aria-label="Filtrar por tatuador"
            value={filtroTatuador}
            onChange={(e) => {
              setFiltroTatuador(e.target.value);
              setPage(1);
            }}
            className={`${inputCls} w-auto py-2`}
          >
            <option value="">Tatuador: Todos</option>
            {ARTISTS.map((a) => (
              <option key={a}>{a}</option>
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
            className={`${inputCls} w-auto py-2`}
          />
          <button
            type="button"
            onClick={() => {
              setFiltroData(getLocalDateString());
              setPage(1);
            }}
            className={btnSecondaryCls}
          >
            Hoje
          </button>
          {temFiltro && (
            <button
              type="button"
              onClick={() => {
                setFiltroTatuador('');
                setFiltroStatus('');
                setFiltroData('');
                setPage(1);
              }}
              className={btnSecondaryCls}
            >
              Limpar
            </button>
          )}
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-[#0B0B0E] text-xs font-medium text-zinc-400">
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Hora</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Tatuador</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Observações</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeleton cols={8} />
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      title="Nenhum agendamento encontrado"
                      description={
                        temFiltro
                          ? 'Nenhum horário corresponde ao filtro selecionado.'
                          : 'Adicione os próximos atendimentos para organizar a agenda do estúdio.'
                      }
                      actionLabel={!temFiltro ? 'Novo agendamento' : undefined}
                      onAction={!temFiltro ? openNewModal : undefined}
                    />
                  </td>
                </tr>
              ) : (
                rows.map((a) => {
                  const dt = new Date(a.data_hora);
                  const dataStr = Number.isNaN(dt.getTime()) ? '-' : dt.toLocaleDateString('pt-BR');
                  const horaStr = Number.isNaN(dt.getTime())
                    ? '-'
                    : dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                  const ativo = a.status !== 'Concluído' && a.status !== 'Cancelado';
                  return (
                    <tr
                      key={a.id}
                      className="border-b border-line/70 transition-colors last:border-b-0 hover:bg-surface-raised"
                    >
                      <td className="px-4 py-3 font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                        {dataStr}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-medium text-brass tabular-nums whitespace-nowrap">
                        {horaStr}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-zinc-100 whitespace-nowrap">
                        {a.cliente}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-300 whitespace-nowrap">
                        {a.tatuador_nome}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-400 whitespace-nowrap">
                        {a.tipo_servico}
                      </td>
                      <td
                        className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${
                          STATUS_TEXT_COLOR[a.status] || 'text-zinc-300'
                        }`}
                      >
                        {a.status}
                      </td>
                      <td
                        className="max-w-[180px] truncate px-4 py-3 text-xs text-zinc-400"
                        title={a.observacoes || ''}
                      >
                        {a.observacoes || '-'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {ativo && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  onConvertToServico({
                                    agendaId: a.id,
                                    data: toLocalDateInput(a.data_hora) || getLocalDateString(),
                                    cliente: a.cliente,
                                    tatuador_nome: a.tatuador_nome,
                                    tipo: a.tipo_servico,
                                    descricao: a.observacoes || '',
                                  })
                                }
                                title="Realizar serviço"
                                aria-label="Realizar serviço"
                                className={`${iconBtnCls} hover:text-emerald-400`}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(a, true)}
                                title="Reagendar"
                                aria-label="Reagendar"
                                className={`${iconBtnCls} hover:text-amber-400`}
                              >
                                <CalendarPlus className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => requestCancel(a)}
                                title="Cancelar"
                                aria-label="Cancelar agendamento"
                                className={`${iconBtnCls} hover:text-red-400`}
                              >
                                <Ban className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => handleReceipt(a)}
                            title="Comprovante PDF"
                            aria-label="Gerar comprovante PDF"
                            className={iconBtnCls}
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(a, false)}
                            title="Editar"
                            aria-label="Editar agendamento"
                            className={iconBtnCls}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDelete(a)}
                            title="Excluir"
                            aria-label="Excluir agendamento"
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
        title={
          isReagendamento
            ? 'Reagendar horário'
            : editing
              ? 'Editar agendamento'
              : 'Novo agendamento'
        }
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Data" htmlFor="agenda-data">
              <input
                id="agenda-data"
                type="date"
                value={formData}
                onChange={(e) => setFormData(e.target.value)}
                required
                className={inputCls}
              />
            </Field>
            <Field label="Horário" htmlFor="agenda-hora">
              <input
                id="agenda-hora"
                type="time"
                value={formHora}
                onChange={(e) => setFormHora(e.target.value)}
                required
                className={inputCls}
              />
            </Field>
          </div>
          <Field label="Cliente" htmlFor="agenda-cliente">
            <input
              id="agenda-cliente"
              type="text"
              placeholder="Nome do cliente"
              value={formCliente}
              onChange={(e) => setFormCliente(e.target.value)}
              required
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Tatuador" htmlFor="agenda-tatuador">
              <select
                id="agenda-tatuador"
                value={formTatuador}
                onChange={(e) => setFormTatuador(e.target.value)}
                className={inputCls}
              >
                {ARTISTS.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </Field>
            <Field label="Tipo" htmlFor="agenda-tipo">
              <select
                id="agenda-tipo"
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
          <Field label="Status" htmlFor="agenda-status">
            <select
              id="agenda-status"
              value={formStatus}
              onChange={(e) => setFormStatus(e.target.value)}
              disabled={isReagendamento}
              className={inputCls}
            >
              {AGENDA_STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Observações" htmlFor="agenda-obs">
            <textarea
              id="agenda-obs"
              rows={3}
              value={formObs}
              onChange={(e) => setFormObs(e.target.value)}
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-3 border-t border-line pt-4">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Salvando...' : 'Salvar e gerar PDF'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title}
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
