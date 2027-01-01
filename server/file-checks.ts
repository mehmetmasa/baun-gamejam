import { spawn } from 'node:child_process'
import { extname } from 'node:path'
import { Worker } from 'node:worker_threads'
import { fileTypeFromBuffer } from 'file-type'
import sharp from 'sharp'
import { z } from 'zod'
import { check, fail } from './base.ts'

const MiB=1024**2
const photo=['image/jpeg','image/png','image/webp']
const video=['video/mp4','video/webm']
const pdf='application/pdf'
const types:Record<string,string> = {
  '.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp',
  '.mp4':'video/mp4','.webm':'video/webm','.pdf':pdf,'.txt':'text/plain','.html':'text/html'
}
export const kindSchema=z.enum(['transcript','image','sponsor','cover','game','media','material'])
export type Kind=z.infer<typeof kindSchema>
const formats:Record<Kind,string[]> = {
  transcript:[pdf], image:photo, sponsor:photo, cover:photo, game:['text/html'],
  media:[...photo,...video], material:[pdf,'text/plain',...video]
}
export const byteLimit=(kind:Kind)=> (kind==='media'||kind==='material'?40:10)*MiB

function scan(data:Buffer):Promise<number|null> {
  return new Promise(resolve=>{
    const child=spawn(process.env.CLAMSCAN_PATH||'clamscan',
      ['--no-summary','--infected','--alert-exceeds-max=yes','-'],
      {stdio:['pipe','ignore','ignore']})
    const timer=setTimeout(()=>child.kill('SIGKILL'),60_000).unref()
    const done=(code:number|null)=>{clearTimeout(timer);resolve(code)}
    child.once('error',()=>done(null))
    child.once('close',done)
    child.stdin.once('error',()=>{child.kill('SIGKILL');done(null)})
    child.stdin.end(data)
  })
}

async function malwareCheck(data:Buffer) {
  check(!data.includes('EICAR-STANDARD-ANTIVIRUS-TEST-FILE'),400,'Dosya güvenlik kontrolünden geçemedi.')
  if (process.env.NODE_ENV!=='production' && !process.env.CLAMSCAN_PATH) return
  const code=await scan(data)
  check(code!==1,400,'Dosya güvenlik kontrolünden geçemedi.')
  check(code===0,503,'Dosya tarama servisine ulaşılamıyor. Lütfen daha sonra tekrar dene.')
}

function validatePdf(data:Buffer):Promise<boolean> {
  return new Promise(resolve=>{
    const worker=new Worker(new URL('./pdf-check.ts',import.meta.url), {
      workerData:data, resourceLimits:{maxOldGenerationSizeMb:128,stackSizeMb:4}
    })
    const timer=setTimeout(()=>void worker.terminate(),8000)
    worker.once('message',result=>resolve(result===true))
    worker.once('error',()=>resolve(false))
    worker.once('exit',()=>{clearTimeout(timer);resolve(false)})
  })
}

// EBML IDs also occur inside a SeekHead as index entries. Walk the element
// boundaries to distinguish actual tracks and clusters from these references.
function* elements(data:Buffer) {
  let at=0
  for(let n=0;at<data.length && n<10000;n++) {
    const idBytes=Math.clz32(data[at])-23
    if(idBytes>4 || at+idBytes>=data.length) return
    const id=data.readUIntBE(at,idBytes)
    at+=idBytes
    const width=Math.clz32(data[at])-23
    if(width>8 || at+width>data.length) return
    const mask=0xff>>>width
    let length=data[at++]&mask
    let unknown=length===mask
    for(let i=1;i<width;i++) {
      unknown=unknown && data[at]===255
      length=length*256+data[at++]
    }
    // Live recordings may leave the size of a segment or cluster open.
    if(unknown && (id===0x18538067 || id===0x1f43b675)) length=data.length-at
    if(length>data.length-at) return
    yield {id,payload:data.subarray(at,at+length)}
    at+=length
  }
}

