import type { Router } from 'express'
import { z } from 'zod'
import { all, one, requireRole, event, type User } from './base.ts'
import { publicConfig } from './events.ts'
import { statuses, track } from './admission-store.ts'
import { attendanceSummaries } from './learn.ts'
import { budgetTotals } from './ops.ts'
import { payTotals } from './pay.ts'
import { publicResults } from './games.ts'

const filters = z.object({
  faculty: z.string().trim().min(1).max(200).optional(),
  department: z.string().trim().min(1).max(200).optional(),
  year: z.string().regex(/^[0-6]$/).optional(),
  track: track.optional()
})
const query = filters.extend({ view: z.enum(['summary', 'details']).default('details') })
type Filters = z.infer<typeof filters>
const dimensions = ['faculty', 'department', 'year', 'track'] as const

// The only column identifiers interpolated in SQL come from the lists above.
function admissions(eventId: string, start: string, values: Filters, details: boolean, now: number) {
  const keys = dimensions.filter(key => values[key] !== undefined)
  const where = ['a.event_id = ?', ...keys.map(key => 'a.' + key + ' = ?')].join(' AND ')
  const args = [eventId, ...keys.map(key => values[key]!)]
  const rows = all<{state: typeof statuses[number], count: number}>(`
    SELECT CASE WHEN a.status='invited' AND a.expires_at <= ? THEN 'expired' ELSE a.status END AS state,
           COUNT(*) AS count
    FROM applications a WHERE ${where}
    GROUP BY state`, now, ...args)
  const counts = Object.fromEntries(statuses.map(key => [key, 0])) as Record<typeof statuses[number],number>
  for (const row of rows) counts[row.state] = row.count
  const total = rows.reduce((sum,row) => sum + row.count, 0)
  if (!details) return {total, counts}
  const choice: Record<string, (string|number)[]> = {}
  const groups: Record<string, {label:string|number, count:number, accepted:number, rejected:number}[]> = {}
  for (const key of dimensions) {
    choice[key] = all(`SELECT DISTINCT ${key} AS label FROM applications WHERE event_id=? ORDER BY label`, eventId).map(row => row.label)
    groups[key] = all(`
      SELECT a.${key} AS label, COUNT(*) AS count, SUM(a.status='accepted') AS accepted,
             SUM(a.status='rejected') AS rejected
      FROM applications a WHERE ${where} GROUP BY a.${key} ORDER BY count DESC,label`, ...args)
  }
  const returning = one<{count:number}>(`
    SELECT COUNT(*) AS count FROM applications a
    WHERE ${where} AND EXISTS (
      SELECT 1 FROM applications prev JOIN events e ON e.id=prev.event_id
      WHERE e.start < ? AND (prev.user_id=a.user_id OR prev.student_no=a.student_no)
    )`, ...args, start)!.count
  return {total, counts, returning, choice, groups}
}

// Public event visibility does not grant organizers access to another event's reports.
function comparison(user: User) {
  return all(`
    SELECT e.id, e.start, e.name,
      (SELECT COUNT(*) FROM applications WHERE event_id=e.id) AS applications,
      (SELECT COUNT(*) FROM applications WHERE event_id=e.id AND status='accepted') AS accepted,
      (SELECT COUNT(*) FROM applications WHERE event_id=e.id AND status='rejected') AS rejected,
      (SELECT COALESCE(SUM(minutes),0) FROM lessons WHERE event_id=e.id) AS minutes,
      (SELECT COUNT(*) FROM teams WHERE event_id=e.id AND active=1) AS teams,
      (SELECT COUNT(*) FROM submissions s JOIN teams t ON t.id=s.team_id AND t.event_id=s.event_id
        WHERE s.event_id=e.id AND s.final=1 AND t.active=1) AS games
    FROM events e
    WHERE ?=1 OR EXISTS (SELECT 1 FROM roles r WHERE r.user_id=? AND r.role='organizator' AND r.event_id=e.id)
    ORDER BY e.start DESC,e.name`, Number(user.admin), user.id)
}

function training(eventId: string) {
  const attendees = [...attendanceSummaries(eventId).values()]
  const recorded = attendees.filter(row => row.completed > row.excused)
  const schedule = one<{lessons:number,minutes:number}>(`
    SELECT COUNT(*) AS lessons, COALESCE(SUM(minutes),0) AS minutes FROM lessons WHERE event_id=?`, eventId)!
  return {
    ...schedule,
    participants: attendees.length,
    recorded: recorded.length,
    average: recorded.length ? Math.round(recorded.reduce((sum,row) => sum + row.rate, 0) / recorded.length) : null,
    atRisk: attendees.filter(row => row.atRisk).length,
    eligible: attendees.filter(row => row.eligible).length
  }
}

function competition(eventId: string) {
  const judges = one<{count:number}>(`
    SELECT COUNT(*) AS count FROM roles r JOIN users u ON u.id=r.user_id
    WHERE r.event_id=? AND r.role='juri' AND u.active=1`, eventId)!.count
  const teams = all<{name:string,versions:number,game:string|null,published:number,reviews:number}>(`
    WITH reviews AS (
      SELECT gr.submission_id, COUNT(*) AS completed FROM game_reviews gr
      JOIN roles r ON r.event_id=gr.event_id AND r.user_id=gr.judge_id AND r.role='juri'
      JOIN users u ON u.id=r.user_id AND u.active=1
      WHERE gr.event_id=? AND gr.final=1 GROUP BY gr.submission_id
    )
    SELECT t.name,COUNT(s.id) AS versions,MAX(CASE WHEN s.final=1 THEN s.title END) AS game,
           COALESCE(MAX(s.published),0) AS published,COALESCE(MAX(r.completed),0) AS reviews
    FROM teams t LEFT JOIN submissions s ON s.event_id=t.event_id AND s.team_id=t.id
    LEFT JOIN reviews r ON r.submission_id=s.id AND s.final=1
    WHERE t.event_id=? AND t.active=1 GROUP BY t.id ORDER BY t.name,t.id`, eventId, eventId)
  const final = teams.filter(t => t.game !== null).length
  return {
    judges, teams, final, submitted: teams.filter(t => t.versions > 0).length,
    expected: judges * final, reviewed: teams.reduce((sum, t) => sum + t.reviews, 0)
  }
}

export function install(router: Router) {
  router.get('/stats', (req, res) => {
    const user = requireRole(req, 'organizator')
    const {view, ...values} = query.parse(req.query)
    const details = view === 'details'
    const current = event(req)
    const {id, start, name} = current
    const config = publicConfig(current)
    const now = Date.now()
    const result = {
      id, start, name, now, filters: values,
      capacity: config.quotaProgrammer + config.quotaDesigner,
      admissions: admissions(id, start, values, details, now),
      training: training(id),
      competition: competition(id)
    }
    res.set('Cache-Control', 'private, no-store')
    if (!details) return void res.json(result)
    res.json({
      ...result, pay: payTotals(id), budget: budgetTotals(id),
      results: publicResults(id), comparison: comparison(user)
    })
  })
}

export function seed() {
  // Reports always reflect source records; there is no separate analytics seed.
}
