# Fluxos do Power Automate

O Power Automate só dispara e repassa. Nenhuma regra de negócio mora nos fluxos; elas ficam no Claude (este repositório).
Todos os fluxos ficam na conta de Tecnologia. Os gatilhos e ações HTTP exigem licença **Power Automate Premium** (a conta de Tecnologia tem).

## Planilha gerencial (Office Scripts)

Os scripts estão em `office-scripts/`. Para usar:
1. Abra a planilha vigente no Excel Online com a conta de Tecnologia → guia **Automatizar** → **Novo script**.
2. Cole o conteúdo do arquivo e salve com o mesmo nome (`ler-orcamento`, `inserir-insumo`).
3. Na ação **Executar script** do Power Automate, escolha o script salvo.

| Fluxo | Gatilho | Ações | Devolve |
|---|---|---|---|
| **Ler orçamento** (`Vivem - Ler orçamento`, criado e ligado) | HTTP (POST) com `arquivo` (`site`, `driveId`, `itemId`, `caminho`), `aba`, `linhaCabecalho`, `colunaInicial`, `colunaFinal` | Excel Online (Business) → Executar script `ler-orcamento` no arquivo informado | Resposta **assíncrona**: 202 + `Location`, depois 200 com o retorno do script (ou 500 com o erro) |
| **Inserir insumo** (`Vivem - Inserir insumo`, criado e ligado, **sem novas tentativas automáticas** para não incluir o mesmo insumo duas vezes) | HTTP (POST) com `arquivo` e os parâmetros de `parametrosInsercao` | Executar script `inserir-insumo` | Resposta assíncrona, igual ao anterior, com `ok`, `motivo`, `linhaInserida`, `somaIncluiNovaLinha` |

- `site` é o endereço do OneDrive/SharePoint dono da pasta (`onedrive.site` no registro). O **Executar script** só aceita o **id do item**, não o caminho; o `caminho` vai junto para a trava de escrita (`garantirEscritaPermitida`).
- A resposta é assíncrona porque o Excel pode levar minutos para abrir a planilha gerencial (no primeiro teste foram ~5 min, com novas tentativas). O limite de uma resposta síncrona é 2 min. O `ClienteFluxos` consulta o `Location` até a resposta final (limite de 15 min).
- Conexão usada: Excel Online (Business) da conta de Tecnologia. Os scripts ficam no OneDrive dela, em `Documentos/Scripts do Office`.

URLs dos gatilhos vão em `POWER_AUTOMATE_LER_ORCAMENTO_URL` e `POWER_AUTOMATE_INSERIR_INSUMO_URL` (são secretas: quem tem a URL dispara o fluxo).

## Demais fluxos

| Fluxo | Gatilho | O que faz |
|---|---|---|
| **Webhook Sienge** | HTTP (POST) registrado no Sienge (`POST /hooks`) para `PURCHASE_ORDER_ITEM_MODIFIED`, `PURCHASE_ORDER_AUTHORIZATION_CHANGED`, `COST_CENTER_CREATED`, `BUILDING_COST_ESTIMATION_UPDATED` | Responde 200 na hora (o Sienge exige até 2,5 s), confere o `token`, e chama a rotina do Claude pela API dela com o evento |
| **Recebimento** | Item criado na lista "Recebimentos" (Power Apps) | Chama a rotina do Claude com obra, pedido e fotos |
| **Decisão do gestor** | Item alterado na lista "Pendências" com situação Aprovado/Recusado | Chama a rotina do Claude com a decisão |
| **Resultado** | HTTP (POST) chamado pelo Claude (`POWER_AUTOMATE_RESULTADO_URL`) | Cria/atualiza o item em "Pendências" e manda push (Power Apps Notification) para quem precisa agir |

## Resultado do primeiro teste (08/12/2026, planilha da pasta LUMIAR Teste)
- A aba inteira (6.631 linhas × 15 colunas, ~1 MB) volta numa chamada só: 735 apropriações e 5.528 itens lidos pelo `lerOrcamento`.
- O Excel respondeu "BadGateway" nas primeiras tentativas e o Power Automate repetiu sozinho até dar certo (~5 min no total).

- Inclusão (planilha de teste, apropriação 01.01.01.02.02): o insumo entrou, a soma da apropriação passou a pegar a linha nova (`=SUM(T24:T49)`) e o reorçado subiu o valor do item (70.305 → 70.605). No primeiro teste ele ficou antes do último item; o script foi corrigido e, no segundo teste, o insumo entrou **logo depois do último item** (linha 49), o item anterior ficou idêntico na linha 48 e a soma pegou a linha nova.

## A confirmar
- O script precisa ter acesso ao arquivo: hoje as pastas do Lumiar estão no OneDrive pessoal de um colaborador. A conta de Tecnologia precisa de permissão de edição, ou as pastas vão para um site do SharePoint.
- Comportamento da soma da apropriação após a inserção (`somaIncluiNovaLinha`), testado primeiro numa **cópia** da planilha.
