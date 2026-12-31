import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  FileSignature,
  MessageCircle,
  Search,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import {
  AgendaItem,
  AnamneseTermo,
  ARTISTS,
  ClienteFicha,
  SERVICE_TYPES,
  ServicoItem,
  SessaoFoto,
  ToastType,
} from '../types/studio';
import { formatDate, formatMoney, getLocalDateString, parseMoney } from '../lib/format';
import {
  buildWhatsAppUrl,
  compressImageToDataUrl,
  downloadCsv,
  normalizeClientKey,
} from '../lib/studioTools';
import {
  loadStudioExtras,
  makeLocalId,
  subscribeStudioExtras,
  updateStudioExtras,
} from '../lib/studioStore';
import { downloadAnamnesePdf } from '../lib/pdfExtras';
import { SignaturePad } from './SignaturePad';
import { btnPrimaryCls, btnSecondaryCls, EmptyState, Field, iconBtnCls, inputCls, Modal } from './ui';

interface ClientesViewProps {
  servicos: ServicoItem[];
  agenda: AgendaItem[];
  onToast: (message: string, type?: ToastType) => void;
  openCreateSignal: number;
}

const CONDICOES_SAUDE = [
  'Diabetes',
  'Hipertensão',
  'Hemofilia / coagulação',
  'Hepatite / HIV',
  'Epilepsia',
  'Gestante / lactante',
  'Queloide',
  'Uso de anticoagulante',
];

interface AggregatedClient {
  key: string;
  nome: string;
  ficha: ClienteFicha | null;
  totalGasto: number;
  visitas: number;
  ultimaVisita: string;
  pendenteTotal: number;
  anamneses: AnamneseTermo[];
  fotos: SessaoFoto[];
  servicos: ServicoItem[];
  agendamentos: AgendaItem[];
}

