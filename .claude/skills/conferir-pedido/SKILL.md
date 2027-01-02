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
5. Calcule o comprometido com `src/sienge/acumulado.ts`: `lerAcumuladoDaObra(obra)` (`src/sienge/acumulado-onedrive.ts`, arquivo na pasta da obra no OneDrive) → `atualizarAcumulado` (relê só pedidos novos ou alterados) → `gravarAcumuladoDaObra(obra, acumulado)` se algum pedido foi relido → `comprometidoPorApropriacao`, passando o id do pedido em conferência para ele não contar contra si mesmo. Não leia todos os pedidos item por item: leva muitos minutos.
   - Se `POWER_AUTOMATE_ACUMULADO_URL` estiver vazia, a leitura falhar ou `lerAcumuladoDaObra` devolver `null` (arquivo não existe), **não chame `atualizarAcumulado` nem grave**: use comprometido zero e diga no resultado "saldo provisório: sem os pedidos anteriores". Nesse caso, "conforme" não é definitivo.
   - Se só a gravação falhar, siga com a conferência e registre a falha: o próximo pedido relê o que faltou.
   - Pedido cancelado ou reprovado não conta.
   - Se `foraDaSoma` for maior que zero, diga no resultado que há esse valor em pedidos com apropriação em dúvida e que o saldo pode ser menor do que o mostrado.
6. Rode `compararPedido` e verifique se o pedido tem observação interna (`internalNotes`). **Qualquer texto preenchido conta como justificativa** (decisão do gestor, 15/12/2026): com observação → aprovação do gestor; sem observação → alerta à engenharia. Se a decisão for `conferencia_pendente` (sem desvio, mas com item em dúvida), não peça aprovação nem alerte desvio: registre o motivo e "aguardando definição do cliente". Passe `reorcado`, `reorcadoItens` (`somaReorcadoItens`) e `orcadoOriginal` de cada apropriação: com a coluna T **vazia**, `verbaDaLinha` usa a soma da T dos itens se for maior que o inicial, senão a coluna O (decisões do gestor, 23/12/2026). O resultado traz a `base` usada; informe quando não for `reorcado`. Pedido sem nenhum item: registre "pedido sem itens" e não decida.
7. Monte a pendência com `montarPendencia` (`src/regras/pendencia.ts`), passando em `avisos` as ressalvas do saldo (provisório, `foraDaSoma`), e envie com `enviarResultado(obra, pendencia)` (`src/resultado.ts`). Envie **toda** decisão, inclusive conforme: é ela que encerra uma pendência antiga do mesmo pedido. Pedido sem itens não é enviado. Se a resposta trouxer `aviso: "falhou"`, a pendência foi gravada mas o e-mail não saiu: diga isso com destaque no resultado. Se `POWER_AUTOMATE_RESULTADO_URL` estiver vazia, só mostre o resultado na sessão.

Nunca edite a planilha nesta etapa. A inserção só acontece depois da aprovação do gestor (skill `incluir-no-orcamento`, a criar).
