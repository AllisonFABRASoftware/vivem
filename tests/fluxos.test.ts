import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ClienteFluxos,
  faixaDoLayout,
  garantirEscritaPermitida,
  indiceParaLetra,
  letraParaIndice,
  parametrosInsercao,
  valoresParaLinhas,
} from "../src/planilha/fluxos.ts";
import { carregarRegistro } from "../src/registro/obras.ts";

const registro = await carregarRegistro();
const obra = registro.obras.find((o) => o.id === "lumiar-teste")!;
const obraReal = registro.obras.find((o) => o.id === "lumiar")!;
const arquivo = { driveId: obra.onedrive.driveId, itemId: "ITEM-TESTE", caminho: `${obra.onedrive.pastaGerencial}/Gerencial 05-11-26/Revisão 05-11.xlsx` };

test("converte letras de coluna", () => {
  assert.equal(letraParaIndice("A"), 0);
  assert.equal(letraParaIndice("T"), 19);
  assert.equal(letraParaIndice("AA"), 26);
  assert.equal(indiceParaLetra(19), "T");
  assert.equal(indiceParaLetra(27), "AB");
});

test("faixa do layout do Lumiar vai de G a U", () => {
  assert.deepEqual(faixaDoLayout(obra.layoutOrcamento), { colunaInicial: "G", colunaFinal: "U" });
});

test("valores do script viram linhas na posição real da planilha", () => {
  const linhas = valoresParaLinhas({ linhaInicial: 17, colunaInicial: "G", totalLinhas: 1, valores: [[5, "01.01.03.02.04"]] });
  assert.equal(linhas.length, 17);
  assert.deepEqual(linhas[16], { G: 5, H: "01.01.03.02.04" });
});

// Resposta simulada do Office Script: linhas 17 a 20, colunas G..U (15 colunas).
function linha(valores: Record<string, string | number>): (string | number)[] {
  return Array.from({ length: 15 }, (_, j) => valores[indiceParaLetra(6 + j)] ?? "");
}
const respostaLeitura = {
  linhaInicial: 17,
  colunaInicial: "G",
  totalLinhas: 4,
  valores: [
    linha({ G: 5, H: "01.01.03.02.04", J: "INSTALACOES DE CANTEIRO", O: 46800, T: 46800 }),
    linha({ G: 6, H: "01.01.03.02.04.60985", I: 60985, J: "SER INSTALACAO ELETRICA PROVISORIA", K: "VB", M: 1, N: 2600, O: 2600, T: 2600 }),
    linha({ G: 6, H: "01.01.03.02.04.61748", I: 61748, J: "VERBA PARA INSTALACOES ELETRICAS", K: "VB", M: 1, N: 10000, O: 10000, T: 10000 }),
    linha({ G: 5, H: "01.01.01.02.02", J: "CONSULTORIAS E ASSESSORIAS", T: 70305 }),
  ],
};

test("lê apropriações pelo fluxo e monta a inclusão no último item", async () => {
  const chamadas: { url: string; corpo: Record<string, unknown> }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    const corpo = JSON.parse(String(init.body));
    chamadas.push({ url, corpo });
    const resposta = url.endsWith("/ler")
      ? respostaLeitura
      : { ok: true, motivo: "Insumo incluído", linhaInserida: 19, formulaApropriacao: "=SUM(T18:T21)", somaIncluiNovaLinha: true };
    return new Response(JSON.stringify(resposta), { status: 200 });
  }) as unknown as typeof fetch;

  const c = new ClienteFluxos({ lerOrcamento: "https://fluxo/ler", inserirInsumo: "https://fluxo/inserir" }, f);
  const ap = await c.lerApropriacoes(obra, arquivo);
  assert.equal(ap.length, 2);
  assert.equal(chamadas[0].corpo.colunaInicial, "G");
  assert.equal(chamadas[0].corpo.linhaCabecalho, 16);
  assert.deepEqual(chamadas[0].corpo.arquivo, { site: obra.onedrive.site, ...arquivo });

  const r = await c.inserirInsumo(obra, arquivo, ap[0], {
    insumo: "70001", descricao: "CABO 10MM", unidade: "M", quantidade: 500, precoUnitario: 6, observacao: "Aprovado pelo gestor",
  });
  assert.equal(r.ok, true);
  assert.equal(chamadas[1].corpo.linhaApropriacao, 17);
  assert.equal(chamadas[1].corpo.linhaUltimoItem, 19);
  assert.equal(JSON.parse(String(chamadas[1].corpo.layoutJson)).reorcado, "T");
});

