/**
 * Regra da Fase 1: conferência da nota fiscal e do boleto na obra, com o material ainda no caminhão.
 * Função pura: recebe o pedido (Sienge) e os dados já extraídos das fotos pelo Claude.
 */
import { diasEntre, mesmoCnpj, mesmoValor } from "../util/formatos.ts";

export interface PedidoParaConferencia {
  numero: string;
  /** CNPJ da empresa da obra (faturamento). */
  cnpjFaturamento: string;
  cnpjFornecedor: string;
  formaPagamento: string;
  /** Vencimento combinado no pedido (previsão financeira), yyyy-mm-dd. */
  vencimento: string;
  itens: { codigo: string; descricao: string; quantidade: number; precoUnitario: number }[];
}

export interface NotaFiscal {
  numeroPedidoInformado: string | null;
  cnpjDestinatario: string;
  cnpjEmitente: string;
  formaPagamento: string;
  vencimento: string;
  itens: { codigo: string; descricao: string; quantidade: number; precoUnitario: number }[];
}

export interface Boleto {
  cnpjBeneficiario: string;
  cnpjPagador: string;
  valor: number;
  vencimento: string;
}

export type Veredito = "liberar" | "receber_com_alerta" | "devolver" | "nao_descarregar";

export interface Achado {
  verificacao: string;
  gravidade: "alerta" | "devolver" | "nao_descarregar";
  detalhe: string;
}

export interface ResultadoRecebimento {
  veredito: Veredito;
  achados: Achado[];
}

export interface OpcoesRecebimento {
  /** Hoje, yyyy-mm-dd. */
  hoje: string;
  /** Prazo mínimo entre hoje e o vencimento. Pendente: 15 ou 20 dias. */
  prazoMinimoDias: number;
}

export function conferirRecebimento(
  pedido: PedidoParaConferencia | null,
  nf: NotaFiscal,
  boleto: Boleto | null,
  opcoes: OpcoesRecebimento,
): ResultadoRecebimento {
  if (!pedido) {
    return {
      veredito: "nao_descarregar",
      achados: [{ verificacao: "Número do pedido", gravidade: "nao_descarregar", detalhe: "Nota sem pedido no Sienge" }],
    };
  }
  const achados: Achado[] = [];
  const add = (verificacao: string, gravidade: Achado["gravidade"], detalhe: string) =>
    achados.push({ verificacao, gravidade, detalhe });

  if (!mesmoCnpj(nf.cnpjDestinatario, pedido.cnpjFaturamento)) {
    add("CNPJ de faturamento", "devolver", `NF para ${nf.cnpjDestinatario}, pedido é de ${pedido.cnpjFaturamento}`);
  }
  if (!mesmoCnpj(nf.cnpjEmitente, pedido.cnpjFornecedor)) {
    add("Fornecedor", "devolver", `Emitente ${nf.cnpjEmitente} não é o fornecedor do pedido`);
  }

  const itensPedido = new Map(pedido.itens.map((i) => [i.codigo, i]));
  for (const item of nf.itens) {
    const ped = itensPedido.get(item.codigo);
    if (!ped) {
      add("Item", "devolver", `"${item.descricao}" não está no pedido ${pedido.numero}`);
      continue;
    }
    if (item.precoUnitario > ped.precoUnitario && !mesmoValor(item.precoUnitario, ped.precoUnitario)) {
      add("Preço unitário", "devolver", `"${item.descricao}": R$ ${item.precoUnitario.toFixed(2)} na NF, R$ ${ped.precoUnitario.toFixed(2)} no pedido`);
    }
    if (item.quantidade > ped.quantidade) {
      add("Quantidade maior", "devolver", `"${item.descricao}": ${item.quantidade} na NF, ${ped.quantidade} no pedido`);
    } else if (item.quantidade < ped.quantidade) {
      add("Quantidade menor", "alerta", `"${item.descricao}": ${item.quantidade} de ${ped.quantidade}; registrar crédito`);
    }
  }

  if (normal(nf.formaPagamento) !== normal(pedido.formaPagamento)) {
    add("Forma de pagamento", "devolver", `NF: ${nf.formaPagamento}; pedido: ${pedido.formaPagamento}`);
  }
  if (nf.vencimento !== pedido.vencimento) {
    add("Vencimento", "devolver", `NF vence ${nf.vencimento}; combinado ${pedido.vencimento}`);
  }

  if (boleto) {
    if (!mesmoCnpj(boleto.cnpjBeneficiario, nf.cnpjEmitente) || !mesmoCnpj(boleto.cnpjPagador, nf.cnpjDestinatario)) {
      add("Boleto", "devolver", "CNPJ do boleto diferente do da NF");
    }
    const totalNf = nf.itens.reduce((s, i) => s + i.quantidade * i.precoUnitario, 0);
    if (!mesmoValor(boleto.valor, totalNf)) {
      add("Boleto", "devolver", `Boleto de R$ ${boleto.valor.toFixed(2)}, NF soma R$ ${totalNf.toFixed(2)}`);
    }
    if (boleto.vencimento !== nf.vencimento) {
      add("Boleto", "devolver", `Boleto vence ${boleto.vencimento}, NF ${nf.vencimento}`);
    }
  }

  const dias = diasEntre(opcoes.hoje, nf.vencimento);
  if (dias < opcoes.prazoMinimoDias) {
    add("Prazo até o pagamento", "nao_descarregar", `Faltam ${dias} dias; mínimo é ${opcoes.prazoMinimoDias}`);
  }

  return { veredito: vereditoDe(achados), achados };
}

function vereditoDe(achados: Achado[]): Veredito {
  if (achados.some((a) => a.gravidade === "nao_descarregar")) return "nao_descarregar";
  if (achados.some((a) => a.gravidade === "devolver")) return "devolver";
  if (achados.length > 0) return "receber_com_alerta";
  return "liberar";
}

function normal(s: string): string {
  return s.trim().toUpperCase();
}
