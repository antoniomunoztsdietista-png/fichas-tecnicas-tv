import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat, writeFile } from 'node:fs/promises';

const config = JSON.parse(await readFile('config.json', 'utf8'));
const videos = {};
for (const { mp4 } of Object.values(config.menus).flatMap(menu => Object.values(menu))) {
  if (!/^presentaciones\/(?:[a-z0-9_-]+\/)+[a-z0-9_-]+\.mp4$/.test(mp4)) {
    throw new Error('Ruta MP4 inválida: ' + mp4);
  }
  try {
    const info = await stat(mp4);
    if (!info.isFile() || !info.size) throw new Error('Archivo MP4 vacío o inválido: ' + mp4);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    console.warn('Ficha pendiente: ' + mp4);
    continue;
  }
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(mp4)) hash.update(chunk);
  videos[mp4] = hash.digest('hex').slice(0, 24);
}
await writeFile('versiones.json', JSON.stringify({ videos }, null, 2) + '\n');
