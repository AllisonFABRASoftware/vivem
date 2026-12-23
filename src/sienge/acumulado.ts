/**
 * Acumulado dos pedidos da obra por apropriação do Sienge.
 * Ler item por item os pedidos de uma obra leva muitos minutos (limite de 200 requisições/min),
 * então o valor de cada pedido fica guardado em dados/acumulado-<obraId>.json e só os pedidos novos
 * ou alterados são lidos de novo. Situação do pedido (cancelado, reprovado) vem sempre da lista atual.
 * Os valores são por código do Sienge; o de-para é aplicado na hora, então mudança nele vale sem recarregar.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolverApropriacao, type Depara } from "../planilha/depara.ts";
import type { ApropriacaoItemPedido, ClienteSienge, ItemPedidoCompra, PedidoCompra } from "./cliente.ts";

export interface PedidoGuardado {
  /** Muda quando o pedido é alterado no Sienge. */
  versao: string;
  /** Código da apropriação no Sienge → valor do pedido nela. */
  valores: Record<string, number>;
}

export interface Acumulado {
  obraSienge: number;
  pedidos: Record<string, PedidoGuardado>;
}

export interface Comprometido {
  /** Apropriação da planilha → valor já pedido. */
  porApropriacao: Map<string, number>;
  /** Valor em pedidos cuja apropriação está em dúvida ou sem vínculo: não entra em nenhuma verba. */
  foraDaSoma: number;
}

type ClienteAcumulado = Pick<ClienteSienge, "pedidosDaObra" | "itensDoPedido" | "apropriacoesDoItem">;

export function versaoDoPedido(p: PedidoCompra): string {
  return `${p.modifiedAt ?? p.createdAt ?? p.date}|${p.totalAmount}`;
}

/** Pedido cancelado ou reprovado não consome verba. */
export function consomeVerba(p: PedidoCompra): boolean {
  return p.status !== "CANCELED" && p.disapproved !== true;
}

export function valoresDoPedido(itens: { item: ItemPedidoCompra; apropriacoes: ApropriacaoItemPedido[] }[]): Record<string, number> {
  const valores: Record<string, number> = {};
  for (const { item, apropriacoes } of itens) {
    const valor = item.quantity * (item.netPrice ?? item.unitPrice);
    for (const a of apropriacoes) {
      const parte = (valor * a.percentage) / 100;
      if (!Number.isFinite(parte)) throw new Error(`Valor inválido no item ${item.itemNumber}`);
      valores[a.costEstimationItemReference] = (valores[a.costEstimationItemReference] ?? 0) + parte;
    }
  }
  return Object.fromEntries(Object.entries(valores).map(([k, v]) => [k, Math.round(v * 100) / 100]));
}

/** Devolve o acumulado em dia e a lista atual de pedidos. Não altera o objeto recebido. */
export async function atualizarAcumulado(
  cliente: ClienteAcumulado,
  anterior: Acumulado,
  opcoes: { hoje?: Date; intervaloMs?: number } = {},
): Promise<{ acumulado: Acumulado; pedidos: PedidoCompra[]; relidos: number[] }> {
  const fim = new Date((opcoes.hoje ?? new Date()).getTime() + 30 * 86_400_000).toISOString().slice(0, 10);
  const pedidos = await cliente.pedidosDaObra(anterior.obraSienge, "2020-01-01", fim);
  const guardados: Record<string, PedidoGuardado> = {};
  const relidos: number[] = [];

  // Inicia no máximo ~170 requisições por minuto, sem esperar uma terminar para começar a outra.
  const intervalo = opcoes.intervaloMs ?? 350;
  let proxima = Date.now();
  const vez = async () => {
    proxima = Math.max(proxima + intervalo, Date.now());
    await new Promise((r) => setTimeout(r, proxima - Date.now()));
  };

  const fila = pedidos.filter((p) => {
    const g = anterior.pedidos[p.id];
    if (g?.versao !== versaoDoPedido(p)) return true;
    guardados[p.id] = g;
    return false;
  });
  const trabalhar = async () => {
    for (let p = fila.shift(); p; p = fila.shift()) {
      const pedido = p;
      await vez();
      const itens = await cliente.itensDoPedido(pedido.id);
      const lidos = [];
      for (const item of itens) {
        await vez();
        lidos.push({ item, apropriacoes: await cliente.apropriacoesDoItem(pedido.id, item.itemNumber) });
      }
      guardados[pedido.id] = { versao: versaoDoPedido(pedido), valores: valoresDoPedido(lidos) };
      relidos.push(pedido.id);
    }
  };
  await Promise.all(Array.from({ length: 4 }, trabalhar));
  return { acumulado: { obraSienge: anterior.obraSienge, pedidos: guardados }, pedidos, relidos };
}

/** Soma por apropriação da planilha, sem o pedido que está sendo conferido. */
export function comprometidoPorApropriacao(
  acumulado: Acumulado,
  pedidos: PedidoCompra[],
  depara: Depara,
  pedidoEmConferencia: number | null,
): Comprometido {
  if (depara.obraSienge !== acumulado.obraSienge) throw new Error("O de-para e o acumulado são de obras diferentes");
  const porApropriacao = new Map<string, number>();
  let foraDaSoma = 0;
  for (const p of pedidos) {
    if (p.id === pedidoEmConferencia || !consomeVerba(p)) continue;
    const guardado = acumulado.pedidos[p.id];
    if (!guardado) throw new Error(`Pedido ${p.id} não está no acumulado; rode atualizarAcumulado antes`);
    for (const [codigo, valor] of Object.entries(guardado.valores)) {
      const r = resolverApropriacao(depara, codigo);
      if (r.estado === "conferida") porApropriacao.set(r.codigo, (porApropriacao.get(r.codigo) ?? 0) + valor);
      else foraDaSoma += valor;
    }
  }
  for (const [k, v] of porApropriacao) porApropriacao.set(k, Math.round(v * 100) / 100);
  return { porApropriacao, foraDaSoma: Math.round(foraDaSoma * 100) / 100 };
}

export function caminhoDoAcumulado(obraSienge: number): URL {
  return new URL(`../../dados/acumulado-${obraSienge}.json`, import.meta.url);
}

export async function carregarAcumulado(obraSienge: number): Promise<Acumulado> {
  try {
    const a = JSON.parse(await readFile(caminhoDoAcumulado(obraSienge), "utf8")) as Acumulado;
    if (a.obraSienge !== obraSienge) throw new Error(`Acumulado da obra ${a.obraSienge} no arquivo da obra ${obraSienge}`);
    return a;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { obraSienge, pedidos: {} };
    throw e;
  }
}

/** Um pedido por linha, para o arquivo ficar legível. */
export function textoDoAcumulado(a: Acumulado): string {
  const linhas = Object.keys(a.pedidos).map(Number).sort((x, y) => x - y).map((id) => `    "${id}": ${JSON.stringify(a.pedidos[id])}`);
  return `{\n  "obraSienge": ${a.obraSienge},\n  "pedidos": {\n${linhas.join(",\n")}\n  }\n}\n`;
}

export async function gravarAcumulado(a: Acumulado): Promise<void> {
  await mkdir(new URL("./", caminhoDoAcumulado(a.obraSienge)), { recursive: true });
  await writeFile(caminhoDoAcumulado(a.obraSienge), textoDoAcumulado(a));
}
