-- Calendário de feriados e datas fortes (usado na Escala, no Painel e em Vendas).
-- tipo: nacional | estadual | municipal | facultativo | vespera | comemorativa | loja (data cadastrada pela gestão)
-- loja_id vazio = vale para todas as lojas.
create table if not exists public.feriados (
  id bigserial primary key,
  data date not null,
  nome text not null,
  tipo text not null default 'nacional' check (tipo in ('nacional','estadual','municipal','facultativo','vespera','comemorativa','loja')),
  loja_id text references public.lojas(id) on delete cascade,
  obs text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create unique index if not exists feriados_uk on public.feriados (data, nome, coalesce(loja_id,''));
alter table public.feriados enable row level security;
drop policy if exists fer_sel on public.feriados;
create policy fer_sel on public.feriados for select to authenticated using (loja_id is null or public.pode_ver(loja_id));
drop policy if exists fer_ins on public.feriados;
create policy fer_ins on public.feriados for insert to authenticated with check (public.gestor());
drop policy if exists fer_upd on public.feriados;
create policy fer_upd on public.feriados for update to authenticated using (public.gestor()) with check (public.gestor());
drop policy if exists fer_del on public.feriados;
create policy fer_del on public.feriados for delete to authenticated using (public.gestor());

insert into public.feriados (data,nome,tipo) values
-- 2025 (para comparar com o histórico)
('2025-01-01','Confraternização Universal','nacional'),('2025-01-25','Aniversário de São Paulo','municipal'),
('2025-03-03','Carnaval (segunda)','facultativo'),('2025-03-04','Carnaval','facultativo'),('2025-04-18','Sexta-feira Santa','nacional'),
('2025-04-20','Páscoa','comemorativa'),('2025-04-21','Tiradentes','nacional'),('2025-05-01','Dia do Trabalho','nacional'),
('2025-05-11','Dia das Mães','comemorativa'),('2025-06-12','Dia dos Namorados','comemorativa'),('2025-06-19','Corpus Christi','municipal'),
('2025-07-09','Revolução Constitucionalista','estadual'),('2025-08-10','Dia dos Pais','comemorativa'),('2025-09-07','Independência do Brasil','nacional'),
('2025-10-12','Nossa Senhora Aparecida','nacional'),('2025-11-02','Finados','nacional'),('2025-11-15','Proclamação da República','nacional'),
('2025-11-20','Consciência Negra','nacional'),('2025-11-28','Black Friday','comemorativa'),('2025-12-24','Véspera de Natal','vespera'),
('2025-12-25','Natal','nacional'),('2025-12-31','Véspera de Ano Novo','vespera'),
-- 2026
('2026-01-01','Confraternização Universal','nacional'),('2026-01-25','Aniversário de São Paulo','municipal'),
('2026-02-16','Carnaval (segunda)','facultativo'),('2026-02-17','Carnaval','facultativo'),('2026-04-03','Sexta-feira Santa','nacional'),
('2026-04-05','Páscoa','comemorativa'),('2026-04-21','Tiradentes','nacional'),('2026-05-01','Dia do Trabalho','nacional'),
('2026-05-10','Dia das Mães','comemorativa'),('2026-06-04','Corpus Christi','municipal'),('2026-06-12','Dia dos Namorados','comemorativa'),
('2026-07-09','Revolução Constitucionalista','estadual'),('2026-08-09','Dia dos Pais','comemorativa'),('2026-09-07','Independência do Brasil','nacional'),
('2026-10-12','Nossa Senhora Aparecida','nacional'),('2026-11-02','Finados','nacional'),('2026-11-15','Proclamação da República','nacional'),
('2026-11-20','Consciência Negra','nacional'),('2026-11-27','Black Friday','comemorativa'),('2026-12-24','Véspera de Natal','vespera'),
('2026-12-25','Natal','nacional'),('2026-12-31','Véspera de Ano Novo','vespera'),
-- 2027
('2027-01-01','Confraternização Universal','nacional'),('2027-01-25','Aniversário de São Paulo','municipal'),
('2027-02-08','Carnaval (segunda)','facultativo'),('2027-02-09','Carnaval','facultativo'),('2027-02-10','Quarta-feira de Cinzas','facultativo'),
('2027-03-26','Sexta-feira Santa','nacional'),('2027-03-28','Páscoa','comemorativa'),('2027-04-21','Tiradentes','nacional'),
('2027-05-01','Dia do Trabalho','nacional'),('2027-05-09','Dia das Mães','comemorativa'),('2027-05-27','Corpus Christi','municipal'),
('2027-06-12','Dia dos Namorados','comemorativa'),('2027-07-09','Revolução Constitucionalista','estadual'),('2027-08-08','Dia dos Pais','comemorativa'),
('2027-09-07','Independência do Brasil','nacional'),('2027-10-12','Nossa Senhora Aparecida','nacional'),('2027-11-02','Finados','nacional'),
('2027-11-15','Proclamação da República','nacional'),('2027-11-20','Consciência Negra','nacional'),('2027-11-26','Black Friday','comemorativa'),
('2027-12-24','Véspera de Natal','vespera'),('2027-12-25','Natal','nacional'),('2027-12-31','Véspera de Ano Novo','vespera')
on conflict do nothing;
