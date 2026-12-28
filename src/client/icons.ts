const paths: Record<string, string> = {
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
  muted: '<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5"/>',
  gear: '<path d="m10 2-.7 2.2-2 .95L5 4.5 2.8 8.2 4.5 10v4l-1.7 1.8L5 19.5l2.3-.65 2 .95L10 22h4l.7-2.2 2-.95 2.3.65 2.2-3.7-1.7-1.8v-4l1.7-1.8L19 4.5l-2.3.65-2-.95L14 2z"/><circle cx="12" cy="12" r="3.4"/>',
  full: '<path d="M3 9V4h6m6 0h6v5M3 15v5h6m6 0h6v-5"/>',
  shrink: '<path d="M9 3v6H3m12-6v6h6M3 15h6v6m12-6h-6v6"/>',
  next: '<path d="m9 6 6 6-6 6"/>',
  swap: '<path d="m5 9 7 7 7-7"/>',
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  play: '<path d="M6 3.5v17l14-8.5z" fill="currentColor"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  group:
    '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 2.5-6 6.5-6s6.5 2 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.6m2 3c2.5.5 3.5 2.2 3.5 5.6"/>',
  bolt: '<path d="M13 2 4 13h7L10 22l10-12h-7z"/>',
  level: '<path d="M4 19v-3m5 3v-7m5 7V8m5 11V4" stroke-width="3"/>',
  folder:
    '<path d="M3 6a1 1 0 0 1 1-1h6l2 2h8a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 10h18"/>',
  book: '<path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.3 9a2.8 2.8 0 1 1 4 2.5c-1 .6-1.3 1.1-1.3 2M12 17h.01"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  tick: '<path d="m4 12 5 5L20 6"/>',
  upload: '<path d="M12 16V3m-6 6 6-6 6 6M4 15v5h16v-5"/>',
  down: '<path d="M12 3v13m-6-6 6 6 6-6M4 15v5h16v-5"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V3H3v12h5"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 5v5m4-5v5"/>',
  redo: '<path d="M4 10a8 8 0 1 1 1.5 7M4 4v6h6"/>',
  home: '<path d="M3 11 12 3l9 8v9h-7v-6h-4v6H3z"/>',
  out: '<path d="M11 4H4v16h7m-1-8h11l-4-4m4 4-4 4"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H3q0 6 5 6m9-6h4q0 6-5 6m-4 2v5m-4 1h8"/>',
  time: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  enter: '<path d="M20 5v10H4m5-5-5 5 5 5"/>',
  signal: '<path d="M2 12h4l3-8 5 16 3-8h5"/>',
}
export function icon(id: string) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
    paths[id] +
    '</svg>'
  )
}
