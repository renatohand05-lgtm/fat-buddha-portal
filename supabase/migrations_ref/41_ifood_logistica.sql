-- Indicadores logísticos diários do iFood (relatório "Logística" do Portal do Parceiro, pedido a pedido, agregado por dia)
alter table public.ifood_diario
  add column if not exists pedidos_entrega int,          -- pedidos concluídos com entrega iFood no dia
  add column if not exists servico_logistico text,       -- FULL_SERVICE (Entrega Parceira), sob demanda etc.
  add column if not exists prometido_min numeric,        -- tempo prometido médio
  add column if not exists alocacao_min numeric,         -- tempo médio até o iFood alocar o entregador
  add column if not exists espera_loja_min numeric,      -- tempo médio do entregador esperando na loja
  add column if not exists km_medio numeric,             -- distância média até o cliente
  add column if not exists taxa_cliente numeric,         -- soma da taxa de entrega paga pelos clientes
  add column if not exists frete_loja numeric,           -- soma do frete cobrado da loja (sob demanda)
  add column if not exists canc_atraso int,              -- cancelamentos por atraso
  add column if not exists custo_logistico numeric,      -- custo logístico da loja no dia (relatório financeiro)
  add column if not exists rupturas int;                 -- pedidos com item em falta / indisponível
