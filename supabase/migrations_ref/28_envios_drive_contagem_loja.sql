-- 28 · fila do Drive aceita a contagem semanal/mensal das lojas
alter table public.envios_drive drop constraint if exists envios_drive_tipo_check;
alter table public.envios_drive add constraint envios_drive_tipo_check check (tipo in ('controle_diario','contagem_cc','cmv_semanal','cmv_item','visita_qualidade','checklist_delivery','vistoria_operacao','contagem_loja'));
