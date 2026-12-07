/**
 * Builds a clean, crisp SVG sheet-chart preview as a Data URL so preloaded songs
 * have immediately viewable zoomable charts inside the Fullscreen Chart Modal.
 */
export function buildSampleChartSvgUrl(params: {
  title: string;
  artist: string;
  keySignature: string;
  bpm: number;
  timeSignature: string;
  sections: { name: string; bars: string[] }[];
}): string {
  const { title, artist, keySignature, bpm, timeSignature, sections } = params;
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  let y = 172;
  const sectionMarkup = sections
    .map((sec) => {
      const headerY = y;
      y += 28;
      const barWidth = 175;
      const barsMarkup = sec.bars
        .map((bar, idx) => {
          const col = idx % 4;
          const row = Math.floor(idx / 4);
          const x = 56 + col * barWidth;
          const by = y + row * 64;
          return `
            <rect x="${x}" y="${by}" width="${barWidth - 10}" height="50" rx="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2" />
            <text x="${x + 14}" y="${by + 31}" font-family="monospace" font-size="18" font-weight="700" fill="#0f172a">${esc(bar)}</text>
            <text x="${x + barWidth - 26}" y="${by + 16}" font-family="monospace" font-size="10" fill="#94a3b8">${idx + 1}</text>
          `;
        })
        .join('');
      const rows = Math.ceil(sec.bars.length / 4);
      y += rows * 64 + 28;
      return `
        <text x="56" y="${headerY}" font-family="sans-serif" font-size="13" font-weight="700" letter-spacing="1.2" fill="#1d4ed8">${esc(sec.name.toUpperCase())}</text>
        ${barsMarkup}
      `;
    })
    .join('');

  const totalHeight = Math.max(920, y + 60);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="816" height="${totalHeight}" viewBox="0 0 816 ${totalHeight}">
    <rect width="816" height="${totalHeight}" fill="#ffffff" />
    <rect x="28" y="28" width="760" height="${totalHeight - 56}" rx="12" fill="none" stroke="#e2e8f0" stroke-width="1.5" />
    <text x="56" y="84" font-family="sans-serif" font-size="28" font-weight="700" fill="#09090b">${esc(title)}</text>
    <text x="56" y="110" font-family="sans-serif" font-size="14" fill="#64748b">${esc(artist)} · Mapa Armónico (Nashville / Cifrado)</text>
    <rect x="576" y="56" width="184" height="62" rx="8" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="1" />
    <text x="594" y="82" font-family="monospace" font-size="13" font-weight="700" fill="#09090b">TONO: ${esc(keySignature)}</text>
    <text x="594" y="104" font-family="monospace" font-size="12" fill="#475569">${bpm} BPM · ${esc(timeSignature)}</text>
    <line x1="56" y1="134" x2="760" y2="134" stroke="#e2e8f0" stroke-width="1.5" />
    ${sectionMarkup}
    <text x="56" y="${totalHeight - 44}" font-family="sans-serif" font-size="11" fill="#94a3b8">CMUSIC · Carta de Ensayo y Escenario</text>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
