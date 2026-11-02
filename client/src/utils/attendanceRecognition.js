// Pure image/row logic shared by the browser recognizer and regression tests.
export const normalizeName = (value) =>
  value
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
export const isRed = (r, g, b) => r > 110 && r > g * 1.45 && r > b * 1.4 && r - Math.min(g, b) > 65

export function documentBand({ data, width, height }) {
  // Phone screenshots often surround the actual register with black bars/UI.
  let start = -1,
    lastLight = -1,
    best = { top: 0, bottom: height },
    bestLength = 0
  const maxGap = Math.max(8, Math.floor(height * 0.006))
  for (let y = 0; y <= height; y++) {
    let light = 0,
      count = 0
    if (y < height)
      for (let x = 0; x < width; x += 8) {
        const i = (y * width + x) * 4
        if (data[i] > 180 && data[i + 1] > 180 && data[i + 2] > 180) light++
        count++
      }
    if (count && light / count > 0.45) {
      if (start < 0) start = y
      lastLight = y
    } else if (start >= 0 && (y - lastLight > maxGap || y === height)) {
      if (lastLight + 1 - start > bestLength) {
        bestLength = lastLight + 1 - start
        best = { top: start, bottom: lastLight + 1 }
      }
      start = -1
    }
  }
  return bestLength > height * 0.15 ? best : { top: 0, bottom: height }
}

export function removeRedInk(image) {
  const clean = new Uint8ClampedArray(image.data)
  for (let i = 0; i < clean.length; i += 4) {
    if (isRed(clean[i], clean[i + 1], clean[i + 2])) {
      clean[i] = 255
      clean[i + 1] = 255
      clean[i + 2] = 255
    }
  }
  return clean
}

export function prepareTextImage(image) {
  const clean = removeRedInk(image),
    { width, height } = image
  const dark = (x, y) => {
    const i = (y * width + x) * 4
    return clean[i] < 125 && clean[i + 1] < 125 && clean[i + 2] < 125
  }
  const horizontal = [],
    vertical = []
  for (let y = 0; y < height; y++) {
    let count = 0
    for (let x = 0; x < width; x++) if (dark(x, y)) count++
    if (count > width * 0.65) horizontal.push(y)
  }
  for (let x = 0; x < width; x++) {
    let count = 0
    for (let y = 0; y < height; y++) if (dark(x, y)) count++
    if (count > height * 0.6) vertical.push(x)
  }
  const whiten = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return
    const i = (y * width + x) * 4
    clean[i] = 255
    clean[i + 1] = 255
    clean[i + 2] = 255
  }
  for (const y of horizontal)
    for (let x = 0; x < width; x++)
      for (let offset = -1; offset <= 1; offset++) whiten(x, y + offset)
  for (const x of vertical)
    for (let y = 0; y < height; y++)
      for (let offset = -1; offset <= 1; offset++) whiten(x + offset, y)
  return clean
}

