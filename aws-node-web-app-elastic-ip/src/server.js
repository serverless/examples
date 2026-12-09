import http from 'node:http'

// Asks a public "what is my IP" service which address this web app's
// outbound requests come from.
const outboundIp = async () => {
  const response = await fetch('https://checkip.amazonaws.com', {
    signal: AbortSignal.timeout(5000),
  })
  return (await response.text()).trim()
}

const server = http.createServer(async (req, res) => {
  if (req.url === '/ip') {
    try {
      const ip = await outboundIp()
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ outboundIp: ip }))
    } catch (error) {
      res.writeHead(502, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: error.message }))
    }
    return
  }
  res.writeHead(404, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ error: 'Not found' }))
})

const port = process.env.PORT ?? 3000
server.listen(port, () => {
  console.log(`Listening on port ${port}`)
})
