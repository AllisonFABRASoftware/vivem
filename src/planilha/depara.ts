/**
 * De-para: código da apropriação no Sienge → apropriação (nível 5) da planilha gerencial.
 * Fica em config/depara-*.json. Linha em dúvida guarda só a sugestão e nunca decide de qual verba descontar.
 */
import { readFile } from "node:fs/promises";

export type VinculoDepara =
  | { planilha: string; situacao: "conferido" }
  | { sugestao: string; situacao: "duvida"; duvida: string };

export interface Depara {
  obraSienge: number;
  mapa: Record<string, VinculoDepara>;
}

export type ApropriacaoResolvida =
  | { estado: "conferida"; codigo: string }
  | { estado: "duvida"; sugestao: string; duvida: string }
  | { estado: "sem_vinculo" };

/** "1.001.020.007" e "01.001.020.007" são o mesmo código. */
export function normalizarCodigoSienge(codigo: string): string {
  const [primeiro, ...resto] = codigo.trim().split(".");
  return [primeiro.padStart(2, "0"), ...resto].join(".");
}

export function resolverApropriacao(depara: Depara, codigoSienge: string): ApropriacaoResolvida {
  const chave = normalizarCodigoSienge(codigoSienge);
  const v = Object.hasOwn(depara.mapa, chave) ? depara.mapa[chave] : undefined;
  if (!v) return { estado: "sem_vinculo" };
  if (v.situacao === "conferido") return { estado: "conferida", codigo: v.planilha };
  return { estado: "duvida", sugestao: v.sugestao, duvida: v.duvida };
}

export function validarDepara(depara: Depara): string[] {
  const erros: string[] = [];
  const nivel5 = /^\d{2}(\.\d{2}){4}$/;
  for (const [codigo, v] of Object.entries(depara.mapa)) {
    if (!/^\d{2}(\.\d{3}){3}$/.test(codigo)) erros.push(`${codigo}: código do Sienge fora do formato`);
    if (v.situacao === "conferido") {
      if (!nivel5.test(v.planilha)) erros.push(`${codigo}: código da planilha fora do nível 5`);
    } else if (v.situacao === "duvida") {
      if (!v.duvida) erros.push(`${codigo}: dúvida sem explicação`);
      if ("planilha" in v) erros.push(`${codigo}: linha em dúvida não pode ter "planilha", só "sugestao"`);
    } else erros.push(`${codigo}: situação desconhecida`);
  }
  return erros;
}

export async function carregarDepara(caminho: URL | string): Promise<Depara> {
  const depara = JSON.parse(await readFile(caminho, "utf8")) as Depara;
  const erros = validarDepara(depara);
  if (erros.length > 0) throw new Error(`De-para inválido:\n- ${erros.join("\n- ")}`);
  return depara;
}