export function recognizedRows(blocks, image) {
  const words = (blocks || [])
    .flatMap((block) =>
      (block.paragraphs || []).flatMap((paragraph) =>
        (paragraph.lines || []).flatMap((line) => line.words || []),
      ),
    )
    .filter((word) => word.bbox && word.text.trim())
    .sort((a, b) => (a.bbox.y0 + a.bbox.y1) / 2 - (b.bbox.y0 + b.bbox.y1) / 2)
  const groups = []
  for (const word of words) {
    const center = (word.bbox.y0 + word.bbox.y1) / 2,
      height = word.bbox.y1 - word.bbox.y0
    const group = groups.find(
      (row) => Math.abs(row.center - center) < Math.max(8, Math.min(row.height, height) * 0.65),
    )
    if (group) {
      group.words.push(word)
      group.center =
        group.words.reduce((sum, w) => sum + (w.bbox.y0 + w.bbox.y1) / 2, 0) / group.words.length
      group.height = Math.max(group.height, height)
    } else groups.push({ words: [word], center, height })
  }
  // A thick strike can split one printed name into an upper and lower OCR line.
  // Rejoin only close fragments with a substantial red band between their centres.
  for (let i = 0; i + 1 < groups.length; i++) {
    const first = groups[i],
      second = groups[i + 1],
      gap = second.center - first.center
    if (gap > Math.max(first.height, second.height) * 2.2) continue
    let redBetween = 0
    for (
      let y = Math.max(0, Math.ceil(first.center + gap * 0.25));
      y < Math.min(image.height, second.center - gap * 0.25);
      y++
    ) {
      for (let x = 0; x < image.width; x++) {
        const offset = (y * image.width + x) * 4
        if (isRed(image.data[offset], image.data[offset + 1], image.data[offset + 2])) redBetween++
      }
    }
    if (redBetween < Math.max(20, image.width * 0.05)) continue
    first.words.push(...second.words)
    first.center = (first.center + second.center) / 2
    first.height = Math.max(first.height, second.height) + gap
    groups.splice(i + 1, 1)
    i--
  }
  const rows = groups
    .map((group) => {
      const words = group.words
        .sort((a, b) => a.bbox.x0 - b.bbox.x0)
        .filter((word) => /\p{L}{2}/u.test(word.text) && !/^[xX×✗✘]+$/.test(word.text))
      const name = words
        .map((word) => word.text.replace(/^[^\p{L}]+|[^\p{L}.'’-]+$/gu, ''))
        .join(' ')
        .trim()
      return {
        ...group,
        name,
        confidence: words.length
          ? words.reduce((sum, word) => sum + (word.confidence || 0), 0) / words.length
          : 0,
      }
    })
    .filter(
      (row) =>
        normalizeName(row.name).length >= 3 &&
        !/^(student\s*name|name|attendance|present|absent|serial.*|sr\.?\s*no\.?|roll\s*no\.?)$/i.test(
          row.name,
        ),
    )
    .sort((a, b) => a.center - b.center)
  return rows.map((row, index) => {
    const top = Math.max(
        0,
        Math.floor(index ? (rows[index - 1].center + row.center) / 2 : row.center - row.height),
      ),
      bottom = Math.min(
        image.height,
        Math.ceil(
          index + 1 < rows.length
            ? (row.center + rows[index + 1].center) / 2
            : row.center + row.height,
        ),
      )
    let redPixels = 0
    for (let y = top; y < bottom; y++)
      for (let x = 0; x < image.width; x++) {
        const i = (y * image.width + x) * 4
        if (isRed(image.data[i], image.data[i + 1], image.data[i + 2])) redPixels++
      }
    // Noise must not turn a tiny red compression artifact into an absence.
    const redMark = redPixels >= Math.max(16, row.height * 2)
    return {
      name: row.name,
      status: redMark ? 'absent' : row.confidence < 35 ? 'review' : 'present',
      redMark,
      redPixels,
      confidence: Math.round(row.confidence),
      nameNeedsReview: row.confidence < 35,
    }
  })
}

function similarity(a, b) {
  const previous = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diagonal = previous[0]
    previous[0] = i
    for (let j = 1; j <= b.length; j++) {
      const old = previous[j]
      previous[j] = Math.min(
        previous[j] + 1,
        previous[j - 1] + 1,
        diagonal + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
      diagonal = old
    }
  }
  return 1 - previous[b.length] / Math.max(a.length, b.length, 1)
}
export function matchStudent(name, students) {
  const normalized = normalizeName(name)
  const ranked = students
    .map((student) => ({
      id: student.id,
      score: similarity(normalized, normalizeName(student.name)),
    }))
    .sort((a, b) => b.score - a.score)
  if (!ranked.length || normalized.length < 3) return ''
  return ranked[0].score >= 0.8 && (!ranked[1] || ranked[0].score - ranked[1].score >= 0.1)
    ? ranked[0].id
    : ''
}
