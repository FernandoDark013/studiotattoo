-- =====================================================================
-- DARK013TATTOO — Novas colunas e tabelas para as 12 melhorias
-- Execute uma única vez no SQL Editor do Supabase (é seguro reexecutar).
-- =====================================================================

-- 1. Novas colunas na tabela agenda (sinal e telefone para WhatsApp)
alter table public.agenda
  add column if not exists sinal_valor numeric(10, 2) not null default 0,
  add column if not exists sinal_pago boolean not null default false,
  add column if not exists telefone text;

-- 2. Novas colunas na tabela servicos (sinal abatido, saldo pendente, retoque e telefone)
alter table public.servicos
  add column if not exists sinal_descontado numeric(10, 2) not null default 0,
  add column if not exists valor_pendente numeric(10, 2) not null default 0,
  add column if not exists retorno_data date,
  add column if not exists retorno_concluido boolean not null default false,
  add column if not exists telefone text;

-- 3. Nova coluna na tabela caixa (categoria de entrada/despesa)
alter table public.caixa
  add column if not exists categoria text;

-- 4. Novas colunas nos estoques (limite mínimo personalizado)
alter table public.materiais_estoque
  add column if not exists estoque_minimo integer not null default 5;

alter table public.piercings_estoque
  add column if not exists estoque_minimo integer not null default 3;

-- 5. Nova coluna na tabela studio_config (meta mensal do estúdio)
alter table public.studio_config
  add column if not exists meta_mensal numeric(12, 2) not null default 15000;

-- 6. Cadastro de clientes (CRM)
create table if not exists public.clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  nome_normalizado text not null unique,
  telefone text default '',
  instagram text default '',
  data_nascimento date,
  alergias text default '',
  observacoes text default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- 7. Termos de consentimento e fichas de anamnese digital
create table if not exists public.anamneses (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.clientes(id) on delete set null,
  cliente_nome text not null,
  cliente_cpf text default '',
  data_nascimento date,
  menor_idade boolean not null default false,
  responsavel_nome text default '',
  responsavel_cpf text default '',
  profissional text not null,
  servico_tipo text not null,
  local_corpo text default '',
  alergias text default '',
  medicamentos text default '',
  condicoes text[] not null default '{}',
  autoriza_imagem boolean not null default false,
  assinatura_data_url text default '',
  criado_em timestamptz not null default now()
);

-- 8. Galeria de referências e portfólio por sessão
create table if not exists public.sessao_fotos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.clientes(id) on delete set null,
  cliente_nome text not null,
  categoria text not null check (categoria in ('Referência', 'Decalque', 'Finalizada', 'Cicatrização')),
  titulo text default '',
  data date not null default current_date,
  data_url text not null,
  criado_em timestamptz not null default now()
);

-- 9. Histórico de fechamentos mensais de repasse
create table if not exists public.fechamentos_repasse (
  id uuid primary key default gen_random_uuid(),
  mes_ano text not null,
  profissional text not null,
  total_bruto numeric(12, 2) not null default 0,
  parte_estudio numeric(12, 2) not null default 0,
  valor_repasse numeric(12, 2) not null default 0,
  qtd_servicos integer not null default 0,
  fechado_em timestamptz not null default now(),
  unique (mes_ano, profissional)
);

-- 10. Perfis de acesso por e-mail
create table if not exists public.perfis_acesso (
  email text primary key,
  perfil text not null check (perfil in ('admin', 'Fernando Dark', 'Thalia')),
  criado_em timestamptz not null default now()
);

-- Índices úteis para buscas rápidas
create index if not exists idx_clientes_nome_norm on public.clientes (nome_normalizado);
create index if not exists idx_anamneses_cliente on public.anamneses (cliente_nome);
create index if not exists idx_sessao_fotos_cliente on public.sessao_fotos (cliente_nome);
create index if not exists idx_servicos_retorno on public.servicos (retorno_data) where retorno_concluido = false;
create index if not exists idx_servicos_pendente on public.servicos (valor_pendente) where valor_pendente > 0;

-- =====================================================================
-- Row Level Security (RLS)
-- Padrão: apenas usuários autenticados do estúdio têm acesso.
-- Para restringir ações administrativas a um único e-mail, troque
-- "using (true)" por uma checagem em public.perfis_acesso ou auth.email().
-- =====================================================================

alter table public.clientes enable row level security;
alter table public.anamneses enable row level security;
alter table public.sessao_fotos enable row level security;
alter table public.fechamentos_repasse enable row level security;
alter table public.perfis_acesso enable row level security;

drop policy if exists "clientes_auth_all" on public.clientes;
create policy "clientes_auth_all" on public.clientes
  for all to authenticated using (true) with check (true);

drop policy if exists "anamneses_auth_all" on public.anamneses;
create policy "anamneses_auth_all" on public.anamneses
  for all to authenticated using (true) with check (true);

drop policy if exists "sessao_fotos_auth_all" on public.sessao_fotos;
create policy "sessao_fotos_auth_all" on public.sessao_fotos
  for all to authenticated using (true) with check (true);

drop policy if exists "fechamentos_repasse_auth_all" on public.fechamentos_repasse;
create policy "fechamentos_repasse_auth_all" on public.fechamentos_repasse
  for all to authenticated using (true) with check (true);

drop policy if exists "perfis_acesso_auth_all" on public.perfis_acesso;
create policy "perfis_acesso_auth_all" on public.perfis_acesso
  for all to authenticated using (true) with check (true);
