-- 65: políticas com as funções de papel em (select ...) (avaliadas uma vez por consulta) e carga do portal em uma chamada
do $$
declare r record; q text; w text; cmd text;
begin
  for r in select * from pg_policies where schemaname='public' loop
    q := r.qual; w := r.with_check;
    if q is not null then q := regexp_replace(q, '(?<![Ss][Ee][Ll][Ee][Cc][Tt] )\m(ve_tudo|gestor|meu_papel)\(\)', '(select \1())', 'g'); end if;
    if w is not null then w := regexp_replace(w, '(?<![Ss][Ee][Ll][Ee][Cc][Tt] )\m(ve_tudo|gestor|meu_papel)\(\)', '(select \1())', 'g'); end if;
    if q is distinct from r.qual or w is distinct from r.with_check then
      cmd := format('alter policy %I on public.%I', r.policyname, r.tablename);
      if q is not null then cmd := cmd || ' using (' || q || ')'; end if;
      if w is not null then cmd := cmd || ' with check (' || w || ')'; end if;
      execute cmd;
    end if;
  end loop;
end $$;

create or replace function public.portal_carga(p_tabs text[])
returns jsonb language plpgsql stable security invoker set search_path to 'public' as $$
declare t text; out jsonb := '{}'::jsonb; j jsonb;
  ok constant text[] := array['lojas','config','metas','metas_vendas','dre_premissas_loja','vendas_diarias','vendas_hora_mes','indicadores_mensais','cmv_contagens','cmv_mes','estoque_cc','rupturas','dre_lancamentos','orc_cenarios','expansao','colaboradores','colaboradores_folha','quadro_previsto','vagas','lideranca','rh_movimentos','ocorrencias','avaliacoes_gerentes','visitas_qualidade','vistorias_operacao','delivery_checklists','planos_acao','ninebox_historico','alertas','alertas_lidos','ifood_diario','notas_fiscais','itens_controle','producao_padrao','nf_regras','contagens_estoque','feriados','google_notas','google_reviews','ifood_comentarios','escalas','escala_linhas','rel_semanas','rel_kpis','rel_ruptura_itens','log_operacoes','rel_vendas_dia','rh_destaques','rh_vagas_rh','rh_recrutamento'];
begin
  foreach t in array p_tabs loop
    if t = any(ok) then
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into j;
      out := out || jsonb_build_object(t, j);
    end if;
  end loop;
  return out;
end $$;
revoke all on function public.portal_carga(text[]) from public, anon;
grant execute on function public.portal_carga(text[]) to authenticated;