test("espera a resposta assíncrona do fluxo (202 + Location)", async () => {
  const urls: string[] = [];
  const respostas = [
    new Response(null, { status: 202, headers: { location: "https://fluxo/status/1", "retry-after": "5" } }),
    new Response(null, { status: 202, headers: { location: "https://fluxo/status/1" } }),
    new Response(JSON.stringify(respostaLeitura), { status: 200 }),
  ];
  const f = (async (url: string) => { urls.push(url); return respostas.shift()!; }) as unknown as typeof fetch;
  const esperas: number[] = [];
  const c = new ClienteFluxos({ lerOrcamento: "https://fluxo/ler", inserirInsumo: "https://fluxo/inserir" }, f, { esperar: async (ms) => { esperas.push(ms); } });
  const ap = await c.lerApropriacoes(obra, arquivo);
  assert.equal(ap.length, 2);
  assert.deepEqual(urls, ["https://fluxo/ler", "https://fluxo/status/1", "https://fluxo/status/1"]);
  assert.deepEqual(esperas, [5000, 10000]);
});

test("desiste quando o fluxo passa do tempo limite", async () => {
  const f = (async () => new Response(null, { status: 202, headers: { location: "https://fluxo/status/1" } })) as unknown as typeof fetch;
  const c = new ClienteFluxos({ lerOrcamento: "https://fluxo/ler", inserirInsumo: "https://fluxo/inserir" }, f, { esperar: async () => {}, limiteMs: 25_000 });
  await assert.rejects(c.lerApropriacoes(obra, arquivo), /não terminou/);
});

test("apropriação sem itens não é incluída automaticamente", () => {
  const vazia = { linha: 20, codigo: "01.01.01.02.02", descricao: "X", orcadoOriginal: 0, reorcado: 0, itens: [], linhaParaInserir: 21 };
  assert.throws(() => parametrosInsercao(obra, vazia, {
    insumo: "1", descricao: "X", unidade: "UN", quantidade: 1, precoUnitario: 1, observacao: "",
  }), /à mão/);
});

test("obra real (somente leitura) nunca recebe escrita", () => {
  const arquivoReal = { driveId: obraReal.onedrive.driveId, itemId: "ITEM-REAL", caminho: `${obraReal.onedrive.pastaGerencial}/Gerencial 05-11-26/Revisão 05-11.xlsx` };
  assert.throws(() => garantirEscritaPermitida(obraReal, arquivoReal), /somente leitura/);
});

test("obra de teste não escreve em arquivo da pasta real", () => {
  const arquivoReal = { driveId: obra.onedrive.driveId, itemId: "ITEM-REAL", caminho: `${obraReal.onedrive.pastaGerencial}/Gerencial 05-11-26/Revisão 05-11.xlsx` };
  assert.throws(() => garantirEscritaPermitida(obra, arquivoReal), /não pertence/);
  assert.doesNotThrow(() => garantirEscritaPermitida(obra, arquivo));
});

test("sem a URL de inclusão, a leitura funciona e a inclusão é recusada", async () => {
  const c = ClienteFluxos.doAmbiente({ POWER_AUTOMATE_LER_ORCAMENTO_URL: "https://fluxo/ler" });
  const ap = { linha: 17, codigo: "01.01.01.02.02", descricao: "X", orcadoOriginal: 0, reorcado: 0, itens: [], linhaParaInserir: 18 };
  const insumo = { insumo: "1", descricao: "X", unidade: "UN", quantidade: 1, precoUnitario: 1, observacao: "" };
  await assert.rejects(c.inserirInsumo(obra, arquivo, ap, insumo), /INSERIR_INSUMO_URL não configurada/);
  assert.throws(() => ClienteFluxos.doAmbiente({}), /LER_ORCAMENTO_URL não configurada/);
});
