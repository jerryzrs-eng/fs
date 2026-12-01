// Local interface glyphs share a 24-unit grid and an open, two-pixel stroke.
const paths: Record<string, string> = {
  power: '<path fill="currentColor" stroke="none" d="M13.7 1.7 4.5 14h6l-1.2 8.2 10.3-14h-6.8z"/>',
  food: '<path d="M4 15h16a8 8 0 0 1-16 0Zm3 6h10M3 13h18M9 10c-3-3 2-3 0-6m5 6c-3-3 2-3 0-6"/>',
  water:
    '<path d="M12 2S5 10 5 14a7 7 0 0 0 14 0c0-4-7-12-7-12Z" fill="currentColor" stroke="none"/><path d="M8.5 14a3.5 3.5 0 0 0 3 3.6" stroke="#294742"/>',
  medbay: '<path d="M3 8h18v12H3zM8 8V5h8v3m-4 3v6m-3-3h6"/>',
  credits:
    '<path d="m12 2 8 4.5v10L12 22l-8-5.5v-10Z"/><path d="m12 7 4 2.5v5L12 17l-4-2.5v-5Z" fill="currentColor" stroke="none"/>',
  build: '<path d="m14 5 5 5M4 20l9-9M3 7l5-4 4 1 8 8-4 4-7-8-3 2Z"/>',
  people:
    '<circle cx="10" cy="7" r="3.4"/><path d="M3 20v-2a7 7 0 0 1 14 0v2ZM16 4a3 3 0 0 1 0 6m2 3c3 1 3 3 3 6"/>',
  log: '<path d="M6 3h13v18H6zM4 7h4m-4 5h4m-4 5h4m3-10h5m-5 4h5m-5 4h3"/>',
  settings:
    '<path d="m9 3 .6-1h4.8l.6 3 2 .9 2.7-.9 2 3.7-2.1 2v2.6l2 2-2 3.7-2.8-.8-2 .9-.6 2.6H9.5l-.7-2.6-2-.9-2.7.9-2-3.8 2-2v-2.6l-2-2 2-3.6 2.7.8 2-.9Z" transform="translate(.5 1) scale(.92)"/><circle cx="12" cy="12" r="3"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  home: '<path d="m3 11 9-8 9 8M6 9v11h12V9M10 20v-6h4v6"/>',
  shield: '<path d="m12 2 8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5Z"/>',
  lift: '<path d="M4 3h16v18H4ZM8 14V7m-2 2 2-2 2 2m5 1v7m-2-2 2 2 2-2"/>',
  quarters: '<path d="M3 5v15m18-9v9M3 16h18M7 9h4v3H7zm7 0h4l3 3v1h-7Z"/>',
  entrance: '<path d="M3 21V9l5-6h8l5 6v12ZM8 20V9h8v11m-4-10v9"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
  alert: '<path d="m12 3 10 17H2Zm0 6v4m0 3v.2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/>',
  save: '<path d="M3 3h15l3 3v15H3Zm4 0v6h9V3M7 21v-8h10v8"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  heart: '<path d="M12 21 3 12C-2 5 6-1 12 6c6-7 14-1 9 6Z"/>',
  target:
    '<circle cx="12" cy="12" r="7"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/><circle cx="12" cy="12" r="1"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
  overview: '<path d="m2 8 10-5 10 5-10 5Zm1 5 9 5 9-5M3 17l9 5 9-5"/>',
  flag: '<path d="M5 21V3m0 1c4-4 8 4 14 0v9c-6 4-10-4-14 0"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14c2 4 6 4 8 0M8.5 9v.5m7-.5v.5"/>',
  storageRoom: '<path d="m3 7 9-4 9 4v13H3ZM3 8h18M7 12h10v8M7 16h10"/>',
  outfit: '<path d="m8 4-5 3 2 5 3-1v9h8v-9l3 1 2-5-5-3q-4 4-8 0Z"/>',
  strengthRoom:
    '<path d="M2.5 9.5v5M5.5 7v10M18.5 7v10M21.5 9.5v5M5.5 12h13"/><rect x="4" y="7.5" width="2.2" height="9" rx=".8" fill="currentColor" stroke="none"/><rect x="17.8" y="7.5" width="2.2" height="9" rx=".8" fill="currentColor" stroke="none"/>',
  workGloves:
    '<path d="M7 14V7.5a1.5 1.5 0 0 1 3 0V11V6a1.5 1.5 0 0 1 3 0v5V7a1.5 1.5 0 0 1 3 0v6l1.6-1.4a1.5 1.5 0 0 1 2.2 2L16.5 18H7.5L6 15.5V10a1.5 1.5 0 0 1 1-.5"/><path d="M6.5 18h10.5v3H6.5z"/>',
  award: '<path d="m12 3 2.6 5.3 5.9.8-4.2 4.1 1 5.8L12 16.2 6.7 19l1-5.8L3.5 9.1l5.9-.8Z"/>',
  perceptionRoom:
    '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  agilityRoom:
    '<path d="M4 19h16M7 19v-6h10v6M5 10l4-4 3 3 5-5m0 0h-3.5M17 4v3.5"/>',
  intelligenceRoom:
    '<path d="M9 18h6m-5 3h4M12 3a6 6 0 0 0-3.8 10.6c.7.6 1.2 1.5 1.3 2.4h5c.1-.9.6-1.8 1.3-2.4A6 6 0 0 0 12 3Z"/>',
  enduranceRoom:
    '<path d="M3 13h4l2.2-5 3.6 9 2.4-6H21"/><path d="M12 20.5s-6.5-4.2-6.5-9A4 4 0 0 1 12 8.4a4 4 0 0 1 6.5 3.1c0 4.8-6.5 9-6.5 9Z"/>',
  charismaRoom:
    '<rect x="9" y="3" width="6" height="10" rx="3"/><path d="M6 10a6 6 0 0 0 12 0M12 16v5m-3.5 0h7"/>',
  luckRoom:
    '<path d="m12 2.5 2.4 5.6 5.6 2.4-5.6 2.4L12 18.5l-2.4-5.6-5.6-2.4 5.6-2.4Z"/><circle cx="18.5" cy="18.5" r="2"/>',
  pair:
    '<circle cx="8.5" cy="7.5" r="2.8"/><circle cx="15.5" cy="7.5" r="2.8"/><path d="M3.5 19.5v-1.2a5 5 0 0 1 8.5-3.6 5 5 0 0 1 8.5 3.6v1.2M12 11.5l-1.4-1.3a1.5 1.5 0 0 1 2.1-2.1l.7.7.7-.7a1.5 1.5 0 0 1 2.1 2.1Z"/>',
  baby:
    '<circle cx="12" cy="8" r="4"/><path d="M11.5 4c1 0 1.8.8 1.5 1.8M6.5 19.5a5.5 5.5 0 0 1 11 0Z"/>',
  lock:
    '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><circle cx="12" cy="16" r="1.2" fill="currentColor" stroke="none"/>',
  kin:
    '<circle cx="7" cy="6.5" r="2.5"/><circle cx="17" cy="6.5" r="2.5"/><circle cx="12" cy="17.5" r="2.5"/><path d="M7 9v3h10V9m-5 3v3"/>',
  console:
    '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="m7.5 9.5 3 2.5-3 2.5M12.5 14.5h4"/>',
  radar:
    '<path d="m12 2.5 7.4 3.6 1.8 8-5 6.4H7.8l-5-6.4 1.8-8Z"/><path d="m12 7.2 3.8 1.9.9 4.1-2.6 3.3H9.9L7.3 13.2l.9-4.1Z"/>',
}
paths.diner = paths.food
export function icon(name: string, size = 22): string {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name] ?? paths.shield}</svg>`
}
