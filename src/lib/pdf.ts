import type { jsPDF as JsPdfInstance } from 'jspdf';
import { supabase } from './supabase';
import { AgendaItem, ServicoItem, StudioConfig } from '../types/studio';
import { formatDate, formatMoney, parseMoney, safeFileSlug } from './format';

async function fetchStudioMeta(): Promise<StudioConfig> {
  const { data } = await supabase
    .from('studio_config')
    .select('nome, endereco, instagram, whatsapp')
    .eq('id', 1)
    .maybeSingle();

  return {
    nome: data?.nome || 'DARK013TATTOO',
    endereco: data?.endereco || '',
    instagram: data?.instagram || '',
    whatsapp: data?.whatsapp || '',
  };
}

function drawReceiptHeader(doc: JsPdfInstance, studio: StudioConfig, subtitle: string): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 24;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(15, 15, 18);
  doc.text(studio.nome || 'DARK013TATTOO', pageWidth / 2, y, { align: 'center' });
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(75, 75, 82);
  if (studio.endereco) {
    doc.text(studio.endereco, pageWidth / 2, y, { align: 'center' });
    y += 5;
  }
  if (studio.instagram) {
    doc.text(studio.instagram, pageWidth / 2, y, { align: 'center' });
    y += 5;
  }
  if (studio.whatsapp) {
    doc.text(`WhatsApp: ${studio.whatsapp}`, pageWidth / 2, y, { align: 'center' });
    y += 5;
  }

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(40, 40, 46);
  doc.text(subtitle, pageWidth / 2, y, { align: 'center' });
  y += 6;

  doc.setDrawColor(200, 200, 205);
  doc.line(20, y, pageWidth - 20, y);
  return y + 10;
}

function drawRow(doc: JsPdfInstance, label: string, value: string, y: number): number {
  const maxWidth = doc.internal.pageSize.getWidth() - 88;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(35, 35, 42);
  doc.text(label, 22, y);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(20, 20, 24);
  const lines = doc.splitTextToSize(value || '-', maxWidth);
  doc.text(lines, 68, y);
  return y + Math.max(7.5, lines.length * 5.8 + 2.5);
}

function drawFooter(doc: JsPdfInstance, studioName: string, note: string, y: number) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setDrawColor(200, 200, 205);
  doc.line(20, y + 4, pageWidth - 20, y + 4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(105, 105, 112);
  doc.text(note, pageWidth / 2, y + 12, { align: 'center' });
  doc.text(`${studioName} - Gestão Profissional`, pageWidth / 2, y + 17, { align: 'center' });
}

