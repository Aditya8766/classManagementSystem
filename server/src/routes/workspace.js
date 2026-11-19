import { Router } from 'express'
import { respond } from '../controllers/workspace.js'
import { workspaceService } from '../services/workspace.js'
import { fetchEnquiries, enquiryRecords, addEnquiry } from '../services/enquiries.js'
import { pipelineService } from '../services/pipeline.js'
import { attendanceService } from '../services/attendance.js'
import { academicService } from '../services/academic.js'

export function workspaceRoutes(db) {
  const router = Router(),
    service = workspaceService(db)
  const pipeline = pipelineService(db, service)
  const attendance = attendanceService(db, service)
  const academic = academicService(db, service)
  let enquiryCache = { data: null, expiresAt: 0 }
  const academicPath = '/companies/:companyId/years/:yearId'
  router.get(academicPath + '/dashboard-summary', respond((req) => academic.dashboard(req.params.companyId, req.params.yearId)))
  router.get(academicPath + '/exams', respond((req) => academic.exams(req.params.companyId, req.params.yearId)))
  router.post(academicPath + '/exams', respond((req) => academic.saveExam(req.params.companyId, req.params.yearId, req.body), 201))
  router.put(academicPath + '/exams/:examId', respond((req) => academic.saveExam(req.params.companyId, req.params.yearId, req.body, req.params.examId)))
  router.post(academicPath + '/exams/:examId/results', respond((req) => academic.saveResults(req.params.companyId, req.params.yearId, req.params.examId, req.body)))
  router.get(academicPath + '/fees', respond((req) => academic.fees(req.params.companyId, req.params.yearId)))
  router.post(academicPath + '/fees/:studentId/payments', respond((req) => academic.addPayment(req.params.companyId, req.params.yearId, req.params.studentId, req.body), 201))
  router.get(academicPath + '/cancellations', respond((req) => academic.cancellations(req.params.companyId, req.params.yearId)))
  router.post(academicPath + '/cancellations/:studentId', respond((req) => academic.cancel(req.params.companyId, req.params.yearId, req.params.studentId, req.body), 201))
  const attendancePath = '/companies/:companyId/years/:yearId/attendance'
  router.get(
    attendancePath,
    respond((req) => attendance.get(req.params.companyId, req.params.yearId, req.query.date)),
  )
  router.post(
    attendancePath + '/confirm',
    respond((req) => attendance.confirm(req.params.companyId, req.params.yearId, req.body)),
  )
  router.get(
    attendancePath + '/report',
    respond((req) =>
      attendance.report(
        req.params.companyId,
        req.params.yearId,
        req.query.from,
        req.query.to,
        req.query.studentId,
      ),
    ),
  )
  router.post(
    attendancePath + '/messages',
    respond((req) => attendance.sendReport(req.params.companyId, req.params.yearId, req.body)),
  )
  const recordsPath = '/companies/:companyId/years/:yearId/records'
  router.post(
    recordsPath,
    respond((req) => pipeline.add(req.params.companyId, req.params.yearId, req.body), 201),
  )
  router.get(
    recordsPath,
    respond((req) => pipeline.list(req.params.companyId, req.params.yearId, req.query.stage)),
  )
  router.put(
    recordsPath + '/:id',
    respond((req) =>
      pipeline.edit(req.params.companyId, req.params.yearId, req.params.id, req.body),
    ),
  )
  router.post(
    recordsPath + '/:id/move',
    respond((req) =>
      pipeline.move(
        req.params.companyId,
        req.params.yearId,
        req.params.id,
        req.body?.stage,
        req.body,
      ),
    ),
  )
  router.delete(
    recordsPath + '/:id',
    respond((req) => pipeline.remove(req.params.companyId, req.params.yearId, req.params.id)),
  )
  router.get('/enquiries', async (req, res) => {
    res.set('Cache-Control', 'no-store')
    try {
      const now = Date.now()
      const data = !req.query.refresh && enquiryCache.data && enquiryCache.expiresAt > now
        ? enquiryCache.data
        : await fetchEnquiries()
      enquiryCache = { data, expiresAt: now + 30000 }
      const allRecords = enquiryRecords(data)
      const search = String(req.query.search || '').trim().toLowerCase()
      const pageSize = Math.min(100, Math.max(5, Number.parseInt(req.query.pageSize || '20', 10) || 20))
      const page = Math.max(1, Number.parseInt(req.query.page || '1', 10) || 1)
      const sortIndex = Math.max(0, data.headers.findIndex((header) => header === req.query.sort))
      const direction = req.query.dir === 'desc' ? -1 : 1
      const filtered = data.rows.map((row, index) => ({ row, index })).filter(({ row }) => !search || row.join(' ').toLowerCase().includes(search))
      filtered.sort((a, b) => String(a.row[sortIndex] || '').localeCompare(String(b.row[sortIndex] || ''), undefined, { numeric: true }) * direction)
      const start = (page - 1) * pageSize
      const pageRows = filtered.slice(start, start + pageSize)
      res.json({
        success: true,
        data: {
          headers: data.headers,
          rows: pageRows.map(({ row }) => row),
          rowIds: pageRows.map(({ index }) => allRecords[index].id),
          total: filtered.length,
          page,
          pageSize,
          addedIds: db
            .prepare('SELECT id FROM enquiries')
            .all()
            .map((r) => r.id),
        },
      })
    } catch {
      res.status(process.env.ENQUIRY_APPS_SCRIPT_URL ? 502 : 503).json({
        success: false,
        error: {
          message: process.env.ENQUIRY_APPS_SCRIPT_URL
            ? 'Unable to load enquiries. Check the Apps Script deployment, access token and Sheet configuration, then refresh.'
            : 'Enquiry source is not configured. Set ENQUIRY_APPS_SCRIPT_URL in server/.env and restart the server.',
        },
      })
    }
  })
  router.post('/companies/:companyId/years/:yearId/enquiries', async (req, res, next) => {
    try {
      service.year(req.params.companyId, req.params.yearId)
      if (typeof req.body?.id !== 'string' || !/^[a-f0-9]{64}$/.test(req.body.id))
        return res
          .status(400)
          .json({ success: false, error: { message: 'Select a valid enquiry response.' } })
      let data
      try {
        data = await fetchEnquiries()
      } catch {
        return res.status(502).json({
          success: false,
          error: { message: 'Unable to verify this response with Google. Try again.' },
        })
      }
      // Recheck after the fetch in case the workspace was deleted meanwhile.
      service.year(req.params.companyId, req.params.yearId)
      const result = addEnquiry(
        db,
        enquiryRecords(data).find((r) => r.id === req.body.id),
        req.params.yearId,
      )
      res.json({ success: true, data: result })
    } catch (error) {
      next(error)
    }
  })
  router.delete(
    '/local-data',
    respond((req) => {
      if (req.body?.confirmation !== 'DELETE ALL LOCAL DATA') return service.rejectDeletion()
      return service.deleteAllLocalData()
    }),
  )
  router.get(
    '/health',
    respond(() => {
      db.prepare('SELECT 1').get()
      return { status: 'ok' }
    }),
  )
  router.get(
    '/companies',
    respond(() => service.companies()),
  )
  router.post(
    '/companies',
    respond((req) => service.saveCompany(req.body), 201),
  )
  router.get(
    '/companies/:id',
    respond((req) => service.company(req.params.id)),
  )
  router.put(
    '/companies/:id',
    respond((req) => service.saveCompany(req.body, req.params.id)),
  )
  router.delete(
    '/companies/:id',
    respond((req) => service.deleteCompany(req.params.id)),
  )
  router.get(
    '/companies/:companyId/years',
    respond((req) => service.years(req.params.companyId)),
  )
  router.post(
    '/companies/:companyId/years',
    respond((req) => service.saveYear(req.params.companyId, req.body), 201),
  )
  router.get(
    '/companies/:companyId/years/:id',
    respond((req) => service.year(req.params.companyId, req.params.id)),
  )
  router.put(
    '/companies/:companyId/years/:id',
    respond((req) => service.saveYear(req.params.companyId, req.body, req.params.id)),
  )
  router.delete(
    '/companies/:companyId/years/:id',
    respond((req) => service.deleteYear(req.params.companyId, req.params.id)),
  )
  return router
}
