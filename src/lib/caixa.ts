import { supabase } from './supabase';
import { CaixaItem, ServicoItem } from '../types/studio';
import { parseMoney, roundMoney } from './format';

export async function obterUltimoCaixa(): Promise<Pick<CaixaItem, 'id' | 'data' | 'saldo_final'> | null> {
  const { data, error } = await supabase
    .from('caixa')
    .select('id, data, saldo_final')
    .order('data', { ascending: false })
    .order('id', { ascending: false })
    .limit(1);

  if (error) throw error;
  return data && data.length > 0 ? data[0] : null;
}

export async function recalcularTodosSaldosCaixa(): Promise<number> {
  const { data: lancamentos, error } = await supabase
    .from('caixa')
    .select('id, data, entradas, saidas, saldo_inicial, saldo_final')
    .order('data', { ascending: true })
    .order('id', { ascending: true });

  if (error) throw error;

  let saldoAcumulado = 0;
  let ajustados = 0;

  for (const item of lancamentos || []) {
    const entradas = parseMoney(item.entradas);
    const saidas = parseMoney(item.saidas);
    const novoInicial = roundMoney(saldoAcumulado);
    const novoFinal = roundMoney(novoInicial + entradas - saidas);
    saldoAcumulado = novoFinal;

    const mudouInicial = Math.abs(parseMoney(item.saldo_inicial) - novoInicial) > 0.005;
    const mudouFinal = Math.abs(parseMoney(item.saldo_final) - novoFinal) > 0.005;

    if (mudouInicial || mudouFinal) {
      const { error: updError } = await supabase
        .from('caixa')
        .update({ saldo_inicial: novoInicial, saldo_final: novoFinal })
        .eq('id', item.id);
      if (updError) throw updError;
      ajustados += 1;
    }
  }

  return ajustados;
}

export async function registrarEntradaCaixa(
  data: string,
  valor: number,
  descricao: string,
): Promise<void> {
  const valorNum = roundMoney(valor);
  if (valorNum <= 0) return;

  const ultimo = await obterUltimoCaixa();
  const saldoInicial = ultimo ? parseMoney(ultimo.saldo_final) : 0;

  const { error } = await supabase.from('caixa').insert([
    {
      data,
      saldo_inicial: saldoInicial,
      entradas: valorNum,
      saidas: 0,
      saldo_final: roundMoney(saldoInicial + valorNum),
      descricao,
    },
  ]);

  if (error) throw error;

  if (ultimo && data < ultimo.data) {
    await recalcularTodosSaldosCaixa();
  }
}

export async function registrarSaidaCaixa(
  data: string,
  valor: number,
  descricao: string,
): Promise<void> {
  const valorNum = roundMoney(valor);
  if (valorNum <= 0) return;

  const ultimo = await obterUltimoCaixa();
  const saldoInicial = ultimo ? parseMoney(ultimo.saldo_final) : 0;

  const { error } = await supabase.from('caixa').insert([
    {
      data,
      saldo_inicial: saldoInicial,
      entradas: 0,
      saidas: valorNum,
      saldo_final: roundMoney(saldoInicial - valorNum),
      descricao,
    },
  ]);

  if (error) throw error;

  if (ultimo && data < ultimo.data) {
    await recalcularTodosSaldosCaixa();
  }
}

export async function encontrarLancamentoServico(
  servicoOriginal: ServicoItem,
): Promise<CaixaItem | null> {
  const descricaoPadrao = `Serviço #${servicoOriginal.id}: ${servicoOriginal.cliente} - ${servicoOriginal.tipo} (${servicoOriginal.tatuador_nome})`;
  const { data, error } = await supabase
    .from('caixa')
    .select('*')
    .eq('data', servicoOriginal.data)
    .eq('descricao', descricaoPadrao)
    .eq('entradas', parseMoney(servicoOriginal.valor_total))
    .limit(1);

  if (error) return null;
  return data && data.length > 0 ? (data[0] as CaixaItem) : null;
}
