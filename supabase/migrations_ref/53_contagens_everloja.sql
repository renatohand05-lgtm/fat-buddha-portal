-- 53 · ajuste das contagens das planilhas pelo que foi lançado no EverLoja (Lançamentos › Contagem)
-- qtd passa a ser a quantidade usada no portal; qtd_planilha guarda o que veio da planilha e qtd_everloja o que foi lançado no EverLoja.
alter table public.estoque_contagens add column if not exists qtd_planilha numeric;
alter table public.estoque_contagens add column if not exists qtd_everloja numeric;
alter table public.estoque_contagens add column if not exists ajuste text;
update public.estoque_contagens set qtd_planilha = qtd where qtd_planilha is null;
