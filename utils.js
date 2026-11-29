function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDate(dateString) {
  if (!dateString) return 'Ohne Datum';
  const parsedDate = new Date(dateString + 'T00:00:00');
  if (Number.isNaN(parsedDate.getTime())) return dateString;
  return new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' }).format(parsedDate);
}

function toLocalDateValue(date) {
  const timezoneOffset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - timezoneOffset).toISOString().slice(0, 10);
}

function getTodayValue() {
  return toLocalDateValue(new Date());
}

function parseCsvLine(line) {
  const values = [];
  let current = '';
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    const nextCharacter = line[index + 1];

    if (character === '"') {
      if (inQuotes && nextCharacter === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (character === ',' && !inQuotes) {
      values.push(current);
      current = '';
      continue;
    }

    current += character;
  }

  values.push(current);
  return values;
}

function extractHallDate(value) {
  const match = String(value || '').match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function normalizeHallGrade(value) {
  const match = String(value || '').match(/\d+/);
  return match ? match[0] : '';
}

// Umrechnung UIAA → französische Skala nach gängiger Umrechnungstabelle (z. B. Bergwelten)
// (z. B. 6 ≈ 5c, 7 ≈ 6b, 8 ≈ 7a, 9 ≈ 7c). Zwischengrade wie 7+/8- haben eigene Werte.
const _UIAA_TO_FRENCH = {
  '3': '3', '4-': '3+', '4': '4a', '4+': '4c',
  '5-': '5a', '5': '5a+', '5+': '5b',
  '6-': '5b+', '6': '5c', '6+': '6a',
  '7-': '6a+', '7': '6b', '7+': '6b+', '7+/8-': '6c',
  '8-': '6c+', '8': '7a', '8+': '7a+', '8+/9-': '7b',
  '9-': '7b+', '9': '7c', '9+': '7c+', '9+/10-': '8a',
  '10-': '8a+', '10': '8b', '10+': '8b+'
};

function toFrenchGrade(uiaa) {
  const key = String(uiaa || '').trim();
  if (_UIAA_TO_FRENCH[key]) return _UIAA_TO_FRENCH[key];
  if (key.includes('/')) {
    const parts = key.split('/');
    const f = parts.map(p => _UIAA_TO_FRENCH[p.trim()]).filter(Boolean);
    return f.length ? f.join('/') : null;
  }
  return _UIAA_TO_FRENCH[key] || null;
}

function normalizeColor(value) {
  const color = String(value || '').trim();
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ? color.toLowerCase() : '';
}

const _COLOR_NAMES = {
  '#000000': 'schwarz',
  '#0000ff': 'blau',
  '#008000': 'grün',
  '#32cd32': 'hellgrün',
  '#3cb03c': 'grün',
  '#808080': 'grau',
  '#9400d3': 'lila',
  '#cfab8f': 'beige',
  '#ff0000': 'rot',
  '#ff69b4': 'pink',
  '#ffa500': 'orange',
  '#ffd700': 'gelb',
  '#ffff00': 'gelb',
  '#ffffff': 'weiß'
};

function colorName(hex) {
  return _COLOR_NAMES[String(hex || '').toLowerCase()] || null;
}

// localStorage kann im privaten Modus oder bei vollem Speicher werfen.
function safeSetItem(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (error) {
    console.warn('Lokales Speichern fehlgeschlagen:', error);
    if (typeof showToast === 'function') showToast('Lokales Speichern fehlgeschlagen – Browser-Speicher voll oder gesperrt');
    return false;
  }
}

function createEntryId() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
  return String(Date.now()) + Math.random().toString(16).slice(2);
}

