---
name: conferir-pedido
description: Confere um pedido de compra do Sienge contra a coluna T da planilha gerencial da obra e decide entre conforme, alerta à engenharia ou aprovação do gestor. Use quando a rotina for acionada por PURCHASE_ORDER_ITEM_MODIFIED ou pedir para conferir um pedido.
---

# Conferir pedido × orçamento

Entrada: `purchaseOrderId` (do webhook) ou número do pedido.

1. Busque o pedido e os itens no Sienge (`ClienteSienge.pedido`, `itensDoPedido`, `apropriacoesDoItem`).
2. Ache a obra em `config/obras.json` pelo `buildingId`. Se a obra não estiver `ativa`, pare e registre "obra fora da automação".
3. Abra a planilha vigente da obra (mais recente em `pastaGerencial`, padrão `padraoPlanilhaVigente`) e leia a aba `abaOrcamento` com `lerOrcamento` usando `layoutOrcamento`.
4. Para cada item, ache a apropriação: primeiro pelo código do insumo (`apropriacaoDoInsumo`); se não achar, pela apropriação do Sienge (de-para em `config/depara-<obra>.json` quando existir). Se nenhum casar, `codigoApropriacao = null`.
5. Calcule o comprometido de cada apropriação somando os pedidos já existentes da obra nela.
6. Rode `compararPedido` e verifique se o pedido tem observação interna justificando.
7. Envie o resultado ao fluxo "Resultado" do Power Automate (`POWER_AUTOMATE_RESULTADO_URL`) com: obra, pedido, decisão, itens com motivo e saldo.

Nunca edite a planilha nesta etapa. A inserção só acontece depois da aprovação do gestor (skill `incluir-no-orcamento`, a criar).
