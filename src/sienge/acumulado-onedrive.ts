/**
 * Acumulado guardado na pasta da obra no OneDrive, pelo fluxo "Vivem - Acumulado" (POWER_AUTOMATE_ACUMULADO_URL).
 * Duas conferências ao mesmo tempo podem gravar por cima uma da outra; o pedido que sumir é relido na próxima.
 */
import { chamarFluxo, garantirEscritaPermitida, type OpcoesFluxo } from "../planilha/fluxos.ts";
import type { Obra } from "../registro/obras.ts";
import { textoDoAcumulado, type Acumulado } from "./acumulado.ts";

type Opcoes = OpcoesFluxo & { url?: string };

function destino(obra: Obra) {
  if (obra.sienge.obraId === null) throw new Error(`A obra "${obra.nome}" não tem código do Sienge`);
  return { site: obra.onedrive.site, pasta: obra.onedrive.pastaRaiz, nome: `acumulado-${obra.sienge.obraId}.json` };
}

function urlDoFluxo(opcoes: Opcoes): string {
  const url = opcoes.url ?? process.env.POWER_AUTOMATE_ACUMULADO_URL;
  if (!url) throw new Error("POWER_AUTOMATE_ACUMULADO_URL não configurada");
  return url;
}

/** Devolve null quando o arquivo ainda não existe na pasta da obra. */
export async function lerAcumuladoDaObra(obra: Obra, opcoes: Opcoes = {}): Promise<Acumulado | null> {
  const r = await chamarFluxo<{ existe: boolean; conteudo?: string }>(urlDoFluxo(opcoes), { acao: "ler", ...destino(obra) }, opcoes);
  if (r.existe === false) return null;
  if (r.existe !== true || typeof r.conteudo !== "string") throw new Error("Resposta inesperada do fluxo do acumulado");
  const a = JSON.parse(r.conteudo.replace(/^\uFEFF/, "")) as Acumulado;
  if (a.obraSienge !== obra.sienge.obraId || !a.pedidos) throw new Error(`Acumulado inválido na pasta da obra "${obra.nome}"`);
  return a;
}

export async function gravarAcumuladoDaObra(obra: Obra, a: Acumulado, opcoes: Opcoes = {}): Promise<void> {
  const d = destino(obra);
  garantirEscritaPermitida(obra, { driveId: obra.onedrive.driveId, itemId: "", caminho: `${d.pasta}/${d.nome}` });
  if (a.obraSienge !== obra.sienge.obraId) throw new Error("O acumulado é de outra obra");
  if (Object.keys(a.pedidos).length === 0) throw new Error("Acumulado vazio não é gravado por cima do existente");
  const r = await chamarFluxo<{ ok: boolean }>(urlDoFluxo(opcoes), { acao: "gravar", ...d, conteudo: textoDoAcumulado(a) }, opcoes);
  if (r.ok !== true) throw new Error("O fluxo não confirmou a gravação do acumulado");
}
