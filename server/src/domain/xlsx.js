// Writes a small Excel workbook with no library, on the server and on the phone.
// Text is stored as text, never as a formula, so a note such as "=1+1" stays a note.
const encoder = new TextEncoder()
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
const crc32 = bytes => { let c = 0xffffffff; for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }

// A zip with stored (uncompressed) files. files is [[name, text]].
export function zip(files) {
  const parts = []
  const index = []
  let offset = 0
  const put = (list, size, fill) => { const bytes = new Uint8Array(size); fill(new DataView(bytes.buffer)); list.push(bytes) }
  for (const [name, text] of files) {
    const [title, data] = [encoder.encode(name), encoder.encode(text)]
    const crc = crc32(data)
    // Version 2.0, UTF-8 names, stored, 1 January 1980.
    const common = (v, at) => { v.setUint16(at, 20, true); v.setUint16(at + 2, 0x800, true); v.setUint16(at + 8, 33, true); v.setUint32(at + 10, crc, true); v.setUint32(at + 14, data.length, true); v.setUint32(at + 18, data.length, true); v.setUint16(at + 22, title.length, true) }
    put(parts, 30, v => { v.setUint32(0, 0x04034b50, true); common(v, 4) })
    parts.push(title, data)
    const start = offset
    put(index, 46, v => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); common(v, 6); v.setUint32(42, start, true) })
    index.push(title)
    offset += 30 + title.length + data.length
  }
  const size = index.reduce((n, p) => n + p.length, 0)
  put(index, 22, v => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, offset, true) })
  const all = new Uint8Array(offset + size + 22)
  let at = 0
  for (const part of [...parts, ...index]) { all.set(part, at); at += part.length }
  return all
}

// Characters that XML does not allow are dropped.
const escape = text => String(text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export const columnName = i => i < 26 ? String.fromCharCode(65 + i) : columnName(Math.floor(i / 26) - 1) + columnName(i % 26)
const serial = date => Date.parse(`${date}T00:00:00Z`) / 86_400_000 + 25_569
const STYLE = { text: 0, date: 2, money: 3, count: 0 }
const HEAD = 1
const TOTAL = { money: 4, count: 5, text: 5 }
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
// Lakhs and crores, as in ₹1,25,000.00.
const RUPEES = '[&gt;=10000000]##\\,##\\,##\\,##0.00;[&gt;=100000]##\\,##\\,##0.00;##,##0.00'

const cell = (ref, type, value, style) => {
  if (value === null || value === undefined || value === '') return style ? `<c r="${ref}" s="${style}"/>` : ''
  if (type === 'text') return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`
  return `<c r="${ref}" s="${style}"><v>${type === 'date' ? serial(value) : value}</v></c>`
}
// columns: [{ title, width, type: text | date | money | count, total? }]. Money is given as exact decimal text.
// total is the sum in paise or a count. It is written with its formula, so apps that do not calculate still show it.
function sheetXml({ columns, rows }) {
  const last = rows.length + 1
  const end = columnName(columns.length - 1)
  const line = (n, cells) => `<row r="${n}">${cells.join('')}</row>`
  const totals = columns.map((c, i) => {
    const ref = `${columnName(i)}${last + 1}`
    if (c.total === undefined) return cell(ref, 'text', i === 0 ? 'Total' : '', TOTAL.text)
    return `<c r="${ref}" s="${TOTAL[c.type]}"><f>SUBTOTAL(109,${columnName(i)}2:${columnName(i)}${last})</f><v>${c.total}</v></c>`
  })
  return `${XML}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`).join('')}</cols><sheetData>${line(1, columns.map((c, i) => cell(`${columnName(i)}1`, 'text', c.title, HEAD)))}${rows.map((r, n) => line(n + 2, columns.map((c, i) => cell(`${columnName(i)}${n + 2}`, c.type, r[i], STYLE[c.type])))).join('')}${rows.length ? line(last + 1, totals) : ''}</sheetData><autoFilter ref="A1:${end}${last}"/></worksheet>`
}
export function workbook(sheets) {
  const each = make => sheets.map((s, i) => make(s, i + 1)).join('')
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${each((_, n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)}</Types>`],
    ['_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${each((s, n) => `<sheet name="${escape(s.name)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${each((_, n) => `<Relationship Id="rId${n}" Type="${REL}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${XML}<styleSheet xmlns="${MAIN}"><numFmts count="2"><numFmt numFmtId="164" formatCode="${RUPEES}"/><numFmt numFmtId="165" formatCode="dd mmm yyyy"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF10483D"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FF10483D"/></top><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="6"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="165" applyNumberFormat="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="164" fontId="2" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"/><xf fontId="2" borderId="1" applyFont="1" applyBorder="1"/></cellXfs></styleSheet>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)])
  ])
}
