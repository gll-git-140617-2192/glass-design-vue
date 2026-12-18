import { cpSync, existsSync } from 'node:fs'

/**
 * The emitted declarations are format-agnostic; CommonJS consumers still need
 * a .d.cts entry for TypeScript to resolve types under the "require" condition.
 */
for (const entry of ['index', 'tokens']) {
  const source = `dist/${entry}.d.ts`
  if (existsSync(source)) cpSync(source, `dist/${entry}.d.cts`)
}
