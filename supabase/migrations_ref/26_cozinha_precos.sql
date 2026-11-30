-- 26 · Preço de venda nas fichas (CMV % e margem por prato)
-- Os preços ficam em cozinha_custos (chave 'precos'), fora do alcance do colaborador.
-- Só a gestão (admin, consultor, diretoria) altera, e só a linha de preços: os custos continuam vindo das fichas Everest.
drop policy if exists ins_precos on public.cozinha_custos;
create policy ins_precos on public.cozinha_custos for insert with check (chave = 'precos' and public.meu_papel() in ('admin','consultor','diretoria'));
drop policy if exists upd_precos on public.cozinha_custos;
create policy upd_precos on public.cozinha_custos for update using (chave = 'precos' and public.meu_papel() in ('admin','consultor','diretoria'))
  with check (chave = 'precos' and public.meu_papel() in ('admin','consultor','diretoria'));
grant insert, update on public.cozinha_custos to authenticated;
