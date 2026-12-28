import { Jobs } from '@primitivesystemsdev/sdk'
import { trackJob } from './handler.mjs'

// Opt in by changing the deployed entry point. Events cannot select a provider or URL.
function client() {
  const apiKey = process.env.JOBS_API_KEY
  if (!apiKey) throw new Error('Configure the inventory project key')
  return new Jobs({ apiKey, baseUrl: 'https://primitivesystems.dev', retries: 0, timeoutMs: 5000 })
}

export const worker = trackJob({
  async submit(requestId, stock) {
    let run
    try {
      run = await client().runs.create('inventory', {
        input: { stock, seed: 41, trials: 100000 },
        idempotencyKey: 'inventory/' + requestId,
      })
    } catch (error) {
      if (error.code === 'UNREACHABLE') {
        const lost = new Error('Inventory submission unconfirmed')
        lost.name = 'LostReply'
        throw lost
      }
      throw error
    }
    if (run.job !== 'inventory' || typeof run.id !== 'string' || !run.id) {
      throw new Error('Unexpected inventory receipt')
    }
    return run.id
  },
  async read(runId) {
    let run
    try {
      run = await client().runs.get(runId)
    } catch (error) {
      if (error.status === 0 && error.code === 'UNREACHABLE') return null
      throw error
    }
    if (run.job !== 'inventory' || run.id !== runId) throw new Error('Unexpected inventory run')
    return run
  },
})
