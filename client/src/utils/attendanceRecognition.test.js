import test from 'node:test'
import assert from 'node:assert/strict'
import {
  documentBand,
  isRed,
  matchStudent,
  prepareTextImage,
  recognizedRows,
  removeRedInk,
} from './attendanceRecognition.js'

function image(width, height, color = [255, 255, 255, 255]) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) data.set(color, i)
  return { data, width, height }
}
function rect(img, x0, y0, x1, y1, color) {
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) img.data.set(color, (y * img.width + x) * 4)
}
function word(text, x, y, confidence = 94) {
  return { text, confidence, bbox: { x0: x, y0: y, x1: x + 40, y1: y + 15 } }
}
test('phone screenshot crop bridges table borders and excludes dark interface', () => {
  const img = image(120, 260, [0, 0, 0, 255])
  rect(img, 0, 60, 120, 220, [255, 255, 255, 255])
  for (let y = 75; y < 220; y += 20) rect(img, 0, y, 120, y + 2, [0, 0, 0, 255])
  assert.deepEqual(documentBand(img), { top: 60, bottom: 220 })
})
test('red strike-throughs mark rows 2, 8 and 14 absent while other names stay present', () => {
  const img = image(250, 14 * 35 + 20)
  const lines = Array.from({ length: 14 }, (_, i) => ({
    words: [
      word(String(i + 1), 5, i * 35 + 10),
      word('Student', 60, i * 35 + 10),
      word(`Name${String.fromCharCode(65 + i)}`, 120, i * 35 + 10),
    ],
  }))
  for (const row of [2, 8, 14])
    rect(img, 20, (row - 1) * 35 + 13, 180, (row - 1) * 35 + 17, [235, 20, 25, 255])
  const result = recognizedRows([{ paragraphs: [{ lines }] }], img)
  assert.equal(result.length, 14)
  assert.deepEqual(
    result.map((row, i) => (row.status === 'absent' ? i + 1 : null)).filter(Boolean),
    [2, 8, 14],
  )
  assert.equal(result.filter((row) => row.status === 'present').length, 11)
  assert.equal(result[0].name, 'Student NameA')
  const clean = removeRedInk(img)
  assert.equal(clean[(48 * img.width + 40) * 4], 255)
  assert.equal(img.data[(48 * img.width + 40) * 4], 235)
})
test('red noise does not mark adjacent rows and low-confidence names need review', () => {
  const img = image(200, 120)
  rect(img, 5, 20, 6, 21, [255, 0, 0, 255])
  const result = recognizedRows(
    [
      {
        paragraphs: [
          { lines: [{ words: [word('Anup', 20, 15)] }, { words: [word('Neel', 20, 65, 20)] }] },
        ],
      },
    ],
    img,
  )
  assert.equal(result[0].status, 'present')
  assert.equal(result[1].status, 'review')
  assert.equal(isRed(40, 40, 40), false)
})
test('matching tolerates an OCR typo but leaves duplicate or ambiguous names unassigned', () => {
  const students = [
    { id: '1', name: 'Anushka Rathod' },
    { id: '2', name: 'Anup Nagarkar' },
  ]
  assert.equal(matchStudent('Anushka Rath0d', students), '1')
  assert.equal(matchStudent('Anup Nagarkar', students), '2')
  assert.equal(matchStudent('Unknown Name', students), '')
  assert.equal(matchStudent('Anup Nagarkar', [...students, { id: '3', name: 'Anup Nagarkar' }]), '')
})
test('OCR preprocessing removes spreadsheet borders without changing the colour source', () => {
  const img = image(120, 180)
  rect(img, 0, 60, 120, 62, [0, 0, 0, 255])
  rect(img, 25, 0, 27, 180, [0, 0, 0, 255])
  rect(img, 60, 80, 70, 90, [0, 0, 0, 255])
  const clean = prepareTextImage(img)
  assert.equal(clean[(60 * img.width + 50) * 4], 255)
  assert.equal(clean[(100 * img.width + 25) * 4], 255)
  assert.equal(clean[(85 * img.width + 65) * 4], 0)
  assert.equal(img.data[(60 * img.width + 50) * 4], 0)
})
test('red-strike OCR fragments merge into one absent row and flag an unclear name', () => {
  const img = image(200, 160)
  rect(img, 10, 64, 180, 69, [255, 0, 0, 255])
  const words = [
    word('Anup', 20, 10),
    word('Anush', 20, 45, 20),
    word('Rath', 20, 73, 20),
    word('Arnav', 20, 125),
  ]
  const rows = recognizedRows([{ paragraphs: [{ lines: [{ words }] }] }], img)
  assert.equal(rows.length, 3)
  assert.equal(rows[1].status, 'absent')
  assert.equal(rows[1].nameNeedsReview, true)
  assert.equal(rows[2].status, 'present')
})
