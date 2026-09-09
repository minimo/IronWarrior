import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
// Preserve Nuxt's own build; stage the Cloudflare output in the Sites archive layout.
await mkdir('dist/server', { recursive: true })
await cp('.output/server', 'dist/server', { recursive: true })
await cp('.output/public', 'dist/client', { recursive: true })
await cp('.output/server/index.mjs', 'dist/server/index.js')
const hosting = JSON.parse(await readFile('.openai/hosting.json', 'utf8'))
await mkdir('dist/.openai', { recursive: true })
await writeFile('dist/.openai/hosting.json', JSON.stringify(hosting, null, 2) + '\n')
