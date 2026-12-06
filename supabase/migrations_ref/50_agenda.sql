-- Agenda privada: só as pessoas da lista agenda_acesso veem e editam (Renato e Gabriel).
create table if not exists public.agenda_acesso (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nome text
);
alter table public.agenda_acesso enable row level security;
-- sem políticas: ninguém lê a lista direto; o acesso é conferido pela função abaixo

create or replace function public.agenda_pode() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from agenda_acesso where user_id = auth.uid());
$$;
revoke all on function public.agenda_pode() from public, anon;
grant execute on function public.agenda_pode() to authenticated;

insert into public.agenda_acesso (user_id, nome) values
  ('ef3cd826-882a-4253-bed7-de622b55fe3f','Renato'),
  ('dda8920a-5f40-4cac-920c-1997bb6ae32b','Gabriel')
on conflict (user_id) do nothing;

create table if not exists public.agenda_eventos (
  id bigserial primary key,
  titulo text not null,
  inicio timestamptz not null,
  fim timestamptz,
  dia_inteiro boolean not null default false,
  tipo text not null default 'compromisso',
  loja_id text references public.lojas(id) on delete set null,
  local text,
  notas text,
  concluido boolean not null default false,
  criado_por uuid default auth.uid(),
  criado_nome text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agenda_eventos_inicio on public.agenda_eventos (inicio);
alter table public.agenda_eventos enable row level security;
drop policy if exists ag_sel on public.agenda_eventos;
create policy ag_sel on public.agenda_eventos for select to authenticated using (public.agenda_pode());
drop policy if exists ag_ins on public.agenda_eventos;
create policy ag_ins on public.agenda_eventos for insert to authenticated with check (public.agenda_pode());
drop policy if exists ag_upd on public.agenda_eventos;
create policy ag_upd on public.agenda_eventos for update to authenticated using (public.agenda_pode()) with check (public.agenda_pode());
drop policy if exists ag_del on public.agenda_eventos;
create policy ag_del on public.agenda_eventos for delete to authenticated using (public.agenda_pode());
