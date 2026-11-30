-- 25 · Treinamento e fichas técnicas
-- O conteúdo (receitas, fichas, guias) é confidencial: fica no banco, só para usuários logados (não vai para o repositório público).
-- Custos ficam em tabela separada, fora do alcance do perfil colaborador.
create table if not exists public.cozinha_conteudo(chave text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());
create table if not exists public.cozinha_custos(chave text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());
alter table public.cozinha_conteudo enable row level security;
alter table public.cozinha_custos enable row level security;
drop policy if exists sel on public.cozinha_conteudo; create policy sel on public.cozinha_conteudo for select using (public.meu_papel() is not null);
drop policy if exists sel on public.cozinha_custos;   create policy sel on public.cozinha_custos for select using (public.meu_papel() is not null and public.meu_papel() <> 'colaborador');
grant select on public.cozinha_conteudo, public.cozinha_custos to authenticated;

-- progresso do treinamento: cada pessoa marca o que concluiu; a gestão acompanha a equipe
create table if not exists public.treinamento_progresso(
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item text not null,
  nota numeric(5,1),
  concluido_em timestamptz not null default now(),
  primary key (user_id, item)
);
alter table public.treinamento_progresso enable row level security;
drop policy if exists sel on public.treinamento_progresso;
create policy sel on public.treinamento_progresso for select using (user_id = auth.uid() or public.meu_papel() in ('admin','consultor','diretoria','regional','gerente'));
drop policy if exists ins on public.treinamento_progresso; create policy ins on public.treinamento_progresso for insert with check (user_id = auth.uid());
drop policy if exists upd on public.treinamento_progresso; create policy upd on public.treinamento_progresso for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists del on public.treinamento_progresso; create policy del on public.treinamento_progresso for delete using (user_id = auth.uid());
grant select, insert, update, delete on public.treinamento_progresso to authenticated;
