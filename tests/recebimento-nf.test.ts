import { test } from "node:test";
import assert from "node:assert/strict";
import { conferirRecebimento, type NotaFiscal, type PedidoParaConferencia, type Boleto } from "../src/regras/recebimento-nf.ts";

const CNPJ_OBRA = "11.111.111/0001-11";
const CNPJ_FORN = "22.222.222/0001-22";

const pedido: PedidoParaConferencia = {
  numero: "1234",
  cnpjFaturamento: CNPJ_OBRA,
  cnpjFornecedor: CNPJ_FORN,
  formaPagamento: "BOLETO",
  vencimento: "2026-12-29",
  itens: [{ codigo: "100", descricao: "CIMENTO CP II", quantidade: 1000, precoUnitario: 35 }],
};

function nf(extra: Partial<NotaFiscal> = {}): NotaFiscal {
  return {
    numeroPedidoInformado: "1234",
    cnpjDestinatario: "11111111000111",
    cnpjEmitente: "22222222000122",
    formaPagamento: "boleto",
    vencimento: "2026-12-29",
    itens: [{ codigo: "100", descricao: "CIMENTO CP II", quantidade: 1000, precoUnitario: 35 }],
    ...extra,
  };
}

const boleto: Boleto = { cnpjBeneficiario: CNPJ_FORN, cnpjPagador: CNPJ_OBRA, valor: 35_000, vencimento: "2026-12-29" };
const opcoes = { hoje: "2026-12-01", prazoMinimoDias: 15 };

test("tudo certo libera a descarga", () => {
  assert.equal(conferirRecebimento(pedido, nf(), boleto, opcoes).veredito, "liberar");
});

test("nota sem pedido não descarrega", () => {
  assert.equal(conferirRecebimento(null, nf({ numeroPedidoInformado: null }), boleto, opcoes).veredito, "nao_descarregar");
});

test("quantidade menor recebe com alerta", () => {
  const r = conferirRecebimento(
    pedido,
    nf({ itens: [{ codigo: "100", descricao: "CIMENTO CP II", quantidade: 500, precoUnitario: 35 }] }),
    { ...boleto, valor: 17_500 },
    opcoes,
  );
  assert.equal(r.veredito, "receber_com_alerta");
});

test("preço maior manda devolver", () => {
  const r = conferirRecebimento(
    pedido,
    nf({ itens: [{ codigo: "100", descricao: "CIMENTO CP II", quantidade: 1000, precoUnitario: 36 }] }),
    { ...boleto, valor: 36_000 },
    opcoes,
  );
  assert.equal(r.veredito, "devolver");
});

test("boleto em outro CNPJ manda devolver", () => {
  const r = conferirRecebimento(pedido, nf(), { ...boleto, cnpjPagador: "33.333.333/0001-33" }, opcoes);
  assert.equal(r.veredito, "devolver");
  assert.ok(r.achados.some((a) => a.verificacao === "Boleto"));
});

test("prazo curto até o pagamento não descarrega", () => {
  const r = conferirRecebimento(pedido, nf(), boleto, { hoje: "2026-12-20", prazoMinimoDias: 15 });
  assert.equal(r.veredito, "nao_descarregar");
});
