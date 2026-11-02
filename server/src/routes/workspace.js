import { Router } from 'express'
import { respond } from '../controllers/workspace.js'
import { workspaceService } from '../services/workspace.js'
import { fetchEnquiries, enquiryRecords, addEnquiry } from '../services/enquiries.js'
import { pipelineService } from '../services/pipeline.js'
import express from 'express'
import { attendanceService } from '../services/attendance.js'
import { recognizeAttendance } from '../services/attendance-ocr.js'

export function workspaceRoutes(db) {
  const router = Router(),
    service = workspaceService(db)
  const pipeline = pipelineService(db, service)
  const attendance = attendanceService(db, service)
  const attendancePath = '/companies/:companyId/years/:yearId/attendance'
  router.get(
    attendancePath,
    respond((req) => attendance.get(req.params.companyId, req.params.yearId, req.query.date)),
  )
  router.post(
    attendancePath + '/confirm',
    respond((req) => attendance.confirm(req.params.companyId, req.params.yearId, req.body)),
  )
  router.post(
    attendancePath + '/recognize',
    express.json({ limit: '15mb' }),
    async (req, res, next) => {
      try {
        service.year(req.params.companyId, req.params.yearId)
        const data = await recognizeAttendance(req.body)
        service.year(req.params.companyId, req.params.yearId)
        res.json({ success: true, data })
      } catch (error) {
        next(error)
      }
    },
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
      pipeline.move(req.params.companyId, req.params.yearId, req.params.id, req.body?.stage),
    ),
  )
  router.delete(
    recordsPath + '/:id',
    respond((req) => pipeline.remove(req.params.companyId, req.params.yearId, req.params.id)),
  )
  router.get('/enquiries', async (req, res) => {
    res.set('Cache-Control', 'no-store')
    try {
      const data = await fetchEnquiries()
      res.json({
        success: true,
        data: {
          ...data,
          rowIds: enquiryRecords(data).map((r) => r.id),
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
