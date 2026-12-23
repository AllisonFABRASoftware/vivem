/** Uso: npm run atualizar-acumulado -- <código da obra no Sienge>. Só lê o Sienge; grava dados/acumulado-<obra>.json. */
import { ClienteSienge } from "../sienge/cliente.ts";
import { atualizarAcumulado, carregarAcumulado, gravarAcumulado } from "../sienge/acumulado.ts";

const obra = Number(process.argv[2]);
if (!Number.isInteger(obra) || obra <= 0) throw new Error("Informe o código da obra no Sienge");
const inicio = Date.now();
const { acumulado, relidos } = await atualizarAcumulado(ClienteSienge.doAmbiente(), await carregarAcumulado(obra));
await gravarAcumulado(acumulado);
console.log(`${Object.keys(acumulado.pedidos).length} pedidos no acumulado; ${relidos.length} lidos agora em ${Math.round((Date.now() - inicio) / 1000)} s`);
