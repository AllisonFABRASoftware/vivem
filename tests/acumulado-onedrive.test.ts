import { test } from "node:test";
import assert from "node:assert/strict";
import { gravarAcumuladoDaObra, lerAcumuladoDaObra } from "../src/sienge/acumulado-onedrive.ts";
import type { Acumulado } from "../src/sienge/acumulado.ts";
import { carregarRegistro } from "../src/registro/obras.ts";

const registro = await carregarRegistro();
const teste = registro.obras.find((o) => o.id === "lumiar-teste")!;
const real = registro.obras.find((o) => o.id === "lumiar")!;
const acumulado: Acumulado = { obraSienge: 2014, pedidos: { 7: { versao: "m1|10", valores: { "01.001.001.001": 10 } } } };

function fluxoFalso() {
  let arquivo: string | null = null;
  const corpos: Record<string, string>[] = [];
  const f = (async (_url: string, init: RequestInit) => {
    const c = JSON.parse(String(init.body));
    corpos.push(c);
    if (c.acao === "gravar") arquivo = c.conteudo;
    return Response.json(c.acao === "gravar" ? { ok: true } : arquivo === null ? { existe: false } : { existe: true, conteudo: arquivo });
  }) as unknown as typeof fetch;
  return { opcoes: { url: "https://fluxo/acumulado", f }, corpos };
}

test("grava na pasta da obra de teste e lê o mesmo conteúdo", async () => {
  const { opcoes, corpos } = fluxoFalso();
  assert.equal(await lerAcumuladoDaObra(teste, opcoes), null);
  await gravarAcumuladoDaObra(teste, acumulado, opcoes);
  assert.deepEqual(await lerAcumuladoDaObra(teste, opcoes), acumulado);
  assert.equal(corpos[1].pasta, teste.onedrive.pastaRaiz);
  assert.equal(corpos[1].nome, "acumulado-2014.json");
});

test("não grava na obra real, nem acumulado vazio ou de outra obra", async () => {
  const { opcoes, corpos } = fluxoFalso();
  await assert.rejects(gravarAcumuladoDaObra(real, acumulado, opcoes), /somente leitura/);
  await assert.rejects(gravarAcumuladoDaObra(teste, { obraSienge: 2014, pedidos: {} }, opcoes), /vazio/);
  await assert.rejects(gravarAcumuladoDaObra(teste, { ...acumulado, obraSienge: 1 }, opcoes), /outra obra/);
  assert.equal(corpos.length, 0);
});

test("resposta inesperada do fluxo é erro, não arquivo ausente", async () => {
  const f = (async () => Response.json({})) as unknown as typeof fetch;
  await assert.rejects(lerAcumuladoDaObra(teste, { url: "https://fluxo", f }), /inesperada/);
});
