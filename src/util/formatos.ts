/** Mantém só os dígitos de um CNPJ/CPF. */
export function soDigitos(valor: string | null | undefined): string {
  return (valor ?? "").replace(/\D/g, "");
}

export function mesmoCnpj(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = soDigitos(a);
  return x.length === 14 && x === soDigitos(b);
}

/** Compara valores em reais com tolerância de 1 centavo. */
export function mesmoValor(a: number, b: number, toleranciaReais = 0.01): boolean {
  return Math.abs(a - b) <= toleranciaReais + 1e-9;
}

/** Dias corridos entre duas datas ISO (yyyy-mm-dd), b - a. */
export function diasEntre(a: string, b: string): number {
  const ms = Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** Normaliza textos para comparação: sem acento, maiúsculo, espaços simples. */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}
