-- 27 · Contagem semanal e mensal das lojas (folha item a item, igual à planilha da operação)
-- contagem_modelos: a folha de cada tipo de loja (delivery = Vila Mariana, Butantã, Perdizes, Tatuapé; Brooklin terá modelo próprio)
-- contagens_loja: cada contagem (rascunho salvo automaticamente; finalizada fica travada para o gerente, só a gestão reabre)
create table if not exists public.contagem_modelos(
  id text primary key,
  nome text not null,
  lojas text[] not null default '{}',
  secoes jsonb not null,               -- [{s: seção, obs?, i: [{k: código, n: item, f: unidade caixa fechada, a: unidade caixa aberta|null, obs?}]}]
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid()
);
alter table public.contagem_modelos enable row level security;
drop policy if exists sel on public.contagem_modelos;
create policy sel on public.contagem_modelos for select using (public.meu_papel() is not null);
drop policy if exists ins on public.contagem_modelos;
create policy ins on public.contagem_modelos for insert with check (public.gestor());
drop policy if exists upd on public.contagem_modelos;
create policy upd on public.contagem_modelos for update using (public.gestor()) with check (public.gestor());
drop policy if exists del on public.contagem_modelos;
create policy del on public.contagem_modelos for delete using (public.gestor());

create table if not exists public.contagens_loja(
  id bigint generated always as identity primary key,
  loja_id text not null references public.lojas(id),
  modelo_id text not null references public.contagem_modelos(id),
  tipo text not null check (tipo in ('semanal','mensal')),
  data date not null default current_date,
  responsavel text,
  obs text,
  itens jsonb not null default '{}'::jsonb,   -- {código: {f: qtd caixa fechada, a: qtd caixa aberta}}
  status text not null default 'rascunho' check (status in ('rascunho','fechada')),
  fechada_em timestamptz,
  fechada_por uuid,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  unique (loja_id, tipo, data)
);
create index if not exists contagens_loja_loja_data on public.contagens_loja(loja_id, data desc);
alter table public.contagens_loja enable row level security;
drop policy if exists sel on public.contagens_loja;
create policy sel on public.contagens_loja for select using (public.pode_ver(loja_id));
drop policy if exists ins on public.contagens_loja;
create policy ins on public.contagens_loja for insert with check (public.pode_editar(loja_id));
drop policy if exists upd on public.contagens_loja;
create policy upd on public.contagens_loja for update using (public.pode_editar(loja_id)) with check (public.pode_editar(loja_id));
drop policy if exists del on public.contagens_loja;
create policy del on public.contagens_loja for delete using (public.pode_excluir(loja_id) and (status = 'rascunho' or public.gestor()));

-- contagem finalizada: só a gestão altera ou reabre; registra quem e quando finalizou
create or replace function public.tg_contagem_loja() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now(); new.updated_by := auth.uid();
  if tg_op = 'UPDATE' and old.status = 'fechada' and not public.gestor() then
    raise exception 'Contagem finalizada: só a gestão pode alterar ou reabrir.';
  end if;
  if new.status = 'fechada' and (tg_op = 'INSERT' or old.status <> 'fechada') then
    new.fechada_em := now(); new.fechada_por := auth.uid();
  elsif new.status = 'rascunho' then
    new.fechada_em := null; new.fechada_por := null;
  end if;
  return new;
end $$;
drop trigger if exists trg_contagem on public.contagens_loja;
create trigger trg_contagem before insert or update on public.contagens_loja for each row execute function public.tg_contagem_loja();
-- auditoria só nos momentos que importam (o rascunho salva sozinho a cada item digitado)
drop trigger if exists trg_hist on public.contagens_loja;
create trigger trg_hist after insert or delete on public.contagens_loja for each row execute function public.tg_historico();
drop trigger if exists trg_hist_upd on public.contagens_loja;
create trigger trg_hist_upd after update on public.contagens_loja for each row
  when (old.status is distinct from new.status or old.status = 'fechada') execute function public.tg_historico();
drop trigger if exists trg_hist on public.contagem_modelos;
create trigger trg_hist after insert or update or delete on public.contagem_modelos for each row execute function public.tg_historico();
grant select, insert, update, delete on public.contagens_loja, public.contagem_modelos to authenticated;
