/**
 * Regra da Fase 1: pedido de compra × orçamento (coluna T da planilha gerencial).
 * Função pura: recebe dados já lidos do Sienge e da planilha; não acessa nada externo.
 */

export interface LinhaOrcamento {
  /** Código da apropriação na planilha (ex.: 01.02.13.004). */
  codigo: string;
  descricao: string;
  /** Valor reorçado do mês (coluna T). null = célula vazia: ver `verbaDaLinha`. */
  reorcado: number | null;
  /** Soma da coluna T dos itens da apropriação (`somaReorcadoItens`). */
  reorcadoItens: number;
  /** Orçamento inicial (coluna O). */
  orcadoOriginal: number;
  /** Já comprometido/incorrido nessa linha. */
  comprometido: number;
}

export interface ItemPedido {
  numeroItem: number;
  descricao: string;
  quantidade: number;
  precoUnitario: number;
  /** Código da apropriação já casado pelo Claude (null = não encontrou no orçamento). */
  codigoApropriacao: string | null;
  /** Preenchido quando o de-para da apropriação está em dúvida: o item não é comparado com nenhuma verba. */
  duvidaApropriacao?: string;
}

export type SituacaoItem = "conforme" | "fora_do_orcamento" | "acima_do_saldo" | "apropriacao_em_duvida";

/** Coluna usada na comparação. */
export type BaseComparacao = "reorcado" | "reorcado_itens" | "orcado_original";

export interface ResultadoItem {
  numeroItem: number;
  situacao: SituacaoItem;
  valorItem: number;
  saldoAntes: number | null;
  saldoDepois: number | null;
  /** null quando o item não foi comparado com nenhuma verba. */
  base: BaseComparacao | null;
  motivo: string;
}

/** "conferencia_pendente": nenhum desvio achado, mas há item cuja apropriação o cliente ainda não definiu. */
export type DecisaoPedido = "conforme" | "conferencia_pendente" | "alertar_engenharia" | "pedir_aprovacao_gestor";

export interface ResultadoPedido {
  decisao: DecisaoPedido;
  itens: ResultadoItem[];
}

export interface OpcoesPedido {
  /** Folga aceita acima do saldo, em fração (0.05 = 5%). Pendente de definição com o gestor; padrão 0. */
  tolerancia?: number;
}

/**
 * Verba da apropriação (decisões do gestor, 23/12/2026):
 * coluna T preenchida vale sempre, mesmo zero; com a T vazia, vale a soma da T dos itens
 * se for maior que o orçamento inicial (coluna O); senão, vale o inicial.
 */
export function verbaDaLinha(linha: LinhaOrcamento): { valor: number; base: BaseComparacao } {
  if (linha.reorcado !== null) return { valor: linha.reorcado, base: "reorcado" };
  if (!Number.isFinite(linha.reorcadoItens) || !Number.isFinite(linha.orcadoOriginal)) {
    throw new Error(`Verba inválida em ${linha.codigo}`);
  }
  return linha.reorcadoItens > linha.orcadoOriginal
    ? { valor: linha.reorcadoItens, base: "reorcado_itens" }
    : { valor: linha.orcadoOriginal, base: "orcado_original" };
}

const EXPLICACAO_BASE: Record<BaseComparacao, string> = {
  reorcado: "",
  reorcado_itens: " (soma da coluna T dos itens; total da T vazio)",
  orcado_original: " (orçamento inicial; coluna T vazia)",
};

export function compararPedido(
  itens: ItemPedido[],
  orcamento: LinhaOrcamento[],
  temObservacaoJustificando: boolean,
  opcoes: OpcoesPedido = {},
): ResultadoPedido {
  const tolerancia = opcoes.tolerancia ?? 0;
  const porCodigo = new Map(orcamento.map((l) => [l.codigo, l]));
  // Itens do mesmo pedido na mesma apropriação consomem o mesmo saldo.
  const consumido = new Map<string, number>();

  const resultados = itens.map((item): ResultadoItem => {
    const valorItem = arred(item.quantidade * item.precoUnitario);
    if (item.duvidaApropriacao) {
      return {
        numeroItem: item.numeroItem,
        situacao: "apropriacao_em_duvida",
        valorItem,
        saldoAntes: null,
        saldoDepois: null,
        base: null,
        motivo: `"${item.descricao}" não foi comparado: ${item.duvidaApropriacao}`,
      };
    }
    const linha = item.codigoApropriacao ? porCodigo.get(item.codigoApropriacao) : undefined;
    if (!linha) {
      return {
        numeroItem: item.numeroItem,
        situacao: "fora_do_orcamento",
        valorItem,
        saldoAntes: null,
        saldoDepois: null,
        base: null,
        motivo: `"${item.descricao}" não está no orçamento`,
      };
    }
    const { valor: verba, base } = verbaDaLinha(linha);
    if (!Number.isFinite(verba) || !Number.isFinite(valorItem)) {
      throw new Error(`Valor inválido ao comparar "${item.descricao}" com ${linha.codigo}`);
    }
    const sufixo = EXPLICACAO_BASE[base];
    const jaUsado = consumido.get(linha.codigo) ?? 0;
    const saldoAntes = arred(verba - linha.comprometido - jaUsado);
    const saldoDepois = arred(saldoAntes - valorItem);
    consumido.set(linha.codigo, jaUsado + valorItem);
    const limite = -Math.abs(verba) * tolerancia;
    if (saldoDepois < limite - 0.005) {
      return {
        numeroItem: item.numeroItem,
        situacao: "acima_do_saldo",
        valorItem,
        saldoAntes,
        saldoDepois,
        base,
        motivo: `"${item.descricao}" passa o saldo de ${linha.codigo} em ${reais(-saldoDepois)}${sufixo}`,
      };
    }
    return { numeroItem: item.numeroItem, situacao: "conforme", valorItem, saldoAntes, saldoDepois, base, motivo: `dentro do saldo${sufixo}` };
  });

  const temDuvida = resultados.some((r) => r.situacao === "apropriacao_em_duvida");
  const temDesvio = resultados.some((r) => r.situacao === "fora_do_orcamento" || r.situacao === "acima_do_saldo");
  const decisao: DecisaoPedido = !temDesvio
    ? temDuvida
      ? "conferencia_pendente"
      : "conforme"
    : temObservacaoJustificando
      ? "pedir_aprovacao_gestor"
      : "alertar_engenharia";
  return { decisao, itens: resultados };
}

/** Ex.: R$ 1.698,18 */
export function reais(v: number): string {
  return `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function arred(v: number): number {
  return Math.round(v * 100) / 100;
}
