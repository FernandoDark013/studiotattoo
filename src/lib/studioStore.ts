import {
  AgendaExtra,
  AnamneseTermo,
  ClienteFicha,
  FechamentoRepasse,
  ServicoExtra,
  SessaoFoto,
  UserProfileRole,
} from '../types/studio';
import { normalizeClientKey } from './studioTools';

const STORE_KEY = 'dark013tattoo_studio_extras_v1';
const CHANGE_EVENT = 'dark013-extras-updated';

export interface StudioExtrasState {
  clientes: ClienteFicha[];
  anamneses: AnamneseTermo[];
  fotos: SessaoFoto[];
  agendaExtras: Record<string, AgendaExtra>;
  servicoExtras: Record<string, ServicoExtra>;
  minEstoqueMateriais: Record<string, number>;
  minEstoquePiercings: Record<string, number>;
  fechamentos: FechamentoRepasse[];
  metaMensal: number;
  perfis: Record<string, UserProfileRole>;
}

const DEFAULT_STATE: StudioExtrasState = {
  clientes: [],
  anamneses: [],
  fotos: [],
  agendaExtras: {},
  servicoExtras: {},
  minEstoqueMateriais: {},
  minEstoquePiercings: {},
  fechamentos: [],
  metaMensal: 15000,
  perfis: {},
};

export function loadStudioExtras(): StudioExtrasState {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw) as Partial<StudioExtrasState>;
    return {
      clientes: Array.isArray(parsed.clientes) ? parsed.clientes : [],
      anamneses: Array.isArray(parsed.anamneses) ? parsed.anamneses : [],
      fotos: Array.isArray(parsed.fotos) ? parsed.fotos : [],
      agendaExtras: parsed.agendaExtras && typeof parsed.agendaExtras === 'object' ? parsed.agendaExtras : {},
      servicoExtras: parsed.servicoExtras && typeof parsed.servicoExtras === 'object' ? parsed.servicoExtras : {},
      minEstoqueMateriais:
        parsed.minEstoqueMateriais && typeof parsed.minEstoqueMateriais === 'object'
          ? parsed.minEstoqueMateriais
          : {},
      minEstoquePiercings:
        parsed.minEstoquePiercings && typeof parsed.minEstoquePiercings === 'object'
          ? parsed.minEstoquePiercings
          : {},
      fechamentos: Array.isArray(parsed.fechamentos) ? parsed.fechamentos : [],
      metaMensal: typeof parsed.metaMensal === 'number' && parsed.metaMensal >= 0 ? parsed.metaMensal : 15000,
      perfis: parsed.perfis && typeof parsed.perfis === 'object' ? parsed.perfis : {},
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function saveStudioExtras(next: StudioExtrasState): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    throw new Error('Armazenamento local cheio. Remova fotos antigas para liberar espaço.');
  }
}

export function updateStudioExtras(
  updater: (curr: StudioExtrasState) => StudioExtrasState,
): StudioExtrasState {
  const next = updater(loadStudioExtras());
  saveStudioExtras(next);
  return next;
}

export function subscribeStudioExtras(cb: () => void): () => void {
  const handler = () => cb();
  window.addEventListener(CHANGE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

export function findClientePhone(state: StudioExtrasState, nome: string): string {
  const key = normalizeClientKey(nome);
  const found = state.clientes.find((c) => normalizeClientKey(c.nome) === key);
  return found?.telefone || '';
}

export function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getUserRole(state: StudioExtrasState, email: string | null | undefined): UserProfileRole {
  if (!email) return 'admin';
  const normalized = email.trim().toLowerCase();
  return state.perfis[normalized] || 'admin';
}
