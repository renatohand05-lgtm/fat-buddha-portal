create table if not exists public.manutencao_chamados(
  id bigserial primary key,
  loja_id text not null references public.lojas(id) on delete cascade,
  equipamento text not null,
  categoria text not null default 'Outros',
  impacto text not null default 'parado' check (impacto in ('parado','parcial','sem impacto')),
  status text not null default 'aberto' check (status in ('aberto','em andamento','aguardando peça','resolvido')),
  aberto_em date not null default current_date,
  resolvido_em date,
  descricao text, causa text, solucao text, responsavel text,
  custo numeric,
  created_at timestamptz not null default now(), created_by uuid default auth.uid(), updated_at timestamptz not null default now(),
  check (resolvido_em is null or resolvido_em >= aberto_em)
);
create index if not exists manutencao_chamados_loja_data on public.manutencao_chamados(loja_id, aberto_em);
alter table public.manutencao_chamados enable row level security;
create policy sel on public.manutencao_chamados for select using ((select public.ve_tudo()) or public.pode_ver(loja_id));
create policy ins on public.manutencao_chamados for insert with check (public.pode_operar(loja_id));
create policy upd on public.manutencao_chamados for update using (public.pode_operar(loja_id)) with check (public.pode_operar(loja_id));
create policy del on public.manutencao_chamados for delete using (public.pode_excluir(loja_id));
create or replace function public.manutencao_touch() returns trigger language plpgsql as $$ begin new.updated_at := now(); if new.status='resolvido' and new.resolvido_em is null then new.resolvido_em := current_date; end if; if new.status<>'resolvido' then new.resolvido_em := null; end if; return new; end $$;
drop trigger if exists manutencao_touch on public.manutencao_chamados;
create trigger manutencao_touch before insert or update on public.manutencao_chamados for each row execute function public.manutencao_touch();
