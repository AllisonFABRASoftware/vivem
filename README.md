# Automação Vivem

Automação de orçamento de obra: confere pedidos de compra do Sienge contra o reorçamento da planilha gerencial, confere NF e boleto no recebimento e prepara obras novas. A equipe usa o Power Apps; o Power Automate só dispara; as regras ficam aqui e rodam na rotina do Claude.

- Fluxos aprovados: https://claude.ai/artifact/7pMy4sLridvu1JQeqZANH6
- Situação da Fase 0: [docs/fase-0.md](docs/fase-0.md)
- Contexto para o Claude: [CLAUDE.md](CLAUDE.md)

## Rodar
Requer Node 22.18 ou mais novo (sem dependências).

```
npm test
npm run checar-registro
```

Copie `.env.example` para `.env` e preencha as credenciais do Sienge e a URL do fluxo de resultado.
