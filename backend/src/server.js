import app from './app.js'

const host = process.env.HOST || '127.0.0.1'
const port = 3000

app.listen(port, host, (error) => {
  if (error) throw error
  console.log(`Vinyl Wave API listening on http://${host}:${port}`)
})
