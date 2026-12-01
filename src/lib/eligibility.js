export function attendanceStanding(attended, held) {
  const present = Math.max(0, attended || 0);
  const total = Math.max(0, held || 0);
  if (total === 0) {
    return {
      pct: 0,
      attended: 0,
      held: 0,
      band: 'empty',
      bandLabel: 'No classes yet',
      gate: 'empty',
      gateLabel: 'No classes yet',
    };
  }
  const pct = Math.round((present / total) * 100);
  const band = pct >= 70 ? 'safe' : pct >= 50 ? 'risk' : 'ineligible';
  const bandLabel = band === 'safe' ? 'Safe' : band === 'risk' ? 'At Risk' : 'Ineligible';
  const gate = pct >= 70 ? 'eligible' : 'below';
  const gateLabel = pct >= 70 ? 'Eligible (70%+)' : 'Below 70%';
  return { pct, attended: present, held: total, band, bandLabel, gate, gateLabel };
}
