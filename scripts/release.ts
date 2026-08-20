// Pack a drop-in FiveM resource: build NUI, merge client/* and server/* into main.lua, copy runtime into .release/
import { $ } from 'bun'
import { existsSync } from 'node:fs'
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'

const rootDir = join(import.meta.dir, '..')
const webDir = join(rootDir, 'web')
const releaseDir = join(rootDir, '.release')

// Relative paths from repo root. These client/server lua files are not merged into main.lua
// and are not copied into .release. Example: 'client/debug.lua'
const MERGE_BLACKLIST = [
  // 'client/debug.lua',
  // 'server/debug.lua',
] as const

const requiredRuntime = ['fxmanifest.lua', 'html'] as const
const optionalRuntime = ['configs', 'locales', 'stream'] as const

const normalize = (value: string) => value.replaceAll('\\', '/')

const isBlacklisted = (relativePath: string) => {
  const path = normalize(relativePath)
  return MERGE_BLACKLIST.some((entry) => {
    const rule = normalize(entry)
    return path === rule || path.endsWith(`/${rule}`)
  })
}

const luaNameSort = (folder: 'client' | 'server') => (a: string, b: string) => {
  if (a === `${folder}/main.lua`) return -1
  if (b === `${folder}/main.lua`) return 1
  return a.localeCompare(b)
}

async function buildNui() {
  const result = await $`bun run build`.cwd(webDir)
  if (result.exitCode !== 0) {
    throw new Error('NUI build failed')
  }
}

function scriptBlock(manifest: string, kind: 'client' | 'server') {
  const match = manifest.match(new RegExp(String.raw`${kind}_scripts\s*\{([\s\S]*?)\}`, 'm'))
  return match?.[1] ?? ''
}

async function luaFilesOnDisk(folder: 'client' | 'server') {
  const dir = join(rootDir, folder)
  if (!existsSync(dir)) return []

  const files: string[] = []
  for (const name of await readdir(dir)) {
    if (!name.endsWith('.lua')) continue
    const relativePath = `${folder}/${name}`
    if (isBlacklisted(relativePath)) continue
    files.push(relativePath)
  }

  files.sort(luaNameSort(folder))
  return files
}

async function collectLuaFiles(folder: 'client' | 'server', manifest: string) {
  const onDisk = await luaFilesOnDisk(folder)
  const onDiskSet = new Set(onDisk)
  const seen = new Set<string>()
  const files: string[] = []

  const quoted = [...scriptBlock(manifest, folder).matchAll(/['"]([^'"]+)['"]/g)].map(
    (match) => normalize(match[1] ?? ''),
  )

  for (const entry of quoted) {
    if (!entry || isBlacklisted(entry)) continue

    if (entry === `${folder}/*.lua`) {
      for (const file of onDisk) {
        if (seen.has(file)) continue
        seen.add(file)
        files.push(file)
      }
      continue
    }

    if (entry.includes('*') || entry.includes('?')) continue
    if (!entry.startsWith(`${folder}/`) || !entry.endsWith('.lua')) continue
    if (!onDiskSet.has(entry)) {
      throw new Error(`Missing lua file listed for merge: ${entry}`)
    }
    if (seen.has(entry)) continue
    seen.add(entry)
    files.push(entry)
  }

  for (const file of onDisk) {
    if (seen.has(file)) continue
    seen.add(file)
    files.push(file)
  }

  return files
}

async function mergeLuaFolder(folder: 'client' | 'server', manifest: string) {
  const ordered = await collectLuaFiles(folder, manifest)
  if (ordered.length === 0) return []

  const chunks = await Promise.all(
    ordered.map(async (relativePath) => {
      const source = join(rootDir, ...relativePath.split('/'))
      const body = (await readFile(source, 'utf8')).replace(/^\uFEFF/, '').trimEnd()
      return `-- file: ${relativePath}\ndo\n${body}\nend\n`
    }),
  )

  const outputDir = join(releaseDir, folder)
  await mkdir(outputDir, { recursive: true })
  await writeFile(
    join(outputDir, 'main.lua'),
    `-- bundled by bun release — do not edit\n${chunks.join('\n')}`,
    'utf8',
  )

  return ordered
}

function collapseFolderScripts(
  manifest: string,
  folder: 'client' | 'server',
  hasFiles: boolean,
) {
  const block = new RegExp(String.raw`${folder}_scripts\s*\{[\s\S]*?\}`, 'm')

  if (!hasFiles) {
    return manifest.replace(block, '').replace(/\n{3,}/g, '\n\n')
  }

  if (!block.test(manifest)) {
    return `${manifest.trimEnd()}\n\n${folder}_scripts {\n  '${folder}/main.lua',\n}\n`
  }

  return manifest.replace(block, `${folder}_scripts {\n  '${folder}/main.lua',\n}`)
}

async function copyRuntimeFiles() {
  await rm(releaseDir, { recursive: true, force: true })
  await mkdir(releaseDir, { recursive: true })

  for (const entry of requiredRuntime) {
    const source = join(rootDir, entry)
    if (!existsSync(source)) {
      throw new Error(`Missing required release file: ${entry}`)
    }

    await cp(source, join(releaseDir, entry), { recursive: true })
  }

  for (const entry of optionalRuntime) {
    const source = join(rootDir, entry)
    if (!existsSync(source)) continue
    await cp(source, join(releaseDir, entry), { recursive: true })
  }

  const manifestPath = join(rootDir, 'fxmanifest.lua')
  const manifest = await readFile(manifestPath, 'utf8')
  const clientFiles = await mergeLuaFolder('client', manifest)
  const serverFiles = await mergeLuaFolder('server', manifest)

  if (clientFiles.length === 0) {
    throw new Error('No client lua files to merge')
  }

  let nextManifest = collapseFolderScripts(manifest, 'client', clientFiles.length > 0)
  nextManifest = collapseFolderScripts(nextManifest, 'server', serverFiles.length > 0)
  await writeFile(join(releaseDir, 'fxmanifest.lua'), nextManifest.trimEnd() + '\n', 'utf8')

  return { clientFiles, serverFiles }
}

await buildNui()
const merged = await copyRuntimeFiles()

console.log(`Release ready: ${relative(rootDir, releaseDir)}`)
console.log(`client/main.lua <- ${merged.clientFiles.join(', ')}`)
if (merged.serverFiles.length > 0) {
  console.log(`server/main.lua <- ${merged.serverFiles.join(', ')}`)
}
