import { describe, it } from 'vitest'
import { recoveryCases } from './recovery.cases'
describe('Original desktop recovery', () => {
  for (const [label, run] of Object.entries(recoveryCases)) it(label, run)
})
