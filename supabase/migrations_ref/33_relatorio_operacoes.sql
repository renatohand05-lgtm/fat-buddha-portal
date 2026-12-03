-- 33 · Relatório semanal de operações (planilha do Lucas) dentro do portal
-- Tabelas: rel_semanas, rel_kpis, rel_ruptura_itens, log_operacoes
-- Função importar_relatorio(payload): recebe as abas da planilha como vieram do Google Sheets
-- (listas de linhas com os valores já formatados) e grava tudo; é idempotente (pode rodar todo dia).
-- Ocorrências do log que estão em aberto viram ações em planos_acao (origem 'reuniao').

-- ---------- planos de ação: ações da rede/gestão (sem loja) e origem do log ----------
alter table public.planos_acao alter column loja_id drop not null;
alter table public.planos_acao drop constraint if exists planos_acao_origem_check;
alter table public.planos_acao add constraint planos_acao_origem_check
  check (origem = any (array['visita','delivery','indicador','manual','google','vistoria','ifood','reuniao']));
alter table public.planos_acao add column if not exists escopo text;

-- ---------- utilitários de texto ----------
create or replace function public.rel_norm(t text) returns text language sql immutable set search_path to 'public' as $$
  select btrim(regexp_replace(lower(translate(coalesce(t,''),
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
    'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')),'[^a-z0-9]+',' ','g'))
$$;

-- nome/sigla de loja → id (null quando não é uma loja só)
create or replace function public.rel_loja(t text) returns text language plpgsql immutable set search_path to 'public' as $$
declare n text := ' '||public.rel_norm(t)||' '; h text[] := '{}';
begin
  if n ~ ' perdizes ' then h := h||'perdizes'::text; end if;
  if n ~ ' (brooklin|brooklyn|bk) ' then h := h||'brooklyn'::text; end if;
  if n ~ ' (vila mariana|vm) ' then h := h||'vilamariana'::text; end if;
  if n ~ ' (tatuape|tt) ' then h := h||'tatuape'::text; end if;
  if n ~ ' (butanta|bt|btt) ' then h := h||'butanta'::text; end if;
  if coalesce(array_length(h,1),0) = 1 then return h[1]; end if;
  return null;
end $$;

-- "R$ 1.222,95" / "9,91%" / "-R$ 430,91" / "14.55 min" / "1.463" → número
create or replace function public.rel_num(t text) returns numeric language plpgsql immutable set search_path to 'public' as $$
declare s text := btrim(coalesce(t,'')); neg boolean;
begin
  if s = '' then return null; end if;
  neg := s ~ '^\s*-';
  s := regexp_replace(s,'[^0-9,.]','','g');
  if s = '' then return null; end if;
  if s ~ ',' then s := replace(replace(s,'.',''),',','.');
  elsif s ~ '^\d{1,3}(\.\d{3})+$' then s := replace(s,'.','');
  end if;
  if s !~ '^\d+(\.\d+)?$' then return null; end if;
  return case when neg then -s::numeric else s::numeric end;
end $$;

-- "24/09/2026", "03/12", "Semana 3-9/08" → data (ano deduzido pela data de referência)
create or replace function public.rel_data(t text, ref date) returns date language plpgsql immutable set search_path to 'public' as $$
declare m text[]; d int; mo int; y int;
begin
  m := regexp_match(coalesce(t,''),'^\s*semana\s+(\d{1,2})\s*[-–a]\s*\d{1,2}\s*/\s*(\d{1,2})','i');
  if m is null then m := regexp_match(coalesce(t,''),'^\s*(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?'); end if;
  if m is null then return null; end if;
  d := m[1]::int; mo := m[2]::int;
  if array_length(m,1) >= 3 and m[3] is not null then y := m[3]::int; if y < 100 then y := y + 2000; end if;
  else y := extract(year from ref)::int; if mo > extract(month from ref)::int + 1 then y := y - 1; end if;
  end if;
  return make_date(y, mo, d);
exception when others then return null;
end $$;

