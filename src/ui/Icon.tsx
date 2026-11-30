const strokes = {
  dashboard: 'M3 10 12 3l9 7 M5 9v12h5v-7h4v7h5V9',
  visits: 'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4',
  patients: 'M15 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0 M3 21v-2a7 7 0 0 1 14 0v2 M17 5a3.5 3.5 0 0 1 0 7 M19 15q3 1 3 6',
  prescription: 'M5 2.5h9l5 5V21H5z M14 3v5h5 M8 12h8 M8 16h7',
  settings: 'M9 3h6l.5 2.5 2 .9 2.2-.8 2 3.5-1.8 1.8v2.2l1.8 1.8-2 3.5-2.2-.8-2 .9L15 21H9l-.5-2.5-2-.9-2.2.8-2-3.5 1.8-1.8v-2.2L2.3 9.1l2-3.5 2.2.8 2-.9z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  logout: 'M10 3H4v18h6 M8 12h13 M16 7l5 5-5 5',
  menu: 'M3 6h18 M3 12h18 M3 18h18',
  plus: 'M12 4v16 M4 12h16',
  back: 'm13 5-7 7 7 7',
  next: 'm9 5 7 7-7 7',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3',
  check: 'm3 12 6 6L21 6',
  warning: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 6v7 M12 17h.01',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 6v6l4 2',
  refresh: 'M3 10a9 9 0 0 1 16-4l2 2 M21 3v5h-5 M21 14a9 9 0 0 1-16 4l-2-2 M3 21v-5h5',
  download: 'M12 3v12 M7 10l5 5 5-5 M3 16v5h18v-5',
  share: 'M12 15V2 M7 7l5-5 5 5 M7 10H4v11h16V10h-3',
  mic: 'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M5 11v1a7 7 0 0 0 14 0v-1 M12 19v3 M8 22h8',
  pause: 'M8 4v16 M16 4v16',
  play: 'm6 3 15 9-15 9z',
  close: 'm5 5 14 14 M19 5 5 19',
} as const

export type IconName = keyof typeof strokes

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={strokes[name]} />
    </svg>
  )
}
