-- contagens_ajustar: mesma regra da 57, reescrita com junções agrupadas
-- (antes usava subconsultas correlacionadas e levava ~24 s, estourando o
-- tempo limite da importação do EverLoja pelo portal).
create index if not exists estoque_contagens_loja_item_data on estoque_contagens(loja_id, item, data);

create or replace function public.contagens_ajustar(l text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare n int; m int;
begin
  if auth.uid() is not null and not gestor() then raise exception 'sem permissão'; end if;
  update estoque_contagens set qtd = coalesce(qtd_planilha, qtd), qtd_planilha = coalesce(qtd_planilha, qtd), qtd_everloja = null, qtd_referencia = null, ajuste = null
  where (l is null or loja_id = l);

  with ev as (
    select c.loja_id, c.data, c.cd_item, sum(c.qtd) qtd from everloja_contagens c
    where (l is null or c.loja_id = l)
      and exists (select 1 from everloja_contagens z where z.loja_id=c.loja_id and z.nr=c.nr and coalesce(z.qtd,0)<>0) -- contagem aberta e não preenchida não conta
    group by 1,2,3
  ), pl as (
    select loja_id, data, cod, sum(coalesce(qtd_planilha,qtd)*coalesce(fator,1)) q
    from estoque_contagens where cod is not null and (l is null or loja_id = l) group by 1,2,3
  ), rf as (
    select p.loja_id, p.data, p.cod, percentile_cont(0.5) within group (order by x.q) ref
    from pl p join pl x on x.loja_id=p.loja_id and x.cod=p.cod and x.data<>p.data
      and x.data between p.data-10 and p.data+10 and x.q>0
    group by 1,2,3
  ), cmp as (
    select p.loja_id, p.data, p.cod, p.q qp, coalesce(e0.qtd, e1.qtd) qe, r.ref
    from pl p
    left join ev e0 on e0.loja_id=p.loja_id and e0.cd_item=p.cod and e0.data=p.data
    left join ev e1 on e1.loja_id=p.loja_id and e1.cd_item=p.cod and e1.data=p.data-1
    left join rf r on r.loja_id=p.loja_id and r.cod=p.cod and r.data=p.data
  ), dec as (
    select *, case
      when qe is null then null
      when abs(qe-qp) <= greatest(0.01, 0.02*abs(qe)) then 'igual'
      when ref is null or ref<=0 then case when coalesce(qp,0)=0 then 'everloja' else 'planilha' end
      when qe<=0 then 'planilha'
      when qp<=0 then 'everloja'
      when abs(ln(qe/ref)) < abs(ln(qp/ref)) then 'everloja' else 'planilha' end escolha
    from cmp
  ), pri as (
    select loja_id, data, cod, min(item) item from estoque_contagens where cod is not null and (l is null or loja_id = l) group by 1,2,3
  )
  update estoque_contagens e set
    qtd_everloja = d.qe,
    qtd = case when d.escolha='everloja' then
             case when d.qp>0 then round(coalesce(e.qtd_planilha,e.qtd) * d.qe/d.qp, 4)
                  else case when e.item = pr.item then round(d.qe/coalesce(e.fator,1),4) else 0 end end
           else coalesce(e.qtd_planilha,e.qtd) end,
    ajuste = case d.escolha when 'igual' then 'igual ao EverLoja' when 'everloja' then 'ajustado pelo EverLoja' when 'planilha' then 'EverLoja diferente; mantida a planilha' end
  from dec d join pri pr on pr.loja_id=d.loja_id and pr.data=d.data and pr.cod=d.cod
  where e.loja_id=d.loja_id and e.data=d.data and e.cod=d.cod and d.escolha is not null;
  get diagnostics n = row_count;

  with b as (select loja_id, data, item, coalesce(qtd_planilha,qtd) qp from estoque_contagens where (l is null or loja_id = l) and coalesce(qtd_planilha,qtd) > 0),
  r as (
    select e.loja_id, e.data, e.item, e.qtd_planilha qp,
      percentile_cont(0.5) within group (order by x.qp) ref,
      bool_or(x.data < e.data) antes, bool_or(x.data > e.data) depois
    from estoque_contagens e
    join b x on x.loja_id=e.loja_id and x.item=e.item and x.data<>e.data and x.data between e.data-14 and e.data+14
    where (l is null or e.loja_id = l) and coalesce(e.ajuste,'') not in ('ajustado pelo EverLoja','igual ao EverLoja') and e.qtd_planilha > 0
    group by 1,2,3,4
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
