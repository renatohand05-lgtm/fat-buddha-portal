-- Gestão de Delivery: atualiza o último snapshot com a leitura do dia do Portal do Parceiro iFood
-- (KPIs de 7 e 30 dias e períodos anteriores, série diária, motivos de cancelamento e disponibilidade).
-- O que não vem na leitura (funil, cardápio, itens, clientes, financeiro...) é mantido do snapshot anterior.
-- p = {data_ate, windows:{d7,d7prev,d30,d30prev}, lojas:{<loja_id>:{kpis, daily, cancelReasons, availability}}}
create or replace function public.delivery_atualizar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  ant record; sid bigint; r record; nova jsonb; n int := 0; dd jsonb; rede jsonb;
begin
  if auth.uid() is not null and not public.gestor() then raise exception 'Somente gestores podem atualizar o delivery'; end if;
  if p->'lojas' is null or p->'windows' is null then raise exception 'Leitura sem lojas ou janelas'; end if;
  select * into ant from delivery_snap order by gerado_em desc nulls last, id desc limit 1;
  if ant.id is null then raise exception 'Nenhum snapshot anterior para atualizar'; end if;
  rede := ant.rede || jsonb_build_object('windows',p->'windows','dataThrough',p->>'data_ate','generatedAt',to_jsonb(now()),
    'sources',coalesce((select jsonb_agg(case when s->>'id'='portal' then s || jsonb_build_object('note','Vendas, cancelamentos e motivos, disponibilidade e avaliações atualizados até '||to_char((p->>'data_ate')::date,'DD/MM/YYYY')||'; funil, cardápio, itens, clientes e financeiro da leitura anterior.') else s end) from jsonb_array_elements(ant.rede->'sources') s),'[]'::jsonb));
  insert into delivery_snap(gerado_em,data_ate,rede) values (now(),(p->>'data_ate')::date,rede) returning id into sid;
  for r in select loja_id, dados from delivery_snap_loja where snap_id=ant.id loop
    nova := r.dados || jsonb_build_object('meta',coalesce(r.dados->'meta','{}'::jsonb) || jsonb_build_object('windows',p->'windows','dataThrough',p->>'data_ate'));
    dd := p->'lojas'->r.loja_id;
    if dd is not null then
      if dd ? 'kpis' then nova := nova || jsonb_build_object('kpis',dd->'kpis'); end if;
      if dd ? 'cancelReasons' then nova := nova || jsonb_build_object('cancelReasons',dd->'cancelReasons'); end if;
      if dd ? 'availability' then nova := nova || jsonb_build_object('availability',dd->'availability'); end if;
      if dd ? 'daily' then
        nova := nova || jsonb_build_object('daily',(
          select coalesce(jsonb_agg(e order by e->>'date'),'[]'::jsonb) from (
            select e from jsonb_array_elements(coalesce(r.dados->'daily','[]'::jsonb)) e
             where not exists (select 1 from jsonb_array_elements(dd->'daily') x where x->>'date'=e->>'date')
               and (e->>'date')::date > (p->>'data_ate')::date - 60
            union all select x from jsonb_array_elements(dd->'daily') x) t(e)));
      end if;
      n := n+1;
    end if;
    insert into delivery_snap_loja(snap_id,loja_id,dados) values (sid,r.loja_id,nova);
  end loop;
  delete from delivery_snap where id not in (select id from delivery_snap order by gerado_em desc nulls last, id desc limit 6);
  return jsonb_build_object('snap_id',sid,'lojas',n,'data_ate',p->>'data_ate');
end $$;
revoke all on function public.delivery_atualizar(jsonb) from public, anon;
grant execute on function public.delivery_atualizar(jsonb) to authenticated;
