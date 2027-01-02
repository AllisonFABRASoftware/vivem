import { test } from "node:test";
import assert from "node:assert/strict";
import { montarPendencia } from "../src/regras/pendencia.ts";
import { compararPedido, type ItemPedido } from "../src/regras/pedido-orcamento.ts";
import { enviarResultado } from "../src/resultado.ts";
import { carregarRegistro } from "../src/registro/obras.ts";

const obra = (await carregarRegistro()).obras.find((o) => o.id === "lumiar-teste")!;
const verba = (comprometido: number) => [{ codigo: "A", descricao: "Ferramentas", reorcado: 100, reorcadoItens: 0, orcadoOriginal: 100, comprometido }];
const item = (extra: Partial<ItemPedido> = {}): ItemPedido => ({ numeroItem: 1, descricao: "Lona", quantidade: 2, precoUnitario: 30, codigoApropriacao: "A", ...extra });
const dados = { obraId: obra.id, obraNome: obra.nome, pedido: 831, observacaoInterna: "Spray e Lona " };

test("cada decisão vai para quem precisa agir", () => {
  const casos = [
    [compararPedido([item()], verba(90), true), "Aguardando gestor", "gestor"],
    [compararPedido([item()], verba(90), false), "Aguardando engenharia", "engenharia"],
    [compararPedido([item({ duvidaApropriacao: "?" })], verba(0), true), "Aguardando cliente", null],
    [compararPedido([item()], verba(0), true), "Sem ação", null],
  ] as const;
  for (const [r, situacao, papel] of casos) {
    const p = montarPendencia(dados, r);
    assert.equal(p.situacao, situacao);
    assert.equal(p.papel, papel);
    assert.equal(p.chave, "lumiar-teste-831");
    assert.equal(p.valor, 60);
  }
});

test("aviso repetido mantém a assinatura; mudança no pedido troca", () => {
  const base = montarPendencia(dados, compararPedido([item()], verba(90), true));
  const outroSaldo = montarPendencia(dados, compararPedido([item()], verba(95), true));
  const outroValor = montarPendencia(dados, compararPedido([item({ quantidade: 3 })], verba(90), true));
  const outraObservacao = montarPendencia({ ...dados, observacaoInterna: "Outra" }, compararPedido([item()], verba(90), true));
  assert.equal(outroSaldo.assinatura, base.assinatura);
  assert.notEqual(outroValor.assinatura, base.assinatura);
  assert.notEqual(outraObservacao.assinatura, base.assinatura);
});

test("resumo traz os motivos e as ressalvas; pedido sem itens não gera pendência", () => {
  const p = montarPendencia({ ...dados, avisos: ["saldo provisório"] }, compararPedido([item()], verba(90), true));
  assert.match(p.resumo, /^Item 1, R\$ 60,00: .*passa o saldo.*\nAtenção: saldo provisório$/);
  assert.throws(() => montarPendencia(dados, { decisao: "conforme", itens: [] }), /sem itens/);
});

test("envia ao fluxo com o responsável do registro e exige confirmação", async () => {
  const p = montarPendencia(dados, compararPedido([item()], verba(90), true));
  const corpos: Record<string, unknown>[] = [];
  const responde = (r: unknown) => (async (_u: string, init: RequestInit) => { corpos.push(JSON.parse(String(init.body))); return Response.json(r); }) as unknown as typeof fetch;
  const comGestor = { ...obra, responsaveis: { ...obra.responsaveis, gestor: "gestor@exemplo.test" } };
  const r = await enviarResultado(comGestor, p, { url: "https://fluxo", f: responde({ ok: true, acao: "criada" }) });
  assert.equal(r.acao, "criada");
  assert.equal(corpos[0].avisarEmail, "gestor@exemplo.test");
  assert.equal(corpos[0].ambiente, "teste");
  await assert.rejects(enviarResultado(obra, p, { url: "https://fluxo", f: responde({}) }), /não confirmou/);
  await assert.rejects(enviarResultado({ ...obra, id: "outra" }, p, { url: "https://fluxo", f: responde({ ok: true }) }), /outra obra/);
});
