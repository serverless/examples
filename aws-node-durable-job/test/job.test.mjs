import { after, before, test } from 'node:test'
import payload from '../events/forecast.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { LocalDurableTestRunner } from '@aws/durable-execution-sdk-js-testing'
import { worker, trackJob } from '../handler.mjs'
import { worker as connected } from '../primitive.mjs'

before(() => LocalDurableTestRunner.setupTestEnvironment({ skipTime: true }))
after(() => LocalDurableTestRunner.teardownTestEnvironment())

// The durable runner fakes the microtask that closes Response.json() in Node 24.
function reply(data) {
  return new Response(ReadableStream.from([Buffer.from(JSON.stringify(data))]))
}

async function execute(handlerFunction) {
  const runner = new LocalDurableTestRunner({ handlerFunction })
  const execution = await runner.run({ payload })
  assert.equal(execution.getStatus(), 'SUCCEEDED')
  return execution.getResult()
}

test('the default worker produces a repeatable result without a provider', async () => {
  assert.deepEqual(await execute(worker), {
    requestId: 'store-4', runId: 'demo-store-4', status: 'succeeded', finished: true,
    output: { trials: 100000, stockouts: 49415, totalShortfall: 1319085 },
  })
})

test('a lost submission response reuses the key, then only reads the saved run', async (t) => {
  const posts = []
  const reads = []
  const receipt = { id: 'run_store4', job: 'inventory' }
  const saved = process.env.JOBS_API_KEY
  process.env.JOBS_API_KEY = 'local-test-only'
  t.after(() => {
    if (saved === undefined) delete process.env.JOBS_API_KEY
    else process.env.JOBS_API_KEY = saved
  })
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (options.method === 'POST') {
      posts.push([url, options.headers['idempotency-key'], JSON.parse(options.body)])
      if (posts.length === 1) throw new TypeError('lost response')
      return reply({ ...receipt, status: 'queued' })
    }
    reads.push(url)
    if (reads.length === 1) throw new TypeError('lost status response')
    return reply({ ...receipt, status: reads.length === 2 ? 'running' : 'failed' })
  })
  const result = await execute(connected)
  assert.deepEqual(posts, Array(2).fill([
    'https://primitivesystems.dev/v1/jobs/inventory/runs', 'inventory/store-4',
    { input: { stock: 300, seed: 41, trials: 100000 } },
  ]))
  assert.deepEqual(reads, Array(3).fill('https://primitivesystems.dev/v1/runs/run_store4'))
  assert.deepEqual(result, {
    requestId: 'store-4', runId: 'run_store4', status: 'failed', finished: true,
  })
})

test('unreachable reads return the receipt without guessing the job status', async () => {
  let reads = 0
  const result = await execute(trackJob({
    async submit() { return 'saved-1' },
    async read() { reads++; return null },
  }))
  assert.equal(reads, 8)
  assert.deepEqual(result, {
    requestId: 'store-4', runId: 'saved-1', status: 'unconfirmed', finished: false,
  })
})

test('a slow job keeps its receipt when polling stops', async () => {
  let submissions = 0
  let reads = 0
  const result = await execute(trackJob({
    async submit() { submissions++; return 'slow-1' },
    async read() { reads++; return { status: 'retry_wait' } },
  }))
  assert.equal(submissions, 1)
  assert.equal(reads, 8)
  assert.equal(result.runId, 'slow-1')
  assert.equal(result.finished, false)
  assert.equal(result.status, 'retry_wait')
})
