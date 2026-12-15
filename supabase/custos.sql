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
