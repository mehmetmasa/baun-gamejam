import { fileURLToPath } from 'node:url'
import PDFDocument from 'pdfkit'
import QRCode from 'qrcode'
import sharp from 'sharp'

type Certificate = {
  name: string
  type: string
  body: string
  code: string
  eventName: string
  year: string
  date: string
  award?: string
}

const asset = (file: string) => fileURLToPath(new URL('../assets/' + file, import.meta.url))
const cream = '#fff9e8', ink = '#123955', gold = '#e9b65e', rust = '#ab4429'
let illustration: Promise<Buffer> | undefined

function drawBoat(pdf: PDFKit.PDFDocument) {
  pdf.save().translate(57, 48).scale(0.86)
  pdf.path('M9 33 30 3v29Zm26 0V8l20 25H35ZM2 37h60L50 48h-8l-6-3h-6l-7 3h-9Z').fill(ink)
  pdf.path('M6 51q5 5 13 1t13 0 13 0 13 0').lineWidth(4).lineCap('round').stroke(ink)
  pdf.path('M21 20h4v4h4v4h-4v4h-4v-4h-4v-4h4z').fill(cream)
  pdf.circle(40, 23, 2.35).circle(46, 28, 2.35).fill(cream).restore()
}

function drawPaper(pdf: PDFKit.PDFDocument, image: Buffer) {
  const { width, height } = pdf.page
  pdf.rect(0, 0, width, height).fill(cream)
  const wave = 'M0 495C187 536 199 458 377 441C551 425 479 98 755 131Q812 139 845 123'
  pdf.save().path(wave + 'V600H0Z').clip()
  pdf.rect(0, 115, width, 490).fill('#0674A7')
  pdf.image(image, -327, 123, { width: 1334 })
  const shade = pdf.linearGradient(0, 495, 0, height).stop(0, '#00315e', 0).stop(1, '#00315e', 0.62)
  pdf.rect(0, 495, width, height - 495).fill(shade).restore()
  pdf.save().translate(0, -6).path(wave).lineWidth(1.7).stroke('#c48e3d').restore()
  pdf.save().path('M675 73q-29-2-41 16 0-23-28-30m166 25q-15-2-22 8-2-13-19-16m-133 19q-13-7-24 0-1-15-15-19')
    .lineWidth(3.2).lineCap('round').stroke('#c48e3d').restore()
  pdf.rect(16, 16, width - 32, height - 32).lineWidth(2.5).stroke(gold)
  pdf.rect(22, 22, width - 44, height - 44).lineWidth(0.8).stroke(gold)
  pdf.path('M22 51q28-3 29-29M791 22q3 27 29 29M22 544q3 28 29 29M791 573q0-26 29-29')
    .lineWidth(1.8).stroke(gold)
  drawBoat(pdf)
}

// Fit templates by measuring the actual embedded glyphs. PDFKit wraps long unspaced words, too.
function drawText(pdf: PDFKit.PDFDocument, doc: Certificate) {
  function block(text: string, font: string, color: string, x: number, y: number,
                 width: number, height: number, size: number, singleLine = false) {
    const value = text.normalize('NFC').replace(/\s+/gu, ' ').trim()
    pdf.font(font).fontSize(size).fillColor(color)
    const options = { width, lineGap: 1 }
    while (size > 6 && (pdf.heightOfString(value, options) > height ||
      (singleLine && pdf.widthOfString(value) > width))) pdf.fontSize(--size)
    pdf.text(value, x, y, options)
  }

  pdf.font('sans').fontSize(16).fillColor(ink)
    .text('BAÜN  ·  JAM ADASI  ·  ' + doc.year, 124, 48, { characterSpacing: 1.65 })
  block(doc.eventName, 'sans', ink, 124, 71, 376, 30, 14)
  block(doc.type, 'display', ink, 60, 127, 446, 71, 53, true)
  pdf.path('M60 202Q229 187 374 200Q211 196 60 208Zm31 8q93-11 177-7').fill('#ecae30')
  block(doc.name, 'italic', rust, 60, 225, 412, 60, 42)
  if (doc.award) block(doc.award, 'display', ink, 60, 286, 382, 26, 18)
  block(doc.body, 'sans', ink, 60, doc.award ? 317 : 295, 371, doc.award ? 78 : 100, 17)
  block(doc.date, 'display', ink, 60, 417, 280, 30, 20)
  pdf.font('sans').fontSize(11).fillColor('#915d25').text('BALIKESİR', 60, 447, { characterSpacing: 3 })
  pdf.fillColor(cream).fontSize(10).text('BELGE KODU', 60, 519, { characterSpacing: 1.7 })
  pdf.fontSize(15).text(doc.code, 60, 536, { characterSpacing: 1.3 })
}

export async function certificatePdf(doc: Certificate, url: string): Promise<Buffer> {
  // The illustration is identical across requests. Never cache a recipient's QR code or PDF.
  illustration ??= sharp(asset('yelken.webp')).jpeg({ quality: 92 }).toBuffer()
  const [image, qr] = await Promise.all([illustration, QRCode.toBuffer(url, {
    width: 480, margin: 4, color: { dark: ink, light: cream }
  })])
  const pdf = new PDFDocument({
    size: 'A4', layout: 'landscape', margin: 0, lang: 'tr-TR',
    info: { Title: doc.type + ' · ' + doc.eventName, Author: 'BAÜN Jam Adası' }
  })
  const output = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = []
    pdf.on('data', chunk => chunks.push(chunk))
    pdf.on('error', reject)
    pdf.on('end', () => resolve(Buffer.concat(chunks)))
  })
  pdf.registerFont('sans', asset('AdaSans.ttf'))
    .registerFont('display', asset('AdaDisplay.ttf'))
    .registerFont('italic', asset('AdaItalic.ttf'))
  drawPaper(pdf, image)
  drawText(pdf, doc)
  pdf.image(qr, 702, 460, { width: 96, link: url })
  pdf.link(58, 517, 345, 43, url)
  pdf.end()
  return output
}
