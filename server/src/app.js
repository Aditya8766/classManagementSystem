import dotenv from 'dotenv'
import express from 'express'
import cors from 'cors'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { openDatabase, serverRoot } from './config/database.js'
import { workspaceRoutes } from './routes/workspace.js'
import { errorHandler } from './middleware/errors.js'
import { attendanceService } from './services/attendance.js'
import { workspaceService } from './services/workspace.js'

dotenv.config({ path: resolve(serverRoot, '.env'), quiet: true })
export function createApp(db) {
  const app = express()
  const origins = (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((value) => value.trim())
  app.use(cors({ origin: origins }))
  app.use((req, res, next) => {
    if (/\/attendance\/recognize\/?$/.test(req.path)) return next()
    return express.json({ limit: '256kb' })(req, res, next)
  })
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
  const attendance = attendanceService(db, workspaceService(db))
  let sending = false
  const tick = async () => {
    if (sending) return
    sending = true
    try {
      attendance.monthly()
      await attendance.deliver()
    } catch (error) {
      console.error('Attendance messages:', error.message)
    } finally {
      sending = false
    }
  }
  const timer = setInterval(tick, 60000)
  timer.unref()
  void tick()
  const shutdown = () => {
    clearInterval(timer)
    server.close(() => {
      db.close()
      process.exit(0)
    })
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}
