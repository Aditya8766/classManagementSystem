export function attendancePeriod(period, value) {
  const start = new Date(`${value.length === 7 ? value + '-01' : value}T00:00:00Z`)
  const end = new Date(start)
  if (period === 'weekly') {
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7))
    end.setTime(start.getTime())
    end.setUTCDate(end.getUTCDate() + 6)
  } else {
    start.setUTCDate(1)
    end.setUTCMonth(end.getUTCMonth() + 1, 0)
  }
  return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) }
}
