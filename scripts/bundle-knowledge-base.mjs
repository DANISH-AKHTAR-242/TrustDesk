import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';

const input = new URL('../data/knowledge_base/', import.meta.url);
const output = new URL('../server/generated/', import.meta.url);
const entries = await readdir(input, { withFileTypes: true });
const names = entries.filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.md'))
  .map((entry) => entry.name).sort();
if (names.length === 0) throw new Error('No policy files to bundle');
const files = await Promise.all(names.map(async (name) => ({
  sourcePath: `data/knowledge_base/${name}`,
  text: await readFile(new URL(encodeURIComponent(name), input), 'utf8'),
})));

await mkdir(output, { recursive: true });
await writeFile(new URL('knowledge-base.mjs', output), `export default ${JSON.stringify(files)};\n`);
