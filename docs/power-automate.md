# Fluxos do Power Automate

O Power Automate só dispara e repassa. Nenhuma regra de negócio mora nos fluxos; elas ficam no Claude (este repositório).
Todos os fluxos ficam na conta de Tecnologia. Os gatilhos e ações HTTP exigem licença **Power Automate Premium**.

## Planilha gerencial (Office Scripts)

Os scripts estão em `office-scripts/`. Para usar:
1. Abra a planilha vigente no Excel Online com a conta de Tecnologia → guia **Automatizar** → **Novo script**.
2. Cole o conteúdo do arquivo e salve com o mesmo nome (`ler-orcamento`, `inserir-insumo`).
3. Na ação **Executar script** do Power Automate, escolha o script salvo.

| Fluxo | Gatilho | Ações | Devolve |
|---|---|---|---|
| **Ler orçamento** | HTTP (POST) com `arquivo`, `aba`, `linhaCabecalho`, `colunaInicial`, `colunaFinal` | Excel Online (Business) → Executar script `ler-orcamento` no arquivo informado | Resposta HTTP 200 com o retorno do script |
| **Inserir insumo** | HTTP (POST) com `arquivo` e os parâmetros de `parametrosInsercao` | Executar script `inserir-insumo` | Resposta HTTP 200 com `ok`, `motivo`, `linhaInserida`, `somaIncluiNovaLinha` |

URLs dos gatilhos vão em `POWER_AUTOMATE_LER_ORCAMENTO_URL` e `POWER_AUTOMATE_INSERIR_INSUMO_URL` (são secretas: quem tem a URL dispara o fluxo).

## Demais fluxos

| Fluxo | Gatilho | O que faz |
|---|---|---|
| **Webhook Sienge** | HTTP (POST) registrado no Sienge (`POST /hooks`) para `PURCHASE_ORDER_ITEM_MODIFIED`, `PURCHASE_ORDER_AUTHORIZATION_CHANGED`, `COST_CENTER_CREATED`, `BUILDING_COST_ESTIMATION_UPDATED` | Responde 200 na hora (o Sienge exige até 2,5 s), confere o `token`, e chama a rotina do Claude pela API dela com o evento |
| **Recebimento** | Item criado na lista "Recebimentos" (Power Apps) | Chama a rotina do Claude com obra, pedido e fotos |
| **Decisão do gestor** | Item alterado na lista "Pendências" com situação Aprovado/Recusado | Chama a rotina do Claude com a decisão |
| **Resultado** | HTTP (POST) chamado pelo Claude (`POWER_AUTOMATE_RESULTADO_URL`) | Cria/atualiza o item em "Pendências" e manda push (Power Apps Notification) para quem precisa agir |

## A confirmar no primeiro teste
- Tempo e tamanho de resposta do **Executar script** com a aba inteira do Lumiar (~6.650 linhas × 15 colunas). Se passar do limite, o script passa a ler em blocos.
- O script precisa ter acesso ao arquivo: hoje as pastas do Lumiar estão no OneDrive pessoal de um colaborador. A conta de Tecnologia precisa de permissão de edição, ou as pastas vão para um site do SharePoint.
- Comportamento da soma da apropriação após a inserção (`somaIncluiNovaLinha`), testado primeiro numa **cópia** da planilha.
