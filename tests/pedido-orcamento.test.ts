import { test } from "node:test";
import assert from "node:assert/strict";
import { compararPedido, verbaDaLinha, type LinhaOrcamento } from "../src/regras/pedido-orcamento.ts";

const orcamento: LinhaOrcamento[] = [
  { codigo: "01.02.13.004", descricao: "MATERIAIS ELETRICOS", reorcado: 10_000, reorcadoItens: 0, orcadoOriginal: 1, comprometido: 6_000 },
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

test("apropriação em dúvida não vira desvio nem conforme", () => {
  const duvida = { numeroItem: 1, descricao: "MUNCK", quantidade: 1, precoUnitario: 900, codigoApropriacao: null, duvidaApropriacao: "definir a verba" };
  const ok = { numeroItem: 2, descricao: "CABO", quantidade: 1, precoUnitario: 100, codigoApropriacao: "01.02.13.004" };
  const estouro = { ...ok, numeroItem: 3, precoUnitario: 9_000 };
  const r = compararPedido([duvida, ok], orcamento, true);
  assert.equal(r.decisao, "conferencia_pendente");
  assert.equal(r.itens[0].saldoAntes, null);
  assert.equal(compararPedido([duvida, estouro], orcamento, false).decisao, "alertar_engenharia");
});

test("coluna T vazia compara com o orçamento inicial; T zerada continua valendo zero", () => {
  const item = [{ numeroItem: 1, descricao: "TUBO", quantidade: 1, precoUnitario: 100, codigoApropriacao: "01.02.03.40.04" }];
  const linha = { codigo: "01.02.03.40.04", descricao: "HIDRAULICA", comprometido: 950, reorcadoItens: 900, orcadoOriginal: 1_000 };
  const r = compararPedido(item, [{ ...linha, reorcado: null }], true);
  assert.equal(r.itens[0].base, "orcado_original");
  assert.equal(r.itens[0].saldoDepois, -50);
  assert.equal(r.decisao, "pedir_aprovacao_gestor");
  assert.equal(compararPedido(item, [{ ...linha, comprometido: 0, reorcado: null }], true).decisao, "conforme");
  assert.equal(compararPedido(item, [{ ...linha, comprometido: 0, reorcado: 0 }], true).itens[0].saldoDepois, -100);
});

test("total da T vazio: soma dos itens vale quando é maior que o inicial; T preenchida vale sempre", () => {
  const linha = { codigo: "x", descricao: "MO", comprometido: 0, reorcadoItens: 521_914, orcadoOriginal: 163_570 };
  assert.deepEqual(verbaDaLinha({ ...linha, reorcado: null }), { valor: 521_914, base: "reorcado_itens" });
  assert.deepEqual(verbaDaLinha({ ...linha, reorcado: null, reorcadoItens: 7_199 }), { valor: 163_570, base: "orcado_original" });
  assert.deepEqual(verbaDaLinha({ ...linha, reorcado: 100 }), { valor: 100, base: "reorcado" });
});
