-- 34 · Histórico do relatório semanal
-- rel_vendas_dia: venda diária por loja (Colibri = total da loja; iFood = só app), das abas "collibri flash" e "apps flash"
-- rel_importar_historico(p): grava semanas antigas (vendas, canais, KPIs com o P.A. de cada loja, bônus de qualidade)
-- e recalcula a comparação com a semana anterior.

create table if not exists public.rel_vendas_dia(
  data date not null,
  loja_id text not null,
  fonte text not null check (fonte in ('colibri','ifood')),
  faturamento numeric,
  pedidos numeric,
  primary key (data, loja_id, fonte)
);
alter table public.rel_vendas_dia enable row level security;
drop policy if exists sel on public.rel_vendas_dia;
create policy sel on public.rel_vendas_dia for select using (public.ve_tudo() or (coalesce(public.meu_papel() <> 'colaborador', false) and public.pode_ver(loja_id)));
drop policy if exists ges on public.rel_vendas_dia;
create policy ges on public.rel_vendas_dia for all using (public.gestor()) with check (public.gestor());

create or replace function public.rel_importar_historico(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare n_v int := 0; n_k int := 0; n_c int := 0; n_b int := 0; n_a int := 0;
begin
  if auth.uid() is not null and not public.gestor() then raise exception 'Sem permissão.'; end if;
  perform set_config('fb.tr','1',true);

  -- semanas que aparecem no histórico
  insert into rel_semanas(semana, fim, arquivo_nome)
  select distinct s::date, s::date + 6, 'Histórico da planilha de operações'
  from (select e->>'s' s from jsonb_array_elements(coalesce(p->'vendas','[]')) e
        union select e->>'s' from jsonb_array_elements(coalesce(p->'kpis','[]')) e
        union select e->>'s' from jsonb_array_elements(coalesce(p->'canais','[]')) e
        union select e->>'s' from jsonb_array_elements(coalesce(p->'bonus','[]')) e) x
  on conflict (semana) do nothing;

  -- venda por dia (7 dias a partir da segunda)
  if jsonb_typeof(p->'vendas') = 'array' then
    insert into rel_vendas_dia(data, loja_id, fonte, faturamento, pedidos)
    select (e->>'s')::date + (d.i - 1), e->>'l', e->>'f',
           nullif(e->'fat'->>(d.i - 1),'')::numeric, nullif(e->'ped'->>(d.i - 1),'')::numeric
    from jsonb_array_elements(p->'vendas') e, generate_series(1,7) d(i)
    where coalesce(e->'fat'->>(d.i - 1), e->'ped'->>(d.i - 1)) is not null
    on conflict (data, loja_id, fonte) do update set faturamento = excluded.faturamento, pedidos = excluded.pedidos;
    get diagnostics n_v = row_count;

    -- semana fechada (Colibri) também no quadro de vendas do relatório; não mexe em semanas já importadas da planilha
    insert into rel_kpis(semana, grupo, indicador, loja, ordem, unidade, valor, sentido)
    select s, 'vendas', ind, loja, ordem, un, val, 'maior' from (
      select date_trunc('week', data)::date s, loja_id loja, sum(faturamento) fat, sum(pedidos) ped from rel_vendas_dia where fonte = 'colibri' group by 1,2
      union all
      select date_trunc('week', data)::date, 'rede', sum(faturamento), sum(pedidos) from rel_vendas_dia where fonte = 'colibri' group by 1) w,
      lateral (values ('Faturamento',1,'R$',round(w.fat,2)), ('Pedidos',2,'pedidos',w.ped), ('Ticket médio',3,'R$',round(w.fat/nullif(w.ped,0),2))) v(ind,ordem,un,val)
    on conflict (semana, grupo, indicador, loja) do nothing;
  end if;

  -- canais de venda da rede (iFood, Olga Tech próprio, 99food)
  if jsonb_typeof(p->'canais') = 'array' then
    insert into rel_kpis(semana, grupo, indicador, loja, ordem, unidade, valor, obs, sentido)
    select (e->>'s')::date, 'canais', regexp_replace(e->>'portal','\s*\(descontinuado\)',''), 'rede',
           case when e->>'portal' ~* '^ifood' then 1 when e->>'portal' ~* 'olga' then 2 else 3 end, 'R$',
           (e->>'fat')::numeric, nullif(e->>'ped','')::text, 'maior'
    from jsonb_array_elements(p->'canais') e
    on conflict (semana, grupo, indicador, loja) do update set valor = excluded.valor, obs = excluded.obs;
    get diagnostics n_c = row_count;
  end if;

  -- KPIs das semanas antigas (aba "Dashboard de plano de ação"), com o P.A. de cada loja no campo obs
  if jsonb_typeof(p->'kpis') = 'array' then
    insert into rel_kpis(semana, grupo, indicador, loja, ordem, unidade, valor, texto, meta, meta_txt, sentido, obs)
    select (e->>'s')::date, 'kpi', e->>'i', e->>'l',
           coalesce(ref.ordem, 12), coalesce(ref.unidade, case when e->>'i' ~* 'desconto' then 'R$ (desconto/bonificação no bônus)' end),
           nullif(e->>'v','')::numeric, e->>'t', ref.meta, ref.meta_txt,
           coalesce(ref.sentido, case when e->>'i' ~* 'desconto' then 'maior' else 'menor' end), e->>'pa'
    from jsonb_array_elements(p->'kpis') e
    left join lateral (select k.ordem, k.unidade, k.meta, k.meta_txt, k.sentido from rel_kpis k
                       where k.grupo = 'kpi' and k.indicador = e->>'i' order by k.semana desc limit 1) ref on true
    on conflict (semana, grupo, indicador, loja) do update set obs = coalesce(excluded.obs, rel_kpis.obs);
    get diagnostics n_k = row_count;
  end if;

  -- bônus de qualidade por semana
  if jsonb_typeof(p->'bonus') = 'array' then
    insert into rel_kpis(semana, grupo, indicador, loja, ordem, unidade, valor, meta, meta_txt, sentido)
    select (e->>'s')::date, 'qualidade', 'Bônus de qualidade', e->>'l', 5, 'R$', (e->>'v')::numeric, 300, '+R$ 300', 'maior'
    from jsonb_array_elements(p->'bonus') e
    on conflict (semana, grupo, indicador, loja) do nothing;
    get diagnostics n_b = row_count;
  end if;

  -- comparação com a semana imediatamente anterior
  update rel_kpis k set anterior = x.pv
  from (select semana, grupo, indicador, loja,
               lag(valor) over w pv, lag(semana) over w ps
        from rel_kpis window w as (partition by grupo, indicador, loja order by semana)) x
  where k.semana = x.semana and k.grupo = x.grupo and k.indicador = x.indicador and k.loja = x.loja
    and k.anterior is null and x.ps = k.semana - 7 and x.pv is not null;
  get diagnostics n_a = row_count;

  return jsonb_build_object('vendas_dia', n_v, 'kpis', n_k, 'canais', n_c, 'bonus', n_b, 'comparacoes', n_a);
end $$;
revoke all on function public.rel_importar_historico(jsonb) from public, anon;
grant execute on function public.rel_importar_historico(jsonb) to authenticated;

-- ---------- leitura diária: P.A. da semana e abas "flash" (venda por dia) ----------
-- p.pa = linhas do bloco da semana na aba "Dashboard de plano de acao." (cabeçalho "dd/mm ao dd/mm | Perdizes | P.A. | ...")
-- p.flash_colibri / p.flash_apps = valores das abas "collibri flash semana dd-dd" e "apps flash dd-dd"
create or replace function public.rel_importar_abas(sem date, p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare rows jsonb; r jsonb; hdr jsonb; i int; j int; c0 text; ind text; lj text; ativo boolean := false;
  n_pa int := 0; n_v int := 0; n_c int := 0; ini date; sec text; v_fonte text; k int; nm text;
begin
  if auth.uid() is not null and not public.gestor() then raise exception 'Sem permissão.'; end if;

  if jsonb_typeof(p->'pa') = 'array' then
    rows := p->'pa';
    for i in 0 .. jsonb_array_length(rows)-1 loop
      r := rows->i; c0 := btrim(coalesce(r->>0,''));
      if coalesce(r->>1,'') = 'Perdizes' and coalesce(r->>2,'') ~* '^p\.?\s*a' then
        ativo := rel_data(c0, sem + 6) = sem; hdr := r; continue;
      end if;
      continue when not ativo;
      ind := case when c0 ~* '^custo pessoal' then 'Custo de pessoal' when c0 ~* '^absente' then 'Absenteísmo'
                  when c0 ~* '^tempo de prepa' then 'Tempo de preparo' when c0 ~* '^tempo de entre' then 'Tempo médio de entrega — FULL SERVICE (Entrega Parceira)'
                  when c0 ~* '^quebra' then 'Quebra de estoque' when c0 ~* '^custo por corr' then 'Custo por corrida'
                  when c0 ~* '^% custo log' then 'porcentagem do fat' when c0 ~* '^desconto por' then 'Desconto da quebra no bônus'
                  when c0 ~* '^nota ifood' then 'Avaliação média' when c0 ~* '^nota google' then 'Nota Google'
                  when c0 ~* '^ruptura' then 'Ruptura iFood (giro Alto)' end;
      continue when ind is null;
      for j in 1 .. jsonb_array_length(hdr)-1 loop
        lj := rel_loja(hdr->>j); continue when lj is null;
        continue when btrim(coalesce(r->>j,'')) = '' and btrim(coalesce(r->>(j+1),'')) = '';
        insert into rel_kpis(semana, grupo, indicador, loja, ordem, unidade, valor, texto, meta, meta_txt, sentido, obs)
        select sem, 'kpi', ind, lj, coalesce(ref.ordem,12), coalesce(ref.unidade, case when ind ~* 'desconto' then 'R$ (desconto/bonificação no bônus)' end),
               rel_num(r->>j), nullif(btrim(coalesce(r->>j,'')),''), ref.meta, ref.meta_txt,
               coalesce(ref.sentido, case when ind ~* 'desconto' then 'maior' else 'menor' end), nullif(btrim(coalesce(r->>(j+1),'')),'')
        from (select 1) x left join lateral (select k2.ordem, k2.unidade, k2.meta, k2.meta_txt, k2.sentido from rel_kpis k2
                       where k2.grupo = 'kpi' and k2.indicador = ind order by k2.semana desc limit 1) ref on true
        on conflict (semana, grupo, indicador, loja) do update set
          obs = coalesce(excluded.obs, rel_kpis.obs),
          valor = coalesce(rel_kpis.valor, excluded.valor), texto = coalesce(rel_kpis.texto, excluded.texto);
        n_pa := n_pa + 1;
      end loop;
    end loop;
  end if;

  foreach nm in array array['flash_colibri','flash_apps'] loop
    continue when jsonb_typeof(p->nm) is distinct from 'array';
    v_fonte := case when nm = 'flash_colibri' then 'colibri' else 'ifood' end;
    rows := p->nm; ini := null; sec := null;
    for i in 0 .. jsonb_array_length(rows)-1 loop
      r := rows->i; c0 := btrim(coalesce(r->>0,''));
      if c0 ~* '^semana' then ini := rel_data(coalesce(r->>1,''), sem + 6); continue; end if;
      if c0 ~ '^1\.' then sec := 'fat'; continue; elsif c0 ~ '^2\.' then sec := 'ped'; continue; elsif c0 ~ '^3\.' then sec := 'portal'; continue; elsif c0 ~ '^\d\.' then sec := null; continue; end if;
      continue when ini is null or sec is null or c0 = '';
      if sec in ('fat','ped') then
        lj := rel_loja(c0); continue when lj is null or jsonb_array_length(r) < 8;
        for k in 1 .. 7 loop
          continue when rel_num(r->>k) is null;
          insert into rel_vendas_dia(data, loja_id, fonte, faturamento, pedidos)
          values (ini + (k-1), lj, v_fonte, case when sec='fat' then rel_num(r->>k) end, case when sec='ped' then rel_num(r->>k) end)
          on conflict (data, loja_id, fonte) do update set
            faturamento = coalesce(case when sec='fat' then excluded.faturamento end, rel_vendas_dia.faturamento),
            pedidos = coalesce(case when sec='ped' then excluded.pedidos end, rel_vendas_dia.pedidos);
          n_v := n_v + 1;
        end loop;
      elsif sec = 'portal' and v_fonte = 'ifood' and c0 !~* '^(portal|total)' and rel_num(r->>1) is not null and rel_num(r->>1) <> 0 then
        insert into rel_semanas(semana, fim, arquivo_nome) values (ini, ini+6, 'Histórico da planilha de operações') on conflict do nothing;
        insert into rel_kpis(semana, grupo, indicador, loja, ordem, unidade, valor, obs, sentido)
        values (ini, 'canais', regexp_replace(c0,'\s*\(descontinuado\)',''), 'rede',
                case when c0 ~* '^ifood' then 1 when c0 ~* 'olga' then 2 else 3 end, 'R$', rel_num(r->>1), rel_num(r->>3)::text, 'maior')
        on conflict (semana, grupo, indicador, loja) do update set valor = excluded.valor, obs = excluded.obs;
        n_c := n_c + 1;
      end if;
    end loop;
  end loop;

  return jsonb_build_object('pa', n_pa, 'vendas_dia', n_v, 'canais', n_c);
end $$;
revoke all on function public.rel_importar_abas(date, jsonb) from public, anon;
grant execute on function public.rel_importar_abas(date, jsonb) to authenticated;
