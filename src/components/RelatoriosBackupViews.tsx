import { ChangeEvent, useMemo, useRef, useState } from 'react';
import { Download, RefreshCw, Upload } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { CaixaItem, ServicoItem, ToastType } from '../types/studio';
import {
  formatMoney,
  formatMonthYear,
  getLocalDateString,
  parseMoney,
} from '../lib/format';
import { recalcularTodosSaldosCaixa } from '../lib/caixa';
import { btnPrimaryCls, btnSecondaryCls, ConfirmDialog } from './ui';

export function RelatoriosView({
  servicos,
  caixa,
  repasseEstudioPct,
}: {
  servicos: ServicoItem[];
  caixa: CaixaItem[];
  repasseEstudioPct: number;
}) {
  const repassePct = 100 - repasseEstudioPct;
  const [bannerImgFailed, setBannerImgFailed] = useState(false);

  const resumo = useMemo(() => {
    const porTatuador = new Map<string, number>();
    let totalRepasseThalia = 0;
    let parteEstudio = 0;
    const diasPorMes = new Map<string, Set<string>>();

    for (const sv of servicos) {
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
  }, [servicos, caixa, repasseEstudioPct]);

  return (
    <div className="space-y-6">
      {/* Cabeçalho editorial */}
      <section className="relative overflow-hidden rounded-xl border border-line bg-surface">
        {bannerImgFailed ? (
          <div className="absolute inset-0 bg-gradient-to-br from-[#191510] via-surface to-canvas" />
        ) : (
          <img
            src="/src/assets/images/studio_ink_craft_1798739798916.jpg"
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
