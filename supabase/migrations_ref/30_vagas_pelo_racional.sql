-- 30 · vagas da rede passam a seguir o racional de escalas (quadro ideal), não as posições abertas da escala 5x2
alter table public.vagas drop constraint if exists vagas_origem_check;
alter table public.vagas add constraint vagas_origem_check check (origem in ('escala5x2','racional'));
create or replace function public.tg_escala_vagas() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if exists (select 1 from public.config where chave = 'escala_racional' and not coalesce((valor->>'vagas_pela_escala')::boolean, false)) then return null; end if;
  perform public.vagas_da_escala();
  return null;
end $$;
-- dados aplicados em 01/12/2026: 34 vagas automáticas da escala canceladas; 18 posições do racional abertas
-- (cozinha 15 como auxiliar de cozinha + liderança 3); quadro_previsto alinhado ao quadro ideal da planilha.
