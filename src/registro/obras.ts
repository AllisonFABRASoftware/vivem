import { readFile } from "node:fs/promises";
import type { LayoutOrcamento } from "../planilha/orcamento.ts";

export type SituacaoObra = "em_preparacao" | "ativa" | "encerrada";
export type Ambiente = "producao" | "teste";

export interface Obra {
  id: string;
  nome: string;
  /** "teste" = cópia da obra para testes; "producao" = dados reais. */
  ambiente: Ambiente;
  /** Quando true, nenhuma automação escreve na planilha desta obra. */
  somenteLeitura: boolean;
  situacao: SituacaoObra;
  sienge: {
    obraId: number | null;
    empresaId: number | null;
    centroCustoId: number | null;
    cnpj: string | null;
  };
  onedrive: {
    /** Endereço do OneDrive/SharePoint dono da pasta (campo "Local" do Executar script). */
    site: string;
    driveId: string;
    pastaRaiz: string;
    pastaGerencial: string;
    padraoPastaVigente: string;
    padraoPlanilhaVigente: string;
    abaOrcamento: string;
    colunaReorcado: string;
  };
  layoutOrcamento: LayoutOrcamento;
  responsaveis: {
    engenharia: string | null;
    gestor: string | null;
    recebedor: string | null;
  };
}

export interface Registro {
  obras: Obra[];
}

const URL_PADRAO = new URL("../../config/obras.json", import.meta.url);

export async function carregarRegistro(caminho: URL | string = URL_PADRAO): Promise<Registro> {
  const bruto = JSON.parse(await readFile(caminho, "utf8")) as Registro;
  const erros = validarRegistro(bruto);
  if (erros.length > 0) {
    throw new Error(`Registro de obras inválido:\n- ${erros.join("\n- ")}`);
  }
  return bruto;
}

/** Erros estruturais: o arquivo não pode ser usado enquanto houver algum. */
export function validarRegistro(registro: Registro): string[] {
  const erros: string[] = [];
  if (!Array.isArray(registro.obras)) return ["campo 'obras' ausente"];
  const ids = new Set<string>();
  for (const obra of registro.obras) {
    const rotulo = obra.id || "(sem id)";
    if (!obra.id || !/^[a-z0-9-]+$/.test(obra.id)) erros.push(`${rotulo}: id deve ter só letras minúsculas, números e hífen`);
    if (ids.has(obra.id)) erros.push(`${rotulo}: id repetido`);
    ids.add(obra.id);
    if (!["em_preparacao", "ativa", "encerrada"].includes(obra.situacao)) erros.push(`${rotulo}: situação desconhecida`);
    if (obra.ambiente !== "producao" && obra.ambiente !== "teste") erros.push(`${rotulo}: ambiente deve ser "producao" ou "teste"`);
    if (typeof obra.somenteLeitura !== "boolean") erros.push(`${rotulo}: somenteLeitura deve ser true ou false`);
    if (obra.ambiente === "teste" && !/teste/i.test(obra.onedrive?.pastaRaiz ?? "")) {
      erros.push(`${rotulo}: obra de teste precisa apontar para uma pasta com "Teste" no nome`);
    }
    if (!obra.onedrive?.driveId || !obra.onedrive?.pastaGerencial) erros.push(`${rotulo}: pasta do OneDrive incompleta`);
    if (!/^[A-Z]{1,2}$/.test(obra.onedrive?.colunaReorcado ?? "")) erros.push(`${rotulo}: coluna de reorçamento inválida`);
  }
  return erros;
}

/**
 * Acha a obra de um evento do Sienge. A obra real e a cópia de teste usam o mesmo código no Sienge,
 * então o ambiente da rotina (AUTOMACAO_AMBIENTE) decide qual pasta recebe o resultado.
 */
export function obraPorSienge(registro: Registro, obraId: number, ambiente: Ambiente): Obra | undefined {
  return registro.obras.find((o) => o.sienge.obraId === obraId && o.ambiente === ambiente);
}

export function ambienteDaRotina(env: NodeJS.ProcessEnv = process.env): Ambiente {
  // Padrão seguro: sem configuração explícita, a rotina trabalha no ambiente de teste.
  return env.AUTOMACAO_AMBIENTE === "producao" ? "producao" : "teste";
}

export interface ItemChecklist {
  item: string;
  ok: boolean;
}

/**
 * Checklist de prontidão (só o que dá para checar a partir do registro).
 * Itens que dependem do Sienge ou do OneDrive são conferidos pela rotina do Claude.
 */
export function checklistDoRegistro(obra: Obra): ItemChecklist[] {
  return [
    { item: "Código da obra no Sienge", ok: obra.sienge.obraId !== null },
    { item: "Empresa e CNPJ no Sienge", ok: obra.sienge.empresaId !== null && !!obra.sienge.cnpj },
    { item: "Centro de custo no Sienge", ok: obra.sienge.centroCustoId !== null },
    { item: "Pasta Gerencial no OneDrive", ok: !!obra.onedrive.pastaGerencial },
    { item: "Responsável da engenharia", ok: !!obra.responsaveis.engenharia },
    { item: "Gestor aprovador", ok: !!obra.responsaveis.gestor },
    { item: "Recebedor na obra", ok: !!obra.responsaveis.recebedor },
  ];
}

export function obraPronta(obra: Obra): boolean {
  return checklistDoRegistro(obra).every((i) => i.ok);
}
