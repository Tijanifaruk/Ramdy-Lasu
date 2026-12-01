import { formatWhen } from './format.js';

function escapePdf(value) {
  return String(value)
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapLine(line, width) {
  if (line.length <= width) return [line];
  const parts = [];
  let rest = line;
  while (rest.length > width) {
    parts.push(rest.slice(0, width));
    rest = rest.slice(width);
  }
  if (rest) parts.push(rest);
  return parts;
}

function paginate(lines, size) {
  const pages = [];
  for (let i = 0; i < lines.length; i += size) pages.push(lines.slice(i, i + size));
  return pages.length ? pages : [['']];
}

export function buildPdf(lines) {
  const pages = paginate(lines.flatMap((line) => wrapLine(String(line), 92)), 52);
  const objs = [];
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  const kids = [];
  let next = 4;
  for (const pageLines of pages) {
    const stream = pageLines
      .map((line, index) => `BT /F1 11 Tf 48 ${800 - index * 14} Td (${escapePdf(line)}) Tj ET`)
      .join('\n');
    const contentNum = next++;
    const pageNum = next++;
    kids.push(pageNum);
    objs[contentNum] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    objs[pageNum] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentNum} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`;
  }
  objs[2] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((n) => `${n} 0 R`).join(' ')}] >>`;

  let body = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 1; i < objs.length; i += 1) {
    offsets[i] = body.length;
    body += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xrefAt = body.length;
  let xref = `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  body += `${xref}trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`;
  const bytes = new Uint8Array(body.length);
  for (let i = 0; i < body.length; i += 1) bytes[i] = body.charCodeAt(i) & 0xff;
  return bytes;
}

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(filename, text, type) {
  downloadBlob(filename, new Blob([text], { type }));
}

export function downloadPdf(filename, lines) {
  downloadBlob(filename, new Blob([buildPdf(lines)], { type: 'application/pdf' }));
}

export function toCsv(rows) {
  const csv = rows
    .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n');
  return `\uFEFF${csv}`;
}

export function downloadCsv(filename, rows) {
  downloadText(filename, toCsv(rows), 'text/csv;charset=utf-8');
}

export function reportFilename(session, ext) {
  const day = new Date(session.startAt).toISOString().slice(0, 10);
  return `${session.courseCode}-${day}-attendance.${ext}`;
}

export function attendanceReport({ session, rows, enrolled }) {
  const present = rows.filter((row) => row.mark === 'present').length;
  const lines = [
    'LASU  |  Attendance report',
    `${session.courseCode}  ${session.courseTitle}`,
    `Lecturer: ${session.lecturerName || 'Lecturer'}`,
    `Venue: ${session.venue}`,
    `When: ${formatWhen(session.startAt)}`,
    `Lecture code: ${session.lectureCode}`,
    `Session: ${session.status}`,
    `Present: ${present} of ${enrolled.length}`,
    '',
    'Matric       Name                  Mark      Sync      Time',
  ];
  rows.forEach((row) => {
    lines.push(
      [
        row.matric.padEnd(13),
        row.name.slice(0, 20).padEnd(22),
        row.mark.padEnd(10),
        (row.syncStatus === 'synced' ? 'Synced' : 'Offline').padEnd(10),
        formatWhen(row.at),
      ].join(''),
    );
    if (row.proxyFlag) lines.push('              PROXY FLAG');
    if (row.reason) lines.push(`              Reason: ${row.reason}`);
  });
  const absent = enrolled.filter((student) => !rows.some((row) => row.matric === student.matric && row.mark === 'present'));
  if (absent.length) {
    lines.push('', 'Not present');
    absent.forEach((student) => lines.push(`${student.matric}  ${student.name}`));
  }
  lines.push('', 'Generated on this device. The file does not need a network.');

  const csv = [
    ['Course', 'Title', 'Venue', 'Lecture code', 'Session', 'Matric', 'Name', 'Mark', 'Time', 'Sync', 'Bluetooth', 'Proxy', 'Source', 'Reason'],
    ...rows.map((row) => [
      session.courseCode,
      session.courseTitle,
      session.venue,
      session.lectureCode,
      session.status,
      row.matric,
      row.name,
      row.mark,
      new Date(row.at).toISOString(),
      row.syncStatus === 'synced' ? 'Synced' : 'Saved offline',
      row.bleVerified ? 'Verified' : 'Not verified',
      row.proxyFlag ? 'Flagged' : '',
      row.source,
      row.reason || '',
    ]),
  ];
  return { lines, csv };
}
