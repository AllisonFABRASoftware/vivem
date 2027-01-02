/** Envio do resultado ao fluxo "Vivem - Resultado" (POWER_AUTOMATE_RESULTADO_URL), que grava a pendência e avisa quem precisa agir. */
import { chamarFluxo, type OpcoesFluxo } from "./planilha/fluxos.ts";
import type { Obra } from "./registro/obras.ts";
import type { Pendencia } from "./regras/pendencia.ts";

export interface RespostaResultado {
  ok: boolean;
  acao: "criada" | "atualizada" | "sem_mudanca";
  /** "falhou": a pendência foi gravada, mas o e-mail não saiu e não será tentado de novo. */
  aviso: "enviado" | "falhou" | "nao_necessario";
}

export async function enviarResultado(obra: Obra, pendencia: Pendencia, opcoes: OpcoesFluxo & { url?: string } = {}): Promise<RespostaResultado> {
  const url = opcoes.url ?? process.env.POWER_AUTOMATE_RESULTADO_URL;
  if (!url) throw new Error("POWER_AUTOMATE_RESULTADO_URL não configurada");
  if (!pendencia.chave.startsWith(`${obra.id}-`)) throw new Error("A pendência é de outra obra");
  // Sem responsável no registro vai vazio, e o fluxo avisa a conta de Tecnologia.
  const avisarEmail = pendencia.papel ? (obra.responsaveis[pendencia.papel] ?? "") : "";
  const r = await chamarFluxo<RespostaResultado>(url, { ...pendencia, papel: pendencia.papel ?? "", avisarEmail, ambiente: obra.ambiente }, opcoes);
  if (r.ok !== true) throw new Error("O fluxo não confirmou a gravação do resultado");
  return r;
}
