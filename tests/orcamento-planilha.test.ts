import { test } from "node:test";
import assert from "node:assert/strict";
import { lerOrcamento, apropriacaoDoInsumo, type LinhaPlanilha } from "../src/planilha/orcamento.ts";
import { carregarRegistro } from "../src/registro/obras.ts";

const registro = await carregarRegistro();
const layout = registro.obras[0].layoutOrcamento;

// Linhas 17+ montadas a partir de amostras reais da Revisão 05-11 (Lumiar).
function planilha(): LinhaPlanilha[] {
  const linhas: LinhaPlanilha[] = Array.from({ length: 16 }, () => ({}));
  linhas.push(
    { G: 4, H: "01.01.03.02", J: "INSTALACOES PROVISORIAS", T: 70_000 },
    { G: 5, H: "01.01.03.02.04", J: "INSTALACOES DE CANTEIRO", M: 1, N: "46,800.00", O: "46,800.00", T: 46_800 },
    { G: 6, H: "01.01.03.02.04.60985", I: "60985", J: "SER INSTALACAO ELETRICA PROVISORIA DO CANTEIRO", K: "VB", M: 1, N: 2600, O: 2600, T: 2600 },
    { G: 6, H: "01.01.03.02.04.61748", I: 61748, J: "VERBA PARA INSTALACOES ELETRICAS", K: "VB", M: 1, N: "10.000,00", O: 10000, T: 10000 },
    { G: 5, H: "01.01.01.02.02", J: "CONSULTORIAS E ASSESSORIAS", O: 57_477.5, T: 70_305 },
    { G: 6, H: "01.01.01.02.02.60734", I: "60734", J: "SER LAUDO ACUSTICO", K: "UN", M: "-", O: "-", T: 3850 },
  );
  return linhas;
}

test("lê apropriações, itens e a linha onde inserir", () => {
  const ap = lerOrcamento(planilha(), layout);
  assert.equal(ap.length, 2);
  assert.equal(ap[0].codigo, "01.01.03.02.04");
  assert.equal(ap[0].reorcado, 46_800);
  assert.equal(ap[0].itens.length, 2);
  assert.equal(ap[0].itens[1].precoUnitario, 10_000);
  // apropriação na linha 18, itens nas linhas 19 e 20 → inserir na 21
  assert.equal(ap[0].linha, 18);
  assert.equal(ap[0].linhaParaInserir, 21);
  assert.equal(ap[1].itens[0].quantidade, 0);
});

test("acha a apropriação pelo código do insumo", () => {
  const ap = lerOrcamento(planilha(), layout);
  assert.equal(apropriacaoDoInsumo(ap, "61748")?.codigo, "01.01.03.02.04");
  assert.equal(apropriacaoDoInsumo(ap, "99999"), undefined);
});
