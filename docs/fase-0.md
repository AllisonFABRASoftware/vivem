# Fase 0 — fundação (Lumiar)

## O que já está no repositório
- Registro de obras (`config/obras.json`) com o Lumiar: obra 2014 no Sienge, pasta Gerencial e o layout da aba Orçamento.
- Cliente da API do Sienge (`src/sienge/cliente.ts`) com paginação e nova tentativa em 429.
- Regras puras com testes: pedido × orçamento e conferência de NF/boleto.
- Leitor da aba Orçamento (`src/planilha/orcamento.ts`).
- Skills da rotina: `conferir-pedido` e `conferir-recebimento`.

## O que foi descoberto na Fase 0

### Planilha do Lumiar
- Planilha vigente: `Gerencial/Gerencial 05-11-26/Revisão 05-11.xlsx`. A pasta da revisão tem data no nome, então o padrão é "pasta Gerencial DD-MM-AA + arquivo Revisão DD-MM.xlsx".
- Aba `Orçamento`: cabeçalho na linha 16, cerca de 6.650 linhas e 25 colunas. Colunas: G nível, H código estruturado, I código do insumo, J descrição, K unidade, M quantidade, N preço unitário, O total original, **T reorçado**.
- Hierarquia: nível 5 = apropriação (ex.: `01.01.03.02.04`), nível 6 = item com código de insumo no fim (ex.: `01.01.03.02.04.60985`).
- **Não há coluna de realizado nesta aba**. O comprometido precisa vir do Sienge (pedidos da obra).
- As colunas A–E têm muitos `#REF!` (contadores de nível quebrados). Não afetam a automação, mas vale corrigir.
- O arquivo `ORÇAMENTO VIVEM - LUMIAR - R4.26.xlsx` usa os códigos do Sienge (3 dígitos por nível, ex.: `01.003.047.001`), diferentes dos da planilha gerencial (`01.02.13…`). Para casar os dois é preciso um **de-para** de apropriações.

### Limites encontrados
- O conector Microsoft 365 do Claude lê só as **primeiras ~350 linhas** de cada aba. **Decisão (01/12/2026): ler e editar a planilha por Office Scripts** chamados pelo Power Automate (`office-scripts/`, `src/planilha/fluxos.ts`).
- As pastas do Lumiar estão no **OneDrive pessoal** de um colaborador, não num site do SharePoint. Se a conta dele mudar, a automação quebra. Recomendado: mover para um site do SharePoint da Vivem.

### Sienge
- Existe webhook `COST_CENTER_CREATED`: a obra nova pode ser detectada na hora, sem varredura.
- Orçamento por API: `/building-cost-estimations/{obra}/sheets` e `/sheets/{unidade}/items` (código `wbsCode`).
- Ligação NF ↔ pedido: `/purchase-invoices/deliveries-attended`.
- Webhooks: `POST /hooks` com `url`, `events` e `token`.

## Ambiente de teste
- Cópia completa do Lumiar em `1.VIVEM/1.DEPARTAMENTOS/Tecnologia/Empreendimentos/LUMIAR Teste` (obra `lumiar-teste` no registro). Planilha: `…/08. Planejamento e Medições/Gerencial/Gerencial 05-11-26/Revisão 05-11.xlsx`.
- A obra real fica somente leitura até a liberação. A rotina roda em `AUTOMACAO_AMBIENTE=teste` por padrão.
- Os fluxos "Ler orçamento" e "Inserir insumo" devem ser testados apontando para o arquivo da pasta Teste.

## Pendências para fechar a Fase 0
| Quem | O quê |
|---|---|
| Tecnologia | ~~Usuário de API do Sienge~~ (criado e testado em 12/12/2026; falta liberar Cotações de Preços) |
| Tecnologia | ~~Licença Power Automate Premium~~ (confirmada em 09/12/2026); confirmar Power Apps no plano |
| Tecnologia | Salvar os Office Scripts e montar os fluxos "Ler orçamento" e "Inserir insumo" ([power-automate.md](power-automate.md)) |
| Tecnologia | Mover as pastas das obras para um site do SharePoint |
| Engenharia | De-para de apropriações planilha gerencial × Sienge |
| Gestor | Tolerância de saldo e prazo mínimo (15 ou 20 dias) |
| Todos | Responsáveis por obra (engenharia, gestor, recebedor) |
