/**
 * Chamadas aos fluxos do Power Automate que rodam os Office Scripts da planilha gerencial.
 * Os fluxos têm gatilho HTTP ("Quando uma solicitação HTTP é recebida") e devolvem o retorno do script.
 *  - POWER_AUTOMATE_LER_ORCAMENTO_URL   → office-scripts/ler-orcamento.ts
 *  - POWER_AUTOMATE_INSERIR_INSUMO_URL  → office-scripts/inserir-insumo.ts
 */
import type { Obra } from "../registro/obras.ts";
import { lerOrcamento, type Apropriacao, type LayoutOrcamento, type LinhaPlanilha } from "./orcamento.ts";

export interface RespostaLeitura {
  linhaInicial: number;
  colunaInicial: string;
  totalLinhas: number;
  valores: (string | number | boolean)[][];
}

export interface RespostaInsercao {
  ok: boolean;
  motivo: string;
  linhaInserida: number;
  formulaApropriacao: string;
  somaIncluiNovaLinha: boolean;
}

/** Arquivo da planilha vigente, como o Power Automate precisa para "Executar script". */
export interface ArquivoPlanilha {
  driveId: string;
  /** Caminho completo a partir da raiz do drive. */
  caminho: string;
}

export interface InsumoAprovado {
  insumo: string;
  descricao: string;
  unidade: string;
  quantidade: number;
  precoUnitario: number;
  observacao: string;
}

// ---------- partes puras

export function letraParaIndice(letra: string): number {
  let n = 0;
  for (const ch of letra.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export function indiceParaLetra(indice: number): string {
  let s = "";
  for (let n = indice + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** Faixa mínima de colunas que cobre todas as colunas do layout. */
export function faixaDoLayout(layout: LayoutOrcamento): { colunaInicial: string; colunaFinal: string } {
  const indices = Object.values(layout.colunas).map(letraParaIndice);
  return { colunaInicial: indiceParaLetra(Math.min(...indices)), colunaFinal: indiceParaLetra(Math.max(...indices)) };
}

/** Converte a resposta do script em linhas indexadas pela posição real na planilha (linhas[i] = linha i+1). */
export function valoresParaLinhas(resp: RespostaLeitura): LinhaPlanilha[] {
  const base = letraParaIndice(resp.colunaInicial);
  const linhas: LinhaPlanilha[] = Array.from({ length: resp.linhaInicial - 1 }, () => ({}));
  for (const valores of resp.valores) {
    const linha: LinhaPlanilha = {};
    valores.forEach((v, j) => {
      linha[indiceParaLetra(base + j)] = typeof v === "boolean" ? String(v) : v;
    });
    linhas.push(linha);
  }
  return linhas;
}

/** Monta os parâmetros do script de inserção a partir da apropriação lida. */
export function parametrosInsercao(obra: Obra, apropriacao: Apropriacao, insumo: InsumoAprovado) {
  if (apropriacao.itens.length === 0) {
    throw new Error(`A apropriação ${apropriacao.codigo} não tem itens; a inclusão precisa ser feita à mão pela engenharia.`);
  }
  const ultimo = apropriacao.itens[apropriacao.itens.length - 1];
  return {
    aba: obra.onedrive.abaOrcamento,
    layoutJson: JSON.stringify(obra.layoutOrcamento.colunas),
    linhaApropriacao: apropriacao.linha,
    codigoApropriacao: apropriacao.codigo,
    linhaUltimoItem: ultimo.linha,
    ...insumo,
  };
}

/** Barra qualquer escrita em obra somente leitura ou fora da pasta da própria obra. */
export function garantirEscritaPermitida(obra: Obra, arquivo: ArquivoPlanilha): void {
  if (obra.somenteLeitura) {
    throw new Error(`A obra "${obra.nome}" está como somente leitura; nada é escrito na planilha dela.`);
  }
  if (arquivo.driveId !== obra.onedrive.driveId || !arquivo.caminho.startsWith(obra.onedrive.pastaRaiz + "/")) {
    throw new Error(`O arquivo ${arquivo.caminho} não pertence à pasta da obra "${obra.nome}".`);
  }
}

// ---------- chamadas

export class ClienteFluxos {
  private readonly urlLer: string;
  private readonly urlInserir: string;
  private readonly f: typeof fetch;

  constructor(urls: { lerOrcamento: string; inserirInsumo: string }, f: typeof fetch = fetch) {
    this.urlLer = urls.lerOrcamento;
    this.urlInserir = urls.inserirInsumo;
    this.f = f;
  }

  static doAmbiente(env: NodeJS.ProcessEnv = process.env): ClienteFluxos {
    const lerOrcamento = env.POWER_AUTOMATE_LER_ORCAMENTO_URL ?? "";
    const inserirInsumo = env.POWER_AUTOMATE_INSERIR_INSUMO_URL ?? "";
    if (!lerOrcamento || !inserirInsumo) throw new Error("URLs dos fluxos do Power Automate não configuradas");
    return new ClienteFluxos({ lerOrcamento, inserirInsumo });
  }

  async lerApropriacoes(obra: Obra, arquivo: ArquivoPlanilha): Promise<Apropriacao[]> {
    const { colunaInicial, colunaFinal } = faixaDoLayout(obra.layoutOrcamento);
    const resp = await this.post<RespostaLeitura>(this.urlLer, {
      arquivo,
      aba: obra.onedrive.abaOrcamento,
      linhaCabecalho: obra.layoutOrcamento.linhaCabecalho,
      colunaInicial,
      colunaFinal,
    });
    return lerOrcamento(valoresParaLinhas(resp), obra.layoutOrcamento);
  }

  async inserirInsumo(obra: Obra, arquivo: ArquivoPlanilha, apropriacao: Apropriacao, insumo: InsumoAprovado): Promise<RespostaInsercao> {
    garantirEscritaPermitida(obra, arquivo);
    return this.post<RespostaInsercao>(this.urlInserir, { arquivo, ...parametrosInsercao(obra, apropriacao, insumo) });
  }

  private async post<T>(url: string, corpo: unknown): Promise<T> {
    const resp = await this.f(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    if (!resp.ok) throw new Error(`Fluxo do Power Automate respondeu ${resp.status}: ${await resp.text()}`);
    return (await resp.json()) as T;
  }
}
