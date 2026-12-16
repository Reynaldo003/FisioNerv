// Utilidades puras para fechas/horarios (sin React)
export const formatDateLong = (d) =>
  d.toLocaleDateString(undefined, {
    weekday: "long",
    day: "2-digit",
    month: "short",
  });

export const formatDayChip = (d) => ({
  dow: d.toLocaleDateString(undefined, { weekday: "short" }),
  day: d.getDate(),
  mon: d.toLocaleDateString(undefined, { month: "short" }),
});

export function nextDays(count = 21) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    return d;
  });
}

export function buildSlots(date, jornada = null) {
  const isSaturday = date.getDay() === 6;
  const isSunday = date.getDay() === 0;
  const defaultStart = (isSaturday ? 10 : 8) * 60;
  const defaultEnd = (isSaturday ? 15 : 21) * 60;
  const startMinute = jornada?.start ?? defaultStart;
  const endMinute = jornada?.end ?? defaultEnd;
  const slots = [];

  if (isSunday && !jornada) return slots;

  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();

  for (let minute = startMinute; minute < endMinute; minute += 60) {
    const hour = Math.floor(minute / 60);
    const mins = minute % 60;
    const label = `${String(hour).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;

    const pastDisabled = isToday && minute <= now.getHours() * 60 + now.getMinutes();

    const disabled = pastDisabled;

    const period = hour < 13 ? "Mañana" : hour < 18 ? "Tarde" : "Noche";
    slots.push({ label, disabled, period, dayEnd: endMinute });
  }

  return slots;
}
