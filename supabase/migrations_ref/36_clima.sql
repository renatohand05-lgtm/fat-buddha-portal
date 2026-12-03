-- 36 · Clima nas lojas (topo do Painel operacional)
-- Coordenadas das lojas (perfil do Google; Tatuapé sem perfil: centro do bairro, aproximado)
alter table public.lojas add column if not exists lat numeric, add column if not exists lng numeric;
update public.lojas set lat = -23.6088079, lng = -46.6916029 where id = 'brooklyn' and lat is null;
update public.lojas set lat = -23.536948,  lng = -46.6642166 where id = 'perdizes' and lat is null;
update public.lojas set lat = -23.5787593, lng = -46.619919  where id = 'vilamariana' and lat is null;
update public.lojas set lat = -23.5405,    lng = -46.5760    where id = 'tatuape' and lat is null;
update public.lojas set lat = -23.5700904, lng = -46.7064927 where id = 'butanta' and lat is null;

create table if not exists public.clima_cache(
  chave text primary key,
  dados jsonb not null,
  atualizado_em timestamptz not null default now()
);
alter table public.clima_cache enable row level security;
drop policy if exists sel on public.clima_cache;
create policy sel on public.clima_cache for select using (public.meu_papel() is not null);

-- token do agendamento e leitura a cada 30 minutos (função clima)
insert into public.cron_tokens(chave, valor) values ('clima', replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','')) on conflict (chave) do nothing;
select cron.unschedule('clima') where exists (select 1 from cron.job where jobname = 'clima');
select cron.schedule('clima', '*/30 * * * *', $c$
  select net.http_post(
    url := 'https://akcbpjlsfarcfzmtkdle.supabase.co/functions/v1/clima',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select valor from public.cron_tokens where chave='clima')),
    body := '{"acao":"atualizar"}'::jsonb)
$c$);
