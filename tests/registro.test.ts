import { test } from "node:test";
import assert from "node:assert/strict";
import { ambienteDaRotina, carregarRegistro, obraPorSienge, validarRegistro } from "../src/registro/obras.ts";

const registro = await carregarRegistro();

test("registro atual é válido", () => {
  assert.deepEqual(validarRegistro(registro), []);
});

test("evento da obra 2014 vai para a cópia de teste no ambiente de teste", () => {
  assert.equal(obraPorSienge(registro, 2014, "teste")?.id, "lumiar-teste");
  assert.equal(obraPorSienge(registro, 2014, "producao")?.id, "lumiar");
});

test("sem configuração, a rotina roda em teste", () => {
  assert.equal(ambienteDaRotina({}), "teste");
  assert.equal(ambienteDaRotina({ AUTOMACAO_AMBIENTE: "producao" }), "producao");
});

test("obra de teste apontando para a pasta real é rejeitada", () => {
  const ruim = structuredClone(registro);
  const teste = ruim.obras.find((o) => o.id === "lumiar-teste")!;
  teste.onedrive.pastaRaiz = "1.VIVEM/1.DEPARTAMENTOS/Tecnologia/Empreendimentos/Lumiar";
  assert.ok(validarRegistro(ruim).some((e) => e.includes("Teste")));
});
