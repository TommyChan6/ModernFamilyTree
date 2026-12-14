// A person's year as the project shows it: in the display calendar (custom
// calendars, shared/calendars.ts), with its era ("1180 AF"), converted when the
// date was entered in another calendar. The calendars store slice installs the
// formatter (`setYearDisplay`); until then — and for Gregorian projects — it is
// the plain number, so every caller reads exactly as before.
//
// Plain module (no store import) so pure label helpers can use it; the
// installed formatter reads the store's calendar revision, so a component that
// calls it while rendering re-renders when the display calendar changes.

interface YearLike {
  year?: number | null
  month?: number | null
  day?: number | null
  calendar?: string
}

let display: ((dv: YearLike) => string) | null = null

export function setYearDisplay(fn: ((dv: YearLike) => string) | null): void {
  display = fn
}

/** "1180 AF" / "1950" / '' (no year). */
export function yearText(dv: YearLike | null | undefined): string {
  if (!dv || dv.year == null) return ''
  return display ? display(dv) : String(dv.year)
}
