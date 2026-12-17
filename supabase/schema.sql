-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.

create table clients (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null,
  telefone text,
  obs text,
  created_at timestamptz not null default now()
);

create table orders (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  client_id bigint not null references clients(id) on delete restrict,
  entrega date not null,
  descricao text,
  sabor text,
  recheio text,
  adicionais text,
  itens jsonb not null default '[]',
  horario text,
  tamanho text,
  valor numeric(10,2) not null default 0,
  sinal numeric(10,2) not null default 0,
  status text not null default 'pedido' check (status in ('pedido','producao','pronto','entregue')),
  obs text,
  data_sinal date,
  created_at timestamptz not null default now()
);

create table expenses (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  data date not null,
  descricao text not null,
  valor numeric(10,2) not null,
  categoria text,
  created_at timestamptz not null default now()
);

create table recipes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null,
  maoobra numeric(10,2) not null default 0,
  margem numeric(6,2) not null default 100,
  itens jsonb not null default '[]',
  created_at timestamptz not null default now()
);

create index on orders (entrega);
create index on expenses (data);

-- Segurança: cada usuário só enxerga e altera as próprias linhas.
alter table clients  enable row level security;
alter table orders   enable row level security;
alter table expenses enable row level security;
alter table recipes  enable row level security;

create policy "somente o dono" on clients  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "somente o dono" on orders   for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "somente o dono" on expenses for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "somente o dono" on recipes  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table menu_items (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  tipo text not null check (tipo in ('tamanho','massa','recheio_tradicional','recheio_especial','adicional','item')),
  nome text not null,
  detalhe text,
  preco numeric(10,2),
  created_at timestamptz not null default now()
);
alter table menu_items enable row level security;
create policy "somente o dono" on menu_items for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Custos: ingredientes (com preço editável) e receitas da apostila.
create table if not exists ingredientes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null,
  unidade text not null check (unidade in ('g','ml','un')),
  qtd_emb numeric(12,3) not null default 1,
  preco_emb numeric(10,2),
  created_at timestamptz not null default now()
);

create table if not exists preparos (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null,
  categoria text not null default 'outro' check (categoria in ('massa','calda','recheio','cobertura','outro')),
  rende text,
  itens jsonb not null default '[]',
  created_at timestamptz not null default now()
);

alter table ingredientes enable row level security;
alter table preparos enable row level security;

do $$ begin
  create policy "somente o dono" on ingredientes for all to authenticated
    using (user_id = auth.uid()) with check (user_id = auth.uid());
exception when duplicate_object then null;
end $$;

do $$ begin
  create policy "somente o dono" on preparos for all to authenticated
    using (user_id = auth.uid()) with check (user_id = auth.uid());
exception when duplicate_object then null;
end $$;
