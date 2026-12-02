import { test } from "node:test";
import assert from "node:assert/strict";
import { compararPedido, type LinhaOrcamento } from "../src/regras/pedido-orcamento.ts";

const orcamento: LinhaOrcamento[] = [
  { codigo: "01.02.13.004", descricao: "MATERIAIS ELETRICOS", reorcado: 10_000, comprometido: 6_000 },
];

test("pedido dentro do saldo é conforme", () => {
  const r = compararPedido(
    [{ numeroItem: 1, descricao: "CABO 10MM", quantidade: 500, precoUnitario: 6, codigoApropriacao: "01.02.13.004" }],
    orcamento,
    false,
  );
  assert.equal(r.decisao, "conforme");
  assert.equal(r.itens[0].saldoDepois, 1_000);
});

test("item sem apropriação no orçamento gera alerta à engenharia", () => {
  const r = compararPedido(
    [{ numeroItem: 1, descricao: "TRATOR DE ESTEIRA", quantidade: 1, precoUnitario: 100_000, codigoApropriacao: null }],
    orcamento,
    false,
  );
  assert.equal(r.decisao, "alertar_engenharia");
  assert.equal(r.itens[0].situacao, "fora_do_orcamento");
});

test("estouro com observação vai para aprovação do gestor", () => {
  const r = compararPedido(
    [{ numeroItem: 1, descricao: "CABO 60MM", quantidade: 1_000, precoUnitario: 6, codigoApropriacao: "01.02.13.004" }],
    orcamento,
    true,
  );
  assert.equal(r.decisao, "pedir_aprovacao_gestor");
  assert.equal(r.itens[0].situacao, "acima_do_saldo");
  assert.equal(r.itens[0].saldoDepois, -2_000);
});

test("dois itens na mesma apropriação somam o consumo", () => {
  const r = compararPedido(
    [
      { numeroItem: 1, descricao: "CABO A", quantidade: 1, precoUnitario: 3_000, codigoApropriacao: "01.02.13.004" },
      { numeroItem: 2, descricao: "CABO B", quantidade: 1, precoUnitario: 1_500, codigoApropriacao: "01.02.13.004" },
    ],
    orcamento,
    false,
  );
  assert.equal(r.itens[0].situacao, "conforme");
  assert.equal(r.itens[1].situacao, "acima_do_saldo");
});

test("tolerância aceita pequeno estouro", () => {
  const r = compararPedido(
    [{ numeroItem: 1, descricao: "CABO", quantidade: 1, precoUnitario: 4_400, codigoApropriacao: "01.02.13.004" }],
    orcamento,
    false,
    { tolerancia: 0.05 },
  );
  assert.equal(r.decisao, "conforme");
});
