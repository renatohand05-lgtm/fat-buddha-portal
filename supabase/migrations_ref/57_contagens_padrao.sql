-- 57: corrige erros de digitação das planilhas de contagem pelo padrão das contagens vizinhas
-- Só onde o EverLoja não ajustou. Um item é corrigido quando a contagem destoa mais de 5x da mediana
-- das contagens do mesmo item até 14 dias antes e depois (precisa ter contagem antes E depois):
--  * se mover a vírgula (÷10/÷100/÷1000 para cima, ×10/×100/×1000 para baixo) cair perto da mediana, usa esse valor;
--  * se estiver mais de 20x acima e nenhuma vírgula explicar, usa a mediana.
-- A planilha original continua em qtd_planilha; a mediana fica em qtd_referencia.
alter table estoque_contagens add column if not exists qtd_referencia numeric;

create or replace function public.contagens_ajustar(l text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare n int; m int;
begin
  if auth.uid() is not null and not gestor() then raise exception 'sem permissão'; end if;
  update estoque_contagens set qtd = coalesce(qtd_planilha, qtd), qtd_planilha = coalesce(qtd_planilha, qtd), qtd_everloja = null, qtd_referencia = null, ajuste = null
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

  -- erros de digitação: padrão das contagens vizinhas
  with b as (select loja_id, data, item, coalesce(qtd_planilha,qtd) qp from estoque_contagens where l is null or loja_id = l),
  r as (
    select e.loja_id, e.data, e.item, e.qtd_planilha qp,
      (select percentile_cont(0.5) within group (order by x.qp) from b x where x.loja_id=e.loja_id and x.item=e.item and x.data<>e.data and x.data between e.data-14 and e.data+14 and x.qp>0) ref,
      exists(select 1 from b x where x.loja_id=e.loja_id and x.item=e.item and x.data between e.data-14 and e.data-1 and x.qp>0) antes,
      exists(select 1 from b x where x.loja_id=e.loja_id and x.item=e.item and x.data between e.data+1 and e.data+14 and x.qp>0) depois
    from estoque_contagens e
    where (l is null or e.loja_id = l) and coalesce(e.ajuste,'') not in ('ajustado pelo EverLoja','igual ao EverLoja') and e.qtd_planilha > 0
  ), c as (
    select r.*, (select k from unnest(array[0.1,0.01,0.001,10,100,1000]::numeric[]) k
        where (k<1 and qp>5*ref and qp*k between ref/2.5 and ref*2.5) or (k>1 and qp<ref/5 and qp*k between ref/1.5 and ref*1.5)
        order by abs(ln(qp*k/ref)) limit 1) k
    from r where antes and depois and ref>0 and (qp>5*ref or qp<ref/5)
  ), d as (
    select *, case when k is not null then round(qp*k,4) when qp>20*ref then round(ref::numeric,4) end novo from c
  )
  update estoque_contagens e set qtd = d.novo, qtd_referencia = round(d.ref::numeric,4), ajuste = 'corrigido pelo padrão das contagens'
  from d where d.novo is not null and e.loja_id=d.loja_id and e.data=d.data and e.item=d.item;
  get diagnostics m = row_count;
  return jsonb_build_object('linhas', n, 'corrigidos', m);
end $function$;
