/**
 * Uso: npm run atualizar-acumulado -- <código da obra no Sienge>. Só lê o Sienge.
 * Grava dados/acumulado-<obra>.json e, com POWER_AUTOMATE_ACUMULADO_URL preenchida, também a pasta da obra no OneDrive.
 */
import { ambienteDaRotina, carregarRegistro, obraPorSienge } from "../registro/obras.ts";
import { ClienteSienge } from "../sienge/cliente.ts";
import { gravarAcumuladoDaObra, lerAcumuladoDaObra } from "../sienge/acumulado-onedrive.ts";
import { atualizarAcumulado, carregarAcumulado, gravarAcumulado } from "../sienge/acumulado.ts";

const codigo = Number(process.argv[2]);
if (!Number.isInteger(codigo) || codigo <= 0) throw new Error("Informe o código da obra no Sienge");
const inicio = Date.now();
const obra = process.env.POWER_AUTOMATE_ACUMULADO_URL
  ? obraPorSienge(await carregarRegistro(), codigo, ambienteDaRotina())
  : undefined;
if (process.env.POWER_AUTOMATE_ACUMULADO_URL && !obra) throw new Error(`Obra ${codigo} não está no registro para este ambiente`);

const anterior = (obra && (await lerAcumuladoDaObra(obra))) ?? (await carregarAcumulado(codigo));
const { acumulado, relidos } = await atualizarAcumulado(ClienteSienge.doAmbiente(), anterior);
await gravarAcumulado(acumulado);
if (obra) await gravarAcumuladoDaObra(obra, acumulado);
const onde = obra ? `no computador e no OneDrive (${obra.nome})` : "só no computador";
console.log(`${Object.keys(acumulado.pedidos).length} pedidos no acumulado, gravado ${onde}; ${relidos.length} lidos agora em ${Math.round((Date.now() - inicio) / 1000)} s`);