export async function downloadServicoReceiptPdf(
  servico: ServicoItem,
  defaultEstudioPct: number,
): Promise<void> {
  const [studio, { jsPDF }] = await Promise.all([fetchStudioMeta(), import('jspdf')]);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const valorTotal = parseMoney(servico.valor_total);
  const isThalia = servico.tatuador_nome === 'Thalia';
  const pctEstudio = isThalia ? Number(servico.porcentagem_estudio ?? defaultEstudioPct) : 100;
  const estudoValor = isThalia ? valorTotal * (pctEstudio / 100) : valorTotal;
  const repasseValor = isThalia ? valorTotal - estudoValor : 0;

  const dataFormatada = formatDate(servico.data);
  const protocolo = `SRV-${servico.id}-${Date.now()}`;
  const pag1 = servico.forma_pagamento_1 || '';
  const pag2 = servico.forma_pagamento_2 || '';
  const pagamentoResumo = pag2 ? `${pag1} + ${pag2}` : pag1 || '-';

  let y = drawReceiptHeader(doc, studio, 'COMPROVANTE DE SERVIÇO');
  y = drawRow(doc, 'Protocolo:', protocolo, y);
  y = drawRow(doc, 'Data:', dataFormatada, y);
  y = drawRow(doc, 'Cliente:', servico.cliente, y);
  y = drawRow(doc, 'Profissional:', servico.tatuador_nome, y);
  y = drawRow(doc, 'Tipo:', servico.tipo, y);
  if (servico.descricao) {
    y = drawRow(doc, 'Descrição:', servico.descricao, y);
  }
  y = drawRow(doc, 'Valor Total:', formatMoney(valorTotal), y);
  y = drawRow(doc, 'Pagamento:', pagamentoResumo, y);
  if (pag2) {
    y = drawRow(
      doc,
      'Detalhamento:',
      `${pag1} ${formatMoney(servico.valor_pagamento_1)} + ${pag2} ${formatMoney(servico.valor_pagamento_2)}`,
      y,
    );
  }
  y = drawRow(doc, 'Status:', 'Pagamento realizado', y);

  if (isThalia) {
    y += 3;
    doc.setFillColor(244, 244, 246);
    doc.roundedRect(20, y - 4, doc.internal.pageSize.getWidth() - 40, 20, 3, 3, 'F');
    y = drawRow(doc, `Estúdio (${pctEstudio}%):`, formatMoney(estudoValor), y + 3);
    y = drawRow(doc, `Repasse (${100 - pctEstudio}%):`, formatMoney(repasseValor), y);
    y += 4;
  }

  y += 4;
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.4);
  doc.roundedRect(20, y, pageWidth - 40, 14, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(4, 120, 87);
  doc.text('PAGAMENTO REALIZADO', pageWidth / 2, y + 6.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70);
  doc.text(`Valor quitado: ${formatMoney(valorTotal)} em ${dataFormatada}`, pageWidth / 2, y + 11.2, {
    align: 'center',
  });
  y += 18;

  drawFooter(
    doc,
    studio.nome || 'DARK013TATTOO',
    'Este documento serve como recibo de prestação de serviço.',
    y + 4,
  );

  doc.save(
    `comprovante_servico_${safeFileSlug(servico.cliente)}_${dataFormatada.replace(/\//g, '-')}.pdf`,
  );
}

export async function downloadAgendaReceiptPdf(
  dados: Omit<Partial<AgendaItem>, 'data_hora'> & {
    data_hora: string | Date;
    cliente: string;
    reagendado?: boolean;
  },
): Promise<void> {
  const [studio, { jsPDF }] = await Promise.all([fetchStudioMeta(), import('jspdf')]);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const dt = dados.data_hora instanceof Date ? dados.data_hora : new Date(dados.data_hora);
  const dataStr = Number.isNaN(dt.getTime()) ? '-' : dt.toLocaleDateString('pt-BR');
  const horaStr = Number.isNaN(dt.getTime())
    ? '-'
    : dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const protocolo = `DARK-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

  let y = drawReceiptHeader(
    doc,
    studio,
    dados.reagendado ? 'COMPROVANTE DE REAGENDAMENTO' : 'COMPROVANTE DE AGENDAMENTO',
  );

  if (dados.reagendado) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(180, 83, 9);
    doc.text('Este agendamento foi remarcado.', 22, y);
    y += 8;
  }

  y = drawRow(doc, 'Protocolo:', protocolo, y);
  y = drawRow(doc, 'Data e Hora:', `${dataStr} às ${horaStr}`, y);
  y = drawRow(doc, 'Cliente:', dados.cliente, y);
  y = drawRow(doc, 'Profissional:', dados.tatuador_nome || '-', y);
  y = drawRow(doc, 'Tipo:', dados.tipo_servico || '-', y);
  y = drawRow(doc, 'Status:', dados.status || '-', y);
  if (dados.observacoes) {
    y = drawRow(doc, 'Observações:', dados.observacoes, y);
  }

  drawFooter(
    doc,
    studio.nome || 'DARK013TATTOO',
    'Em caso de cancelamento ou reagendamento, avisar com 24h de antecedência.',
    y + 4,
  );

  doc.save(`comprovante_${safeFileSlug(dados.cliente)}_${dataStr.replace(/\//g, '-')}.pdf`);
}
