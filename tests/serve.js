const { readFile } = require('node:fs/promises')
const { createServer } = require('node:http')
const { extname, join, normalize } = require('node:path')

const ui = join(__dirname, '..', 'ui')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }

const serve = async () => {
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost')
    const file = join(ui, normalize(pathname.endsWith('/') ? `${pathname}index.html` : pathname))
    try {
      const body = await readFile(file)
      response.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'max-age=600' }).end(body)
    } catch {
      response.writeHead(404).end()
    }
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() }
}

module.exports = { serve }
