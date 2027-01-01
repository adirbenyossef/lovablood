// Stands in for Open-Meteo with made-up but fixed weather in its format, so that every runtime gets the same answer and no service is asked.
const day = n => new Date(n * 864e5).toISOString().slice(0, 10)
export function weather(req, res, url, send) {
  const lat = url.searchParams.get('latitude').split(','), a = Date.parse(url.searchParams.get('start_date')) / 864e5, b = Date.parse(url.searchParams.get('end_date')) / 864e5
  const names = url.searchParams.get('daily').split(',')
  const all = lat.map((l, i) => {
    const days = Array.from({ length: b - a + 1 }, (_, k) => a + k), wave = (d, s) => Math.sin(d * 1.7 + i * 2.3 + s)
    const daily = { time: days.map(day) }
    for (const n of names) daily[n] = days.map(d => n.includes('max') ? +(24 + i % 9 + 4 * wave(d, 0)).toFixed(1) : n.includes('min') ? +(14 + i % 7 + 3 * wave(d, 1)).toFixed(1) : n.includes('sunshine') ? Math.round(3600 * (7 + 4 * wave(d, 2))) : n.includes('daylight') ? 43200 : +(Math.max(0, 5 * wave(d, 3))).toFixed(1))
    return { latitude: +l, longitude: 0, utc_offset_seconds: 0, timezone: 'GMT', daily }
  })
  send(200, 'application/json', JSON.stringify(all.length === 1 ? all[0] : all))
}
