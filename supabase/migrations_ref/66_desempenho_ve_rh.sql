-- 66: telas de RH: quem vê tudo não passa pela checagem linha a linha
do $$
declare r record; q text;
begin
  for r in select p.* from pg_policies p where p.schemaname='public' and p.cmd='SELECT' and p.qual ~ 've_rh\(' and p.qual !~ 'SELECT ve_tudo' loop
    q := '((select ve_tudo()) or (' || r.qual || '))';
    execute format('alter policy %I on public.%I using (%s)', r.policyname, r.tablename, q);
  end loop;
end $$;
