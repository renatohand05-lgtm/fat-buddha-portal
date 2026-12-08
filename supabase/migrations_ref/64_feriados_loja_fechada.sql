-- 64: tipo "fechada" no calendário (loja não abre: o dia sai da meta de vendas) e os fechamentos de dezembro/2026
alter table public.feriados drop constraint if exists feriados_tipo_check;
alter table public.feriados add constraint feriados_tipo_check check (tipo = any (array['nacional','estadual','municipal','facultativo','vespera','comemorativa','loja','fechada']));
insert into public.feriados(data,nome,tipo,loja_id)
select d::date,n,'fechada',null from (values ('2026-12-08','Confraternização da equipe · lojas fechadas'),('2026-12-24','Véspera de Natal · lojas fechadas'),('2026-12-25','Natal · lojas fechadas'),('2026-12-31','Véspera de Ano Novo · lojas fechadas')) v(d,n)
where not exists (select 1 from public.feriados f where f.data=v.d::date and f.tipo='fechada' and f.loja_id is null);
