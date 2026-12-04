-- 40: RH espelhado das planilhas do RH (site interno do RH)
--   "RH - Funcionários"   → colaboradores + colaboradores_folha (dados bancários NÃO são importados)
--   "RH - Destaque do Mês" → rh_destaques
--   "VAGAS FAT BUDDHA"     → rh_vagas_rh (lista de vagas do RH), rh_recrutamento (indicadores semanais),
--                            aviso prévio (colaboradores.aviso_ultimo_dia) e painel de quadro por loja (config 'rh_planilha')

alter table public.colaboradores add column if not exists aviso_ultimo_dia date;

create table if not exists public.rh_destaques(
  id bigserial primary key,
  unidade text not null,              -- id da loja ou 'matriz'
  loja_id text,                       -- null na matriz
  mes text not null,                  -- AAAA-MM
  nome text not null,
  colaborador_id bigint references public.colaboradores(id) on delete set null,
  importado_em timestamptz default now(),
  unique(unidade, mes));

create table if not exists public.rh_vagas_rh(
  id bigserial primary key,
  unidade text not null, loja_id text,
  nome text, situacao text, ultimo_dia date,
  area text, turno text, cargo text,
  abertura date, fechamento date, prioridade text, obs text,
  ordem int, importado_em timestamptz default now());

create table if not exists public.rh_recrutamento(
  unidade text not null, loja_id text, semana date not null,
  abertas int, fechadas int, entrevistas int, testes int, aprovados int, admitidos int, obs text,
  importado_em timestamptz default now(),
  primary key(unidade, semana));

