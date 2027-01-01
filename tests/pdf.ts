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
