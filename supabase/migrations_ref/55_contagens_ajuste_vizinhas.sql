-- 55 · ajuste das contagens pelo EverLoja, item a item (código da Cozinha), escolhendo o valor coerente com as contagens vizinhas.
-- Para cada loja/data/código: total da planilha × total lançado no EverLoja (mesma data ou dia anterior).
-- Referência = mediana das contagens da planilha até 10 dias antes e depois. Vale o valor (planilha ou EverLoja)
-- mais próximo da referência; sem vizinhas, vale o EverLoja quando a planilha está zerada ou falta.
create or replace function public.contagens_ajustar(l text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if auth.uid() is not null and not gestor() then raise exception 'sem permissão'; end if;
  update estoque_contagens set qtd = coalesce(qtd_planilha, qtd), qtd_planilha = coalesce(qtd_planilha, qtd), qtd_everloja = null, ajuste = null
  where (l is null or loja_id = l);
  with ev as (
    select loja_id, data, cd_item, sum(qtd) qtd from everloja_contagens where l is null or loja_id = l group by 1,2,3
  ), pl as (
    select loja_id, data, cod, sum(coalesce(qtd_planilha,qtd)*coalesce(fator,1)) q
    from estoque_contagens where cod is not null and (l is null or loja_id = l) group by 1,2,3
  ), cmp as (
    select p.loja_id, p.data, p.cod, p.q qp,
      coalesce((select v.qtd from ev v where v.loja_id=p.loja_id and v.cd_item=p.cod and v.data=p.data),
               (select v.qtd from ev v where v.loja_id=p.loja_id and v.cd_item=p.cod and v.data=p.data-1)) qe,
      (select percentile_cont(0.5) within group (order by x.q) from pl x
        where x.loja_id=p.loja_id and x.cod=p.cod and x.data<>p.data and x.data between p.data-10 and p.data+10 and x.q>0) ref
    from pl p
  ), dec as (
    select *, case
      when qe is null then null
      when abs(qe-qp) <= greatest(0.01, 0.02*abs(qe)) then 'igual'
      when ref is null or ref<=0 then case when coalesce(qp,0)=0 then 'everloja' else 'planilha' end
      when qe<=0 then 'planilha'
      when qp<=0 then 'everloja'
      when abs(ln(qe/ref)) < abs(ln(qp/ref)) then 'everloja' else 'planilha' end escolha
    from cmp
  )
  update estoque_contagens e set
    qtd_everloja = d.qe,
    qtd = case when d.escolha='everloja' then
             case when d.qp>0 then round(coalesce(e.qtd_planilha,e.qtd) * d.qe/d.qp, 4)
                  else case when e.item = (select min(item) from estoque_contagens z where z.loja_id=e.loja_id and z.data=e.data and z.cod=e.cod) then round(d.qe/coalesce(e.fator,1),4) else 0 end end
           else coalesce(e.qtd_planilha,e.qtd) end,
    ajuste = case d.escolha when 'igual' then 'igual ao EverLoja' when 'everloja' then 'ajustado pelo EverLoja' when 'planilha' then 'EverLoja diferente; mantida a planilha' end
  from dec d where e.loja_id=d.loja_id and e.data=d.data and e.cod=d.cod and d.escolha is not null;
  get diagnostics n = row_count;
  return jsonb_build_object('linhas', n);
end $$;
