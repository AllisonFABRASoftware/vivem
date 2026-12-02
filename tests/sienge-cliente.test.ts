import { test } from "node:test";
import assert from "node:assert/strict";
import { ClienteSienge } from "../src/sienge/cliente.ts";

function fakeFetch(respostas: Array<{ status: number; corpo: unknown }>) {
  const chamadas: string[] = [];
  const f = (async (url: URL, init?: RequestInit) => {
    chamadas.push(String(url));
    assert.match(String((init?.headers as Record<string, string>).Authorization), /^Basic /);
    const r = respostas.shift()!;
    return new Response(JSON.stringify(r.corpo), { status: r.status });
  }) as unknown as typeof fetch;
  return { f, chamadas };
}

test("monta a URL do subdomínio e percorre as páginas", async () => {
  const { f, chamadas } = fakeFetch([
    { status: 200, corpo: { resultSetMetadata: { count: 3, offset: 0, limit: 2 }, results: [{ itemNumber: 1 }, { itemNumber: 2 }] } },
    { status: 200, corpo: { resultSetMetadata: { count: 3, offset: 2, limit: 2 }, results: [{ itemNumber: 3 }] } },
  ]);
  const c = new ClienteSienge({ subdominio: "vivem", usuario: "u", senha: "s", fetch: f });
  const itens = await c.todos<{ itemNumber: number }>("/purchase-orders/10/items", {}, 2);
  assert.deepEqual(itens.map((i) => i.itemNumber), [1, 2, 3]);
  assert.ok(chamadas[0].startsWith("https://api.sienge.com.br/vivem/public/api/v1/purchase-orders/10/items?"));
  assert.ok(chamadas[1].includes("offset=2"));
});

test("espera e tenta de novo quando recebe 429", async () => {
  const { f } = fakeFetch([
    { status: 429, corpo: {} },
    { status: 200, corpo: { id: 7, status: "PENDING" } },
  ]);
  const esperas: number[] = [];
  const c = new ClienteSienge({ subdominio: "vivem", usuario: "u", senha: "s", fetch: f, esperar: async (ms) => { esperas.push(ms); } });
  const p = await c.pedido(7);
  assert.equal(p.id, 7);
  assert.equal(esperas.length, 1);
});

test("erro do Sienge vira ErroSienge com status", async () => {
  const { f } = fakeFetch([{ status: 401, corpo: { message: "unauthorized" } }]);
  const c = new ClienteSienge({ subdominio: "vivem", usuario: "u", senha: "s", fetch: f });
  await assert.rejects(c.pedido(1), /401/);
});