-- texto do log que pede ação (verbo/pendência/pergunta) — notas puramente informativas ficam só no log
create or replace function public.rel_acionavel(t text) returns boolean language sql immutable set search_path to 'public' as $f$
  select coalesce(t,'') ~ '\?' or (' '||public.rel_norm(t)||' ') ~ ' (pendente|pendencia|solicitar|checar|verificar|falar|pedir|cobrar|aguardando|aguardo|pressionar|precionar|marcar|definir|acompanhar|abrir vaga|confirmar|questionar|alinhar|trazer|fazer|criar|enviar|comprar|contratar|desenvolver|resolver|tomar acao|implantar|implementar|validar|precisa|urgente|urgencia|orcamento|orcar|ver com|ver se|prazo|acelerar|cobranca|analisar|estudar|propor|substituir|padronizar|programar|testar|aplicar|retorno|esperando|consultar|anunciar|atualizar|avisar|adicionar|colocar|mudar|instalar|instalacao|consertar|concertar|averiguar|ainda nao|semana que vem|segunda feira|terca feira|quarta feira|quinta feira|sexta feira|amanha|a definir) '
$f$;

-- ---------- tabelas ----------
create table if not exists public.rel_semanas(
  semana date primary key,
  fim date not null,
  versao text,
  arquivo_id text,
  arquivo_nome text,
  arquivo_modificado timestamptz,
  importado_em timestamptz not null default now()
);
create table if not exists public.rel_kpis(
  semana date not null references public.rel_semanas(semana) on delete cascade,
  grupo text not null,            -- kpi | vendas | qualidade | ruptura
  indicador text not null,
  loja text not null,             -- id da loja ou 'rede'
  ordem int not null default 0,
  unidade text,
  valor numeric,
  texto text,
  anterior numeric,
  meta numeric,
  meta_txt text,
  sentido text not null default 'menor' check (sentido in ('menor','maior')),
  obs text,
  primary key (semana, grupo, indicador, loja)
);
create table if not exists public.rel_ruptura_itens(
  id bigserial primary key,
  semana date not null references public.rel_semanas(semana) on delete cascade,
  loja_id text not null,
  giro text, item text not null, status text, pausas int, janelas text, dias_txt text, dias int,
  perda_un numeric, perda_rs numeric
);
create index if not exists rel_ruptura_itens_sem on public.rel_ruptura_itens(semana);
create table if not exists public.log_operacoes(
  id bigserial primary key,
  chave text not null unique,
  data date,
  escopo text,
  loja_id text references public.lojas(id) on delete set null,
  descricao text not null,
  gravidade text,
  status_planilha text,
  recorrente boolean,
  acao_resp text,
  resolvido boolean not null default false,
  plano_id bigint references public.planos_acao(id) on delete set null,
  plano_dispensado boolean not null default false,   -- ação excluída no portal: não recriar
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists log_operacoes_txt on public.log_operacoes (left(public.rel_norm(descricao),60));
-- o mesmo assunto repetido em outra semana (às vezes sem a loja, ou com "Pendências semana passada")
-- é a mesma ocorrência: reaproveita a chave existente para o ON CONFLICT atualizar em vez de duplicar
create or replace function public.tg_log_chave() returns trigger language plpgsql set search_path to 'public' as $$
declare k text;
begin
  select l.chave into k from public.log_operacoes l
   where left(public.rel_norm(l.descricao),60) = left(public.rel_norm(new.descricao),60)
     and (l.loja_id is not distinct from new.loja_id or new.loja_id is null or l.loja_id is null)
   order by l.id limit 1;
  if k is not null then new.chave := k; end if;
  return new;
end $$;
drop trigger if exists trg_log_chave on public.log_operacoes;
create trigger trg_log_chave before insert on public.log_operacoes for each row execute function public.tg_log_chave();

alter table public.rel_semanas enable row level security;
alter table public.rel_kpis enable row level security;
alter table public.rel_ruptura_itens enable row level security;
alter table public.log_operacoes enable row level security;

drop policy if exists sel on public.rel_semanas;
create policy sel on public.rel_semanas for select using (coalesce(public.meu_papel() <> 'colaborador', false));
drop policy if exists ges on public.rel_semanas;
create policy ges on public.rel_semanas for all using (public.gestor()) with check (public.gestor());

drop policy if exists sel on public.rel_kpis;
create policy sel on public.rel_kpis for select using (public.ve_tudo() or (loja <> 'rede' and coalesce(public.meu_papel() <> 'colaborador', false) and public.pode_ver(loja)));
drop policy if exists ges on public.rel_kpis;
create policy ges on public.rel_kpis for all using (public.gestor()) with check (public.gestor());

drop policy if exists sel on public.rel_ruptura_itens;
create policy sel on public.rel_ruptura_itens for select using (public.ve_tudo() or (coalesce(public.meu_papel() <> 'colaborador', false) and public.pode_ver(loja_id)));
drop policy if exists ges on public.rel_ruptura_itens;
create policy ges on public.rel_ruptura_itens for all using (public.gestor()) with check (public.gestor());

drop policy if exists sel on public.log_operacoes;
create policy sel on public.log_operacoes for select using (public.ve_tudo() or (loja_id is not null and coalesce(public.meu_papel() <> 'colaborador', false) and public.pode_ver(loja_id)));
drop policy if exists ges on public.log_operacoes;
create policy ges on public.log_operacoes for all using (public.gestor()) with check (public.gestor());

-- ação excluída no portal não volta na próxima leitura da planilha
create or replace function public.tg_plano_dispensa() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin update public.log_operacoes set plano_dispensado = true where plano_id = old.id; return old; end $$;
drop trigger if exists trg_plano_dispensa on public.planos_acao;
create trigger trg_plano_dispensa before delete on public.planos_acao for each row execute function public.tg_plano_dispensa();

-- ---------- importação ----------
create or replace function public.importar_relatorio(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  v_nome text := coalesce(p->'arquivo'->>'nome','');
  m text[]; ini date; fim date; y int; sem date; ant date;
  rows jsonb; r jsonb; hdr jsonb; i int; j int; o int; jm int; n int;
  h text; lj text; ind text; sec text; c0 text;
  jc int; jp int; ju int;
  q_k int := 0; q_v int := 0; q_q int := 0; q_r int := 0; q_ri int := 0; q_ln int := 0; q_la int := 0; q_pc int := 0; q_pf int := 0;
  -- log
  cur date; d date; descr text; esc_ text; st text; grav text; rec boolean; acao text; okm boolean; ch text; res boolean;
  v_id bigint; v_plano bigint; v_disp boolean; v_novo boolean; pid bigint; ldata date;
  cfgv jsonb;
  -- ruptura
  ix_it int; ix_pa int; ix_di int; ix_pr int; ix_gmv int; ix_ka int; ix_kt int;
begin
  if auth.uid() is not null and not public.gestor() then raise exception 'Sem permissão para importar o relatório.'; end if;
  perform set_config('fb.tr','1',true);   -- sem histórico linha a linha na importação

  -- semana do relatório: campo "semana", nome do arquivo (_2311_2911_) ou título do dashboard (23/11–29/11)
  ini := nullif(p->>'semana','')::date; fim := nullif(p->>'fim','')::date;
  if ini is null then
    m := regexp_match(v_nome,'_(\d{2})(\d{2})_(\d{2})(\d{2})');
    if m is null then m := regexp_match(coalesce(p->'kpi'->0->>0,''),'(\d{1,2})/(\d{1,2})\s*[–-]\s*(\d{1,2})/(\d{1,2})'); end if;
    if m is null then raise exception 'Não consegui identificar a semana do relatório.'; end if;
    y := extract(year from (now() at time zone 'America/Sao_Paulo'))::int;
    fim := make_date(y, m[4]::int, m[3]::int);
    if fim > current_date + 14 then fim := make_date(y-1, m[4]::int, m[3]::int); end if;
    ini := make_date(extract(year from fim)::int - case when m[2]::int > m[4]::int then 1 else 0 end, m[2]::int, m[1]::int);
  end if;
  if fim is null then fim := ini + 6; end if;
  sem := ini;
  insert into rel_semanas(semana,fim,versao,arquivo_id,arquivo_nome,arquivo_modificado,importado_em)
  values (sem, fim, (regexp_match(v_nome,'_v(\d+)'))[1], p->'arquivo'->>'id', nullif(v_nome,''), nullif(p->'arquivo'->>'modificado','')::timestamptz, now())
  on conflict (semana) do update set fim=excluded.fim,
    versao=coalesce(excluded.versao,rel_semanas.versao), arquivo_id=coalesce(excluded.arquivo_id,rel_semanas.arquivo_id),
    arquivo_nome=coalesce(excluded.arquivo_nome,rel_semanas.arquivo_nome),
    arquivo_modificado=coalesce(excluded.arquivo_modificado,rel_semanas.arquivo_modificado), importado_em=now();
  select max(semana) into ant from rel_semanas where semana < sem;

  -- ===== Dashboard de KPI =====
  if jsonb_typeof(p->'kpi') = 'array' then
    rows := p->'kpi'; hdr := null; o := 0;
    for i in 0 .. jsonb_array_length(rows)-1 loop
      r := rows->i; c0 := btrim(coalesce(r->>0,''));
      if hdr is null then
        if c0 = 'Indicador' and jsonb_array_length(r) > 3 then
          hdr := r; jm := null;
          for j in 0 .. jsonb_array_length(hdr)-1 loop if btrim(coalesce(hdr->>j,'')) ~* '^meta' then jm := j; end if; end loop;
        end if;
        continue;
      end if;
      exit when c0 = '' or c0 ~* '^(dica|f[oó]rmulas)';
      o := o + 1;
      for j in 2 .. jsonb_array_length(hdr)-1 loop
        h := btrim(coalesce(hdr->>j,''));
        continue when h ~* '^meta' or h = '';
        lj := case when h ~* '^rede' then 'rede' else rel_loja(h) end;
        continue when lj is null;
        insert into rel_kpis(semana,grupo,indicador,loja,ordem,unidade,valor,texto,meta,meta_txt,sentido)
        values (sem,'kpi',c0,lj,o,nullif(btrim(r->>1),''),rel_num(r->>j),nullif(btrim(coalesce(r->>j,'')),''),
                case when jm is not null then rel_num(r->>jm) end, case when jm is not null then nullif(btrim(coalesce(r->>jm,'')),'') end,
                case when c0 ~* '(avalia|nota|resposta|online)' then 'maior' else 'menor' end)
        on conflict (semana, grupo, indicador, loja) do update set ordem = excluded.ordem, unidade = excluded.unidade,
          valor = excluded.valor, texto = excluded.texto, meta = excluded.meta, meta_txt = excluded.meta_txt, sentido = excluded.sentido;
        q_k := q_k + 1;
      end loop;
    end loop;
  end if;

  -- ===== Comparativo Colibri (faturamento e pedidos) =====
  if jsonb_typeof(p->'colibri') = 'array' then
    rows := p->'colibri'; sec := null; jc := null; jp := null;
    delete from rel_kpis where semana = sem and grupo = 'vendas';
    for i in 0 .. jsonb_array_length(rows)-1 loop
      r := rows->i; c0 := btrim(coalesce(r->>0,''));
      if c0 ~* '^\d+\.\s*faturamento por loja' then sec := 'Faturamento'; jc := null; continue; end if;
      if c0 ~* '^\d+\.\s*n.{0,3}\s*de pedidos' then sec := 'Pedidos'; jc := null; continue; end if;
      if c0 ~* '^\d+\.' then sec := null; continue; end if;
      continue when sec is null;
      if c0 = 'Loja' then
        for j in 1 .. jsonb_array_length(r)-1 loop
          if r->>j ~* '^passada' then jc := j; elsif r->>j ~* '^retrasada' then jp := j; end if;
        end loop;
        continue;
      end if;
      if c0 = '' then sec := null; continue; end if;
      continue when jc is null;
      lj := case when c0 ~* '^total' then 'rede' else rel_loja(c0) end;
      continue when lj is null;
      insert into rel_kpis(semana,grupo,indicador,loja,ordem,unidade,valor,anterior,sentido)
      values (sem,'vendas',sec,lj,case when sec='Faturamento' then 1 else 2 end,case when sec='Faturamento' then 'R$' else 'pedidos' end,
              rel_num(r->>jc), case when jp is not null then rel_num(r->>jp) end,'maior')
      on conflict (semana,grupo,indicador,loja) do update set valor=excluded.valor, anterior=excluded.anterior;
      q_v := q_v + 1;
    end loop;
    insert into rel_kpis(semana,grupo,indicador,loja,ordem,unidade,valor,anterior,sentido)
    select f.semana,'vendas','Ticket médio',f.loja,3,'R$', round(f.valor/nullif(pd.valor,0),2), round(f.anterior/nullif(pd.anterior,0),2),'maior'
    from rel_kpis f join rel_kpis pd on pd.semana=f.semana and pd.grupo='vendas' and pd.indicador='Pedidos' and pd.loja=f.loja
    where f.semana=sem and f.grupo='vendas' and f.indicador='Faturamento'
    on conflict (semana,grupo,indicador,loja) do update set valor=excluded.valor, anterior=excluded.anterior;
  end if;

  -- ===== Painel de Qualidade =====
  if jsonb_typeof(p->'qualidade') = 'array' then
    rows := p->'qualidade'; sec := null; hdr := null;
    delete from rel_kpis where semana = sem and grupo = 'qualidade';
    for i in 0 .. jsonb_array_length(rows)-1 loop
      r := rows->i; c0 := btrim(coalesce(r->>0,''));
      if c0 = 'Loja' and r->>1 ~* '^chamados' then
        hdr := r; sec := case when exists (select 1 from jsonb_array_elements_text(r) e where e ~* '^total do b') then 'bonus' else 'qual' end;
        continue;
      end if;
      if c0 = '' then sec := null; continue; end if;
      continue when sec is null;
      lj := rel_loja(c0); continue when lj is null;
      if sec = 'qual' then
        for j in 1 .. least(4, jsonb_array_length(hdr)-1) loop
          h := btrim(hdr->>j);
          insert into rel_kpis(semana,grupo,indicador,loja,ordem,unidade,valor,texto,meta,meta_txt,sentido,obs)
          values (sem,'qualidade',h,lj,j,'%',rel_num(r->>j),nullif(btrim(coalesce(r->>j,'')),''),
                  case when h ~* 'chamados' then 2.5 when h ~* 'cancel' then 1.0 when h ~* 'resposta' then 100 when h ~* 'online' then 95 end,
                  case when h ~* 'chamados' then '≤ 2,5%' when h ~* 'cancel' then '≤ 1,0%' when h ~* 'resposta' then '100%' when h ~* 'online' then '≥ 95%' end,
                  case when h ~* '(resposta|online)' then 'maior' else 'menor' end,
                  case when j = 1 then nullif(btrim(coalesce(r->>5,'')),'') end)
          on conflict do nothing;
          q_q := q_q + 1;
        end loop;
      else
        jm := null;
        for j in 1 .. jsonb_array_length(hdr)-1 loop if hdr->>j ~* '^total do b' then jm := j; end if; end loop;
        if jm is not null then
          insert into rel_kpis(semana,grupo,indicador,loja,ordem,unidade,valor,texto,meta,meta_txt,sentido)
          values (sem,'qualidade','Bônus de qualidade',lj,5,'R$',rel_num(r->>jm),nullif(btrim(coalesce(r->>jm,'')),''),300,'+R$ 300','maior')
          on conflict do nothing;
          q_q := q_q + 1;
        end if;
      end if;
    end loop;
  end if;

  -- ===== Ruptura iFood =====
  if jsonb_typeof(p->'ruptura') = 'array' then
    rows := p->'ruptura'; sec := null;
    for i in 0 .. jsonb_array_length(rows)-1 loop
      r := rows->i; c0 := btrim(coalesce(r->>0,''));
      if c0 = 'Loja' and r->>1 ~* '^itens analisados' then
        sec := 'resumo'; ix_it:=null; ix_pa:=null; ix_di:=null; ix_pr:=null; ix_gmv:=null; ix_ka:=null; ix_kt:=null;
        for j in 1 .. jsonb_array_length(r)-1 loop
          h := r->>j;
          if h ~* '^itens com ruptura' then ix_it := j; elsif h ~* '^pausas' then ix_pa := j; elsif h ~* '^dias-item' then ix_di := j;
          elsif h ~* '^perda estimada \(r' then ix_pr := j; elsif h ~* '^gmv' then ix_gmv := j;
          elsif h ~* 'giro alto \(kpi' then ix_ka := j; elsif h ~* 'total \(refer' then ix_kt := j; end if;
        end loop;
        delete from rel_kpis where semana = sem and grupo = 'ruptura';
        continue;
      end if;
      if c0 = 'Loja' and r->>1 = 'Giro' and r->>2 = 'Item' then
        sec := 'itens'; delete from rel_ruptura_itens where semana = sem; continue;
      end if;
      if sec = 'resumo' then
        if c0 = '' or c0 ~* '^"?o kpi' then sec := null; continue; end if;
        lj := case when c0 ~* '^rede' then 'rede' else rel_loja(c0) end; continue when lj is null;
        insert into rel_kpis(semana,grupo,indicador,loja,ordem,unidade,valor,texto,sentido) values
          (sem,'ruptura','Perda estimada',lj,1,'R$',rel_num(r->>ix_pr),null,'menor'),
          (sem,'ruptura','% do GMV (total)',lj,2,'%',rel_num(r->>ix_kt),null,'menor'),
          (sem,'ruptura','% do GMV (giro alto)',lj,3,'%',rel_num(r->>ix_ka),null,'menor'),
          (sem,'ruptura','Itens com ruptura',lj,4,'itens',rel_num((regexp_match(coalesce(r->>ix_it,''),'^\s*(\d+)'))[1]),nullif(btrim(coalesce(r->>ix_it,'')),''),'menor'),
          (sem,'ruptura','Pausas',lj,5,'pausas',rel_num(r->>ix_pa),null,'menor'),
          (sem,'ruptura','GMV iFood',lj,6,'R$',rel_num(r->>ix_gmv),null,'maior')
        on conflict do nothing;
        q_r := q_r + 6;
      elsif sec = 'itens' then
        continue when coalesce(r->>1,'') !~* '^(alto|m[eé]dio|baixo)$';
        lj := rel_loja(c0); continue when lj is null;
        insert into rel_ruptura_itens(semana,loja_id,giro,item,status,pausas,janelas,dias_txt,dias,perda_un,perda_rs)
        values (sem,lj,r->>1,btrim(r->>2),nullif(btrim(coalesce(r->>3,'')),''),rel_num(r->>4)::int,nullif(r->>5,''),nullif(r->>6,''),rel_num(r->>7)::int,rel_num(r->>8),rel_num(r->>9));
        q_ri := q_ri + 1;
      end if;
    end loop;
  end if;

  -- valor da semana anterior (quando já importada) para comparar
  if ant is not null then
    update rel_kpis k set anterior = a.valor from rel_kpis a
    where k.semana = sem and k.anterior is null and a.semana = ant and a.grupo = k.grupo and a.indicador = k.indicador and a.loja = k.loja;
  end if;

  -- ===== Log de Ocorrências =====
  if jsonb_typeof(p->'log') = 'array' then
    rows := p->'log'; cur := null;
    for i in 0 .. jsonb_array_length(rows)-1 loop
      r := rows->i; c0 := btrim(coalesce(r->>0,''));
      continue when c0 = 'Data' or c0 ~* '^(log de ocorr|registre na hora)';
      d := rel_data(c0, fim); if d is not null then cur := d; end if;
      descr := btrim(coalesce(r->>2,''));
      continue when descr = '' or length(descr) < 4;
      esc_ := nullif(btrim(coalesce(r->>1,'')),'');
      st := case when btrim(coalesce(r->>4,'')) in ('Em aberto','Em andamento','Resolvido') then btrim(r->>4) end;
      grav := case when btrim(coalesce(r->>3,'')) in ('Alta','Média','Baixa') then btrim(r->>3) end;
      rec := case when coalesce(r->>5,'') ~* '^\s*s' then true when coalesce(r->>5,'') ~* '^\s*n' then false end;
      acao := nullif(btrim(coalesce(r->>6,'')),'');
      okm := descr ~* '(-\s*ok+\M|[\s.]ok+[\s.!]*$|okk+|\mfinalizad|\mconclu[ií]d|\mfoi feit|\mresolvid[oa]\M|-\s*feit[oa]\.?\s*$)';
      res := coalesce(st = 'Resolvido', false) or okm;
      lj := rel_loja(esc_);
      ch := md5(rel_norm(esc_)||'|'||left(rel_norm(descr),60));
      ldata := coalesce(cur, fim);
      insert into log_operacoes(chave,data,escopo,loja_id,descricao,gravidade,status_planilha,recorrente,acao_resp,resolvido)
      values (ch,ldata,esc_,lj,descr,grav,st,rec,acao,res)
      on conflict (chave) do update set descricao=excluded.descricao,
        gravidade=coalesce(excluded.gravidade,log_operacoes.gravidade),
        status_planilha=coalesce(excluded.status_planilha,log_operacoes.status_planilha),
        recorrente=coalesce(excluded.recorrente,log_operacoes.recorrente),
        acao_resp=coalesce(excluded.acao_resp,log_operacoes.acao_resp),
        resolvido=excluded.resolvido or log_operacoes.resolvido, atualizado_em=now(),
        data=greatest(coalesce(log_operacoes.data,excluded.data),excluded.data)
      returning id, plano_id, (xmax = 0) into v_id, v_plano, v_novo;
      if v_novo then q_ln := q_ln + 1; else q_la := q_la + 1; end if;
      select data, resolvido, plano_dispensado into ldata, res, v_disp from log_operacoes where id = v_id;
      -- vira ação: em aberto/andamento na planilha, ou sem status mas citado nas últimas 5 semanas
      if v_plano is null and not res and not v_disp
         and ldata >= current_date - 35 and (st in ('Em aberto','Em andamento') or (st is null and rel_acionavel(descr))) then
        insert into planos_acao(loja_id,origem,problema,secao,escopo,acao,prioridade,status,obs,created_at)
        values (lj,'reuniao',left(descr,700),'Log de ocorrências',case when lj is null then esc_ end,acao,
                coalesce(grav,'Média'), case when st = 'Em andamento' then 'Em andamento' else 'Pendente' end,
                'Registrado no log em '||to_char(ldata,'DD/MM/YYYY')||coalesce(' · '||esc_,'')||case when rec then ' · recorrente' else '' end,
                ldata::timestamp at time zone 'America/Sao_Paulo')
        returning id into pid;
        update log_operacoes set plano_id = pid where id = v_id;
        q_pc := q_pc + 1;
      elsif v_plano is not null and res then
        update planos_acao set status='Concluído', evidencia=coalesce(evidencia,'Marcado como resolvido no log de ocorrências')
        where id = v_plano and status not in ('Concluído','Cancelado');
        get diagnostics n = row_count; q_pf := q_pf + n;
      elsif v_plano is not null and st = 'Em andamento' then
        update planos_acao set status='Em andamento' where id = v_plano and status = 'Pendente';
      end if;
    end loop;
    -- ponteiro para a leitura diária (só as últimas linhas do log)
    if p ? 'log_inicio' then
      select valor into cfgv from config where chave = 'relatorio_operacoes';
      insert into config(chave,valor) values ('relatorio_operacoes',
        coalesce(cfgv,'{}'::jsonb) || jsonb_build_object('log_ultima_linha', (p->>'log_inicio')::int + jsonb_array_length(rows) - 1))
      on conflict (chave) do update set valor = excluded.valor;
    end if;
  end if;

  select valor into cfgv from config where chave = 'relatorio_operacoes';
  insert into config(chave,valor) values ('relatorio_operacoes',
    coalesce(cfgv,'{}'::jsonb) || jsonb_build_object('ultima_importacao', now(), 'ultima_semana', sem,
      'planilha_id', coalesce(p->'arquivo'->>'id', cfgv->>'planilha_id'), 'arquivo_nome', coalesce(nullif(v_nome,''), cfgv->>'arquivo_nome')))
  on conflict (chave) do update set valor = excluded.valor;

  -- P.A. da semana e abas flash (função da migração 34)
  return jsonb_build_object('abas', rel_importar_abas(sem, p), 'semana',sem,'fim',fim,'kpis',q_k,'vendas',q_v,'qualidade',q_q,'ruptura',q_r,'ruptura_itens',q_ri,
    'log_novos',q_ln,'log_atualizados',q_la,'planos_criados',q_pc,'planos_concluidos',q_pf);
end $$;
revoke all on function public.importar_relatorio(jsonb) from public, anon;
grant execute on function public.importar_relatorio(jsonb) to authenticated;
