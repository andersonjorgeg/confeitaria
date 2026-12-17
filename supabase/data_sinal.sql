-- Dia em que o sinal entrou (o Caixa conta o sinal no mês do recebimento).
alter table orders add column if not exists data_sinal date;
