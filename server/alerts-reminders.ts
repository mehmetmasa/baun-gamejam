import {all} from './base.ts'

export const reminderLabels = {
  application:'Başvuru süresi', invitation:'Katılım onayı', lesson:'Eğitim saati',
  submission:'Oyun teslimi', jury:'Jüri değerlendirmesi'
}
type Category = keyof typeof reminderLabels
type Deadline = {
  event_id:string, user_id:number, category:Category, due:number, note:string, dedupe:string
}

// One query across published events only. Match current responsibilities on each
// run. A changed due date creates a new reminder, a repeated tick does not.
export function reminders(now:number) {
  const deadlines = all<Deadline>(`
    WITH active AS (SELECT * FROM events WHERE state='published'),
    dates(event_id,user_id,category,due,note,item) AS (
      SELECT e.id,r.user_id,'application',unixepoch(e.deadline||'T23:59:59+03:00')*1000,
        CASE WHEN a.id IS NULL THEN 'Başvurunu tamamlamayı unutma.' ELSE 'Başvuru bilgilerini son kez kontrol edebilirsin.' END,''
        FROM active e JOIN roles r ON r.event_id=e.id AND r.role='aday'
        LEFT JOIN applications a ON a.event_id=e.id AND a.user_id=r.user_id
        WHERE e.phase='application' AND (a.id IS NULL OR a.status='sent')
      UNION ALL
      SELECT e.id,a.user_id,'invitation',a.expires_at,'Başvuru durumundan davetini yanıtla.',a.id
        FROM active e JOIN applications a ON a.event_id=e.id AND a.status='invited'
      UNION ALL
      SELECT e.id,r.user_id,'lesson',unixepoch(l.day||'T'||l.time||':00+03:00')*1000,l.title||' · '||l.room,l.id
        FROM active e JOIN lessons l ON l.event_id=e.id AND l.finalized=0
        JOIN roles r ON r.event_id=e.id AND (r.role='katilimci' OR EXISTS (
          SELECT 1 FROM lesson_staff s WHERE s.lesson_id=l.id AND s.user_id=r.user_id AND s.role=r.role))
      UNION ALL
      SELECT e.id,m.user_id,'submission',json_extract(e.config,'$.jamEnd'),
        'Takımınla oyun dosyalarını yükleyip jüriye sunacağınız sürümü kesinleştirin.',t.id
        FROM active e JOIN teams t ON t.event_id=e.id AND t.active=1
        JOIN team_members m ON m.event_id=e.id AND m.team_id=t.id
        JOIN roles r ON r.event_id=e.id AND r.user_id=m.user_id AND r.role='katilimci'
        WHERE NOT EXISTS (SELECT 1 FROM submissions s WHERE s.event_id=e.id AND s.team_id=t.id AND s.final=1)
      UNION ALL
      SELECT e.id,r.user_id,'jury',coalesce(json_extract(p.config,'$.resultsAt'),
        max(unixepoch(e.end||'T20:00:00+03:00')*1000,coalesce(json_extract(e.config,'$.jamEnd'),0)+3600000)),
        'Eksik oyun değerlendirmelerini jüri panelinden tamamla.',''
        FROM active e JOIN roles r ON r.event_id=e.id AND r.role='juri'
        LEFT JOIN game_policies p ON p.event_id=e.id
        WHERE EXISTS (SELECT 1 FROM submissions s WHERE s.event_id=e.id AND s.final=1
          AND NOT EXISTS (SELECT 1 FROM submission_credits c WHERE c.submission_id=s.id AND c.user_id=r.user_id)
          AND NOT EXISTS (SELECT 1 FROM team_members m WHERE m.event_id=e.id AND m.team_id=s.team_id AND m.user_id=r.user_id)
          AND NOT EXISTS (SELECT 1 FROM game_reviews v WHERE v.event_id=e.id AND v.submission_id=s.id AND v.judge_id=r.user_id AND v.final=1))
    ), due_soon AS (
      SELECT DISTINCT d.*,d.category||':'||d.item||':'||d.due AS dedupe FROM dates d
      JOIN users u ON u.id=d.user_id AND u.active=1
      WHERE due>? AND due<=?
    )
    SELECT d.* FROM due_soon d WHERE NOT EXISTS (SELECT 1 FROM notifications n
      WHERE n.event_id=d.event_id AND n.user_id=d.user_id AND n.dedupe=d.dedupe)
    ORDER BY d.due,d.user_id LIMIT 300
  `,now,now+86_400_000)
  const format=new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',dateStyle:'long',timeStyle:'short'})
  return deadlines.map(d=>({
    ...d,subject:reminderLabels[d.category]+' yaklaşıyor',
    body:[d.note,format.format(d.due)+' (Türkiye saati)'].join('\n')
  }))
}
