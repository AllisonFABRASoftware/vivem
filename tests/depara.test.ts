import { test } from "node:test";
import assert from "node:assert/strict";
import { carregarDepara, resolverApropriacao, validarDepara, type Depara } from "../src/planilha/depara.ts";

const lumiar = await carregarDepara(new URL("../config/depara-lumiar.json", import.meta.url));

test("de-para do Lumiar resolve linha conferida, com ou sem zero à esquerda", () => {
  const esperado = { estado: "conferida", codigo: "01.02.03.40.04" };
  assert.deepEqual(resolverApropriacao(lumiar, "01.003.045.001"), esperado);
  assert.deepEqual(resolverApropriacao(lumiar, "1.003.045.001"), esperado);
});

test("código corrigido pelo cliente prevalece", () => {
  assert.deepEqual(resolverApropriacao(lumiar, "01.003.040.001"), { estado: "conferida", codigo: "01.02.03.14.04" });
});

test("linha em dúvida não devolve código para descontar", () => {
  const r = resolverApropriacao(lumiar, "01.001.020.007");
  assert.equal(r.estado, "duvida");
  assert.ok(!("codigo" in r));
});

test("código fora do de-para fica sem vínculo", () => {
  assert.equal(resolverApropriacao(lumiar, "09.999.999.999").estado, "sem_vinculo");
});

test("dúvida com 'planilha' preenchida é inválida", () => {
  const ruim = { obraSienge: 1, mapa: { "01.001.001.001": { planilha: "01.01.01.02.02", situacao: "duvida", duvida: "x" } } } as unknown as Depara;
  assert.equal(validarDepara(ruim).length, 1);
});
