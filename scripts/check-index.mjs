/**
 * Validate `index.json` with DSH's own market-index validator.
 *
 * The format is defined by `@deepseek-ai/dsh-plugin-market-index`; generators are
 * expected to check their output with exactly this code before publishing, rather
 * than trusting a hand-written shape.
 *
 * The validator lives inside a DSH installation, so the path is discovered rather
 * than hard-coded: the same script has to work on any machine and in CI, where no
 * DSH installation exists (validation is then skipped, not failed).
 *
 * Run: node scripts/check-index.mjs
 *  or: DSH_MARKET_INDEX_PATH=<...>/dsh-plugin-market-index/lib/index.js node scripts/check-index.mjs
 */

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..')

/** Where a DSH installation keeps the validator, most explicit source first. */
const CANDIDATES = [
  process.env.DSH_MARKET_INDEX_PATH,
  process.env.DSH_INSTALL_DIR
    ? join(process.env.DSH_INSTALL_DIR, '..', 'dsh-plugin-market-index', 'lib', 'index.js')
    : undefined,
  join(
    dirname(dirname(process.execPath)),
    'resources',
    'app',
    'dsh',
    'node_modules',
    '@deepseek-ai',
    'dsh-plugin-market-index',
    'lib',
    'index.js',
  ),
].filter((candidate) => typeof candidate === 'string' && existsSync(candidate))

const found = CANDIDATES[0]
if (found === undefined) {
  // CI has no DSH installation. Validation is a local guarantee, not a build gate.
  console.log('validator not found: set DSH_MARKET_INDEX_PATH; skipping validation')
  process.exit(0)
}

const { parseMarketIndex, marketInstallTarget } = await import(pathToFileURL(found).href)

const file = join(ROOT, 'index.json')
// A BOM is legal in a file and fatal to JSON.parse; strip it before validating.
const document = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
const indexUrl = 'https://raw.githubusercontent.com/notnames/dsh-delete-guard-plus/main/index.json'

const index = parseMarketIndex(document, indexUrl)
console.log(`format=${index.format} title=${typeof index.title === 'string' ? index.title : index.title.en}`)
for (const plugin of index.plugins) {
  console.log(`plugin=${plugin.name} versions=${plugin.versions.map((v) => v.version).join(',')}`)
  for (const version of plugin.versions) {
    const target = marketInstallTarget(plugin.name, version)
    console.log(`  ${version.version} -> ${target.spec}`)
  }
}
console.log('\nindex.json is valid format 1')
