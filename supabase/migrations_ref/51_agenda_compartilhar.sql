-- Compartilhamento da agenda: o dono (Renato) escolhe quem mais vê e edita.
alter table public.agenda_acesso add column if not exists dono boolean not null default false;
alter table public.agenda_acesso add column if not exists desde timestamptz not null default now();
update public.agenda_acesso set dono = true where user_id = 'ef3cd826-882a-4253-bed7-de622b55fe3f';

create or replace function public.agenda_sou_dono() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from agenda_acesso where user_id = auth.uid() and dono);
$$;

-- quem tem acesso (só quem tem acesso pode ver a lista)
create or replace function public.agenda_compartilhados() returns table(user_id uuid, nome text, email text, dono boolean, desde timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select a.user_id, coalesce(p.nome, a.nome), p.email, a.dono, a.desde
  from agenda_acesso a left join perfis p on p.user_id = a.user_id
  where public.agenda_pode()
  order by a.dono desc, coalesce(p.nome, a.nome);
$$;

-- usuários ativos do portal que podem receber o compartilhamento (só o dono vê)
create or replace function public.agenda_usuarios() returns table(user_id uuid, nome text, email text, papel text)
language sql stable security definer set search_path to 'public' as $$
  select p.user_id, p.nome, p.email, p.papel from perfis p
  where public.agenda_sou_dono() and p.ativo and p.user_id not in (select user_id from agenda_acesso)
  order by p.nome;
$$;

-- compartilhar (ligar=true) ou tirar o acesso (ligar=false); só o dono; o dono não pode se remover
create or replace function public.agenda_compartilhar(uid uuid, ligar boolean) returns boolean
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.agenda_sou_dono() then raise exception 'Só o dono da agenda pode compartilhar'; end if;
  if ligar then
    insert into agenda_acesso(user_id, nome, dono) select p.user_id, split_part(coalesce(p.nome,p.email),' ',1), false from perfis p where p.user_id = uid and p.ativo
      on conflict (user_id) do nothing;
  else
    delete from agenda_acesso where user_id = uid and not dono;
  end if;
  return true;
end $$;

revoke all on function public.agenda_sou_dono() from public, anon;
revoke all on function public.agenda_compartilhados() from public, anon;
revoke all on function public.agenda_usuarios() from public, anon;
revoke all on function public.agenda_compartilhar(uuid, boolean) from public, anon;
grant execute on function public.agenda_sou_dono() to authenticated;
grant execute on function public.agenda_compartilhados() to authenticated;
grant execute on function public.agenda_usuarios() to authenticated;
grant execute on function public.agenda_compartilhar(uuid, boolean) to authenticated;
