---
name: conferir-pedido
description: Confere um pedido de compra do Sienge contra a coluna T da planilha gerencial da obra e decide entre conforme, alerta à engenharia ou aprovação do gestor. Use quando a rotina for acionada por PURCHASE_ORDER_ITEM_MODIFIED ou pedir para conferir um pedido.
---

# Conferir pedido × orçamento

Entrada: `purchaseOrderId` (do webhook) ou número do pedido.

1. Busque o pedido e os itens no Sienge (`ClienteSienge.pedido`, `itensDoPedido`, `apropriacoesDoItem`).
2. Ache a obra em `config/obras.json` pelo `buildingId`. Se a obra não estiver `ativa`, pare e registre "obra fora da automação".
3. Abra a planilha vigente da obra (mais recente em `pastaGerencial`, padrão `padraoPlanilhaVigente`) e leia a aba `abaOrcamento` com `lerOrcamento` usando `layoutOrcamento`.
4. Para cada item, ache a apropriação da planilha:
   - Se existir `config/depara-*.json` com `obraSienge` igual ao `obraId` da obra (ex.: `depara-lumiar.json` vale para `lumiar` e `lumiar-teste`), **só o de-para decide**: `carregarDepara` e `resolverApropriacao` (`src/planilha/depara.ts`) com o `costEstimationItemReference` do Sienge. Não case pelo código do insumo: os catálogos do Sienge e da planilha são diferentes e um número igual seria coincidência.
     - `conferida` → `codigoApropriacao = codigo`.
     - `duvida` → `codigoApropriacao = null` e `duvidaApropriacao = duvida`. **Não compare com a sugestão nem desconte de verba nenhuma**; mostre a dúvida e a sugestão no resultado.
     - `sem_vinculo` → `codigoApropriacao = null`.
   - Sem de-para (obra nova, com os mesmos códigos do Sienge), use o código do insumo (`apropriacaoDoInsumo`).
   - Item apropriado em mais de um código do Sienge: divida o valor do item pelo `percentage` de cada apropriação e compare cada parte separadamente.
5. Calcule o comprometido de cada apropriação somando os pedidos já existentes da obra nela. Use o mesmo de-para e não some o próprio pedido que está sendo conferido. Pedidos com apropriação em dúvida ficam fora da soma: se houver, diga que o saldo pode estar maior do que o real.
6. Rode `compararPedido` e verifique se o pedido tem observação interna (`internalNotes`). **Qualquer texto preenchido conta como justificativa** (decisão do gestor, 15/12/2026): com observação → aprovação do gestor; sem observação → alerta à engenharia. Se a decisão for `conferencia_pendente` (sem desvio, mas com item em dúvida ou em verba com a coluna T vazia), não peça aprovação nem alerte desvio: registre o motivo e "aguardando definição do cliente". Coluna T vazia **não é zero** e nunca é trocada pela coluna O. Pedido sem nenhum item: registre "pedido sem itens" e não decida.
7. Envie o resultado ao fluxo "Resultado" do Power Automate (`POWER_AUTOMATE_RESULTADO_URL`) com: obra, pedido, decisão, itens com motivo e saldo.

Nunca edite a planilha nesta etapa. A inserção só acontece depois da aprovação do gestor (skill `incluir-no-orcamento`, a criar).
