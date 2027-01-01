import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, FileDown, RefreshCw, Upload } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { CaixaItem, FechamentoRepasse, ServicoItem, ToastType } from '../types/studio';
import {
  formatMoney,
  formatMonthYear,
  getLocalDateString,
  parseMoney,
  roundMoney,
} from '../lib/format';
import { recalcularTodosSaldosCaixa, registrarSaidaCaixa } from '../lib/caixa';
import { downloadFechamentoRepassePdf } from '../lib/pdfExtras';
import {
  loadStudioExtras,
  makeLocalId,
  StudioExtrasState,
  subscribeStudioExtras,
  updateStudioExtras,
} from '../lib/studioStore';
import { formatCaixaDescricao } from '../lib/studioTools';
import { btnPrimaryCls, btnSecondaryCls, ConfirmDialog, inputCls } from './ui';
import inkCraftBannerImg from '../assets/images/studio_ink_craft_1798739798916.jpg';

export function RelatoriosView({
  servicos,
  caixa,
  repasseEstudioPct,
  onToast,
  onDataChange,
  artistScope,
}: {
  servicos: ServicoItem[];
  caixa: CaixaItem[];
  repasseEstudioPct: number;
  onToast: (message: string, type?: ToastType) => void;
  onDataChange: () => void;
  artistScope?: string;
}) {
  const repassePct = 100 - repasseEstudioPct;
  const [bannerImgFailed, setBannerImgFailed] = useState(false);
  const [extras, setExtras] = useState<StudioExtrasState>(() => loadStudioExtras());
  const [mesFechamento, setMesFechamento] = useState(() => getLocalDateString().slice(0, 7));
  const [closingBusy, setClosingBusy] = useState(false);
  const [confirmFechar, setConfirmFechar] = useState(false);

  useEffect(() => {
    return subscribeStudioExtras(() => setExtras(loadStudioExtras()));
  }, []);

  const scopedServicos = useMemo(
    () => (artistScope ? servicos.filter((s) => s.tatuador_nome === artistScope) : servicos),
    [servicos, artistScope],
  );

  const resumo = useMemo(() => {
    const porTatuador = new Map<string, number>();
    let totalRepasseThalia = 0;
    let parteEstudio = 0;
    const diasPorMes = new Map<string, Set<string>>();

    for (const sv of scopedServicos) {
      const val = parseMoney(sv.valor_total);
      const nome = sv.tatuador_nome || 'Não informado';
      porTatuador.set(nome, (porTatuador.get(nome) || 0) + val);

      if (sv.tatuador_nome === 'Thalia') {
        const pct = Number(sv.porcentagem_estudio ?? repasseEstudioPct);
        parteEstudio += val * (pct / 100);
        totalRepasseThalia += val * (1 - pct / 100);
      } else {
        parteEstudio += val;
      }

      if (sv.data) {
        const mes = sv.data.slice(0, 7);
        const set = diasPorMes.get(mes) || new Set<string>();
        set.add(sv.data);
        diasPorMes.set(mes, set);
      }
    }

    const totalSaidas = caixa.reduce((sum, c) => sum + parseMoney(c.saidas), 0);
    const lucroLiquido = parteEstudio - totalSaidas;
    const meses = Array.from(diasPorMes.entries()).sort((a, b) => b[0].localeCompare(a[0]));

    return {
      porTatuador: Array.from(porTatuador.entries()).sort((a, b) => b[1] - a[1]),
      totalRepasseThalia,
      lucroLiquido,
      parteEstudio,
      totalSaidas,
      meses,
    };
  }, [scopedServicos, caixa, repasseEstudioPct]);

  const thaliaDoMes = useMemo(() => {
    const lista = servicos.filter(
      (s) => s.tatuador_nome === 'Thalia' && s.data && s.data.startsWith(mesFechamento),
    );
    let totalBruto = 0;
    let parteEstudio = 0;
    let valorRepasse = 0;
    for (const s of lista) {
      const val = parseMoney(s.valor_total);
      const pct = Number(s.porcentagem_estudio ?? repasseEstudioPct);
      const est = val * (pct / 100);
      totalBruto += val;
      parteEstudio += est;
      valorRepasse += val - est;
    }
    return {
      lista,
      totalBruto: roundMoney(totalBruto),
      parteEstudio: roundMoney(parteEstudio),
      valorRepasse: roundMoney(valorRepasse),
    };
  }, [servicos, mesFechamento, repasseEstudioPct]);

  const fechamentoExistente = useMemo(
    () =>
      extras.fechamentos.find(
        (f) => f.profissional === 'Thalia' && f.mesAno === mesFechamento,
      ) || null,
    [extras.fechamentos, mesFechamento],
  );

  async function handleExportExtrato() {
    const fech: FechamentoRepasse = fechamentoExistente || {
      id: `preview-${mesFechamento}`,
      mesAno: mesFechamento,
      profissional: 'Thalia',
      totalBruto: thaliaDoMes.totalBruto,
      parteEstudio: thaliaDoMes.parteEstudio,
      valorRepasse: thaliaDoMes.valorRepasse,
      qtdServicos: thaliaDoMes.lista.length,
      fechadoEm: new Date().toISOString(),
    };
    try {
      await downloadFechamentoRepassePdf(fech, thaliaDoMes.lista, repasseEstudioPct);
      onToast('Extrato de repasse PDF gerado.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao gerar PDF.', 'error');
    }
  }

  async function handleConfirmFechamento() {
    setConfirmFechar(false);
    if (thaliaDoMes.valorRepasse <= 0) {
      onToast('Não há repasse positivo neste mês para lançar.', 'warning');
      return;
    }
    setClosingBusy(true);
    try {
      const novo: FechamentoRepasse = {
        id: makeLocalId('fech'),
        mesAno: mesFechamento,
        profissional: 'Thalia',
        totalBruto: thaliaDoMes.totalBruto,
        parteEstudio: thaliaDoMes.parteEstudio,
        valorRepasse: thaliaDoMes.valorRepasse,
        qtdServicos: thaliaDoMes.lista.length,
        fechadoEm: new Date().toISOString(),
      };
      await registrarSaidaCaixa(
        getLocalDateString(),
        novo.valorRepasse,
        formatCaixaDescricao(
          'Repasse',
          `Fechamento mensal Thalia (${formatMonthYear(mesFechamento)}) - ${novo.qtdServicos} serviços`,
        ),
      );
      updateStudioExtras((curr) => ({
        ...curr,
        fechamentos: [
          novo,
          ...curr.fechamentos.filter(
            (f) => !(f.profissional === 'Thalia' && f.mesAno === mesFechamento),
          ),
        ],
      }));
      await downloadFechamentoRepassePdf(novo, thaliaDoMes.lista, repasseEstudioPct);
      onDataChange();
      onToast('Mês fechado, saída lançada no caixa e PDF baixado.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao fechar mês.', 'error');
    } finally {
      setClosingBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho editorial */}
      <section className="relative overflow-hidden rounded-xl border border-line bg-surface">
        {bannerImgFailed ? (
          <div className="absolute inset-0 bg-gradient-to-br from-[#191510] via-surface to-canvas" />
        ) : (
          <img
            src={inkCraftBannerImg}
            alt="Bancada do tatuador com máquina rotativa e decalque em traço fino"
            referrerPolicy="no-referrer"
            onError={() => setBannerImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-45"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#070708]/95 via-[#070708]/82 to-[#070708]/60" />
        <div className="relative flex flex-col gap-4 px-6 py-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium text-zinc-400">Análise do estúdio</p>
            <h2 className="mt-1 font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              Relatórios financeiros e produtividade
            </h2>
            <p className="mt-1.5 font-mono text-xs text-zinc-400 tabular-nums">
              {servicos.length} serviços · {resumo.meses.length}{' '}
              {resumo.meses.length === 1 ? 'mês ativo' : 'meses ativos'}
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-xs text-zinc-400">Lucro líquido acumulado</p>
            <p
              className={`mt-0.5 font-mono text-2xl font-semibold tabular-nums ${
                resumo.lucroLiquido >= 0 ? 'text-brass' : 'text-red-400'
              }`}
            >
              {formatMoney(resumo.lucroLiquido)}
            </p>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 overflow-hidden rounded-xl border border-line bg-surface md:grid-cols-3">
        <div className="border-b border-line p-6 md:border-b-0 md:border-r">
          <p className="text-xs font-medium text-zinc-400">Faturamento por tatuador</p>
          <div className="mt-3 space-y-2">
            {resumo.porTatuador.length === 0 ? (
              <p className="text-xs text-zinc-500">Sem dados registrados.</p>
            ) : (
              resumo.porTatuador.map(([nome, valor]) => (
                <div key={nome} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-zinc-300">{nome}</span>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {formatMoney(valor)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="border-b border-line p-6 md:border-b-0 md:border-r">
          <p className="text-xs font-medium text-zinc-400">Repasses Thalia ({repassePct}%)</p>
          <p className="mt-3 font-mono text-2xl font-semibold text-brass tabular-nums">
            {formatMoney(resumo.totalRepasseThalia)}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500">Total acumulado sobre serviços da Thalia.</p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-zinc-400">Lucro líquido do estúdio</p>
          <p
            className={`mt-3 font-mono text-2xl font-semibold tabular-nums ${
              resumo.lucroLiquido >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {formatMoney(resumo.lucroLiquido)}
          </p>
          <p className="mt-1.5 font-mono text-xs text-zinc-500 tabular-nums">
            Estúdio {formatMoney(resumo.parteEstudio)} · Saídas {formatMoney(resumo.totalSaidas)}
          </p>
        </div>
      </section>

      {(!artistScope || artistScope === 'Thalia') && (
        <section className="rounded-xl border border-line bg-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Fechamento mensal de repasse — Thalia
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Calcule o repasse do mês, gere o extrato em PDF e registre a saída no caixa em 1 clique.
              </p>
            </div>
            <input
              type="month"
              aria-label="Mês do fechamento"
              value={mesFechamento}
              onChange={(e) => setMesFechamento(e.target.value)}
              className={`${inputCls} w-auto py-2 font-mono`}
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="text-xs text-zinc-500">Serviços no mês</p>
              <p className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                {thaliaDoMes.lista.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Total bruto</p>
              <p className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                {formatMoney(thaliaDoMes.totalBruto)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Parte do estúdio</p>
              <p className="mt-1 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
                {formatMoney(thaliaDoMes.parteEstudio)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Repasse líquido</p>
              <p className="mt-1 font-mono text-lg font-semibold text-brass tabular-nums">
                {formatMoney(thaliaDoMes.valorRepasse)}
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            {fechamentoExistente ? (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                Mês fechado em {new Date(fechamentoExistente.fechadoEm).toLocaleDateString('pt-BR')} ({formatMoney(fechamentoExistente.valorRepasse)})
              </p>
            ) : (
              <p className="text-xs text-zinc-500">
                Mês ainda em aberto para {formatMonthYear(mesFechamento)}.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportExtrato}
                className={btnSecondaryCls}
              >
                <FileDown className="h-4 w-4" />
                Extrato PDF
              </button>
              {!artistScope && (
                <button
                  type="button"
                  disabled={closingBusy || thaliaDoMes.valorRepasse <= 0 || Boolean(fechamentoExistente)}
                  onClick={() => setConfirmFechar(true)}
                  className={btnPrimaryCls}
                >
                  {closingBusy
                    ? 'Fechando...'
                    : fechamentoExistente
                      ? 'Repasse já lançado'
                      : 'Fechar mês e lançar saída'}
                </button>
              )}
            </div>
          </div>

          {extras.fechamentos.length > 0 && (
            <div className="mt-5 border-t border-line pt-4">
              <p className="mb-2 text-xs font-medium text-zinc-400">Histórico de fechamentos</p>
              <div className="divide-y divide-line">
                {extras.fechamentos.slice(0, 6).map((f) => (
                  <div
                    key={f.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <span className="capitalize text-zinc-200">
                      {formatMonthYear(f.mesAno)} · {f.profissional} ({f.qtdServicos} serv.)
                    </span>
                    <span className="font-mono text-brass tabular-nums">
                      {formatMoney(f.valorRepasse)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <section className="rounded-xl border border-line bg-surface p-6">
        <h2 className="mb-4 font-display text-base font-bold text-white">Dias trabalhados por mês</h2>
        {resumo.meses.length === 0 ? (
          <p className="text-xs text-zinc-500">Nenhum serviço registrado ainda.</p>
        ) : (
          <div className="divide-y divide-line">
            {resumo.meses.map(([mes, dias]) => (
              <div key={mes} className="flex items-center justify-between py-3 text-sm">
                <span className="capitalize text-zinc-200">{formatMonthYear(mes)}</span>
                <span className="font-mono text-xs text-zinc-300 tabular-nums">
                  {dias.size} {dias.size === 1 ? 'dia' : 'dias'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={confirmFechar}
        title="Confirmar fechamento de repasse"
        message={`Registrar uma saída de ${formatMoney(thaliaDoMes.valorRepasse)} no caixa referente ao repasse da Thalia em ${formatMonthYear(mesFechamento)} e baixar o PDF?`}
        confirmLabel="Fechar mês"
        onCancel={() => setConfirmFechar(false)}
        onConfirm={handleConfirmFechamento}
      />
    </div>
  );
}

export function BackupView({
  onToast,
  onSyncAll,
}: {
  onToast: (message: string, type?: ToastType) => void;
  onSyncAll: () => Promise<void>;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState<'sync' | 'export' | 'import' | null>(null);
  const [pendingFile, setPendingFile] = useState<{
    data: Record<string, unknown>;
    label: string;
  } | null>(null);

  async function handleSync() {
    setBusy('sync');
    try {
      await onSyncAll();
      onToast('Dados sincronizados com o servidor.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao sincronizar.', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function handleExport() {
    setBusy('export');
    try {
      const tabelas = [
        'servicos',
        'agenda',
        'caixa',
        'piercings_estoque',
        'vendas_piercing',
        'materiais_estoque',
        'usos_materiais',
      ];
      const backup: Record<string, unknown> = { data_exportacao: new Date().toISOString() };
      for (const t of tabelas) {
        const { data, error } = await supabase.from(t).select('*');
        if (error) throw error;
        backup[t] = data || [];
      }
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup-dark013-${getLocalDateString()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onToast('Backup exportado com sucesso.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao exportar backup.', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.servicos)) {
        throw new Error('Arquivo de backup inválido.');
      }
      setPendingFile({
        data: parsed,
        label: String(parsed.data_exportacao || 'data desconhecida'),
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Falha ao ler arquivo JSON.', 'error');
    }
  }

  async function confirmImport() {
    if (!pendingFile) return;
    const backup = pendingFile.data;
    setPendingFile(null);
    setBusy('import');
    try {
      const piercingIdMap = new Map<string, number>();
      const materialIdMap = new Map<string, number>();

      for (const reg of (backup.piercings_estoque as Record<string, unknown>[]) || []) {
        const { id: oldId, ...rest } = reg;
        const { data: ins, error } = await supabase
          .from('piercings_estoque')
          .insert([rest])
          .select('id')
          .single();
        if (error) throw error;
        if (oldId !== undefined && ins?.id !== undefined) piercingIdMap.set(String(oldId), ins.id);
      }

      for (const reg of (backup.materiais_estoque as Record<string, unknown>[]) || []) {
        const { id: oldId, ...rest } = reg;
        const { data: ins, error } = await supabase
          .from('materiais_estoque')
          .insert([rest])
          .select('id')
          .single();
        if (error) throw error;
        if (oldId !== undefined && ins?.id !== undefined) materialIdMap.set(String(oldId), ins.id);
      }

      for (const reg of (backup.vendas_piercing as Record<string, unknown>[]) || []) {
        const { id: _id, piercing: _piercing, ...rest } = reg;
        void _id;
        void _piercing;
        if (rest.piercing_id !== undefined && piercingIdMap.has(String(rest.piercing_id))) {
          rest.piercing_id = piercingIdMap.get(String(rest.piercing_id));
        }
        const { error } = await supabase.from('vendas_piercing').insert([rest]);
        if (error) throw error;
      }

      for (const reg of (backup.usos_materiais as Record<string, unknown>[]) || []) {
        const { id: _id, material: _material, ...rest } = reg;
        void _id;
        void _material;
        if (rest.material_id !== undefined && materialIdMap.has(String(rest.material_id))) {
          rest.material_id = materialIdMap.get(String(rest.material_id));
        }
        const { error } = await supabase.from('usos_materiais').insert([rest]);
        if (error) throw error;
      }

      for (const tabela of ['servicos', 'agenda', 'caixa']) {
        for (const reg of (backup[tabela] as Record<string, unknown>[]) || []) {
          const { id: _id, ...rest } = reg;
          void _id;
          const { error } = await supabase.from(tabela).insert([rest]);
          if (error) throw error;
        }
      }

      await recalcularTodosSaldosCaixa();
      await onSyncAll();
      onToast('Backup restaurado com vínculos preservados.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao importar backup.', 'error');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <section className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h2 className="font-display text-base font-bold text-white">Sincronização</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Atualiza os dados locais com as informações mais recentes do Supabase.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSync}
            disabled={busy !== null}
            className={btnPrimaryCls}
          >
            <RefreshCw className={`h-4 w-4 ${busy === 'sync' ? 'animate-spin' : ''}`} />
            {busy === 'sync' ? 'Sincronizando...' : 'Sincronizar agora'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h2 className="font-display text-base font-bold text-white">Exportar backup local</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Salva todas as tabelas do estúdio em um arquivo .json no seu computador.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExport}
            disabled={busy !== null}
            className={btnSecondaryCls}
          >
            <Download className="h-4 w-4" />
            {busy === 'export' ? 'Exportando...' : 'Exportar (.json)'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h2 className="font-display text-base font-bold text-white">Restaurar backup</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Importa um arquivo .json preservando os vínculos de vendas e uso de materiais.
            </p>
          </div>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept=".json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy !== null}
              className={btnSecondaryCls}
            >
              <Upload className="h-4 w-4" />
              {busy === 'import' ? 'Importando...' : 'Importar backup'}
            </button>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(pendingFile)}
        title="Restaurar backup"
        message={`Importar backup de ${pendingFile?.label}? Registros já existentes podem ser duplicados.`}
        confirmLabel="Importar"
        onCancel={() => setPendingFile(null)}
        onConfirm={confirmImport}
      />
    </div>
  );
}
