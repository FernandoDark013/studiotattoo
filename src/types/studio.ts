export type SectionId =
  | 'dashboard'
  | 'caixa'
  | 'servicos'
  | 'agenda'
  | 'clientes'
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

export const CAIXA_CATEGORIES = [
  'Serviço',
  'Venda Piercing',
  'Sinal',
  'Materiais',
  'Joias',
  'Repasse',
  'Aluguel',
  'Energia / Água',
  'Marketing',
  'Manutenção',
  'Outros',
] as const;

export type CaixaCategory = (typeof CAIXA_CATEGORIES)[number];

export type UserProfileRole = 'admin' | 'Fernando Dark' | 'Thalia';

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
  valorEstimado?: number;
  sinalValor?: number;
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

export interface ClienteFicha {
  id: string;
  nome: string;
  telefone: string;
  instagram: string;
  dataNascimento: string;
  alergias: string;
  observacoes: string;
  criadoEm: string;
}

export interface AnamneseTermo {
  id: string;
  clienteNome: string;
  clienteCpf: string;
  dataNascimento: string;
  menorIdade: boolean;
  responsavelNome: string;
  responsavelCpf: string;
  profissional: string;
  servicoTipo: string;
  localCorpo: string;
  alergias: string;
  medicamentos: string;
  condicoes: string[];
  autorizaImagem: boolean;
  assinaturaDataUrl: string;
  criadoEm: string;
}

export interface SessaoFoto {
  id: string;
  clienteNome: string;
  categoria: 'Referência' | 'Decalque' | 'Finalizada' | 'Cicatrização';
  titulo: string;
  data: string;
  dataUrl: string;
}

export interface AgendaExtra {
  agendaId: number;
  sinalValor: number;
  sinalPago: boolean;
  telefone?: string;
}

export interface ServicoExtra {
  servicoId: number;
  sinalDescontado: number;
  valorPendente: number;
  retornoData: string;
  retornoConcluido: boolean;
  telefone?: string;
}

export interface FechamentoRepasse {
  id: string;
  mesAno: string;
  profissional: string;
  totalBruto: number;
  parteEstudio: number;
  valorRepasse: number;
  qtdServicos: number;
  fechadoEm: string;
}
