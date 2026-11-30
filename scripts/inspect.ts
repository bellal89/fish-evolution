// Prints a summary of an exported world. Run: npx tsx scripts/inspect.ts <file>
import { loadSave, summarize } from './saveTools';

const { save, world } = loadSave(process.argv[2]);
console.log(summarize(world, save.history));
