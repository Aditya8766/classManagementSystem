import dotenv from 'dotenv'
import express from 'express'
import cors from 'cors'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { openDatabase, serverRoot } from './config/database.js'
import { workspaceRoutes } from './routes/workspace.js'
import { errorHandler } from './middleware/errors.js'

dotenv.config({ path: resolve(serverRoot, '.env'), quiet: true })
export function createApp(db) {
  const app = express()
  const origins = (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((value) => value.trim())
  app.use(cors({ origin: origins }))
  app.use(express.json({ limit: '32kb' }))
  app.use('/api', workspaceRoutes(db))
  app.use((req, res) =>
    res.status(404).json({ success: false, error: { message: 'Endpoint not found.' } }),
  )
  app.use(errorHandler)
  return app
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const db = openDatabase()
  const host = process.env.HOST || '127.0.0.1',
    port = Number(process.env.PORT || 3001)
  const server = createApp(db).listen(port, host, () =>
    console.log(`API running at http://${host}:${port}/api`),
  )
  const shutdown = () =>
    server.close(() => {
      db.close()
      process.exit(0)
    })
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}
