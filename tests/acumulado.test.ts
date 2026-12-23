import { test } from "node:test";
import assert from "node:assert/strict";
import { atualizarAcumulado, comprometidoPorApropriacao, versaoDoPedido, type Acumulado } from "../src/sienge/acumulado.ts";
import type { Depara } from "../src/planilha/depara.ts";
import type { PedidoCompra } from "../src/sienge/cliente.ts";

const A = "01.001.001.001", B = "01.001.001.002", DUVIDA = "01.001.001.003";
const depara: Depara = {
  obraSienge: 1,
  mapa: {
    [A]: { planilha: "01.01.01.02.02", situacao: "conferido" },
    [B]: { planilha: "01.01.01.02.02", situacao: "conferido" },
    [DUVIDA]: { sugestao: "01.01.01.02.02", situacao: "duvida", duvida: "?" },
  },
};
const pedido = (id: number, extra: Partial<PedidoCompra> = {}) =>
  ({ id, status: "PENDING", authorized: true, supplierId: 1, buildingId: 1, date: "2026-01-01", totalAmount: 100, modifiedAt: "m1", ...extra }) as PedidoCompra;

test("só relê pedido novo ou alterado e divide o item pelas apropriações", async () => {
  const p1 = pedido(1), p2 = pedido(2, { modifiedAt: "m2" }), p3 = pedido(3);
  const anterior: Acumulado = {
    obraSienge: 1,
    pedidos: { 1: { versao: versaoDoPedido(p1), valores: { [A]: 100 } }, 2: { versao: "m1|100", valores: { [A]: 1 } } },
  };
  const cliente = {
    pedidosDaObra: async () => [p1, p2, p3],
    itensDoPedido: async () => [{ itemNumber: 1, resourceId: 1, quantity: 2, unitPrice: 60, netPrice: 50 }],
    apropriacoesDoItem: async () => [
      { buildingUnitId: 3, costEstimationItemReference: A, percentage: 25 },
      { buildingUnitId: 3, costEstimationItemReference: DUVIDA, percentage: 75 },
    ],
  };
  const r = await atualizarAcumulado(cliente, anterior, { intervaloMs: 0 });
  assert.deepEqual(r.relidos.sort(), [2, 3]);
  assert.deepEqual(r.acumulado.pedidos[2].valores, { [A]: 25, [DUVIDA]: 75 });
  const c = comprometidoPorApropriacao(r.acumulado, r.pedidos, depara, 3);
  assert.equal(c.porApropriacao.get("01.01.01.02.02"), 125);
  assert.equal(c.foraDaSoma, 75);
});

test("cancelado e reprovado não consomem; códigos do Sienge somam na mesma verba", () => {
  const pedidos = [pedido(1), pedido(2, { status: "CANCELED" }), pedido(3, { disapproved: true }), pedido(4)];
  const g = (valores: Record<string, number>) => ({ versao: "", valores });
  const a: Acumulado = { obraSienge: 1, pedidos: { 1: g({ [A]: 10, [B]: 5 }), 2: g({ [A]: 100 }), 3: g({ [A]: 100 }), 4: g({ [B]: 1 }) } };
  assert.equal(comprometidoPorApropriacao(a, pedidos, depara, null).porApropriacao.get("01.01.01.02.02"), 16);
});

test("pedido fora do acumulado interrompe em vez de somar a menos", () => {
  assert.throws(() => comprometidoPorApropriacao({ obraSienge: 1, pedidos: {} }, [pedido(9)], depara, null), /não está no acumulado/);
});
