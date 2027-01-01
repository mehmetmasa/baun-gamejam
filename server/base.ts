import { DatabaseSync } from 'node:sqlite'
import { dirname, resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
import type { Request } from 'express'
export {notify} from './alerts.ts'

export const production = process.env.NODE_ENV === 'production'
export const demo = !production && process.env.DEMO !== 'false'
export const dbPath = process.env.NODE_ENV === 'test' ? ':memory:' :
  resolve(process.env.DATABASE_PATH || (production ? 'data/production.sqlite' : 'data/development.sqlite'))
if (dbPath!==':memory:') mkdirSync(dirname(dbPath),{recursive:true,mode:0o700})
export const db = new DatabaseSync(dbPath)
db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;')

export interface User {
  id:number; name:string; email:string; avatar:number; admin:boolean; roles:string[]
}
export interface EventRow {
  id:string; name:string; start:string; end:string; deadline:string; place:string
  state:'published'|'archived'|'draft'; phase:'application'|'camp'|'jam'|'results'; config:string
}
declare global {
  namespace Express {
    interface Request {user: User|null; eventId:string}
  }
}

export function all<T=any>(sql:string,...args:any[]):T[] {
  return db.prepare(sql).all(...args) as T[]
}
export function one<T=any>(sql:string,...args:any[]):T|undefined {
  return db.prepare(sql).get(...args) as T|undefined
}
export function run(sql:string,...args:any[]) {
  const {changes,lastInsertRowid}=db.prepare(sql).run(...args)
  return {changes:Number(changes),lastInsertRowid:Number(lastInsertRowid)}
}

// Acquire the write lock before reading capacity, ownership or revision numbers.
// Savepoints let a service use the same transaction primitives when called by another.
let depth=0
export function tx<T>(fn:()=>T):T {
  const marker='nested_'+depth
  const nested=depth>0
  db.exec(nested?'SAVEPOINT '+marker:'BEGIN IMMEDIATE')
  depth++
  try {
    const value=fn()
    if (value instanceof Promise) throw new Error('Transaction içinde asenkron işlem yapılamaz.')
    db.exec(nested?'RELEASE '+marker:'COMMIT')
    return value
  } catch (error) {
    db.exec(nested?'ROLLBACK TO '+marker+'; RELEASE '+marker:'ROLLBACK')
    throw error
  } finally {depth--}
}

export class ApiError extends Error {
  constructor(public status:number,message:string) {super(message)}
}
export function fail(status:number,message:string):never {throw new ApiError(status,message)}
export function check(value:unknown,status:number,message:string):asserts value {
  if(!value) fail(status,message)
}
export function requireRole(req:Request,...roles:string[]):User {
  const user=req.user
  check(user,401,'Devam etmek için giriş yap.')
  check(!roles.length || user.admin || roles.some(role=>user.roles.includes(role)),403,'Bu işlem için etkinlik yetkin yok.')
  return user
}
export function event(req:Request):EventRow {
  const row=one<EventRow>('SELECT * FROM events WHERE id=?',req.eventId)
  check(row,404,'Etkinlik bulunamadı.')
  return row
}
export function settings(req:Request) {return JSON.parse(event(req).config)}
export function audit(req:Request, action:string, detail='') {
  run('INSERT INTO audit_log(event_id,user_id,action,detail,created_at) VALUES(?,?,?,?,?)',
    req.eventId,req.user?.id??null,action,detail.slice(0,600),Date.now())
}
