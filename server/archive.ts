import type { Router } from 'express'
import { all, check, db, one, run, type EventRow } from './base.ts'
import { publicConfig } from './events.ts'
import { publicResults } from './games.ts'
import { initials, snapshotLessonStaff } from './learn-data.ts'

type Credits = {
  participantCount: number
  staff: {role: string, name: string}[]
}

// Keep the public catalogue independent of later profile edits. Do not retain
// student identifiers or publish the roster, e-mail addresses or full names.
function credits(eventId: string): Credits {
  const staff = all<{role: string, name: string}>(`
    SELECT r.role, u.name FROM roles r JOIN users u ON u.id = r.user_id
    WHERE r.event_id = ? AND r.role IN ('egitmen', 'yardimci', 'juri', 'organizator')
    ORDER BY r.role, u.name`, eventId).map(({role, name}) => ({
      role, name: initials(name)
    }))
  const participantCount = one<{n: number}>(
    "SELECT COUNT(*) AS n FROM roles WHERE event_id = ? AND role = 'katilimci'", eventId
  )!.n
  return {staff, participantCount}
}

export function snapshotStaff(eventId: string) {
  snapshotLessonStaff(eventId)
  run('INSERT OR IGNORE INTO archive_credits(event_id, summary) VALUES (?, ?)',
    eventId, JSON.stringify(credits(eventId)))
}

function publicEvent(id: string) {
  const row = one<EventRow>(`SELECT * FROM events
    WHERE id = ? AND state IN ('published', 'archived')`, id)
  check(row, 404, 'Etkinlik bulunamadı.')
  return row
}

function publicCredits({id, state}: EventRow): Credits {
  const frozen = state === 'archived' && one<{summary: string}>(
    'SELECT summary FROM archive_credits WHERE event_id = ?', id)
  return frozen ? JSON.parse(frozen.summary) : credits(id)
}

function catalogue(row: EventRow) {
  const {id, name, start, end, deadline, place, state, phase} = row
  const config = publicConfig(row)
  const program = all(`SELECT title, day, time, minutes, room FROM lessons
    WHERE event_id = ? ORDER BY day, time, id`, id)
  const teams = all(`SELECT t.name, COUNT(m.user_id) AS members FROM teams t
    LEFT JOIN team_members m ON m.team_id = t.id AND m.event_id = t.event_id
    WHERE t.event_id = ? AND t.active = 1 GROUP BY t.id ORDER BY t.name`, id)
  // Never authorize an early theme or unpublished scores based on viewer roles.
  const theme = Number(config.jamStart) <= Date.now()
    ? one<{theme: string}>('SELECT theme FROM jam_settings WHERE event_id = ?', id)?.theme ?? null
    : null
  const games = all(`SELECT title, team, slug, cover FROM submissions
    WHERE event_id = ? AND published = 1 ORDER BY team_id`, id)
  const results = publicResults(id)
  const sponsors = all('SELECT name, category, url, logo FROM sponsors WHERE event_id = ? ORDER BY id', id)
  const shared = "event_id = ? AND status = 'approved' AND visibility = 'public'"
  const media = all(`SELECT id, art, file_id, title, video, day FROM album_posts
    WHERE ${shared} ORDER BY day DESC, id DESC LIMIT 8`, id)
  const mediaCount = one<{n: number}>(`SELECT COUNT(*) AS n FROM album_posts WHERE ${shared}`, id)!.n
  return {
    event: {id, name, start, end, deadline, place, state, phase}, config, ...publicCredits(row),
    program, teams, theme, games, sponsors, media, mediaCount,
    results: results && {
      ranking: results.ranking.map(({title, team, total, votes}) => ({title, team, total, votes})),
      awards: results.awards.map(({title, team, name}) => ({title, team, name}))
    }
  }
}

export function install(router: Router) {
  db.exec(`CREATE TABLE IF NOT EXISTS archive_credits (
    event_id TEXT PRIMARY KEY REFERENCES events(id),
    summary TEXT NOT NULL CHECK(json_valid(summary))
  )`)
  router.get('/events/:id/staff', (req, res) => {
    res.json({staff: publicCredits(publicEvent(req.params.id)).staff})
  })
  router.get('/events/:id/public', (req, res) => {
    res.json(catalogue(publicEvent(req.params.id)))
  })
}
