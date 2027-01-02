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

## Acumulado dos pedidos (`Vivem - Acumulado`, criado e testado em 23/12/2026)
- HTTP (POST) com `acao` (`ler` ou `gravar`), `site`, `pasta`, `nome` e, para gravar, `conteudo`. URL em `POWER_AUTOMATE_ACUMULADO_URL` (secreta).
- `ler` devolve `{existe, conteudo}`; `gravar` substitui o arquivo e devolve `{ok}`. Resposta direta (~1 s).
- **Trava:** só aceita a pasta do LUMIAR Teste (ação `Destino_permitido`) e nomes `acumulado-<número>.json`; o resto recebe 403. Para liberar outra obra, mudar essa ação.
- Conexão: SharePoint da conta de Tecnologia.
- Testado: pasta da obra real recusada, arquivo ausente, gravação, leitura com acentos e gravação por cima.

## Resultado (`Vivem - Resultado`, criado e testado em 02/01/2027)
- HTTP (POST) com a pendência de `montarPendencia`, enviada por `enviarResultado` (`src/resultado.ts`). URL em `POWER_AUTOMATE_RESULTADO_URL` (secreta).
- Grava na lista **Pendencias** do site privado https://vivem.sharepoint.com/sites/automacao-vivem (criado pela conta de Tecnologia, única com acesso). Uma linha por pedido (`Chave` única).
- Mesma `Assinatura`: não altera nada e devolve `sem_mudanca`, para a decisão já tomada não se perder. Assinatura diferente: atualiza a linha e volta a situação calculada.
- Roda uma chamada por vez (o Sienge manda dois avisos do mesmo pedido). Resposta assíncrona, com `{ok, acao}`.
- **Trava:** só aceita `ambiente` = `teste`; o resto recebe 400. Para liberar a produção, mudar a condição `Dados_validos`.
- **Aviso por e-mail** (Outlook da conta de Tecnologia): só quando a pendência é criada ou muda e há quem aja (`papel` gestor ou engenharia). Vai para o responsável do registro (`responsaveis` em `config/obras.json`), com cópia para a Tecnologia durante os testes. Sem responsável, ou com endereço fora de `@vivem.com.br`, vai só para a Tecnologia. A resposta traz `aviso`: `enviado`, `falhou` ou `nao_necessario`.
- Falta: responsável da engenharia no registro.

## Demais fluxos

| Fluxo | Gatilho | O que faz |
|---|---|---|
| **Webhook Sienge** | HTTP (POST) registrado no Sienge (`POST /hooks`) para `PURCHASE_ORDER_ITEM_MODIFIED`, `PURCHASE_ORDER_AUTHORIZATION_CHANGED`, `COST_CENTER_CREATED`, `BUILDING_COST_ESTIMATION_UPDATED` | Responde 200 na hora (o Sienge exige até 2,5 s), confere o `token`, e chama a rotina do Claude pela API dela com o evento |
| **Recebimento** | Item criado na lista "Recebimentos" (Power Apps) | Chama a rotina do Claude com obra, pedido e fotos |
| **Decisão do gestor** | Item alterado na lista "Pendências" com situação Aprovado/Recusado | Chama a rotina do Claude com a decisão |

## Resultado do primeiro teste (08/12/2026, planilha da pasta LUMIAR Teste)
- A aba inteira (6.631 linhas × 15 colunas, ~1 MB) volta numa chamada só: 735 apropriações e 5.528 itens lidos pelo `lerOrcamento`.
- O Excel respondeu "BadGateway" nas primeiras tentativas e o Power Automate repetiu sozinho até dar certo (~5 min no total).

- Inclusão (planilha de teste, apropriação 01.01.01.02.02): o insumo entrou, a soma da apropriação passou a pegar a linha nova (`=SUM(T24:T49)`) e o reorçado subiu o valor do item (70.305 → 70.605). No primeiro teste ele ficou antes do último item; o script foi corrigido e, no segundo teste, o insumo entrou **logo depois do último item** (linha 49), o item anterior ficou idêntico na linha 48 e a soma pegou a linha nova.

## Webhook Sienge (`Vivem - Webhook Sienge`, criado e ligado em 12/12/2026)
- Gatilho HTTP (POST), sem esquema (cada evento manda um corpo diferente).
- **Primeira ação: responde 200 `{"recebido": true}`.** O Sienge espera no máximo 2,5 s; no teste a resposta levou ~0,3–0,9 s.
- Monta o evento com os cabeçalhos do Sienge (`x-sienge-event`, `x-sienge-id`, `x-sienge-hook-id`, `x-sienge-tenant`), a hora e o corpo.
- Só segue para os 4 eventos da automação; qualquer outro termina como "Cancelado".
- **Ainda não chama a rotina do Claude** (a ação `Encaminhar_para_rotina_pendente` só guarda o evento). Entra quando a rotina existir.
- **Cadastrar o webhook no Sienge sem `token`.** O Sienge manda o token como `Authorization: Bearer`, e o Power Automate recusa (401 `DirectApiRequestHasMoreThanOneAuthorization`) porque a URL já tem assinatura (SAS). A proteção é a URL secreta mais o `x-sienge-hook-id`: o fluxo só segue para o id do nosso webhook.
- **Cadastrado no Sienge em 12/12/2026:** um webhook só, id `bc2186dc-b5ae-40d9-9bf3-827d891868f5`, com os 4 eventos. Se ele for recriado, trocar o id na condição `Evento_usado_pela_automacao` do fluxo.

## Webhooks já cadastrados no Sienge
Em 12/12/2026 o Sienge da Vivem já tinha 8 webhooks do CV CRM (`vivem.cvcrm.com.br`), entre eles `COST_CENTER_CREATED`. São de outra integração: **nunca alterar nem remover**. Os da automação entram como webhooks novos, apontando para o fluxo "Webhook Sienge".

## A confirmar
- O script precisa ter acesso ao arquivo: hoje as pastas do Lumiar estão no OneDrive pessoal de um colaborador. A conta de Tecnologia precisa de permissão de edição, ou as pastas vão para um site do SharePoint.
- Comportamento da soma da apropriação após a inserção (`somaIncluiNovaLinha`), testado primeiro numa **cópia** da planilha.