export function ClientesView({
  servicos,
  agenda,
  onToast,
  openCreateSignal,
}: ClientesViewProps) {
  const [extras, setExtras] = useState(loadStudioExtras);
  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<'resumo' | 'anamnese' | 'galeria' | 'dados'>('resumo');

  const [newOpen, setNewOpen] = useState(false);
  const [formNome, setFormNome] = useState('');
  const [formTel, setFormTel] = useState('');
  const [formInsta, setFormInsta] = useState('');
  const [formNasc, setFormNasc] = useState('');
  const [formAlergias, setFormAlergias] = useState('');
  const [formObs, setFormObs] = useState('');

  // Anamnese form
  const [anaCpf, setAnaCpf] = useState('');
  const [anaNasc, setAnaNasc] = useState('');
  const [anaMenor, setAnaMenor] = useState(false);
  const [anaRespNome, setAnaRespNome] = useState('');
  const [anaRespCpf, setAnaRespCpf] = useState('');
  const [anaProf, setAnaProf] = useState<string>(ARTISTS[0]);
  const [anaTipo, setAnaTipo] = useState<string>(SERVICE_TYPES[0]);
  const [anaLocal, setAnaLocal] = useState('');
  const [anaAlergias, setAnaAlergias] = useState('');
  const [anaMed, setAnaMed] = useState('');
  const [anaConds, setAnaConds] = useState<string[]>([]);
  const [anaImagem, setAnaImagem] = useState(true);
  const [anaAssinatura, setAnaAssinatura] = useState('');

  // Galeria
  const fotoInputRef = useRef<HTMLInputElement | null>(null);
  const [fotoCat, setFotoCat] = useState<SessaoFoto['categoria']>('Referência');
  const [fotoTitulo, setFotoTitulo] = useState('');
  const [uploadingFoto, setUploadingFoto] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  useEffect(() => subscribeStudioExtras(() => setExtras(loadStudioExtras())), []);

  useEffect(() => {
    if (openCreateSignal > 0) {
      setFormNome('');
      setFormTel('');
      setFormInsta('');
      setFormNasc('');
      setFormAlergias('');
      setFormObs('');
      setNewOpen(true);
    }
  }, [openCreateSignal]);

  const clients = useMemo<AggregatedClient[]>(() => {
    const map = new Map<string, AggregatedClient>();
    const ensure = (nome: string): AggregatedClient => {
      const key = normalizeClientKey(nome);
      let entry = map.get(key);
      if (!entry) {
        entry = {
          key,
          nome: nome.trim(),
          ficha: null,
          totalGasto: 0,
          visitas: 0,
          ultimaVisita: '',
          pendenteTotal: 0,
          anamneses: [],
          fotos: [],
          servicos: [],
          agendamentos: [],
        };
        map.set(key, entry);
      }
      return entry;
    };

    for (const c of extras.clientes) {
      const entry = ensure(c.nome);
      entry.ficha = c;
      entry.nome = c.nome;
    }
    for (const s of servicos) {
      if (!s.cliente?.trim()) continue;
      const entry = ensure(s.cliente);
      entry.servicos.push(s);
      entry.totalGasto += parseMoney(s.valor_total);
      entry.visitas += 1;
      if (s.data && s.data > entry.ultimaVisita) entry.ultimaVisita = s.data;
      const ex = extras.servicoExtras[String(s.id)];
      if (ex?.valorPendente && ex.valorPendente > 0) entry.pendenteTotal += ex.valorPendente;
    }
    for (const a of agenda) {
      if (!a.cliente?.trim()) continue;
      const entry = ensure(a.cliente);
      entry.agendamentos.push(a);
    }
    for (const t of extras.anamneses) {
      const entry = ensure(t.clienteNome);
      entry.anamneses.push(t);
    }
    for (const f of extras.fotos) {
      const entry = ensure(f.clienteNome);
      entry.fotos.push(f);
    }

    return Array.from(map.values()).sort((a, b) => b.totalGasto - a.totalGasto || a.nome.localeCompare(b.nome));
  }, [extras, servicos, agenda]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.nome.toLowerCase().includes(q) ||
        (c.ficha?.telefone || '').toLowerCase().includes(q) ||
        (c.ficha?.instagram || '').toLowerCase().includes(q),
    );
  }, [clients, search]);

  const selected = useMemo(
    () => clients.find((c) => c.key === selectedKey) || null,
    [clients, selectedKey],
  );

  function openClient(c: AggregatedClient) {
    setSelectedKey(c.key);
    setDrawerTab('resumo');
    setFormNome(c.nome);
    setFormTel(c.ficha?.telefone || '');
    setFormInsta(c.ficha?.instagram || '');
    setFormNasc(c.ficha?.dataNascimento || '');
    setFormAlergias(c.ficha?.alergias || '');
    setFormObs(c.ficha?.observacoes || '');
    setAnaAlergias(c.ficha?.alergias || '');
    setAnaNasc(c.ficha?.dataNascimento || '');
    setAnaAssinatura('');
  }

  function handleSaveFicha(e: FormEvent, isNew: boolean) {
    e.preventDefault();
    const cleanName = formNome.trim();
    if (!cleanName) {
      onToast('Informe o nome do cliente.', 'error');
      return;
    }
    const key = normalizeClientKey(cleanName);
    updateStudioExtras((curr) => {
      const idx = curr.clientes.findIndex((c) => normalizeClientKey(c.nome) === key);
      const nextItem: ClienteFicha = {
        id: idx >= 0 ? curr.clientes[idx].id : makeLocalId('cli'),
        nome: cleanName,
        telefone: formTel.trim(),
        instagram: formInsta.trim(),
        dataNascimento: formNasc,
        alergias: formAlergias.trim(),
        observacoes: formObs.trim(),
        criadoEm: idx >= 0 ? curr.clientes[idx].criadoEm : new Date().toISOString(),
      };
      const nextList = [...curr.clientes];
      if (idx >= 0) nextList[idx] = nextItem;
      else nextList.push(nextItem);
      return { ...curr, clientes: nextList };
    });
    onToast(isNew ? 'Cliente cadastrado.' : 'Ficha atualizada.', 'success');
    if (isNew) {
      setNewOpen(false);
      setSelectedKey(key);
    }
  }

  function handleSaveAnamnese(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    if (anaMenor && !anaRespNome.trim()) {
      onToast('Informe o nome do responsável legal.', 'error');
      return;
    }
    if (!anaAssinatura) {
      onToast('Capture a assinatura antes de salvar o termo.', 'error');
      return;
    }
    const termo: AnamneseTermo = {
      id: makeLocalId('ana'),
      clienteNome: selected.nome,
      clienteCpf: anaCpf.trim(),
      dataNascimento: anaNasc,
      menorIdade: anaMenor,
      responsavelNome: anaRespNome.trim(),
      responsavelCpf: anaRespCpf.trim(),
      profissional: anaProf,
      servicoTipo: anaTipo,
      localCorpo: anaLocal.trim(),
      alergias: anaAlergias.trim(),
      medicamentos: anaMed.trim(),
      condicoes: anaConds,
      autorizaImagem: anaImagem,
      assinaturaDataUrl: anaAssinatura,
      criadoEm: new Date().toISOString(),
    };
    updateStudioExtras((curr) => ({ ...curr, anamneses: [termo, ...curr.anamneses] }));
    setAnaAssinatura('');
    setAnaLocal('');
    setAnaMed('');
    setAnaConds([]);
    onToast('Termo de anamnese salvo.', 'success');
    downloadAnamnesePdf(termo).catch(() => {});
  }

  async function handleFotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selected) return;
    setUploadingFoto(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      const item: SessaoFoto = {
        id: makeLocalId('foto'),
        clienteNome: selected.nome,
        categoria: fotoCat,
        titulo: fotoTitulo.trim() || fotoCat,
        data: getLocalDateString(),
        dataUrl,
      };
      updateStudioExtras((curr) => ({ ...curr, fotos: [item, ...curr.fotos] }));
      setFotoTitulo('');
      onToast('Imagem adicionada à galeria do cliente.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao processar imagem.', 'error');
    } finally {
      setUploadingFoto(false);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      `clientes_dark013_${getLocalDateString()}.csv`,
      ['Cliente', 'WhatsApp', 'Instagram', 'Visitas', 'Total Gasto', 'Pendente', 'Alergias', 'Última Visita'],
      filtered.map((c) => [
        c.nome,
        c.ficha?.telefone || '',
        c.ficha?.instagram || '',
        c.visitas,
        c.totalGasto.toFixed(2).replace('.', ','),
        c.pendenteTotal.toFixed(2).replace('.', ','),
        c.ficha?.alergias || '',
        c.ultimaVisita ? formatDate(c.ultimaVisita) : '',
      ]),
    );
    onToast('Lista de clientes exportada em CSV.', 'success');
  }

  const totalPendenteGeral = useMemo(
    () => clients.reduce((sum, c) => sum + c.pendenteTotal, 0),
    [clients],
  );
  const totalAnamneses = extras.anamneses.length;
  const totalFotos = extras.fotos.length;

  return (
    <div className="space-y-6">
      {/* Resumo CRM */}
      <section className="grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-surface lg:grid-cols-4">
        <div className="border-b border-r border-line px-5 py-4 lg:border-b-0">
          <p className="text-xs text-zinc-400">Clientes no estúdio</p>
          <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
            {clients.length}
          </p>
        </div>
        <div className="border-b border-line px-5 py-4 lg:border-b-0 lg:border-r">
          <p className="text-xs text-zinc-400">Saldos em aberto</p>
          <p
            className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
              totalPendenteGeral > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {formatMoney(totalPendenteGeral)}
          </p>
        </div>
        <div className="border-r border-line px-5 py-4">
          <p className="text-xs text-zinc-400">Termos assinados</p>
          <p className="mt-1 font-mono text-xl font-semibold text-brass tabular-nums">
            {totalAnamneses}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-zinc-400">Fotos na galeria</p>
          <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
            {totalFotos}
          </p>
        </div>
      </section>

      {/* Toolbar */}
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              placeholder="Buscar cliente por nome, telefone ou Instagram..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${inputCls} pl-9`}
            />
          </div>
          <button type="button" onClick={handleExportCsv} className={btnSecondaryCls}>
            <Download className="h-4 w-4" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Lista de clientes */}
      <section className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-[#0B0B0E] text-xs font-medium text-zinc-400">
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Contato</th>
                <th className="px-4 py-3 text-right">Sessões</th>
                <th className="px-4 py-3 text-right">Total gasto</th>
                <th className="px-4 py-3 text-right">Pendente</th>
                <th className="px-4 py-3">Última visita</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <EmptyState
                      title="Nenhum cliente encontrado"
                      description="Os clientes de Serviços e Agenda aparecem aqui automaticamente ou podem ser cadastrados manualmente."
                      actionLabel="Novo cliente"
                      onAction={() => setNewOpen(true)}
                    />
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const waUrl = c.ficha?.telefone
                    ? buildWhatsAppUrl(
                        c.ficha.telefone,
                        `Olá ${c.nome}! Tudo bem? Aqui é do estúdio DARK013TATTOO.`,
                      )
                    : '';
                  return (
                    <tr
                      key={c.key}
                      onClick={() => openClient(c)}
                      className="cursor-pointer border-b border-line/70 transition-colors last:border-b-0 hover:bg-surface-raised"
                    >
                      <td className="px-4 py-3">
                        <p className="text-xs font-medium text-zinc-100">{c.nome}</p>
                        {(c.ficha?.alergias || c.anamneses.length > 0 || c.fotos.length > 0) && (
                          <p className="mt-0.5 text-[11px] text-zinc-500">
                            {c.ficha?.alergias ? `Alergia: ${c.ficha.alergias}` : ''}
                            {c.ficha?.alergias && (c.anamneses.length > 0 || c.fotos.length > 0) ? ' · ' : ''}
                            {c.anamneses.length > 0 ? `${c.anamneses.length} termo(s)` : ''}
                            {c.anamneses.length > 0 && c.fotos.length > 0 ? ' · ' : ''}
                            {c.fotos.length > 0 ? `${c.fotos.length} foto(s)` : ''}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-400">
                        {c.ficha?.telefone || c.ficha?.instagram || '-'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-zinc-300 tabular-nums">
                        {c.visitas}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-white tabular-nums">
                        {formatMoney(c.totalGasto)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-xs tabular-nums ${
                          c.pendenteTotal > 0 ? 'text-amber-400' : 'text-zinc-500'
                        }`}
                      >
                        {formatMoney(c.pendenteTotal)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-zinc-400 tabular-nums">
                        {c.ultimaVisita ? formatDate(c.ultimaVisita) : '-'}
                      </td>
                      <td
                        className="px-4 py-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1">
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Conversar no WhatsApp"
                              className={`${iconBtnCls} hover:text-emerald-400`}
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openClient(c)}
                            title="Abrir ficha"
                            className={iconBtnCls}
                          >
                            <UserRound className="h-3.5 w-3.5" />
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

      {/* Modal Novo Cliente */}
      <Modal
        open={newOpen}
        title="Novo cliente"
        onClose={() => setNewOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={(e) => handleSaveFicha(e, true)} className="space-y-4">
          <Field label="Nome completo" htmlFor="cli-nome">
            <input
              id="cli-nome"
              type="text"
              value={formNome}
              onChange={(e) => setFormNome(e.target.value)}
              required
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="WhatsApp" htmlFor="cli-tel">
              <input
                id="cli-tel"
                type="tel"
                placeholder="(13) 99999-9999"
                value={formTel}
                onChange={(e) => setFormTel(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Instagram" htmlFor="cli-insta">
              <input
                id="cli-insta"
                type="text"
                placeholder="@cliente"
                value={formInsta}
                onChange={(e) => setFormInsta(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Data de nascimento" htmlFor="cli-nasc">
              <input
                id="cli-nasc"
                type="date"
                value={formNasc}
                onChange={(e) => setFormNasc(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Alergias / alertas" htmlFor="cli-alergias">
              <input
                id="cli-alergias"
                type="text"
                placeholder="Ex: Látex, pigmento vermelho"
                value={formAlergias}
                onChange={(e) => setFormAlergias(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>
          <Field label="Observações" htmlFor="cli-obs">
            <textarea
              id="cli-obs"
              rows={2}
              value={formObs}
              onChange={(e) => setFormObs(e.target.value)}
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-3 border-t border-line pt-4">
            <button type="button" onClick={() => setNewOpen(false)} className={btnSecondaryCls}>
              Cancelar
            </button>
            <button type="submit" className={btnPrimaryCls}>
              Salvar cliente
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Ficha Completa */}
      <Modal
        open={Boolean(selected)}
        title={selected ? `Ficha · ${selected.nome}` : 'Ficha do cliente'}
        onClose={() => setSelectedKey(null)}
        maxWidth="max-w-3xl"
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1 rounded-lg border border-line bg-[#09090C] p-1">
                {(
                  [
                    ['resumo', 'Resumo'],
                    ['anamnese', 'Anamnese & Termo'],
                    ['galeria', `Galeria (${selected.fotos.length})`],
                    ['dados', 'Dados'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDrawerTab(id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      drawerTab === id
                        ? 'bg-brass font-semibold text-[#0B0A08]'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {selected.ficha?.telefone && (
                <a
                  href={buildWhatsAppUrl(
                    selected.ficha.telefone,
                    `Olá ${selected.nome}! Tudo certo por aí? Aqui é do DARK013TATTOO.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={btnSecondaryCls}
                >
                  <MessageCircle className="h-4 w-4 text-emerald-400" />
                  WhatsApp
                </a>
              )}
            </div>

            {drawerTab === 'resumo' && (
              <div className="space-y-5">
                <div className="grid grid-cols-3 divide-x divide-line rounded-lg border border-line bg-canvas text-center">
                  <div className="py-3">
                    <p className="text-[11px] text-zinc-500">Sessões</p>
                    <p className="font-mono text-lg font-semibold text-white tabular-nums">
                      {selected.visitas}
                    </p>
                  </div>
                  <div className="py-3">
                    <p className="text-[11px] text-zinc-500">Total investido</p>
                    <p className="font-mono text-lg font-semibold text-brass tabular-nums">
                      {formatMoney(selected.totalGasto)}
                    </p>
                  </div>
                  <div className="py-3">
                    <p className="text-[11px] text-zinc-500">Em aberto</p>
                    <p
                      className={`font-mono text-lg font-semibold tabular-nums ${
                        selected.pendenteTotal > 0 ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      {formatMoney(selected.pendenteTotal)}
                    </p>
                  </div>
                </div>

                {selected.ficha?.alergias && (
                  <p className="rounded-lg border border-amber-900/70 bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-200">
                    Alerta de saúde / alergias: <strong>{selected.ficha.alergias}</strong>
                  </p>
                )}

                <div>
                  <h3 className="mb-2 text-xs font-medium text-zinc-400">Histórico de serviços</h3>
                  {selected.servicos.length === 0 ? (
                    <p className="text-xs text-zinc-500">Nenhum serviço concluído ainda.</p>
                  ) : (
                    <div className="divide-y divide-line rounded-lg border border-line bg-canvas">
                      {selected.servicos.map((s) => {
                        const ex = extras.servicoExtras[String(s.id)];
                        return (
                          <div
                            key={s.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                          >
                            <div>
                              <p className="font-medium text-zinc-100">
                                {s.tipo} · {s.tatuador_nome}
                              </p>
                              <p className="text-zinc-500">
                                {formatDate(s.data)}
                                {s.descricao ? ` · ${s.descricao}` : ''}
                                {ex?.retornoData
                                  ? ` · Retoque: ${formatDate(ex.retornoData)}${ex.retornoConcluido ? ' (feito)' : ''}`
                                  : ''}
                              </p>
                            </div>
                            <div className="text-right font-mono tabular-nums">
                              <p className="font-semibold text-white">{formatMoney(s.valor_total)}</p>
                              {ex?.valorPendente ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateStudioExtras((curr) => ({
                                      ...curr,
                                      servicoExtras: {
                                        ...curr.servicoExtras,
                                        [String(s.id)]: { ...ex, valorPendente: 0 },
                                      },
                                    }));
                                    onToast('Saldo pendente marcado como quitado.', 'success');
                                  }}
                                  className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-amber-400 hover:text-emerald-400"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  Quitar {formatMoney(ex.valorPendente)}
                                </button>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {selected.anamneses.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-medium text-zinc-400">Termos assinados</h3>
                    <div className="divide-y divide-line rounded-lg border border-line bg-canvas">
                      {selected.anamneses.map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <p className="font-medium text-zinc-100">
                              {t.servicoTipo}
                              {t.localCorpo ? ` · ${t.localCorpo}` : ''}
                            </p>
                            <p className="text-zinc-500">
                              {new Date(t.criadoEm).toLocaleDateString('pt-BR')} · {t.profissional}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => downloadAnamnesePdf(t)}
                            className={`${btnSecondaryCls} px-2.5 py-1 text-xs`}
                          >
                            <Download className="h-3.5 w-3.5" />
                            PDF
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {drawerTab === 'anamnese' && (
              <form onSubmit={handleSaveAnamnese} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Field label="CPF do cliente" htmlFor="ana-cpf">
                    <input
                      id="ana-cpf"
                      type="text"
                      placeholder="000.000.000-00"
                      value={anaCpf}
                      onChange={(e) => setAnaCpf(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Data de nascimento" htmlFor="ana-nasc">
                    <input
                      id="ana-nasc"
                      type="date"
                      value={anaNasc}
                      onChange={(e) => setAnaNasc(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Profissional" htmlFor="ana-prof">
                    <select
                      id="ana-prof"
                      value={anaProf}
                      onChange={(e) => setAnaProf(e.target.value)}
                      className={inputCls}
                    >
                      {ARTISTS.map((a) => (
                        <option key={a}>{a}</option>
                      ))}
                    </select>
                  </Field>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Serviço" htmlFor="ana-tipo">
                    <select
                      id="ana-tipo"
                      value={anaTipo}
                      onChange={(e) => setAnaTipo(e.target.value)}
                      className={inputCls}
                    >
                      {SERVICE_TYPES.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Local do corpo" htmlFor="ana-local">
                    <input
                      id="ana-local"
                      type="text"
                      placeholder="Ex: Antebraço esquerdo"
                      value={anaLocal}
                      onChange={(e) => setAnaLocal(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                </div>

                <label className="flex items-center gap-2 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={anaMenor}
                    onChange={(e) => setAnaMenor(e.target.checked)}
                    className="h-4 w-4 accent-[#D4B483]"
                  />
                  Cliente menor de 18 anos (exige assinatura do responsável legal)
                </label>

                {anaMenor && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Nome do responsável" htmlFor="ana-resp">
                      <input
                        id="ana-resp"
                        type="text"
                        value={anaRespNome}
                        onChange={(e) => setAnaRespNome(e.target.value)}
                        required
                        className={inputCls}
                      />
                    </Field>
                    <Field label="CPF do responsável" htmlFor="ana-resp-cpf">
                      <input
                        id="ana-resp-cpf"
                        type="text"
                        value={anaRespCpf}
                        onChange={(e) => setAnaRespCpf(e.target.value)}
                        className={inputCls}
                      />
                    </Field>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Alergias conhecidas" htmlFor="ana-alergias">
                    <input
                      id="ana-alergias"
                      type="text"
                      value={anaAlergias}
                      onChange={(e) => setAnaAlergias(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Medicamentos em uso" htmlFor="ana-med">
                    <input
                      id="ana-med"
                      type="text"
                      value={anaMed}
                      onChange={(e) => setAnaMed(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                </div>

                <div>
                  <p className="mb-2 text-xs font-medium text-zinc-400">Condições declaradas</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {CONDICOES_SAUDE.map((cond) => {
                      const checked = anaConds.includes(cond);
                      return (
                        <label
                          key={cond}
                          className="flex items-center gap-2 text-xs text-zinc-300"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setAnaConds((prev) =>
                                checked ? prev.filter((x) => x !== cond) : [...prev, cond],
                              )
                            }
                            className="h-3.5 w-3.5 accent-[#D4B483]"
                          />
                          {cond}
                        </label>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={anaImagem}
                    onChange={(e) => setAnaImagem(e.target.checked)}
                    className="h-4 w-4 accent-[#D4B483]"
                  />
                  Autorizo uso de fotos do trabalho no portfólio e redes do estúdio
                </label>

                <Field label="Assinatura digital" htmlFor="ana-sign">
                  <SignaturePad value={anaAssinatura} onChange={setAnaAssinatura} />
                </Field>

                <div className="flex justify-end border-t border-line pt-4">
                  <button type="submit" className={btnPrimaryCls}>
                    <FileSignature className="h-4 w-4" />
                    Salvar termo e gerar PDF
                  </button>
                </div>
              </form>
            )}

            {drawerTab === 'galeria' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-end gap-3 rounded-lg border border-line bg-canvas p-3.5">
                  <div className="w-40">
                    <Field label="Etapa" htmlFor="foto-cat">
                      <select
                        id="foto-cat"
                        value={fotoCat}
                        onChange={(e) => setFotoCat(e.target.value as SessaoFoto['categoria'])}
                        className={`${inputCls} py-2`}
                      >
                        <option>Referência</option>
                        <option>Decalque</option>
                        <option>Finalizada</option>
                        <option>Cicatrização</option>
                      </select>
                    </Field>
                  </div>
                  <div className="min-w-[180px] flex-1">
                    <Field label="Título / local" htmlFor="foto-titulo">
                      <input
                        id="foto-titulo"
                        type="text"
                        placeholder="Ex: Lobo fine-line no antebraço"
                        value={fotoTitulo}
                        onChange={(e) => setFotoTitulo(e.target.value)}
                        className={`${inputCls} py-2`}
                      />
                    </Field>
                  </div>
                  <input
                    ref={fotoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingFoto}
                    onClick={() => fotoInputRef.current?.click()}
                    className={btnPrimaryCls}
                  >
                    <Camera className="h-4 w-4" />
                    {uploadingFoto ? 'Enviando...' : 'Adicionar foto'}
                  </button>
                </div>

                {selected.fotos.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-500">
                    Nenhuma referência ou foto de sessão adicionada ainda.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {selected.fotos.map((f) => (
                      <div
                        key={f.id}
                        className="group overflow-hidden rounded-lg border border-line bg-canvas"
                      >
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(f.dataUrl)}
                          className="block h-36 w-full overflow-hidden"
                        >
                          <img
                            src={f.dataUrl}
                            alt={f.titulo}
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        </button>
                        <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-zinc-200">{f.titulo}</p>
                            <p className="text-[11px] text-zinc-500">
                              {f.categoria} · {formatDate(f.data)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              updateStudioExtras((curr) => ({
                                ...curr,
                                fotos: curr.fotos.filter((x) => x.id !== f.id),
                              }));
                              onToast('Foto removida.', 'success');
                            }}
                            aria-label="Excluir foto"
                            className={`${iconBtnCls} hover:text-red-400`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {drawerTab === 'dados' && (
              <form onSubmit={(e) => handleSaveFicha(e, false)} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="WhatsApp" htmlFor="edit-cli-tel">
                    <input
                      id="edit-cli-tel"
                      type="tel"
                      value={formTel}
                      onChange={(e) => setFormTel(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Instagram" htmlFor="edit-cli-insta">
                    <input
                      id="edit-cli-insta"
                      type="text"
                      value={formInsta}
                      onChange={(e) => setFormInsta(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Nascimento" htmlFor="edit-cli-nasc">
                    <input
                      id="edit-cli-nasc"
                      type="date"
                      value={formNasc}
                      onChange={(e) => setFormNasc(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Alergias / alertas" htmlFor="edit-cli-alergias">
                    <input
                      id="edit-cli-alergias"
                      type="text"
                      value={formAlergias}
                      onChange={(e) => setFormAlergias(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                </div>
                <Field label="Observações" htmlFor="edit-cli-obs">
                  <textarea
                    id="edit-cli-obs"
                    rows={3}
                    value={formObs}
                    onChange={(e) => setFormObs(e.target.value)}
                    className={inputCls}
                  />
                </Field>
                <div className="flex justify-end border-t border-line pt-4">
                  <button type="submit" className={btnPrimaryCls}>
                    Atualizar ficha
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>

      {/* Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/92 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Fechar imagem"
            className="fixed right-4 top-4 rounded-lg border border-line bg-surface p-2 text-zinc-200 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Visualização ampliada"
            className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain"
          />
        </div>
      )}
    </div>
  );
}
