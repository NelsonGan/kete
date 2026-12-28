// Node strips the types from this repo's own packages, but refuses to for
// anything under node_modules, which is where pnpm links a workspace package.
// Resolving those links to their real folder is all that is needed.
import { realpathSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    const found = nextResolve(specifier, context)
    if (!specifier.startsWith('@kete/') || !found.url.startsWith('file:')) return found
    return { ...found, url: pathToFileURL(realpathSync(fileURLToPath(found.url))).href }
  },
})
