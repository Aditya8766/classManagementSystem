import { documentBand, recognizedRows, prepareTextImage } from './attendanceRecognition'

function canvas(width, height) {
  const result = document.createElement('canvas')
  result.width = Math.ceil(width)
  result.height = Math.ceil(height)
  return result
}
async function imageCanvas(file) {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(2, 2400 / bitmap.width, 5000 / bitmap.height)
    const result = canvas(bitmap.width * scale, bitmap.height * scale),
      context = result.getContext('2d', { willReadFrequently: true })
    context.fillStyle = 'white'
    context.fillRect(0, 0, result.width, result.height)
    context.drawImage(bitmap, 0, 0, result.width, result.height)
    return result
  } finally {
    bitmap.close()
  }
}

export async function recognizeInBrowser(files, onProgress = () => {}) {
  const { createWorker } = await import('tesseract.js')
  let worker,
    label = 'Preparing recognition'
  const rows = []
  try {
    onProgress('Loading text reader (first run downloads language data)…')
    worker = await createWorker('eng', 1, {
      logger: (event) => {
        onProgress(
          `${label}: ${event.status}${Number.isFinite(event.progress) ? ` ${Math.round(event.progress * 100)}%` : ''}`,
        )
      },
    })
    await worker.setParameters({ preserve_interword_spaces: '1', tessedit_pageseg_mode: '6' })
    async function read(source, sourceLabel, textWords = []) {
      label = sourceLabel
      onProgress(`${label}: finding names and red marks…`)
      const original = source
        .getContext('2d', { willReadFrequently: true })
        .getImageData(0, 0, source.width, source.height)
      const band = documentBand(original),
        cropped = canvas(source.width, band.bottom - band.top)
      const context = cropped.getContext('2d', { willReadFrequently: true })
      context.drawImage(
        source,
        0,
        band.top,
        source.width,
        cropped.height,
        0,
        0,
        source.width,
        cropped.height,
      )
      const image = context.getImageData(0, 0, cropped.width, cropped.height)
      // Keep the colour original for mark detection; OCR gets a separate ink-cleaned copy.
      context.putImageData(new ImageData(prepareTextImage(image), image.width, image.height), 0, 0)
      let blocks
      if (textWords.length >= 2) {
        const words = textWords.map((word) => ({
          ...word,
          bbox: { ...word.bbox, y0: word.bbox.y0 - band.top, y1: word.bbox.y1 - band.top },
        }))
        blocks = [{ paragraphs: [{ lines: [{ words }] }] }]
      } else {
        const result = await worker.recognize(cropped, {}, { blocks: true, text: true })
        blocks = result.data.blocks
      }
      rows.push(...recognizedRows(blocks, image).map((row) => ({ ...row, source: sourceLabel })))
      source.width = 0
      source.height = 0
      cropped.width = 0
      cropped.height = 0
    }
    for (const file of files) {
      if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
        const pdfjs = await import('pdfjs-dist')
        const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
        const task = pdfjs.getDocument({
          data: new Uint8Array(await file.arrayBuffer()),
          isEvalSupported: false,
        })
        try {
          const pdf = await task.promise
          if (pdf.numPages > 20) throw new Error('Use a PDF with 20 pages or fewer.')
          for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
            const page = await pdf.getPage(pageNumber),
              initial = page.getViewport({ scale: 1 })
            const viewport = page.getViewport({
              scale: Math.min(2.5, 2400 / initial.width, 5000 / initial.height),
            })
            const source = canvas(viewport.width, viewport.height)
            await page.render({ canvasContext: source.getContext('2d'), viewport }).promise
            const text = await page.getTextContent()
            const words = text.items
              .filter((item) => typeof item.str === 'string' && /\p{L}{2}/u.test(item.str))
              .map((item) => {
                const rect = [
                  ...viewport.convertToViewportPoint(item.transform[4], item.transform[5]),
                  ...viewport.convertToViewportPoint(
                    item.transform[4] + item.width,
                    item.transform[5] + item.height,
                  ),
                ]
                return {
                  text: item.str,
                  confidence: 99,
                  bbox: {
                    x0: Math.min(rect[0], rect[2]),
                    y0: Math.min(rect[1], rect[3]),
                    x1: Math.max(rect[0], rect[2]),
                    y1: Math.max(rect[1], rect[3]),
                  },
                }
              })
            await read(source, `${file.name}, page ${pageNumber}`, words)
            page.cleanup()
          }
        } finally {
          await task.destroy()
        }
      } else await read(await imageCanvas(file), file.name)
    }
    return { rows }
  } catch (error) {
    throw new Error(
      `Could not read the register: ${error.message || 'Check your connection for the initial OCR download and try a clearer image.'}`,
      { cause: error },
    )
  } finally {
    if (worker) await worker.terminate()
  }
}
