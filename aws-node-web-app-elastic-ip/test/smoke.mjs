// Calls the web app's /ip route and checks that the address its request came
// from is one of the Elastic IP addresses `serverless info` lists for it.
import { execFileSync } from 'node:child_process'

const { ApiWebFunctionUrl: url } = JSON.parse(process.env.EXAMPLE_OUTPUTS)

const info = JSON.parse(
  execFileSync(
    'serverless',
    ['info', '--json', '--stage', process.env.EXAMPLE_STAGE, '--region', process.env.EXAMPLE_REGION],
    { cwd: process.env.EXAMPLE_DIR, stdio: ['ignore', 'pipe', 'inherit'] },
  ).toString(),
)
const addresses =
  info.info?.outboundIps?.find((entry) => entry.name === 'api')?.addresses ?? []
if (addresses.length === 0) {
  console.error(`serverless info listed no outbound IPs for api: ${JSON.stringify(info.info?.outboundIps)}`)
  process.exit(1)
}

// Connections through a new network connector can time out for about a
// minute after the first deploy
const deadline = Date.now() + 120_000
let last
for (;;) {
  try {
    const response = await fetch(`${url}/ip`, { signal: AbortSignal.timeout(15_000) })
    const text = await response.text()
    last = `${response.status} ${text}`
    const ip = response.ok ? JSON.parse(text).outboundIp : undefined
    if (addresses.includes(ip)) {
      console.log(`GET /ip came from ${ip}, one of the web app's Elastic IPs (${addresses.join(', ')})`)
      process.exit(0)
    }
  } catch (error) {
    last = `error ${error.message}`
  }
  if (Date.now() > deadline) break
  await new Promise((resolve) => setTimeout(resolve, 5000))
}
console.error(`Expected GET /ip to answer with one of ${addresses.join(', ')}; last answer: ${last}`)
process.exit(1)
