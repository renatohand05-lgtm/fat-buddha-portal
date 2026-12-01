-- 29 · EC 141/2026: 42h semanais a partir de 16/12/2026 (até 8h24 por dia em 5 dias) e 40h a partir de 16/12/2027.
--      Domingo de folga: mulheres a cada 2 semanas (art. 386 CLT), demais a cada 3 semanas (Lei 10.101, art. 6º).
alter table public.colaboradores add column if not exists sexo text check (sexo in ('F','M'));
update public.config set valor = coalesce(valor,'{}'::jsonb) || '{"carga_semanal":42,"max_dia":"8:24","implantacao":"2026-12-16","obrigatoria":"2026-12-16","fase2":{"data":"2027-12-16","carga_semanal":40,"max_dia":"8:00"},"interjornada_h":11,"intervalo_min":60,"intervalo_max":120,"domingo_semanas":{"F":2,"M":3},"noturno_ini":"22:00"}'::jsonb where chave='escala_politica';
