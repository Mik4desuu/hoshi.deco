import { cp, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const output = join(here, 'public');
await mkdir(output, { recursive: true });
for (const file of ['index.html', 'script.js', 'styles.css', 'assets']) {
  await cp(join(root, file), join(output, file), { recursive: true });
}
console.log('Copia de prueba preparada con archivos públicos seleccionados.');
