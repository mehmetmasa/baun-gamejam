import assert from 'node:assert/strict'
import PDFDocument from 'pdfkit'

/** Fully in-memory synthetic upload, including a real cross-reference table. */
export async function samplePdf(withScript = false): Promise<Buffer> {
  const document = new PDFDocument({size: 'A4', info: {Title: 'Demo transcript'}})
  const chunks: Buffer[] = []
  const completed = new Promise<Buffer>((resolve, reject) => {
    document.on('data', chunk => chunks.push(chunk))
    document.once('error', reject)
    document.once('end', () => resolve(Buffer.concat(chunks)))
  })
  document.text('Demo transcript - synthetic test data only')
  document.text('Course: Game Design     Grade: A')
  if (withScript) document.addNamedJavaScript('sample', 'void 0')
  document.end()
  return completed
}

// Keep all xref offsets intact by adding harmless comments after the trailer.
export function paddedPdf(pdf: Buffer, size: number) {
  const marker = pdf.lastIndexOf('startxref')
  assert.ok(marker > 0)
  const padding = Buffer.alloc(size - pdf.length, '%' + '.'.repeat(250) + '\n')
  padding[padding.length - 1] = 10
  return Buffer.concat([pdf.subarray(0, marker), padding, pdf.subarray(marker)])
}