do $$ declare t text; begin
  foreach t in array array['rh_destaques','rh_vagas_rh','rh_recrutamento'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists sel on public.%I', t);
    execute format('create policy sel on public.%I for select to authenticated using (public.ve_rh(loja_id))', t);
  end loop; end $$;

-- nome sem acento, maiúsculo e com um espaço só (para casar a planilha com o cadastro)
create or replace function public.rh_norm(t text) returns text language sql immutable as $$
  select upper(translate(regexp_replace(trim(coalesce(t,'')),'\s+',' ','g'),
    'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç','AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc')) $$;

-- "COZINHEIRO NIVEL A NOTURNO" → "Cozinheiro nível A noturno"
create or replace function public.rh_fmt_cargo(t text) returns text language plpgsql immutable as $$
declare w text; o text := ''; i int := 0; prev text := ''; begin
  if t is null or trim(t)='' then return null; end if;
  foreach w in array regexp_split_to_array(lower(trim(t)),'\s+') loop
    i := i+1;
    w := case w when 'nivel' then 'nível' when 'jr' then 'júnior' when 'junior' then 'júnior' when 'lider' then 'líder'
                when 'producao' then 'produção' when 'escritorio' then 'escritório' when 'tecnico' then 'técnico'
                when 'coordenador/a' then 'coordenador(a)' when 'supervisor/a' then 'supervisor(a)' else w end;
    if w in ('i','ii','iii','iv') then w := upper(w);
    elsif w in ('a','b','c','d') and lower(prev) in ('nível','líder') then w := upper(w); end if;
    prev := w;
    if i=1 then w := upper(left(w,1))||substr(w,2); end if;
    o := o || case when i>1 then ' ' else '' end || w;
  end loop;
  return o; end $$;

-- cargo agrupado do portal (lojas); matriz usa o próprio cargo da folha
create or replace function public.rh_cargo_grupo(cf text, setor text) returns text language sql immutable as $$
  select case when coalesce(setor,'loja')<>'loja' then public.rh_fmt_cargo(cf)
    when public.rh_norm(cf) ~ 'GERENTE' then 'Gerente de loja'
    when public.rh_norm(cf) ~ 'LIDER|SUPERVISOR|CHEFE' then 'Líder de turno'
    when public.rh_norm(cf) ~ 'AUXILIAR DE COZINHA' then 'Auxiliar de cozinha'
    when public.rh_norm(cf) ~ 'COZINHEIRO' then 'Cozinheiro'
    when public.rh_norm(cf) ~ 'EXPEDIDOR|COORDENADOR' then 'Expedidor'
    else 'Estoque e apoio' end $$;

/* rh_importar(p): espelha as planilhas do RH. Chaves (todas opcionais):
   funcionarios: [{nome,status,contrato,loja,setor,cargo_folha,salario,vt,tipo_vt,plano,admissao,fim_exp}]
   destaques:    [{unidade,mes,nome}]
   vagas:        [{unidade,nome,situacao,ultimo_dia,area,turno,cargo,abertura,fechamento,prioridade,obs}]  (substitui a lista da unidade)
   recrutamento: [{unidade,semana,abertas,fechadas,entrevistas,testes,aprovados,admitidos,obs}]
   painel:       {unidade:{...números do painel da loja}}
   aplicar:      false = só mostra o que mudaria
   Pessoas que somem da planilha NÃO são desligadas: aparecem em "fora_da_planilha" para conferência. */
create or replace function public.rh_importar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  ap boolean := coalesce((p->>'aplicar')::boolean, true);
  e jsonb; c record; k text; cid bigint; lj text; st text; cf text; ch text[]; sal numeric; mg numeric;
  novos jsonb := '[]'; mud jsonb := '[]'; inat jsonb := '[]'; fora jsonb := '[]'; vist text[] := '{}';
  nd int := 0; nv int := 0; nr int := 0; na int := 0; un text;
begin
  if auth.uid() is not null and not gestor() then raise exception 'sem permissão'; end if;

  -- ---------- funcionários ----------
  for e in select * from jsonb_array_elements(coalesce(p->'funcionarios','[]')) loop
    k := rh_norm(e->>'nome'); if k='' then continue; end if; vist := vist || k;
    lj := nullif(e->>'loja',''); st := coalesce(nullif(e->>'setor',''),'loja'); cf := rh_fmt_cargo(e->>'cargo_folha');
    sal := nullif(e->>'salario','')::numeric;
    mg := case when e->>'contrato'='CLT' and sal is not null then round(sal*11/75,2) end;   -- margem de segurança: 14,67% do salário CLT
    select col.*, f.salario fsal, f.vt fvt, f.tipo_vt ftvt into c
      from colaboradores col left join colaboradores_folha f on f.colaborador_id=col.id
      where rh_norm(col.nome)=k order by (col.desligamento is null) desc, col.id desc limit 1;
    if not found then
      if coalesce(e->>'status','Ativo')<>'Ativo' then continue; end if;
      novos := novos || jsonb_build_object('nome',e->>'nome','unidade',coalesce(lj,st),'cargo',cf);
      if ap then
        insert into colaboradores(nome,cargo,cargo_folha,loja_id,setor,contrato,admissao,fim_experiencia,desempenho,potencial,demo)
          values (initcap(lower(regexp_replace(trim(e->>'nome'),'\s+',' ','g'))), rh_cargo_grupo(e->>'cargo_folha',st), cf, lj, st,
                  nullif(e->>'contrato',''), nullif(e->>'admissao','')::date,
                  case when nullif(e->>'fim_exp','')::date >= nullif(e->>'admissao','')::date then nullif(e->>'fim_exp','')::date end, 2, 2, false)
          returning id into cid;
        insert into colaboradores_folha(colaborador_id,salario,vt,tipo_vt,plano,margem,competencia,demo)
          values (cid, sal, nullif(e->>'vt','')::numeric, nullif(e->>'tipo_vt',''), nullif(nullif(e->>'plano','')::numeric,0), mg, to_char(current_date,'YYYY-MM'), false);
      end if;
      continue;
    end if;
    ch := '{}';
    if coalesce(lj,'-')<>coalesce(c.loja_id,'-') or (lj is null and st<>coalesce(c.setor,'')) then ch := ch || ('unidade: '||coalesce(c.loja_id,c.setor,'—')||' → '||coalesce(lj,st)); end if;
    if cf is not null and rh_norm(cf)<>rh_norm(c.cargo_folha) then ch := ch || ('cargo: '||coalesce(c.cargo_folha,'—')||' → '||cf); end if;
    if nullif(e->>'contrato','') is not null and e->>'contrato'<>coalesce(c.contrato,'') then ch := ch || ('contrato: '||coalesce(c.contrato,'—')||' → '||(e->>'contrato')); end if;
    if sal is not null and sal is distinct from c.fsal then ch := ch || ('salário: '||coalesce(c.fsal::text,'—')||' → '||sal); end if;
    if nullif(e->>'vt','') is not null and (e->>'vt')::numeric is distinct from coalesce(c.fvt,0) then ch := ch || ('VT: '||coalesce(c.fvt::text,'0')||' → '||(e->>'vt')); end if;
    if nullif(e->>'admissao','') is not null and (e->>'admissao')::date is distinct from c.admissao then ch := ch || ('admissão: '||coalesce(c.admissao::text,'—')||' → '||(e->>'admissao')); end if;
    if nullif(e->>'fim_exp','') is not null and (e->>'fim_exp')::date is distinct from c.fim_experiencia
       and (e->>'fim_exp')::date >= coalesce(nullif(e->>'admissao','')::date, c.admissao, '1900-01-01') then ch := ch || ('fim da experiência: '||coalesce(c.fim_experiencia::text,'—')||' → '||(e->>'fim_exp')); end if;
    if coalesce(e->>'status','Ativo')<>'Ativo' and c.desligamento is null then
      inat := inat || jsonb_build_object('nome',c.nome,'id',c.id);
      if ap then update colaboradores set desligamento=current_date, updated_at=now() where id=c.id; end if;
    end if;
    if array_length(ch,1)>0 then
      mud := mud || jsonb_build_object('nome',c.nome,'id',c.id,'mudou',to_jsonb(ch));
      if ap then
        update colaboradores set
          loja_id=lj, setor=st,
          cargo_folha=coalesce(cf,cargo_folha),
          cargo=case when cf is not null and rh_norm(cf)<>rh_norm(cargo_folha) or coalesce(lj,'-')<>coalesce(loja_id,'-') then rh_cargo_grupo(coalesce(e->>'cargo_folha',cargo_folha),st) else cargo end,
          contrato=coalesce(nullif(e->>'contrato',''),contrato),
          admissao=coalesce(nullif(e->>'admissao','')::date,admissao),
          fim_experiencia=case when nullif(e->>'fim_exp','')::date >= coalesce(nullif(e->>'admissao','')::date, admissao, '1900-01-01') then (e->>'fim_exp')::date else fim_experiencia end,
          updated_at=now()
        where id=c.id;
        insert into colaboradores_folha(colaborador_id,salario,vt,tipo_vt,plano,margem,competencia,demo)
          values (c.id, sal, nullif(e->>'vt','')::numeric, nullif(e->>'tipo_vt',''), nullif(nullif(e->>'plano','')::numeric,0), mg, to_char(current_date,'YYYY-MM'), false)
        on conflict (colaborador_id) do update set salario=coalesce(excluded.salario,colaboradores_folha.salario), vt=coalesce(excluded.vt,colaboradores_folha.vt),
          tipo_vt=coalesce(excluded.tipo_vt,colaboradores_folha.tipo_vt), plano=excluded.plano, margem=excluded.margem, competencia=excluded.competencia, updated_at=now();
      end if;
    end if;
  end loop;
  if jsonb_array_length(coalesce(p->'funcionarios','[]'))>0 then
    select coalesce(jsonb_agg(jsonb_build_object('nome',nome,'id',id,'unidade',coalesce(loja_id,setor)) order by nome),'[]') into fora
      from colaboradores where desligamento is null and not demo and not (rh_norm(nome) = any(vist));
  end if;

  -- ---------- destaques do mês ----------
  for e in select * from jsonb_array_elements(coalesce(p->'destaques','[]')) loop
    if coalesce(e->>'nome','')='' then continue; end if;
    un := e->>'unidade';
    if ap then
      insert into rh_destaques(unidade,loja_id,mes,nome,colaborador_id)
        values (un, nullif(un,'matriz'), e->>'mes', e->>'nome',
          (select id from colaboradores where rh_norm(nome) like rh_norm(split_part(e->>'nome',' ',1))||' %'
             and rh_norm(nome) like '% '||rh_norm(regexp_replace(e->>'nome','^.* ',''))||'%'
             and (loja_id is not distinct from nullif(un,'matriz')) order by desligamento nulls first limit 1))
      on conflict (unidade,mes) do update set nome=excluded.nome, colaborador_id=excluded.colaborador_id, importado_em=now();
    end if;
    nd := nd+1;
  end loop;

  -- ---------- vagas do RH (lista completa por unidade) e aviso prévio ----------
  if p ? 'vagas' then
    if ap then
      delete from rh_vagas_rh where unidade in (select distinct x->>'unidade' from jsonb_array_elements(p->'vagas') x);
      insert into rh_vagas_rh(unidade,loja_id,nome,situacao,ultimo_dia,area,turno,cargo,abertura,fechamento,prioridade,obs,ordem)
        select x->>'unidade', nullif(x->>'unidade','matriz'), nullif(trim(x->>'nome'),''), nullif(x->>'situacao',''), nullif(x->>'ultimo_dia','')::date,
               nullif(x->>'area',''), nullif(x->>'turno',''), nullif(trim(x->>'cargo'),''), nullif(x->>'abertura','')::date, nullif(x->>'fechamento','')::date,
               nullif(trim(x->>'prioridade'),''), nullif(trim(x->>'obs'),''), o::int
        from jsonb_array_elements(p->'vagas') with ordinality v(x,o);
      -- aviso prévio: quem está "Em aviso" na planilha de vagas ganha o último dia no cadastro
      update colaboradores cc set aviso_ultimo_dia = null where aviso_ultimo_dia is not null;
      update colaboradores cc set aviso_ultimo_dia = v.ultimo_dia
        from rh_vagas_rh v where v.situacao ilike 'em aviso' and v.ultimo_dia is not null and cc.desligamento is null
          and rh_norm(cc.nome) like rh_norm(split_part(v.nome,' ',1))||' %'
          and rh_norm(cc.nome) like '% '||rh_norm(regexp_replace(trim(v.nome),'^.* ',''))||'%'
          and cc.loja_id is not distinct from v.loja_id;
      get diagnostics na = row_count;
    end if;
    nv := jsonb_array_length(p->'vagas');
  end if;

  -- ---------- recrutamento semanal ----------
  for e in select * from jsonb_array_elements(coalesce(p->'recrutamento','[]')) loop
    if ap then
      insert into rh_recrutamento(unidade,loja_id,semana,abertas,fechadas,entrevistas,testes,aprovados,admitidos,obs)
        values (e->>'unidade', nullif(e->>'unidade','matriz'), (e->>'semana')::date, nullif(e->>'abertas','')::numeric::int, nullif(e->>'fechadas','')::numeric::int,
                nullif(e->>'entrevistas','')::numeric::int, nullif(e->>'testes','')::numeric::int, nullif(e->>'aprovados','')::numeric::int,
                nullif(e->>'admitidos','')::numeric::int, nullif(trim(e->>'obs'),''))
      on conflict (unidade,semana) do update set abertas=excluded.abertas, fechadas=excluded.fechadas, entrevistas=excluded.entrevistas,
        testes=excluded.testes, aprovados=excluded.aprovados, admitidos=excluded.admitidos, obs=excluded.obs, importado_em=now();
    end if;
    nr := nr+1;
  end loop;

  if ap then
    insert into config(chave,valor) values ('rh_planilha', jsonb_build_object('importado_em',now(),'painel',coalesce(p->'painel','{}')))
    on conflict (chave) do update set valor = config.valor || jsonb_build_object('importado_em',now()) ||
      case when p ? 'painel' then jsonb_build_object('painel',p->'painel') else '{}' end;
  end if;

  return jsonb_build_object('aplicado',ap,'novos',novos,'alterados',mud,'inativados',inat,'fora_da_planilha',fora,
    'destaques',nd,'vagas',nv,'em_aviso',na,'recrutamento_semanas',nr);
end $$;
revoke all on function public.rh_importar(jsonb) from public, anon;
grant execute on function public.rh_importar(jsonb) to authenticated;
