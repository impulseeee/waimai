// Only the public, static version gets an offline shell. Never cache price
// requests, user-supplied files, or data outside this application's scope.
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, relative, sep } from 'node:path'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const inputs = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter((file) => file.isFile() && !['sw.js', '.nojekyll'].includes(file.name))
  .map((file) => relative(dist, join(file.parentPath, file.name)).split(sep).join('/'))
  .sort()

const hash = createHash('sha256')
const template = await readFile(new URL('worker.js', import.meta.url), 'utf8')
hash.update(template)
for (const name of inputs) hash.update(name).update(await readFile(join(dist, name)))
const stamp = hash.digest('hex').slice(0, 16)
const header =
  'const version = ' + JSON.stringify(stamp) + '\nconst files = ' + JSON.stringify(inputs) + '\n'
await writeFile(join(dist, 'sw.js'), header + template)
await writeFile(join(dist, '.nojekyll'), '')
