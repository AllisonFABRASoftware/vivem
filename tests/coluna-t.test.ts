import { test } from "node:test";
import assert from "node:assert/strict";
import { lerOrcamento } from "../src/planilha/orcamento.ts";
import { carregarRegistro } from "../src/registro/obras.ts";

test("lerOrcamento distingue coluna T vazia de zero", async () => {
  const { layoutOrcamento } = (await carregarRegistro()).obras[0];
  const layout = { ...layoutOrcamento, linhaCabecalho: 0 };
  const base = { G: 5, J: "X", O: 100 };
  const lidas = lerOrcamento([{ ...base, H: "01.01.01.02.02", T: "" }, { ...base, H: "01.01.01.02.04", T: 0 }], layout);
  assert.deepEqual(lidas.map((a) => a.reorcado), [null, 0]);
});
