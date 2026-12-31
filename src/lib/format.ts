export function getLocalDateString(dateObj: Date = new Date()): string {
  const ano = dateObj.getFullYear();
  const mes = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dia = String(dateObj.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return '-';
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const [ano, mes, dia] = date.split('-');
    return `${dia}/${mes}/${ano}`;
  }
  const dt = date instanceof Date ? date : new Date(date);
  return Number.isNaN(dt.getTime()) ? '-' : dt.toLocaleDateString('pt-BR');
}

export function formatDateTime(date: string | Date | null | undefined): string {
  if (!date) return '-';
  const dt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dt.getTime())) return '-';
  return `${dt.toLocaleDateString('pt-BR')} ${dt.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export function toLocalDateInput(date: string | Date): string {
  const dt = date instanceof Date ? date : new Date(date);
  return Number.isNaN(dt.getTime()) ? '' : getLocalDateString(dt);
}

export function toLocalTimeInput(date: string | Date): string {
  const dt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dt.getTime())) return '';
  return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
}

export function toLocalYearMonth(date: string | Date): string {
  const dt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dt.getTime())) return '';
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function parseMoney(value: unknown): number {
  const num = typeof value === 'number' ? value : parseFloat(String(value ?? '0'));
  return Number.isFinite(num) ? num : 0;
}

export function roundMoney(value: unknown): number {
  return Math.round((parseMoney(value) + Number.EPSILON) * 100) / 100;
}

export function formatMoney(value: unknown): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(parseMoney(value));
}

export function formatMonthYear(yearMonth: string): string {
  const [ano, mesNum] = yearMonth.split('-');
  const dt = new Date(Number(ano), Number(mesNum) - 1, 1);
  if (Number.isNaN(dt.getTime())) return yearMonth;
  return dt.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

export function safeFileSlug(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_') || 'cliente';
}
