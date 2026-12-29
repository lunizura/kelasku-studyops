import { DAY, dayIndex, fmtDur, fmtWhen, toLocal } from './time.js';

const icsText = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsTime = (min) => `${toLocal(min).replace(/[-:]/g, '')}00`; // no zone: stays at local wall time

/** RFC 5545 limits lines to 75 octets; continuation lines start with a space. */
function fold(line) {
  const encoder = new TextEncoder();
  const lines = [];
  let current = '';
  let size = 0;
  for (const ch of line) { // iterates whole characters, so none is split
    const bytes = encoder.encode(ch).length;
    if (size + bytes > 75) {
      lines.push(current);
      current = ' ';
      size = 1;
    }
    current += ch;
    size += bytes;
  }
  lines.push(current);
  return lines.join('\r\n');
}

/** Planned study blocks as a calendar file. */
export function toIcs(blocks, stamp = new Date()) {
  const dtstamp = `${stamp.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//KelasKu StudyOps//EN', 'CALSCALE:GREGORIAN'];
  for (const b of blocks) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${icsText(b.id)}-${b.start}@kelasku.local`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART:${icsTime(b.start)}`,
      `DTEND:${icsTime(b.end)}`,
      `SUMMARY:${icsText(`${b.task.course ? `${b.task.course}: ` : ''}${b.task.title}`)}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

/**
 * A request the student edits and sends themselves. It states only what the
 * planner knows and leaves the reason for the student to write truthfully.
 */
export function extensionMessage({ item, due }, tightest, now, language) {
  const name = item.task.course ? `${item.task.title} (${item.task.course})` : item.task.title;
  const daysAhead = dayIndex(item.due) - dayIndex(now);
  const work = fmtDur(tightest.demand);
  const time = fmtDur(tightest.capacity);
  if (language === 'id') {
    return [
      `Perihal: Permohonan perpanjangan waktu, ${name}`, '',
      'Yth. [nama dosen],', '',
      `Saya ingin mengajukan perpanjangan waktu untuk ${name}, dengan tenggat ${toLocal(item.due).replace('T', ' pukul ')}.`,
      daysAhead > 0 ? `Saya menghubungi Bapak/Ibu ${daysAhead} hari sebelum tenggat karena beban minggu ini melebihi waktu yang saya miliki.`
        : 'Beban minggu ini melebihi waktu yang saya miliki.',
      `Sampai ${toLocal(tightest.due).replace('T', ' pukul ')}, saya memiliki sekitar ${work} pekerjaan dan ${time} waktu belajar di luar kuliah dan komitmen tetap.`, '',
      '[Jelaskan situasi Anda dengan jujur, atau hapus baris ini.]', '',
      `Apakah saya boleh mengumpulkannya paling lambat ${toLocal(due).replace('T', ' pukul ')}?`,
      'Jika tidak memungkinkan, saya akan mengumpulkan pekerjaan saya sesuai tenggat semula.', '',
      'Terima kasih,', '[nama Anda]',
    ].join('\n');
  }
  return [
    `Subject: Extension request for ${name}`, '',
    "Dear [lecturer's name],", '',
    `I would like to ask for an extension on ${name}, due ${fmtWhen(item.due)}.`,
    daysAhead > 0 ? `I am asking ${daysAhead} day${daysAhead === 1 ? '' : 's'} ahead because my work this week is more than the time I have.`
      : 'My work this week is more than the time I have.',
    `Up to ${fmtWhen(tightest.due)} I have about ${work} of coursework and ${time} of study time outside classes and fixed commitments.`, '',
    '[Explain your situation truthfully, or delete this line.]', '',
    `Could I submit it by ${fmtWhen(due)} instead?`,
    'If that is not possible, I will hand in what I have by the original deadline.', '',
    'Thank you,', '[your name]',
  ].join('\n');
}

export const backupName = (now) => `kelasku-backup-${toLocal(dayIndex(now) * DAY).slice(0, 10)}.json`;
