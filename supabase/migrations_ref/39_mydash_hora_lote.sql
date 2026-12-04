-- 39: carga manual em lote do hora a hora do MyDash (usada no backfill de set–nov/2026)
-- p: [[loja, data, hora_inicial, v, v, ...], ...]  (um valor por hora consecutiva a partir da hora inicial; zeros são ignorados)
CREATE OR REPLACE FUNCTION public.mydash_hora_lote(p jsonb)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select mydash_importar(jsonb_build_object('hora', (
    select jsonb_agg(jsonb_build_object('l', e->>0, 'd', e->>1, 'h',
      (select jsonb_agg(jsonb_build_array(((e->>2)::int + i - 4) % 24, v)) from jsonb_array_elements(e) with ordinality x(v,i) where i >= 4 and v::text <> '0')))
    from jsonb_array_elements(p) e)));
$function$;
