/**
 * Office Script: insere um insumo aprovado pelo gestor dentro da apropriação correta da aba de orçamento.
 * Roda no Excel Online, chamado pelo fluxo "Inserir insumo" do Power Automate.
 *
 * Segurança:
 *  - Confere se a apropriação e o último item ainda estão nas linhas informadas (a planilha pode ter mudado
 *    desde a leitura). Se não estiverem, não altera nada e devolve ok=false.
 *  - Insere uma linha NA POSIÇÃO do último item, para a faixa da soma da apropriação crescer sozinha
 *    (ex.: =SUM(T24:T48) vira =SUM(T24:T49)). Depois o último item volta para a linha dele e o insumo
 *    novo fica logo abaixo, ainda dentro da soma. Resultado: o insumo novo é o último item da apropriação.
 *  - Não mexe em colunas, abas nem na linha da apropriação.
 *
 * Parâmetros:
 *  - aba: ex.: "Orçamento"
 *  - layoutJson: JSON com as letras das colunas, igual a config/obras.json → layoutOrcamento.colunas
 *  - linhaApropriacao, codigoApropriacao: linha e código (nível 5) lidos antes
 *  - linhaUltimoItem: linha do último item (nível 6) da apropriação
 *  - insumo, descricao, unidade, quantidade, precoUnitario, observacao: dados do item aprovado
 */
interface Colunas {
  nivel: string;
  codigo: string;
  insumo: string;
  descricao: string;
  unidade: string;
  quantidade: string;
  precoUnitario: string;
  orcadoOriginal: string;
  reorcado: string;
  observacao: string;
  fatorRevisao: string;
  comentario: string;
}

function main(
  workbook: ExcelScript.Workbook,
  aba: string,
  layoutJson: string,
  linhaApropriacao: number,
  codigoApropriacao: string,
  linhaUltimoItem: number,
  insumo: string,
  descricao: string,
  unidade: string,
  quantidade: number,
  precoUnitario: number,
  observacao: string,
): { ok: boolean; motivo: string; linhaInserida: number; formulaApropriacao: string; somaIncluiNovaLinha: boolean } {
  const falha = (motivo: string) => ({ ok: false, motivo, linhaInserida: 0, formulaApropriacao: "", somaIncluiNovaLinha: false });
  const planilha = workbook.getWorksheet(aba);
  if (!planilha) return falha(`Aba não encontrada: ${aba}`);
  const c = JSON.parse(layoutJson) as Colunas;
  const celula = (col: string, linha: number) => planilha.getRange(`${col}${linha}`);
  const texto = (col: string, linha: number) => String(celula(col, linha).getValue()).trim();

  // 1. Conferências antes de mexer.
  if (texto(c.codigo, linhaApropriacao) !== codigoApropriacao || Number(celula(c.nivel, linhaApropriacao).getValue()) !== 5) {
    return falha(`A apropriação ${codigoApropriacao} não está mais na linha ${linhaApropriacao}. Ler o orçamento de novo.`);
  }
  if (linhaUltimoItem <= linhaApropriacao) return falha("Linha do último item inválida");
  const codigoUltimo = texto(c.codigo, linhaUltimoItem);
  if (Number(celula(c.nivel, linhaUltimoItem).getValue()) !== 6 || !codigoUltimo.startsWith(codigoApropriacao + ".")) {
    return falha(`A linha ${linhaUltimoItem} não é mais um item de ${codigoApropriacao}. Ler o orçamento de novo.`);
  }
  if (!(quantidade > 0) || !(precoUnitario >= 0)) return falha("Quantidade ou preço inválido");

  // 2. Insere uma linha na posição do último item: a faixa da soma cresce e o último item desce uma linha.
  planilha.getRange(`${linhaUltimoItem}:${linhaUltimoItem}`).insert(ExcelScript.InsertShiftDirection.down);
  const nova = linhaUltimoItem + 1;

  // 3. Devolve o último item para a linha dele (cópia exata: valores, fórmulas e formato).
  planilha.getRange(`${linhaUltimoItem}:${linhaUltimoItem}`).copyFrom(planilha.getRange(`${nova}:${nova}`), ExcelScript.RangeCopyType.all);

  // 4. A linha de baixo vira o insumo novo: mantém só as fórmulas (já relativas a ela) e o formato,
  //    apaga os valores fixos do item antigo e grava os dados do item aprovado.
  const usada = planilha.getUsedRange(true);
  const linhaNova = usada ? planilha.getRange(`${nova}:${nova}`).getIntersection(usada) : undefined;
  if (linhaNova) {
    const formulas = linhaNova.getFormulas();
    formulas[0].forEach((f, j) => {
      if (!(typeof f === "string" && f.startsWith("="))) linhaNova.getCell(0, j).setValue("");
    });
  }
  const total = Math.round(quantidade * precoUnitario * 100) / 100;
  celula(c.nivel, nova).setValue(6);
  celula(c.codigo, nova).setValue(`${codigoApropriacao}.${insumo}`);
  celula(c.insumo, nova).setValue(insumo);
  celula(c.descricao, nova).setValue(descricao);
  celula(c.unidade, nova).setValue(unidade);
  celula(c.quantidade, nova).setValue(quantidade);
  celula(c.precoUnitario, nova).setValue(precoUnitario);
  // Item novo não existia no orçamento original.
  celula(c.orcadoOriginal, nova).setValue(0);
  celula(c.reorcado, nova).setValue(total);
  celula(c.observacao, nova).setValue(observacao);
  celula(c.fatorRevisao, nova).setValue(1);
  celula(c.comentario, nova).setValue("");

  // 5. Confere se a soma da apropriação na coluna de reorçado alcança a nova linha.
  const formula = String(celula(c.reorcado, linhaApropriacao).getFormula());
  const faixa = /([A-Z]+)(\d+):([A-Z]+)(\d+)/.exec(formula);
  const incluida = !!faixa && Number(faixa[2]) <= nova && Number(faixa[4]) >= nova;

  return {
    ok: true,
    motivo: incluida ? "Insumo incluído" : "Insumo incluído, mas a soma da apropriação não pegou a nova linha. Conferir.",
    linhaInserida: nova,
    formulaApropriacao: formula,
    somaIncluiNovaLinha: incluida,
  };
}
