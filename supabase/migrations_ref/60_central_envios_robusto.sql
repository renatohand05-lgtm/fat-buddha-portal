-- Requerimento Lojas: importação sem perder linhas
-- 1) produto repetido na mesma aba (dois lotes em linhas separadas) é somado, não descartado
-- 2) data da aba digitada errada (ex.: "02/10/2026" numa aba de 02/12) é corrigida pelo lote mais novo (códigos XXXddmmaa):
--    se o lote é posterior à data da aba, usa o mesmo dia no mês do lote (ou no mês seguinte)
create or replace function public.lote_data(t text) returns date language plpgsql immutable as $f$
begin return to_date(t, 'DDMMYY'); exception when others then return null; end $f$;

create or replace function public.central_envios_importar(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare a jsonb; n int := 0; k int; d date; mx date;
begin
  if auth.uid() is not null and not gestor() then raise exception 'sem permissão'; end if;
  for a in select * from jsonb_array_elements(coalesce(p->'abas','[]'::jsonb)) loop
    d := (a->>'data')::date;
    select max(lote_data(m[1])) into mx
      from jsonb_array_elements(a->'itens') i, regexp_matches(coalesce(i->>4,''), '[A-Za-z]{2,4}\s*([0-3][0-9][01][0-9][2-3][0-9])', 'g') m
      where lote_data(m[1]) between d - 120 and current_date + 7;
    if mx is not null and mx > d + 3 then
      d := make_date(extract(year from mx)::int, extract(month from mx)::int, least(extract(day from d)::int, 28));
      if d < mx then d := (d + interval '1 month')::date; end if;
    end if;
    delete from central_envios where loja_id = a->>'l' and aba = a->>'aba';
    insert into central_envios(loja_id, data, aba, secao, produto, embalagem, enviado, lote, recebido)
    select a->>'l', d, a->>'aba', min(i->>0), i->>1, min(i->>2), sum(nullif(i->>3,'')::numeric),
           string_agg(nullif(i->>4,''), ' / '), string_agg(nullif(i->>5,''), ' / ')
    from jsonb_array_elements(a->'itens') i where coalesce(i->>1,'') <> ''
    group by i->>1;
    get diagnostics k = row_count; n := n + k;
  end loop;
  insert into config(chave, valor) values ('central_envios', jsonb_build_object('atualizado_em', now()))
  on conflict (chave) do update set valor = config.valor || jsonb_build_object('atualizado_em', now());
  return jsonb_build_object('linhas', n);
end $function$;
