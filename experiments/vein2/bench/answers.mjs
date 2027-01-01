// What a server can answer for a first visit: nothing was kept, the date it has itself, and the weather from the stand-in.
import { weather } from './weather.mjs'
export const moment = (d = new Date(), zone = 'Etc/UTC') => {
  const date = d.toISOString().slice(0, 10)
  return { date, year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][d.getUTCDay()], hour: d.getUTCHours(), minute: d.getUTCMinutes(), ms: d.getTime(), zone }
}
export const answers = ({ zone = Intl.DateTimeFormat().resolvedOptions().timeZone, fail = false } = {}) => async c => {
  if (c.op === 'load') return [200, '']
  if (c.op === 'now') return [200, JSON.stringify(moment(new Date(), zone))]
  if (c.op === 'zone') return [200, zone]
  if (c.op === 'fetch' && c.a === 'GET' && c.b.startsWith('/meteo/')) return fail ? [503, '{"reason":"busy"}'] : new Promise(done => weather(null, null, new URL(c.b, 'http://x'), (status, type, body) => done([status, body])))
  return null
}
