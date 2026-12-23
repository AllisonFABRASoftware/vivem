/**
 * Lê a aba "Orçamento" da planilha gerencial já extraída como linhas (coluna → valor).
 * A extração (Graph/Office Script) fica fora daqui; esta parte é pura e testável.
 *
 * Estrutura do Lumiar (Revisão 05-11.xlsx): cabeçalho na linha 16, código hierárquico em H
 * (ex.: 01.01.03.02.04 = apropriação, nível 5; 01.01.03.02.04.60984 = item, nível 6),
 * código do insumo em I, valor original em O e reorçado do mês em T.
 */

export type LinhaPlanilha = Record<string, string | number | null | undefined>;

export interface LayoutOrcamento {
  linhaCabecalho: number;
  colunas: {
    nivel: string;
    codigo: string;
    insumo: string;
    descricao: string;
    unidade: string;
    quantidade: string;
    precoUnitario: string;
    orcadoOriginal: string;
    reorcado: string;
    observacao: string;
    fatorRevisao: string;
    comentario: string;
  };
  nivelApropriacao: number;
  nivelItem: number;
}

export interface ItemOrcado {
  linha: number;
  codigo: string;
  insumo: string | null;
  descricao: string;
  unidade: string | null;
  quantidade: number;
  precoUnitario: number;
  orcadoOriginal: number;
  reorcado: number;
}

export interface Apropriacao {
  linha: number;
  codigo: string;
  descricao: string;
  orcadoOriginal: number;
  /** null = célula da coluna T vazia (reorçado não definido), diferente de zero. */
  reorcado: number | null;
  itens: ItemOrcado[];
  /** Linha onde um insumo novo deve ser inserido (logo após o último item da apropriação). */
  linhaParaInserir: number;
}

/** `linhas[i]` corresponde à linha `i + 1` da planilha. */
export function lerOrcamento(linhas: LinhaPlanilha[], layout: LayoutOrcamento): Apropriacao[] {
  const c = layout.colunas;
  const apropriacoes: Apropriacao[] = [];
  let atual: Apropriacao | null = null;

  for (let i = layout.linhaCabecalho; i < linhas.length; i++) {
    const l = linhas[i];
    const numeroLinha = i + 1;
    const nivel = numero(l[c.nivel]);
    const codigo = texto(l[c.codigo]);
    if (!codigo || !nivel) continue;

    if (nivel < layout.nivelApropriacao) {
      atual = null;
    } else if (nivel === layout.nivelApropriacao) {
      atual = {
        linha: numeroLinha,
        codigo,
        descricao: texto(l[c.descricao]) ?? "",
        orcadoOriginal: numero(l[c.orcadoOriginal]) ?? 0,
        reorcado: numero(l[c.reorcado]),
        itens: [],
        linhaParaInserir: numeroLinha + 1,
      };
      apropriacoes.push(atual);
    } else if (nivel === layout.nivelItem && atual && codigo.startsWith(atual.codigo + ".")) {
      atual.itens.push({
        linha: numeroLinha,
        codigo,
        insumo: texto(l[c.insumo]),
        descricao: texto(l[c.descricao]) ?? "",
        unidade: texto(l[c.unidade]),
        quantidade: numero(l[c.quantidade]) ?? 0,
        precoUnitario: numero(l[c.precoUnitario]) ?? 0,
        orcadoOriginal: numero(l[c.orcadoOriginal]) ?? 0,
        reorcado: numero(l[c.reorcado]) ?? 0,
      });
      atual.linhaParaInserir = numeroLinha + 1;
    }
  }
  return apropriacoes;
}

/** Soma da coluna T dos itens (usada quando o total da apropriação está vazio). */
export function somaReorcadoItens(a: Apropriacao): number {
  return a.itens.reduce((s, i) => s + i.reorcado, 0);
}

/** Procura a apropriação que já tem o insumo (pelo código do insumo). */
export function apropriacaoDoInsumo(apropriacoes: Apropriacao[], insumo: string): Apropriacao | undefined {
  return apropriacoes.find((a) => a.itens.some((i) => i.insumo === insumo));
}

function texto(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" || s.startsWith("#") ? null : s;
}

function numero(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = texto(v);
  if (s === null || s === "-") return null;
  // Aceita "4,000.00" (en) e "4.000,00" (pt-BR): o último separador é o decimal.
  const ultimoPonto = s.lastIndexOf(".");
  const ultimaVirgula = s.lastIndexOf(",");
  const limpo =
    ultimaVirgula > ultimoPonto
      ? s.replace(/\./g, "").replace(",", ".")
      : s.replace(/,/g, "");
  const n = Number(limpo.replace(/%$/, ""));
  return Number.isFinite(n) ? n : null;
}
