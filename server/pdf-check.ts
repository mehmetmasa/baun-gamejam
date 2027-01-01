// Uploaded PDFs are untrusted. Keep parsing out of the HTTP event loop and
// inspect decoded dictionaries, including objects inside compressed streams.
import { parentPort, workerData } from 'node:worker_threads'
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, type PDFObject } from 'pdf-lib'

const disallowed = new Set([
  'JS','JavaScript','AA','OpenAction','Launch','SubmitForm','ImportData','GoToR',
  'GoToE','EmbeddedFile','EmbeddedFiles','FileAttachment','RichMedia','XFA','Sound','Movie'
])

function safe(obj:PDFObject, depth=0):boolean {
  if (depth>64) return false
  if (obj instanceof PDFName) return !disallowed.has(obj.decodeText())
  if (obj instanceof PDFDict) return obj.entries().every(([k,v])=>safe(k,depth+1) && safe(v,depth+1))
  if (obj instanceof PDFArray) return obj.asArray().every(v=>safe(v,depth+1))
  if (obj instanceof PDFRawStream) return safe(obj.dict,depth+1)
  return true
}

async function validate() {
  const pdf = await PDFDocument.load(workerData, {throwOnInvalidObject:true, updateMetadata:false})
  const pages = pdf.getPageCount()
  return pages>=1 && pages<=500 && pdf.context.enumerateIndirectObjects().every(([,obj])=>safe(obj))
}
validate().then(result=>parentPort?.postMessage(result),()=>parentPort?.postMessage(false))
