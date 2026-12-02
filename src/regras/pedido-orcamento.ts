/**
 * Regra da Fase 1: pedido de compra × orçamento (coluna T da planilha gerencial).
 * Função pura: recebe dados já lidos do Sienge e da planilha; não acessa nada externo.
 */

export interface LinhaOrcamento {
  /** Código da apropriação na planilha (ex.: 01.02.13.004). */
  codigo: string;
  descricao: string;
  /** Valor reorçado do mês (coluna T). */
  reorcado: number;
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
}

export type SituacaoItem = "conforme" | "fora_do_orcamento" | "acima_do_saldo";

export interface ResultadoItem {
  numeroItem: number;
  situacao: SituacaoItem;
  valorItem: number;
  saldoAntes: number | null;
  saldoDepois: number | null;
  motivo: string;
}

export type DecisaoPedido = "conforme" | "alertar_engenharia" | "pedir_aprovacao_gestor";

export interface ResultadoPedido {
  decisao: DecisaoPedido;
  itens: ResultadoItem[];
}

export interface OpcoesPedido {
  /** Folga aceita acima do saldo, em fração (0.05 = 5%). Pendente de definição com o gestor; padrão 0. */
  tolerancia?: number;
}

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
    const linha = item.codigoApropriacao ? porCodigo.get(item.codigoApropriacao) : undefined;
    if (!linha) {
      return {
        numeroItem: item.numeroItem,
        situacao: "fora_do_orcamento",
        valorItem,
        saldoAntes: null,
        saldoDepois: null,
        motivo: `"${item.descricao}" não está orçado na coluna T`,
      };
    }
    const jaUsado = consumido.get(linha.codigo) ?? 0;
    const saldoAntes = arred(linha.reorcado - linha.comprometido - jaUsado);
    const saldoDepois = arred(saldoAntes - valorItem);
    consumido.set(linha.codigo, jaUsado + valorItem);
    const limite = -Math.abs(linha.reorcado) * tolerancia;
    if (saldoDepois < limite - 0.005) {
      return {
        numeroItem: item.numeroItem,
        situacao: "acima_do_saldo",
        valorItem,
        saldoAntes,
        saldoDepois,
        motivo: `"${item.descricao}" passa o saldo de ${linha.codigo} em R$ ${(-saldoDepois).toFixed(2)}`,
      };
    }
    return { numeroItem: item.numeroItem, situacao: "conforme", valorItem, saldoAntes, saldoDepois, motivo: "dentro do saldo" };
  });

  const temDesvio = resultados.some((r) => r.situacao !== "conforme");
  const decisao: DecisaoPedido = !temDesvio
    ? "conforme"
    : temObservacaoJustificando
      ? "pedir_aprovacao_gestor"
      : "alertar_engenharia";
  return { decisao, itens: resultados };
}

function arred(v: number): number {
  return Math.round(v * 100) / 100;
}
