-- Gestão de Delivery: snapshot do app "Gestão de Delivery" (Toqan / iFood), dividido por loja
create table if not exists public.delivery_snap (
  id bigserial primary key,
  gerado_em timestamptz,
  data_ate date,
  rede jsonb not null default '{}'::jsonb,       -- janelas, fontes, oportunidades da rede, lojas
  importado_em timestamptz not null default now(),
  importado_por uuid default auth.uid()
);
create table if not exists public.delivery_snap_loja (
  snap_id bigint not null references public.delivery_snap(id) on delete cascade,
  loja_id text not null references public.lojas(id) on delete cascade,
  dados jsonb not null,
  primary key (snap_id, loja_id)
);
alter table public.delivery_snap enable row level security;
alter table public.delivery_snap_loja enable row level security;
drop policy if exists ds_sel on public.delivery_snap;
create policy ds_sel on public.delivery_snap for select to authenticated using (public.meu_papel() is not null);
drop policy if exists dsl_sel on public.delivery_snap_loja;
create policy dsl_sel on public.delivery_snap_loja for select to authenticated using (public.pode_ver(loja_id));

create or replace function public.delivery_importar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  mapa jsonb; sid bigint; u text; lj text; dados jsonb; k text; n int := 0; faltam jsonb := '[]'::jsonb;
  listas text[] := array['daily','hourly','weekday','deliveryTypes','cancelReasons','logistics','availability','prepTime','catalog',
    'menuItems','itemPerformance','topItems','campaignsList','funnel','customers','market','opportunities'];
  meta jsonb;
begin
  if auth.uid() is not null and not public.gestor() then raise exception 'Somente gestores podem importar o snapshot de delivery'; end if;
  if p->'stores' is null then raise exception 'Arquivo sem lojas (stores)'; end if;
  -- uuid iFood -> loja_id do portal
  select coalesce(jsonb_object_agg(v.value #>> '{}', v.key),'{}'::jsonb) into mapa
    from config c, jsonb_each(c.valor->'lojas') v where c.chave='ifood_portal';
  meta := jsonb_build_object('windows',p->'windows','dataThrough',p->'dataThrough','generatedAt',p->'generatedAt','sources',p->'sources',
    'themesMethod',p#>'{reviews,themesMethod}','campaignsCoverage',p#>'{campaigns,coverage}','financeMonth',p#>'{finance,month}');
  insert into delivery_snap(gerado_em,data_ate,rede) values ((p->>'generatedAt')::timestamptz,(p->>'dataThrough')::date,
    meta || jsonb_build_object('title',p->'title','stores',(select jsonb_agg(s || jsonb_build_object('lojaId',mapa->>(s->>'id'))) from jsonb_array_elements(p->'stores') s),
      'opportunities',(select coalesce(jsonb_agg(o),'[]') from jsonb_array_elements(coalesce(p->'opportunities','[]')) o where o->>'storeId' is null)))
    returning id into sid;
  for u in select s->>'id' from jsonb_array_elements(p->'stores') s loop
    lj := mapa->>u;
    if lj is null then faltam := faltam || to_jsonb(u); continue; end if;
    dados := jsonb_build_object('meta',meta,'kpis',p->'kpis'->u);
    foreach k in array listas loop
      dados := dados || jsonb_build_object(k,(select coalesce(jsonb_agg(e),'[]') from jsonb_array_elements(coalesce(p->k,'[]')) e where e->>'storeId'=u));
    end loop;
    dados := dados || jsonb_build_object(
      'reviews',jsonb_build_object(
        'distribution',(select coalesce(jsonb_agg(e),'[]') from jsonb_array_elements(coalesce(p#>'{reviews,distribution}','[]')) e where e->>'storeId'=u),
        'themes',(select coalesce(jsonb_agg(e),'[]') from jsonb_array_elements(coalesce(p#>'{reviews,themes}','[]')) e where e->>'storeId'=u),
        'negatives',(select coalesce(jsonb_agg(e),'[]') from jsonb_array_elements(coalesce(p#>'{reviews,negatives}','[]')) e where e->>'storeId'=u)),
      'campaignsStore',(select e from jsonb_array_elements(coalesce(p#>'{campaigns,byStore}','[]')) e where e->>'storeId'=u limit 1),
      'finance',(select e from jsonb_array_elements(coalesce(p#>'{finance,stores}','[]')) e where e->>'storeId'=u limit 1));
    insert into delivery_snap_loja(snap_id,loja_id,dados) values (sid,lj,dados);
    n := n+1;
  end loop;
  -- mantém só os 6 snapshots mais recentes
  delete from delivery_snap where id not in (select id from delivery_snap order by gerado_em desc nulls last, id desc limit 6);
  return jsonb_build_object('snap_id',sid,'lojas',n,'sem_vinculo',faltam,'data_ate',p->>'dataThrough');
end $$;
revoke all on function public.delivery_importar(jsonb) from public, anon;
grant execute on function public.delivery_importar(jsonb) to authenticated;
