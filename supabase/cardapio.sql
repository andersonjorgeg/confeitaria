-- Rode este arquivo no SQL Editor se o projeto já existe (cria o cardápio e o campo de recheio).
create table if not exists menu_items (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  tipo text not null check (tipo in ('tamanho','massa','recheio_tradicional','recheio_especial','adicional')),
  nome text not null,
  detalhe text,
  preco numeric(10,2),
  created_at timestamptz not null default now()
);

alter table menu_items enable row level security;
drop policy if exists "somente o dono" on menu_items;
create policy "somente o dono" on menu_items for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table orders add column if not exists recheio text;
alter table orders add column if not exists adicionais text;

-- itens por unidade (cupcake, brownie, docinhos...) e horário da encomenda
alter table menu_items drop constraint if exists menu_items_tipo_check;
alter table menu_items add constraint menu_items_tipo_check
  check (tipo in ('tamanho','massa','recheio_tradicional','recheio_especial','adicional','item'));
alter table orders add column if not exists itens jsonb not null default '[]';
alter table orders add column if not exists horario text;

-- Morango da marmita (item do cardápio)
insert into menu_items (tipo, nome, detalhe, preco)
select 'item', 'Morango da marmita', '', 20
where not exists (select 1 from menu_items where nome = 'Morango da marmita');
