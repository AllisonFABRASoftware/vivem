# Automação Vivem

Automação de orçamento de obra da construtora Vivem. Fluxos aprovados (versão 4): https://claude.ai/artifact/7pMy4sLridvu1JQeqZANH6

## Arquitetura
- **Sienge** (ERP): fonte oficial de pedidos, aprovação e estoque. API REST v1 com Basic auth; cliente em `src/sienge/cliente.ts`.
- **Power Apps**: único lugar onde a equipe age (recebimento na obra, alertas, aprovações do gestor).
- **Power Automate**: só gatilhos (webhook do Sienge, envios do Power Apps, gravar resultado e mandar push). Nenhuma regra mora nele.
- **Claude (rotina na nuvem)**: todas as regras, leitura de fotos de NF/boleto, comparação com a coluna T e edição das planilhas.
- **OneDrive/Excel**: planilhas gerenciais de cada obra. Leitura e escrita da aba Orçamento só pelos Office Scripts (`office-scripts/`) via fluxos do Power Automate (`src/planilha/fluxos.ts`); o conector do Claude lê só ~350 linhas por aba.

## Regras de negócio (não mudar sem o gestor)
- Pedido × orçamento compara sempre com a **coluna T** (reorçado do mês) da aba `Orçamento` da planilha vigente. **Exceção (decisão do gestor, 23/12/2026):** se a célula da coluna T da apropriação estiver vazia, vale a soma da coluna T dos itens dela quando for maior que o orçamento inicial (coluna O); senão, vale o inicial. T preenchida vale sempre, mesmo zero.
- Item novo entra na **linha da apropriação correta** (nível 5 do código em H), logo após o último item dela. Nunca no fim da planilha.
- Desvio sem observação interna no pedido → alerta à engenharia. Com observação → aprovação do gestor.
- Recebimento: nota sem pedido não descarrega; quantidade menor recebe com alerta; preço/quantidade maior, CNPJ divergente, boleto ≠ NF ou prazo curto → devolver/não descarregar. Detalhes em `src/regras/recebimento-nf.ts`.
- **Não alterar a estrutura das planilhas** (colunas, abas). Inserir linhas é permitido.

## Código
- TypeScript rodando direto no Node 22.18+ (type stripping), sem build e sem dependências. Imports com extensão `.ts`; nada de `enum`/`namespace`.
- Regras são funções puras em `src/regras/`, testadas em `tests/`. Acesso externo (Sienge, Excel) fica fora das regras.
- `npm test` roda todos os testes. `npm run checar-registro` mostra o checklist das obras.
- Registro de obras em `config/obras.json`. Toda automação lê dele; não codificar caminhos ou ids de obra no código.

## Segurança
- Credenciais só por variável de ambiente (`.env.example`). Nunca commitar `.env`.
- Testes só na obra `lumiar-teste` (pasta `1.VIVEM/1.DEPARTAMENTOS/Tecnologia/Empreendimentos/LUMIAR Teste`, cópia completa do Lumiar). A obra `lumiar` (dados reais) está com `somenteLeitura: true` e o código recusa qualquer escrita nela.
- A obra real e a cópia usam o mesmo código no Sienge (2014). Quem decide qual pasta recebe o resultado é `AUTOMACAO_AMBIENTE` (padrão `teste`).
