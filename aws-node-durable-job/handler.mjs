import { withDurableExecution } from '@aws/durable-execution-sdk-js'

const pending = new Set(['queued', 'starting', 'running', 'retry_wait', 'cancel_requested'])
const terminal = new Set(['succeeded', 'failed', 'timed_out', 'cancelled'])

export function trackJob({ submit, read }) {
  return withDurableExecution(async (event, context) => {
    const { requestId, stock } = event ?? {}
    if (typeof requestId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(requestId)
        || !Number.isInteger(stock) || stock < 0 || stock > 600) {
      throw new Error('Provide a request ID and an integer stock level from 0 to 600')
    }

    // A lost reply before the checkpoint can repeat this step. Keep the same key.
    const runId = await context.step('submit', () => submit(requestId, stock), {
      retryStrategy: (error, attempt) => error.name === 'LostReply' && attempt === 1
        ? { shouldRetry: true, delay: { seconds: 2 } }
        : { shouldRetry: false },
    })

    const result = await context.waitForCondition('poll', async (_, { attempt }) => {
      const run = await read(runId, attempt, stock)
      if (run === null) return { status: 'unconfirmed' }
      const { status, output } = run
      if (!terminal.has(status) && !pending.has(status)) throw new Error('Unknown job status')
      return status === 'succeeded' ? { status, output } : { status }
    }, {
      initialState: { status: 'queued' },
      waitStrategy: ({ status }, attempt) => !terminal.has(status) && attempt < 8
        ? { shouldContinue: true, delay: { seconds: Math.min(2 ** attempt, 30) } }
        : { shouldContinue: false },
    })

    // Exhausting the poll budget does not cancel the underlying job.
    return { requestId, runId, finished: terminal.has(result.status), ...result }
  })
}

// This stand-in simulates one pending read, then computes the small example locally.
export const worker = trackJob({
  async submit(requestId) {
    return 'demo-' + requestId
  },
  async read(runId, attempt, stock) {
    if (attempt === 1) return { status: 'running' }
    let seed = 41
    let stockouts = 0
    let totalShortfall = 0
    const trials = 100000
    for (let month = 0; month < trials; month++) {
      let demand = 0
      for (let day = 0; day < 30; day++) {
        seed = (seed * 48271) % 2147483647
        demand += Math.floor(seed * 21 / 2147483647)
      }
      if (demand > stock) {
        stockouts++
        totalShortfall += demand - stock
      }
    }
    return { status: 'succeeded', output: { trials, stockouts, totalShortfall } }
  },
})
