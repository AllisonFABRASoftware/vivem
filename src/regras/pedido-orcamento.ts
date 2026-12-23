/**
 * Regra da Fase 1: pedido de compra × orçamento (coluna T da planilha gerencial).
 * Função pura: recebe dados já lidos do Sienge e da planilha; não acessa nada externo.
 */

export interface LinhaOrcamento {
  /** Código da apropriação na planilha (ex.: 01.02.13.004). */
  codigo: string;
  descricao: string;
  /** Valor reorçado do mês (coluna T). null = célula vazia: não há com o que comparar. */
  reorcado: number | null;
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

export type SituacaoItem = "conforme" | "fora_do_orcamento" | "acima_do_saldo" | "apropriacao_em_duvida" | "sem_reorcado";

export interface ResultadoItem {
  numeroItem: number;
  situacao: SituacaoItem;
  valorItem: number;
  saldoAntes: number | null;
  saldoDepois: number | null;
  motivo: string;
}

/** "conferencia_pendente": nenhum desvio achado, mas há item sem apropriação definida ou em verba com a coluna T vazia. */
export type DecisaoPedido = "conforme" | "conferencia_pendente" | "alertar_engenharia" | "pedir_aprovacao_gestor";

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
    if (item.duvidaApropriacao) {
      return {
        numeroItem: item.numeroItem,
        situacao: "apropriacao_em_duvida",
        valorItem,
        saldoAntes: null,
        saldoDepois: null,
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
        motivo: `"${item.descricao}" não está orçado na coluna T`,
      };
    }
    if (linha.reorcado === null) {
      return {
        numeroItem: item.numeroItem,
        situacao: "sem_reorcado",
        valorItem,
        saldoAntes: null,
        saldoDepois: null,
        motivo: `"${item.descricao}" não foi comparado: a coluna T de ${linha.codigo} está vazia`,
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

  const temPendencia = resultados.some((r) => r.situacao === "apropriacao_em_duvida" || r.situacao === "sem_reorcado");
  const temDesvio = resultados.some((r) => r.situacao === "fora_do_orcamento" || r.situacao === "acima_do_saldo");
  const decisao: DecisaoPedido = !temDesvio
    ? temPendencia
      ? "conferencia_pendente"
      : "conforme"
    : temObservacaoJustificando
      ? "pedir_aprovacao_gestor"
      : "alertar_engenharia";
  return { decisao, itens: resultados };
}

function arred(v: number): number {
  return Math.round(v * 100) / 100;
}