function webmVideo(data:Buffer) {
  for(const segment of elements(data)) {
    if(segment.id!==0x18538067) continue
    let videoTrack=false
    for(const element of elements(segment.payload)) {
      if(element.id===0x1f43b675 && videoTrack && element.payload.length>4) return true
      if(element.id!==0x1654ae6b) continue
      for(const entry of elements(element.payload)) {
        if(entry.id!==0xae) continue
        for(const field of elements(entry.payload)) {
          if(field.id===0x86 && field.payload.length===5 &&
            ['V_VP8','V_VP9','V_AV1'].includes(field.payload.toString('latin1'))) videoTrack=true
        }
      }
    }
  }
  return false
}

function validContainer(data:Buffer,mime:string) {
  // Verify container structure as well as file signatures. No transcoding or
  // server-side playback of user video takes place.
  if(mime==='video/webm') return webmVideo(data)
  let index=0, movie=false, media=false, boxes=0
  while(index+8<=data.length) {
    if(++boxes>10000) return false
    const length=data.readUInt32BE(index)
    const type=data.toString('latin1',index+4,index+8)
    if(length===1 && index+16>data.length) return false
    const bytes=length===1?Number(data.readBigUInt64BE(index+8)):length||data.length-index
    if(bytes<(length===1?16:8) || index+bytes>data.length) return false
    if(type==='moov') {
      const metadata=data.subarray(index,index+bytes)
      movie=metadata.includes('trak') && metadata.includes('mdia') &&
        metadata.includes('hdlr') && metadata.includes('vide') && metadata.includes('stsd')
    }
    if(type==='mdat' && bytes>16) media=true
    index+=bytes
  }
  return index===data.length && movie && media
}

export async function inspect(file:Express.Multer.File,kind:Kind) {
  const content=file.buffer
  const mime=types[extname(file.originalname).toLowerCase()]
  const invalid='Dosya uzantısı, türü veya içeriği uygun değil.'
  check(content.length && mime && formats[kind].includes(mime) && mime===file.mimetype &&
    !/[\/\\\x00-\x1f]/.test(file.originalname),400,invalid)
  check(content.length<=(video.includes(mime)?40:10)*MiB,413,'Dosya boyut sınırını aşıyor.')
  await malwareCheck(content)
  if (mime.startsWith('text/')) {
    let source:string
    try {source=new TextDecoder('utf-8',{fatal:true}).decode(content)}
    catch {return fail(400,invalid)}
    check(!source.includes('\0'),400,invalid)
    if(kind==='game') check(/^\s*<!doctype\s+html\s*>/i.test(source) && /<html[\s>]/i.test(source)
      && /<\/html>\s*$/i.test(source),400,'UTF-8 biçiminde, bağımsız bir HTML5 oyunu seç.')
  } else {
    const detected=await fileTypeFromBuffer(content.subarray(0,65536)).catch(()=>undefined)
    check(detected?.mime===mime,400,invalid)
    if (mime===pdf) {
      check(/^%PDF-[12]\.\d/.test(content.toString('latin1',0,8)) &&
        /%%EOF\s*$/.test(content.subarray(-128).toString('latin1')) && await validatePdf(content),
        400,'PDF okunamadı. Parola, betik veya ek dosya içermeyen bir PDF seç.')
    } else if (photo.includes(mime)) {
      try {
        const image=await sharp(content,{limitInputPixels:36_000_000,failOn:'warning'})
          .rotate().resize(1920,1920,{fit:'inside',withoutEnlargement:true})
          .webp({quality:85}).toBuffer()
        return {content:image,mime:'image/webp'}
      } catch {return fail(400,'Görsel açılamadı. En fazla 36 megapiksellik bir fotoğraf seç.')}
    } else check(validContainer(content,mime),400,invalid)
  }
  return {content,mime}
}
