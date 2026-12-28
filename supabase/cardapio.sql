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

-- Embalagens do bolo (adicionais cobrados do cliente). No SQL Editor não há usuário logado,
-- então o user_id é copiado de um item que já existe. Mais simples: botão "Adicionar embalagens do bolo" no app.
insert into menu_items (user_id, tipo, nome, detalhe, preco)
select m.user_id, 'adicional', e.nome, '', e.preco
from (select user_id from menu_items limit 1) m,
     (values ('Embalagem bolo 13 cm', null::numeric), ('Embalagem bolo 15 cm', 8), ('Embalagem bolo 20 cm', null),
             ('Embalagem bolo 25 cm', null), ('Embalagem bolo 30 cm', null)) as e(nome, preco)
where not exists (select 1 from menu_items x where x.nome = e.nome);
