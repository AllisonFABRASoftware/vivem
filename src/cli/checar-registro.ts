/** Mostra o checklist de prontidão de cada obra do registro. Uso: npm run checar-registro */
import { carregarRegistro, checklistDoRegistro } from "../registro/obras.ts";

const registro = await carregarRegistro();
for (const obra of registro.obras) {
  console.log(`\n${obra.nome} (${obra.situacao})`);
  for (const { item, ok } of checklistDoRegistro(obra)) {
    console.log(`  ${ok ? "[ok]" : "[pendente]"} ${item}`);
  }
}
