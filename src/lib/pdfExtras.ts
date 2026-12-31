import { AnamneseTermo, FechamentoRepasse, ServicoItem } from '../types/studio';
import { formatDate, formatMoney, formatMonthYear, parseMoney, safeFileSlug } from './format';

export async function downloadAnamnesePdf(termo: AnamneseTermo): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  let y = 20;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('DARK013TATTOO', w / 2, y, { align: 'center' });
  y += 6;
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(70, 70, 78);
  doc.text('TERMO DE CONSENTIMENTO E FICHA DE ANAMNESE', w / 2, y, { align: 'center' });
  y += 5;
  doc.setDrawColor(200, 200, 205);
  doc.line(18, y, w - 18, y);
  y += 9;

  const row = (label: string, val: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(35, 35, 42);
    doc.text(label, 20, y);
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(val || '-', w - 82);
    doc.text(lines, 62, y);
    y += Math.max(6.5, lines.length * 5 + 2);
  };

  row('Cliente:', termo.clienteNome);
  row('CPF:', termo.clienteCpf || '-');
  row('Nascimento:', termo.dataNascimento ? formatDate(termo.dataNascimento) : '-');
  if (termo.menorIdade) {
    row('Responsável:', `${termo.responsavelNome} (CPF: ${termo.responsavelCpf || '-'})`);
  }
  row('Profissional:', termo.profissional);
  row('Serviço:', `${termo.servicoTipo}${termo.localCorpo ? ` — ${termo.localCorpo}` : ''}`);
  row('Alergias:', termo.alergias || 'Nenhuma relatada');
  row('Medicamentos:', termo.medicamentos || 'Nenhum relatado');
  row(
    'Condições:',
    termo.condicoes.length > 0 ? termo.condicoes.join(', ') : 'Nenhuma declarada',
  );
  row('Uso de imagem:', termo.autorizaImagem ? 'Autorizado para portfólio' : 'Não autorizado');

  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(65, 65, 72);
  const declaracao =
    'Declaro que todas as informações acima são verdadeiras, fui orientado(a) sobre riscos, biossegurança e cuidados pós-procedimento, e autorizo a realização do serviço descrito acima.';
  const dLines = doc.splitTextToSize(declaracao, w - 40);
  doc.text(dLines, 20, y);
  y += dLines.length * 4.6 + 8;

  if (termo.assinaturaDataUrl && termo.assinaturaDataUrl.startsWith('data:image/')) {
    doc.addImage(termo.assinaturaDataUrl, 'PNG', 20, y, 72, 26);
    y += 28;
  } else {
    y += 14;
  }

  doc.setDrawColor(100, 100, 108);
  doc.line(20, y, 98, y);
  doc.setFontSize(8.5);
  doc.text(
    termo.menorIdade ? `Assinatura do responsável: ${termo.responsavelNome}` : `Assinatura: ${termo.clienteNome}`,
    20,
    y + 5,
  );
  doc.text(`Emitido em: ${new Date(termo.criadoEm).toLocaleString('pt-BR')}`, w - 20, y + 5, {
    align: 'right',
  });

  doc.save(`anamnese_${safeFileSlug(termo.clienteNome)}.pdf`);
}

export async function downloadFechamentoRepassePdf(
  fechamento: FechamentoRepasse,
  servicos: ServicoItem[],
  repasseEstudioPct: number,
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  let y = 20;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('DARK013TATTOO', w / 2, y, { align: 'center' });
  y += 6;
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(70, 70, 78);
  doc.text(
    `FECHAMENTO DE REPASSE — ${fechamento.profissional.toUpperCase()} (${formatMonthYear(fechamento.mesAno)})`,
    w / 2,
    y,
    { align: 'center' },
  );
  y += 7;

  doc.setFillColor(244, 244, 246);
  doc.roundedRect(18, y, w - 36, 20, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(25, 25, 30);
  doc.text(`Bruto: ${formatMoney(fechamento.totalBruto)}`, 24, y + 8);
  doc.text(`Estúdio: ${formatMoney(fechamento.parteEstudio)}`, w / 2, y + 8, { align: 'center' });
  doc.text(`Repasse: ${formatMoney(fechamento.valorRepasse)}`, w - 24, y + 8, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(90, 90, 98);
  doc.text(`${fechamento.qtdServicos} serviços no período · Fechado em ${new Date(fechamento.fechadoEm).toLocaleDateString('pt-BR')}`, 24, y + 15);
  y += 28;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(40, 40, 46);
  doc.text('Data', 20, y);
  doc.text('Cliente', 44, y);
  doc.text('Bruto', 132, y, { align: 'right' });
  doc.text('Estúdio', 162, y, { align: 'right' });
  doc.text('Repasse', 190, y, { align: 'right' });
  y += 3;
  doc.setDrawColor(200, 200, 205);
  doc.line(18, y, w - 18, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  for (const s of servicos) {
    if (y > 274) {
      doc.addPage();
      y = 20;
    }
    const val = parseMoney(s.valor_total);
    const pct = Number(s.porcentagem_estudio ?? repasseEstudioPct);
    const est = val * (pct / 100);
    const rep = val - est;
    doc.text(formatDate(s.data), 20, y);
    doc.text(s.cliente.slice(0, 32), 44, y);
    doc.text(formatMoney(val), 132, y, { align: 'right' });
    doc.text(formatMoney(est), 162, y, { align: 'right' });
    doc.text(formatMoney(rep), 190, y, { align: 'right' });
    y += 6;
  }

  doc.save(`fechamento_repasse_${safeFileSlug(fechamento.profissional)}_${fechamento.mesAno}.pdf`);
}

export async function downloadListaComprasPdf(
  itens: Array<{ categoria: string; nome: string; atual: number; minimo: number; sugerido: number; custoUnit: number }>,
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  let y = 20;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('DARK013TATTOO — LISTA DE REPOSIÇÃO', w / 2, y, { align: 'center' });
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(90, 90, 98);
  doc.text(`Gerado em ${new Date().toLocaleDateString('pt-BR')}`, w / 2, y, { align: 'center' });
  y += 9;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(35, 35, 42);
  doc.text('Tipo', 18, y);
  doc.text('Item', 42, y);
  doc.text('Atual / Mín.', 128, y, { align: 'right' });
  doc.text('Comprar', 156, y, { align: 'right' });
  doc.text('Estimado', 190, y, { align: 'right' });
  y += 3;
  doc.line(18, y, w - 18, y);
  y += 5;

  let totalEst = 0;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  for (const item of itens) {
    if (y > 274) {
      doc.addPage();
      y = 20;
    }
    const est = item.sugerido * item.custoUnit;
    totalEst += est;
    doc.text(item.categoria, 18, y);
    doc.text(item.nome.slice(0, 34), 42, y);
    doc.text(`${item.atual} / ${item.minimo}`, 128, y, { align: 'right' });
    doc.text(`${item.sugerido} un.`, 156, y, { align: 'right' });
    doc.text(formatMoney(est), 190, y, { align: 'right' });
    y += 6;
  }

  y += 4;
  doc.line(18, y, w - 18, y);
  y += 7;
  doc.setFont('helvetica', 'bold');
  doc.text(`Investimento estimado total: ${formatMoney(totalEst)}`, 190, y, { align: 'right' });

  doc.save(`lista_compras_dark013_${new Date().toISOString().slice(0, 10)}.pdf`);
}
