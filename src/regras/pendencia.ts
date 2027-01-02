/**
 * Pendência gravada na lista "Pendências" a partir do resultado da conferência de um pedido.
 * Função pura. Há uma pendência por pedido: conferir de novo atualiza a mesma linha.
 */
import { createHash } from "node:crypto";
import { reais, type DecisaoPedido, type ResultadoPedido } from "./pedido-orcamento.ts";

export type SituacaoPendencia = "Aguardando gestor" | "Aguardando engenharia" | "Aguardando cliente" | "Sem ação";
export type Papel = "gestor" | "engenharia";

export interface Pendencia {
  /** Identifica o pedido na lista, ex.: "lumiar-teste-831". */
  chave: string;
  /**
   * Muda quando muda algo que exige olhar de novo (decisão, itens, valores ou observação).
   * Com a mesma assinatura o fluxo não altera a linha nem avisa outra vez, e a decisão já tomada fica.
   * O saldo não entra: pedido novo de outra compra não reabre uma decisão.
   */
  assinatura: string;
  titulo: string;
  obra: string;
  pedido: number;
  valor: number;
  decisao: DecisaoPedido;
  situacao: SituacaoPendencia;
  /** Quem precisa agir; null = ninguém é avisado. */
  papel: Papel | null;
  observacaoInterna: string;
  resumo: string;
}

export interface DadosPedido {
  obraId: string;
  obraNome: string;
  pedido: number;
  observacaoInterna?: string | null;
  /** Ressalvas do saldo, ex.: "saldo provisório: sem os pedidos anteriores". */
  avisos?: string[];
}

const DESTINO: Record<DecisaoPedido, { situacao: SituacaoPendencia; papel: Papel | null; texto: string }> = {
  pedir_aprovacao_gestor: { situacao: "Aguardando gestor", papel: "gestor", texto: "precisa de aprovação do gestor" },
  alertar_engenharia: { situacao: "Aguardando engenharia", papel: "engenharia", texto: "fora do orçamento e sem justificativa" },
  conferencia_pendente: { situacao: "Aguardando cliente", papel: null, texto: "aguardando definição da apropriação" },
  conforme: { situacao: "Sem ação", papel: null, texto: "dentro do orçamento" },
};

export function montarPendencia(dados: DadosPedido, resultado: ResultadoPedido): Pendencia {
  if (resultado.itens.length === 0) throw new Error(`Pedido ${dados.pedido} sem itens não gera pendência`);
  const destino = DESTINO[resultado.decisao];
  const observacaoInterna = dados.observacaoInterna?.trim() ?? "";
  const valor = Math.round(resultado.itens.reduce((s, i) => s + i.valorItem, 0) * 100) / 100;
  const itens = resultado.itens.toSorted((a, b) => a.numeroItem - b.numeroItem);
  const assinatura = createHash("sha256")
    .update(JSON.stringify([resultado.decisao, observacaoInterna, itens.map((i) => [i.numeroItem, i.situacao, i.valorItem])]))
    .digest("hex")
    .slice(0, 16);
  return {
    chave: `${dados.obraId}-${dados.pedido}`,
    assinatura,
    titulo: `Pedido ${dados.pedido} (${dados.obraNome}): ${destino.texto}`,
    obra: dados.obraNome,
    pedido: dados.pedido,
    valor,
    decisao: resultado.decisao,
    situacao: destino.situacao,
    papel: destino.papel,
    observacaoInterna,
    resumo: [
      ...itens.map((i) => `Item ${i.numeroItem}, ${reais(i.valorItem)}: ${i.motivo}`),
      ...(dados.avisos ?? []).map((a) => `Atenção: ${a}`),
    ].join("\n"),
  };
}
