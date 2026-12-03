interface HistoricalRecord {
  date: string
  lastDate?: string
}

interface OrganizerArchive {
  reference: string
  held: HistoricalRecord[]
  announced?: HistoricalRecord[]
}

// Keep only past dates and publisher references. Result sheets can contain participant identifiers.
export const assessedShootingArchive: Readonly<Record<string, OrganizerArchive | undefined>> = {
  '46345965': {
    reference: 'Česká zbrojovka · Hodnocené střelby CZUB, výsledková listina z 23. 3. 2024',
    held: [{ date: '2024-03-23' }],
  },
  '07902328': {
    reference: 'Don Shot · Hodnocené střelby – výsledky',
    held: [
      '2026-10-09', '2026-08-27', '2026-07-08', '2026-05-28', '2026-04-23', '2026-03-11', '2026-01-22',
      '2025-11-26', '2025-10-22', '2025-09-08', '2025-08-05', '2025-06-25', '2025-05-15', '2025-04-02', '2025-02-20', '2025-01-27',
      '2024-12-11', '2024-11-11', '2024-10-03', '2024-08-12', '2024-07-01', '2024-05-16', '2024-04-29', '2024-03-27', '2024-03-11',
    ].map(date => ({ date })),
  },
  '87544237': {
    reference: 'Reálná střelba · Výsledky hodnocených střeleb',
    held: [
      '2026-09-25', '2026-06-06', '2026-05-10', '2025-11-30', '2025-09-06', '2025-07-06',
      '2024-10-26', '2024-10-20', '2023-11-25', '2023-06-11', '2023-06-04',
    ].map(date => ({ date })),
  },
  '08108269': {
    reference: 'SSK FERUS · Události',
    held: [{ date: '2025-11-01', lastDate: '2025-11-02' }, { date: '2024-10-06' }, { date: '2024-05-18' }],
    announced: [{ date: '2026-11-15' }],
  },
  '07530757': {
    reference: 'LOS · Hodnocené střelby – KOPS.cz (spolupracující HARDTASK), výsledky z 1. 2. 2026',
    held: [{ date: '2026-02-01' }],
  },
  '88672247': {
    reference: 'SAMI Academy České Budějovice · Výsledky hodnocených střeleb a Vánočního závodu SAMI-X',
    held: [{ date: '2025-03-01' }, { date: '2024-12-21' }],
  },
  '08526532': {
    reference: 'Shooting Service · Soutěže programu MV a archiv aktualit',
    held: [{ date: '2026-09-25' }, { date: '2023-03-04' }, { date: '2022-11-12' }],
  },
}
