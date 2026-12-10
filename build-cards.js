#!/usr/bin/env node
// Генерирует cards.js из cards.csv (UTF-8, столбцы id,category,ru,cs).
// Запуск из папки проекта:  node build-cards.js
'use strict';
const fs = require('fs');
const path = require('path');

const root = __dirname;
const csvPath = path.join(root, 'cards.csv');
const outPath = path.join(root, 'cards.js');

// RFC 4180: поля в кавычках, запятые и переводы строк внутри кавычек, "" как экранированная кавычка.
function parseCSV(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // BOM
  const rows = [];
  let row = [], field = '', i = 0, inQuotes = false;
  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += ch; i++; continue;
    }
    if (ch === '"') { inQuotes = true; i++; continue; }
    if (ch === ',') { row.push(field); field = ''; i++; continue; }
    if (ch === '\r') { i++; continue; }
    if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
    field += ch; i++;
  }
  if (inQuotes) throw new Error('CSV: незакрытая кавычка');
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

const rows = parseCSV(fs.readFileSync(csvPath, 'utf8'));
const header = rows.shift().map(h => h.trim());
const need = ['id', 'category', 'ru', 'cs'];
for (const h of need) if (!header.includes(h)) throw new Error('CSV: нет столбца ' + h);
const idx = Object.fromEntries(need.map(h => [h, header.indexOf(h)]));

const cards = rows.map((r, n) => {
  const c = {
    id: Number(r[idx.id]),
    category: (r[idx.category] || '').trim(),
    ru: (r[idx.ru] || '').trim(),
    cs: (r[idx.cs] || '').trim(),
  };
  if (!Number.isInteger(c.id)) throw new Error('Строка ' + (n + 2) + ': неверный id');
  if (!c.category || !c.ru || !c.cs) throw new Error('Строка ' + (n + 2) + ': пустое поле');
  return c;
});

const ids = new Set(cards.map(c => c.id));
if (ids.size !== cards.length) throw new Error('CSV: повторяющиеся id');
const counts = {};
for (const c of cards) counts[c.category] = (counts[c.category] || 0) + 1;

const js = '// Сгенерировано из cards.csv командой: node build-cards.js\n' +
  '// Не редактируйте вручную — правьте cards.csv и запустите команду снова.\n' +
  'window.FORTUNE_CARDS = ' + JSON.stringify(cards, null, 2) + ';\n';
fs.writeFileSync(outPath, js, 'utf8');
console.log('cards.js: ' + cards.length + ' карточек', counts);
