export type SectionId =
  | 'dashboard'
  | 'caixa'
  | 'servicos'
  | 'agenda'
  | 'piercing'
  | 'materiais'
  | 'relatorios'
  | 'backup';

export type PaymentMethod = 'PIX' | 'Dinheiro' | 'Cartão';
export const PAYMENT_METHODS: PaymentMethod[] = ['PIX', 'Dinheiro', 'Cartão'];

export type ArtistName = 'Fernando Dark' | 'Thalia';
export const ARTISTS: ArtistName[] = ['Fernando Dark', 'Thalia'];

export type ServiceType = 'Tatuagem' | 'Piercing';
export const SERVICE_TYPES: ServiceType[] = ['Tatuagem', 'Piercing'];

export type AgendaStatus = 'Agendado' | 'Confirmado' | 'Concluído' | 'Cancelado';
export const AGENDA_STATUSES: AgendaStatus[] = ['Agendado', 'Confirmado', 'Concluído', 'Cancelado'];

export const UNIT_OPTIONS = [
  { value: '', label: 'Nenhuma' },
  { value: 'kg', label: 'Quilograma (kg)' },
  { value: 'g', label: 'Grama (g)' },
  { value: 'un', label: 'Unidade (un)' },
  { value: 'l', label: 'Litro (L)' },
  { value: 'ml', label: 'Mililitro (mL)' },
] as const;

export interface CaixaItem {
  id: number;
  data: string;
  saldo_inicial: number;
  entradas: number;
  saidas: number;
  saldo_final: number;
  descricao: string | null;
  quantidade: number | null;
  unidade: string | null;
}

export interface ServicoItem {
  id: number;
  data: string;
  cliente: string;
  tatuador_nome: string;
  tipo: string;
  descricao: string | null;
  valor_total: number;
  forma_pagamento?: string | null;
  forma_pagamento_1: string | null;
  valor_pagamento_1: number | null;
  forma_pagamento_2: string | null;
  valor_pagamento_2: number | null;
  porcentagem_estudio: number | null;
}

export interface AgendaItem {
  id: number;
  data_hora: string;
  cliente: string;
  tatuador_nome: string;
  tipo_servico: string;
  valor_estimado: number | null;
  forma_pagamento: string | null;
  status: string;
  observacoes: string | null;
}

export interface PiercingItem {
  id: number;
  nome: string;
  quantidade: number;
  preco_venda: number;
  custo_unitario: number;
}

export interface VendaPiercingItem {
  id: number;
  data: string;
  piercing_id: number;
  quantidade: number;
  valor_total: number;
  cliente: string | null;
  piercing?: { nome: string; custo_unitario?: number } | null;
}

export interface MaterialItem {
  id: number;
  nome: string;
  quantidade: number;
  valor_unitario: number;
}

export interface UsoMaterialItem {
  id: number;
  data: string;
  material_id: number;
  quantidade: number;
  observacao: string | null;
  material?: { nome: string; valor_unitario: number } | null;
}

export interface StudioConfig {
  id?: number;
  nome?: string | null;
  endereco?: string | null;
  instagram?: string | null;
  whatsapp?: string | null;
  repasse_porcentagem_estudio?: number | null;
}

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: number;
  type: ToastType;
  message: string;
}

export interface PrefillServicoFromAgenda {
  agendaId: number;
  data: string;
  cliente: string;
  tatuador_nome: string;
  tipo: string;
  descricao: string;
}

export interface ConviteAcesso {
  id: number;
  codigo: string;
  email_autorizado: string | null;
  ativo: boolean;
  criado_por: string | null;
  criado_em: string;
  expira_em: string | null;
  usado_em: string | null;
  usado_por_email: string | null;
}

