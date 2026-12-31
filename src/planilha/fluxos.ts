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
  /** Id do item no drive (o "Executar script" só aceita o id, não o caminho). */
  itemId: string;
  /** Caminho completo a partir da raiz do drive. Usado para conferir a pasta da obra. */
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

function comSite(obra: Obra, arquivo: ArquivoPlanilha) {
  return { site: obra.onedrive.site, ...arquivo };
}

export interface OpcoesFluxo {
  f?: typeof fetch;
  esperar?: (ms: number) => Promise<void>;
  limiteMs?: number;
}

/**
 * Os fluxos respondem de forma assíncrona: 202 com o cabeçalho Location, que é consultado
 * até vir a resposta final. O Excel pode levar minutos para abrir a planilha gerencial.
 */
export async function chamarFluxo<T>(url: string, corpo: unknown, opcoes: OpcoesFluxo = {}): Promise<T> {
  const f = opcoes.f ?? fetch;
  const esperar = opcoes.esperar ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const limiteMs = opcoes.limiteMs ?? 15 * 60_000;
  let resp = await f(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  let gasto = 0;
  while (resp.status === 202) {
    const local = resp.headers.get("location");
    if (!local) throw new Error("Fluxo do Power Automate respondeu 202 sem o endereço para consultar o resultado");
    const ms = Math.max(1, Number(resp.headers.get("retry-after") ?? "10")) * 1000;
    gasto += ms;
    if (gasto > limiteMs) throw new Error(`Fluxo do Power Automate não terminou em ${limiteMs / 60_000} min`);
    await esperar(ms);
    resp = await f(local, { method: "GET" });
  }
  if (!resp.ok) throw new Error(`Fluxo do Power Automate respondeu ${resp.status}: ${await resp.text()}`);
  return (await resp.json()) as T;
}

export class ClienteFluxos {
  private readonly urlLer: string;
  private readonly urlInserir: string;
  private readonly f: typeof fetch;
  private readonly esperar: (ms: number) => Promise<void>;
  private readonly limiteMs: number;

  constructor(
    urls: { lerOrcamento: string; inserirInsumo: string },
    f: typeof fetch = fetch,
    opcoes: { esperar?: (ms: number) => Promise<void>; limiteMs?: number } = {},
  ) {
    this.urlLer = urls.lerOrcamento;
    this.urlInserir = urls.inserirInsumo;
    this.f = f;
    this.esperar = opcoes.esperar ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.limiteMs = opcoes.limiteMs ?? 15 * 60_000;
  }

  /** Só a URL de leitura é obrigatória; a de inclusão é cobrada ao incluir. */
  static doAmbiente(env: NodeJS.ProcessEnv = process.env): ClienteFluxos {
    const lerOrcamento = env.POWER_AUTOMATE_LER_ORCAMENTO_URL ?? "";
    const inserirInsumo = env.POWER_AUTOMATE_INSERIR_INSUMO_URL ?? "";
    if (!lerOrcamento) throw new Error("POWER_AUTOMATE_LER_ORCAMENTO_URL não configurada");
    return new ClienteFluxos({ lerOrcamento, inserirInsumo });
  }

  async lerApropriacoes(obra: Obra, arquivo: ArquivoPlanilha): Promise<Apropriacao[]> {
    const { colunaInicial, colunaFinal } = faixaDoLayout(obra.layoutOrcamento);
    const resp = await this.post<RespostaLeitura>(this.urlLer, {
      arquivo: comSite(obra, arquivo),
      aba: obra.onedrive.abaOrcamento,
      linhaCabecalho: obra.layoutOrcamento.linhaCabecalho,
      colunaInicial,
      colunaFinal,
    });
    return lerOrcamento(valoresParaLinhas(resp), obra.layoutOrcamento);
  }

  async inserirInsumo(obra: Obra, arquivo: ArquivoPlanilha, apropriacao: Apropriacao, insumo: InsumoAprovado): Promise<RespostaInsercao> {
    garantirEscritaPermitida(obra, arquivo);
    if (!this.urlInserir) throw new Error("POWER_AUTOMATE_INSERIR_INSUMO_URL não configurada");
    return this.post<RespostaInsercao>(this.urlInserir, { arquivo: comSite(obra, arquivo), ...parametrosInsercao(obra, apropriacao, insumo) });
  }

  private post<T>(url: string, corpo: unknown): Promise<T> {
    return chamarFluxo<T>(url, corpo, { f: this.f, esperar: this.esperar, limiteMs: this.limiteMs });
  }
}
