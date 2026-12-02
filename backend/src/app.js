import express from 'express'

const app = express()
app.disable('x-powered-by')

app.get('/api/health', (_request, response) => {
  response.set('Cache-Control', 'no-store').json({ status: 'ok' })
})

app.use((_request, response) => {
  response.status(404).json({ error: { code: 'NOT_FOUND' } })
})

export default app
