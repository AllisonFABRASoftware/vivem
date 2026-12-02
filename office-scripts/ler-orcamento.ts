/**
 * Office Script: lê a aba de orçamento da planilha gerencial e devolve as colunas pedidas.
 * Roda no Excel Online, chamado pelo fluxo "Ler orçamento" do Power Automate (ação "Executar script").
 * Só lê. Não altera nada na planilha.
 *
 * Parâmetros (vêm do registro de obras, config/obras.json → layoutOrcamento):
 *  - aba: nome da aba, ex.: "Orçamento"
 *  - linhaCabecalho: linha do cabeçalho (1-based), ex.: 16
 *  - colunaInicial / colunaFinal: faixa de colunas a devolver, ex.: "G" e "T"
 */
function main(
  workbook: ExcelScript.Workbook,
  aba: string,
  linhaCabecalho: number,
  colunaInicial: string,
  colunaFinal: string,
): { linhaInicial: number; colunaInicial: string; totalLinhas: number; valores: (string | number | boolean)[][] } {
  const planilha = workbook.getWorksheet(aba);
  if (!planilha) throw new Error(`Aba não encontrada: ${aba}`);

  const usada = planilha.getUsedRange(true);
  if (!usada) return { linhaInicial: linhaCabecalho + 1, colunaInicial, totalLinhas: 0, valores: [] };

  // getRowIndex é 0-based; a última linha usada (1-based) é índice + quantidade.
  const ultimaLinha = usada.getRowIndex() + usada.getRowCount();
  const inicio = linhaCabecalho + 1;
  if (ultimaLinha < inicio) return { linhaInicial: inicio, colunaInicial, totalLinhas: 0, valores: [] };

  const faixa = planilha.getRange(`${colunaInicial}${inicio}:${colunaFinal}${ultimaLinha}`);
  const valores = faixa.getValues() as (string | number | boolean)[][];
  return { linhaInicial: inicio, colunaInicial, totalLinhas: valores.length, valores };
}
