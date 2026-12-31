import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  List,
  MessageCircle,
  Pencil,
  Printer,
  Trash2,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  AGENDA_STATUSES,
  AgendaItem,
  ARTISTS,
  PrefillServicoFromAgenda,
  SERVICE_TYPES,
  ToastType,
} from '../types/studio';
import {
  formatMoney,
  getLocalDateString,
  parseMoney,
  roundMoney,
  toLocalDateInput,
  toLocalTimeInput,
} from '../lib/format';
import { downloadAgendaReceiptPdf } from '../lib/pdf';
import {
  findClientePhone,
  loadStudioExtras,
  StudioExtrasState,
  subscribeStudioExtras,
  updateStudioExtras,
} from '../lib/studioStore';
import { buildWhatsAppUrl } from '../lib/studioTools';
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
  artistScope?: string;
}

const PAGE_SIZE = 10;
const CONFLICT_WINDOW_MS = 60 * 60 * 1000;

const STATUS_TEXT_COLOR: Record<string, string> = {
  Agendado: 'text-amber-400',
  Confirmado: 'text-sky-300',
  Concluído: 'text-emerald-400',
  Cancelado: 'text-red-400',
};

const WEEK_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function getStartOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - d.getDay());
  return d;
}

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function AgendaView({
  onToast,
  onDataChange,
  onConvertToServico,
  refreshToken,
  openCreateSignal,
  artistScope,
}: AgendaViewProps) {
  const [rows, setRows] = useState<AgendaItem[]>([]);
  const [calendarRows, setCalendarRows] = useState<AgendaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [extras, setExtras] = useState<StudioExtrasState>(() => loadStudioExtras());

  const [viewMode, setViewMode] = useState<'tabela' | 'semana' | 'mes'>('tabela');
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());

  const [filtroTatuador, setFiltroTatuador] = useState(artistScope || '');
  const [filtroStatus, setFiltroStatus] = useState('');
  const [filtroData, setFiltroData] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AgendaItem | null>(null);
  const [isReagendamento, setIsReagendamento] = useState(false);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState(getLocalDateString());
  const [formHora, setFormHora] = useState('14:00');
  const [formCliente, setFormCliente] = useState('');
  const [formTelefone, setFormTelefone] = useState('');
  const [formTatuador, setFormTatuador] = useState<string>(artistScope || 'Fernando Dark');
  const [formTipo, setFormTipo] = useState<string>('Tatuagem');
  const [formStatus, setFormStatus] = useState<string>('Agendado');
  const [formValorEst, setFormValorEst] = useState('0');
  const [formSinalValor, setFormSinalValor] = useState('0');
  const [formSinalPago, setFormSinalPago] = useState(false);
  const [formObs, setFormObs] = useState('');

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    action: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    return subscribeStudioExtras(() => setExtras(loadStudioExtras()));
  }, []);

  useEffect(() => {
    if (artistScope) {
      setFiltroTatuador(artistScope);
    }
  }, [artistScope]);

  const effectiveTatuador = artistScope || filtroTatuador;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const offset = (page - 1) * PAGE_SIZE;
      let query = supabase.from('agenda').select('*', { count: 'exact' });
      let calQuery = supabase.from('agenda').select('*');
      if (effectiveTatuador) {
        query = query.eq('tatuador_nome', effectiveTatuador);
        calQuery = calQuery.eq('tatuador_nome', effectiveTatuador);
      }
      if (filtroStatus) {
        query = query.eq('status', filtroStatus);
        calQuery = calQuery.eq('status', filtroStatus);
      }
      if (filtroData) {
        const inicio = new Date(`${filtroData}T00:00:00`).toISOString();
        const fim = new Date(`${filtroData}T23:59:59.999`).toISOString();
        query = query.gte('data_hora', inicio).lte('data_hora', fim);
      }
      const [listRes, calRes] = await Promise.all([
        query
          .order('data_hora', { ascending: false })
          .order('id', { ascending: false })
          .range(offset, offset + PAGE_SIZE - 1),
        calQuery.order('data_hora', { ascending: true }).limit(500),
      ]);
      if (listRes.error) throw listRes.error;
      if (calRes.error) throw calRes.error;
      setRows((listRes.data as AgendaItem[]) || []);
      setTotal(listRes.count ?? 0);
      setCalendarRows((calRes.data as AgendaItem[]) || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao carregar agenda.', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, effectiveTatuador, filtroStatus, filtroData, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshToken]);

  const openNewModal = useCallback(
    (presetDate?: string) => {
      setEditing(null);
      setIsReagendamento(false);
      setFormData(presetDate || getLocalDateString());
      setFormHora('14:00');
      setFormCliente('');
      setFormTelefone('');
      setFormTatuador(artistScope || 'Fernando Dark');
      setFormTipo('Tatuagem');
      setFormStatus('Agendado');
      setFormValorEst('0');
      setFormSinalValor('0');
      setFormSinalPago(false);
      setFormObs('');
      setModalOpen(true);
    },
    [artistScope],
  );

  useEffect(() => {
    if (openCreateSignal > 0) openNewModal();
  }, [openCreateSignal, openNewModal]);

  function openEditModal(item: AgendaItem, reagendar = false) {
    const itemExtra = extras.agendaExtras[String(item.id)];
    setEditing(item);
    setIsReagendamento(reagendar);
    setFormData(toLocalDateInput(item.data_hora) || getLocalDateString());
    setFormHora(toLocalTimeInput(item.data_hora) || '14:00');
    setFormCliente(item.cliente);
    setFormTelefone(itemExtra?.telefone || findClientePhone(extras, item.cliente));
    setFormTatuador(item.tatuador_nome);
    setFormTipo(item.tipo_servico);
    setFormStatus(reagendar ? 'Agendado' : item.status);
    setFormValorEst(String(parseMoney(item.valor_estimado)));
    setFormSinalValor(String(parseMoney(itemExtra?.sinalValor ?? 0)));
    setFormSinalPago(Boolean(itemExtra?.sinalPago));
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

    const valorEstimado = roundMoney(formValorEst);
    const sinalValor = roundMoney(formSinalValor);

    const record = {
      data_hora: dtLocal.toISOString(),
      cliente: clienteClean,
      tatuador_nome: formTatuador,
      tipo_servico: formTipo,
      valor_estimado: valorEstimado > 0 ? valorEstimado : 0,
      forma_pagamento: null,
      status: isReagendamento ? 'Agendado' : formStatus,
      observacoes,
    };

    setSaving(true);
    try {
      let targetId: number | null = editing ? editing.id : null;
      if (editing) {
        const { error } = await supabase.from('agenda').update(record).eq('id', editing.id);
        if (error) throw error;
        onToast(
          isReagendamento ? 'Agendamento reagendado.' : 'Agendamento atualizado.',
          'success',
        );
      } else {
        const { data: inserted, error } = await supabase
          .from('agenda')
          .insert([record])
          .select('id')
          .single();
        if (error) throw error;
        targetId = inserted?.id ?? null;
        onToast('Agendamento criado.', 'success');
      }

      if (targetId !== null) {
        updateStudioExtras((curr) => ({
          ...curr,
          agendaExtras: {
            ...curr.agendaExtras,
            [String(targetId)]: {
              agendaId: targetId as number,
              sinalValor: Math.max(0, sinalValor),
              sinalPago: sinalValor > 0 ? formSinalPago : false,
              telefone: formTelefone.trim(),
            },
          },
        }));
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

  const conflictIds = useMemo(() => {
    const active = calendarRows.filter(
      (a) => a.status !== 'Cancelado' && a.status !== 'Concluído',
    );
    const flagged = new Set<number>();
    for (let i = 0; i < active.length; i += 1) {
      const a = active[i];
      const ta = new Date(a.data_hora).getTime();
      if (Number.isNaN(ta)) continue;
      for (let j = i + 1; j < active.length; j += 1) {
        const b = active[j];
        if (a.tatuador_nome !== b.tatuador_nome) continue;
        const tb = new Date(b.data_hora).getTime();
        if (Number.isNaN(tb)) continue;
        if (Math.abs(ta - tb) < CONFLICT_WINDOW_MS) {
          flagged.add(a.id);
          flagged.add(b.id);
        }
      }
    }
    return flagged;
  }, [calendarRows]);

  const formConflict = useMemo(() => {
    if (!modalOpen || !formData || !formHora) return null;
    if (formStatus === 'Cancelado' || formStatus === 'Concluído') return null;
    const candidateMs = new Date(`${formData}T${formHora}:00`).getTime();
    if (Number.isNaN(candidateMs)) return null;
    return (
      calendarRows.find((a) => {
        if (editing && a.id === editing.id) return false;
        if (a.tatuador_nome !== formTatuador) return false;
        if (a.status === 'Cancelado' || a.status === 'Concluído') return false;
        const otherMs = new Date(a.data_hora).getTime();
        return !Number.isNaN(otherMs) && Math.abs(otherMs - candidateMs) < CONFLICT_WINDOW_MS;
      }) || null
    );
  }, [modalOpen, formData, formHora, formTatuador, formStatus, editing, calendarRows]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, AgendaItem[]>();
    for (const item of calendarRows) {
      const key = toLocalDateInput(item.data_hora);
      if (!key) continue;
      const arr = map.get(key) || [];
      arr.push(item);
      map.set(key, arr);
    }
    return map;
  }, [calendarRows]);

  const weekDays = useMemo(() => {
    const start = getStartOfWeek(cursorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursorDate]);

  const monthDays = useMemo(() => {
    const first = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1);
    const start = getStartOfWeek(first);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursorDate]);

  const getWhatsAppHref = (a: AgendaItem) => {
    const dt = new Date(a.data_hora);
    const dataStr = Number.isNaN(dt.getTime()) ? '' : dt.toLocaleDateString('pt-BR');
    const horaStr = Number.isNaN(dt.getTime())
      ? ''
      : dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const extra = extras.agendaExtras[String(a.id)];
    const phone = extra?.telefone || findClientePhone(extras, a.cliente);
    const sinalLine =
      extra && extra.sinalValor > 0
        ? ` Sinal: ${formatMoney(extra.sinalValor)} (${extra.sinalPago ? 'confirmado' : 'pendente'}).`
        : '';
    const msg = `Olá, ${a.cliente}! Confirmando seu horário na DARK013TATTOO em ${dataStr} às ${horaStr} (${a.tipo_servico} com ${a.tatuador_nome}).${sinalLine} Qualquer imprevisto é só nos avisar!`;
    return buildWhatsAppUrl(phone, msg);
  };

  const todayYmd = getLocalDateString();
  const temFiltro = Boolean((!artistScope && filtroTatuador) || filtroStatus || filtroData);

  const shiftCursor = (delta: number) => {
    setCursorDate((prev) => {
      const next = new Date(prev);
      if (viewMode === 'semana') {
        next.setDate(prev.getDate() + delta * 7);
      } else {
        next.setMonth(prev.getMonth() + delta);
      }
      return next;
    });
  };

  const cursorLabel =
    viewMode === 'semana'
      ? `${weekDays[0].toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })} — ${weekDays[6].toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })}`
      : cursorDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-6">
      <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-line bg-[#09090C] p-1">
            {(
              [
                { id: 'tabela', label: 'Tabela', Icon: List },
                { id: 'semana', label: 'Semana', Icon: CalendarDays },
                { id: 'mes', label: 'Mês', Icon: CalendarDays },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === id
                    ? 'bg-brass font-semibold text-[#0B0A08]'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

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
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-surface-raised font-semibold text-brass'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {statusVal || 'Todos'}
                </button>
              );
            })}
          </div>
          <div className="flex-1" />
          {!artistScope && (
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
          )}
          {viewMode === 'tabela' && (
            <>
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
            </>
          )}
          {temFiltro && (
            <button
              type="button"
              onClick={() => {
                if (!artistScope) setFiltroTatuador('');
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
        {conflictIds.size > 0 && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-800/50 bg-amber-950/20 px-3.5 py-2 text-xs text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              Atenção: {conflictIds.size} agendamento(s) possuem possível conflito de horário para o mesmo profissional (intervalo menor que 1h).
            </span>
          </div>
        )}
      </div>

      {viewMode !== 'tabela' && (
        <section className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <h2 className="font-display text-sm font-bold capitalize text-white">{cursorLabel}</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftCursor(-1)}
                aria-label="Período anterior"
                className={iconBtnCls}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setCursorDate(new Date())}
                className={`${btnSecondaryCls} px-2.5 py-1.5 text-xs`}
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={() => shiftCursor(1)}
                aria-label="Próximo período"
                className={iconBtnCls}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {viewMode === 'semana' ? (
            <div className="grid grid-cols-1 divide-y divide-line md:grid-cols-7 md:divide-x md:divide-y-0">
              {weekDays.map((day) => {
                const ymd = toYmd(day);
                const isToday = ymd === todayYmd;
                const dayEvents = eventsByDay.get(ymd) || [];
                return (
                  <div key={ymd} className="flex min-h-[220px] flex-col p-3">
                    <div className="mb-3 flex items-center justify-between">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                          {WEEK_LABELS[day.getDay()]}
                        </p>
                        <p
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            isToday ? 'text-brass' : 'text-zinc-200'
                          }`}
                        >
                          {String(day.getDate()).padStart(2, '0')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openNewModal(ymd)}
                        title="Agendar neste dia"
                        className="rounded px-1.5 py-0.5 text-xs text-zinc-500 hover:bg-surface-raised hover:text-brass"
                      >
                        +
                      </button>
                    </div>
                    <div className="flex-1 space-y-2">
                      {dayEvents.length === 0 ? (
                        <p className="text-[11px] text-zinc-600">Livre</p>
                      ) : (
                        dayEvents.map((ev) => {
                          const hora = toLocalTimeInput(ev.data_hora);
                          const hasConflict = conflictIds.has(ev.id);
                          const extra = extras.agendaExtras[String(ev.id)];
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={() => openEditModal(ev, false)}
                              className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors hover:bg-surface-raised ${
                                hasConflict
                                  ? 'border-amber-700/70 bg-amber-950/20'
                                  : 'border-line bg-[#0B0B0E]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono text-[11px] font-semibold text-brass tabular-nums">
                                  {hora}
                                </span>
                                {hasConflict && (
                                  <AlertTriangle className="h-3 w-3 text-amber-400" />
                                )}
                              </div>
                              <p className="mt-0.5 truncate text-xs font-medium text-zinc-100">
                                {ev.cliente}
                              </p>
                              <p className="truncate text-[10px] text-zinc-500">
                                {ev.tatuador_nome} · {ev.status}
                              </p>
                              {extra && extra.sinalValor > 0 && (
                                <p
                                  className={`mt-0.5 font-mono text-[10px] tabular-nums ${
                                    extra.sinalPago ? 'text-emerald-400' : 'text-amber-400'
                                  }`}
                                >
                                  Sinal {formatMoney(extra.sinalValor)}
                                </p>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div>
              <div className="grid grid-cols-7 border-b border-line bg-[#0B0B0E] text-center text-[11px] font-medium text-zinc-500">
                {WEEK_LABELS.map((lbl) => (
                  <div key={lbl} className="py-2">
                    {lbl}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {monthDays.map((day, idx) => {
                  const ymd = toYmd(day);
                  const inMonth = day.getMonth() === cursorDate.getMonth();
                  const isToday = ymd === todayYmd;
                  const dayEvents = eventsByDay.get(ymd) || [];
                  return (
                    <div
                      key={ymd}
                      className={`min-h-[96px] border-b border-line/70 p-2 ${
                        idx % 7 !== 6 ? 'border-r border-line/70' : ''
                      } ${inMonth ? 'bg-surface' : 'bg-[#09090C]'}`}
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            isToday
                              ? 'font-bold text-brass'
                              : inMonth
                                ? 'text-zinc-300'
                                : 'text-zinc-600'
                          }`}
                        >
                          {day.getDate()}
                        </span>
                        <button
                          type="button"
                          onClick={() => openNewModal(ymd)}
                          className="text-[11px] text-zinc-600 hover:text-brass"
                          title="Novo neste dia"
                        >
                          +
                        </button>
                      </div>
                      <div className="space-y-1">
                        {dayEvents.slice(0, 3).map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => openEditModal(ev, false)}
                            className={`block w-full truncate rounded px-1.5 py-0.5 text-left text-[10px] transition-colors hover:bg-surface-raised ${
                              conflictIds.has(ev.id)
                                ? 'bg-amber-950/40 text-amber-200'
                                : 'bg-[#121217] text-zinc-200'
                            }`}
                          >
                            <span className="font-mono text-brass">
                              {toLocalTimeInput(ev.data_hora)}
                            </span>{' '}
                            {ev.cliente}
                          </button>
                        ))}
                        {dayEvents.length > 3 && (
                          <button
                            type="button"
                            onClick={() => {
                              setFiltroData(ymd);
                              setViewMode('tabela');
                              setPage(1);
                            }}
                            className="text-[10px] font-medium text-brass hover:underline"
                          >
                            +{dayEvents.length - 3} horários
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {viewMode === 'tabela' && (
        <section className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-[#0B0B0E] text-xs font-medium text-zinc-400">
                  <th className="px-4 py-3">Data</th>
                  <th className="px-4 py-3">Hora</th>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Tatuador</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3 text-right">Sinal</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Observações</th>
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
                        title="Nenhum agendamento encontrado"
                        description={
                          temFiltro
                            ? 'Nenhum horário corresponde ao filtro selecionado.'
                            : 'Adicione os próximos atendimentos para organizar a agenda do estúdio.'
                        }
                        actionLabel={!temFiltro ? 'Novo agendamento' : undefined}
                        onAction={!temFiltro ? () => openNewModal() : undefined}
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
                    const extra = extras.agendaExtras[String(a.id)];
                    const hasConflict = conflictIds.has(a.id);
                    return (
                      <tr
                        key={a.id}
                        className="border-b border-line/70 transition-colors last:border-b-0 hover:bg-surface-raised"
                      >
                        <td className="px-4 py-3 font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                          {dataStr}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-medium text-brass tabular-nums whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            {horaStr}
                            {hasConflict && (
                              <span title="Possível conflito de horário">
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                              </span>
                            )}
                          </span>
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
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          {extra && extra.sinalValor > 0 ? (
                            <span
                              className={extra.sinalPago ? 'text-emerald-400' : 'text-amber-400'}
                              title={extra.sinalPago ? 'Sinal pago' : 'Sinal pendente'}
                            >
                              {formatMoney(extra.sinalValor)}
                              <span className="ml-1 font-sans text-[10px]">
                                · {extra.sinalPago ? 'Pago' : 'Pend.'}
                              </span>
                            </span>
                          ) : (
                            <span className="text-zinc-600">-</span>
                          )}
                        </td>
                        <td
                          className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${
                            STATUS_TEXT_COLOR[a.status] || 'text-zinc-300'
                          }`}
                        >
                          {a.status}
                        </td>
                        <td
                          className="max-w-[160px] truncate px-4 py-3 text-xs text-zinc-400"
                          title={a.observacoes || ''}
                        >
                          {a.observacoes || '-'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <a
                              href={getWhatsAppHref(a)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Confirmar pelo WhatsApp"
                              aria-label="Confirmar pelo WhatsApp"
                              className={`${iconBtnCls} hover:text-emerald-400`}
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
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
                                      valorEstimado: parseMoney(a.valor_estimado),
                                      sinalValor: extra?.sinalPago ? parseMoney(extra.sinalValor) : 0,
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
      )}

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
          {formConflict && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-700/60 bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>
                Conflito detectado: {formConflict.tatuador_nome} já tem atendimento com{' '}
                <strong>{formConflict.cliente}</strong> às {toLocalTimeInput(formConflict.data_hora)}.
              </span>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Cliente" htmlFor="agenda-cliente">
              <input
                id="agenda-cliente"
                type="text"
                placeholder="Nome do cliente"
                value={formCliente}
                onChange={(e) => {
                  setFormCliente(e.target.value);
                  if (!formTelefone) {
                    const known = findClientePhone(extras, e.target.value);
                    if (known) setFormTelefone(known);
                  }
                }}
                required
                className={inputCls}
              />
            </Field>
            <Field label="WhatsApp (opcional)" htmlFor="agenda-tel">
              <input
                id="agenda-tel"
                type="tel"
                placeholder="(13) 99999-9999"
                value={formTelefone}
                onChange={(e) => setFormTelefone(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Valor estimado (R$)" htmlFor="agenda-valor-est">
              <input
                id="agenda-valor-est"
                type="number"
                step="0.01"
                min="0"
                value={formValorEst}
                onChange={(e) => setFormValorEst(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
            <Field label="Sinal (R$)" htmlFor="agenda-sinal">
              <input
                id="agenda-sinal"
                type="number"
                step="0.01"
                min="0"
                value={formSinalValor}
                onChange={(e) => setFormSinalValor(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </Field>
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
          </div>
          {roundMoney(formSinalValor) > 0 && (
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={formSinalPago}
                onChange={(e) => setFormSinalPago(e.target.checked)}
                className="h-4 w-4 rounded border-line bg-canvas accent-[#D4B483]"
              />
              Sinal já foi pago (será descontado ao concluir como serviço)
            </label>
          )}
          <Field label="Observações" htmlFor="agenda-obs">
            <textarea
              id="agenda-obs"
              rows={3}
              value={formObs}
              onChange={(e) => setFormObs(e.target.value)}
              className={inputCls}
            />
          </Field>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            {editing ? (
              <a
                href={getWhatsAppHref(editing)}
                target="_blank"
                rel="noopener noreferrer"
                className={`${btnSecondaryCls} text-emerald-300 hover:border-emerald-800`}
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp
              </a>
            ) : (
              <span />
            )}
            <div className="flex gap-3">
              <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
                Cancelar
              </button>
              <button type="submit" disabled={saving} className={btnPrimaryCls}>
                {saving ? 'Salvando...' : 'Salvar e gerar PDF'}
              </button>
            </div>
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
