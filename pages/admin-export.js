// Turkish Excel reads semicolon-separated UTF-8 data with a BOM. Keep genuine
// numeric cells numeric; prefix formula-like, user-authored text with a quote.
function csvCell(value) {
  if (typeof value === 'number') return String(value).replace('.', ',')
  const text = String(value).replace(/[\r\n\t]/g, ' ')
  return '"' + (/^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"'
}

export function asCsv(tables) {
  const width = Math.max(...tables.map(table => table.headers.length))
  const rows = tables.flatMap(({title, headers, rows}) =>
    [headers, ...rows].map(row => [title, ...row, ...Array(width - row.length).fill('')]))
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(';')).join('\r\n')
}

function xml(value) {
  return String(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

// Excel XML Spreadsheet 2003. Explicit cell types stop student, team and event
// text being treated as formulas, dates, DDE links or spreadsheet expressions.
export function asWorkbook(tables) {
  const makeRow = (values, heading = false) => '<Row>' + values.map(value =>
    `<Cell${heading ? ' ss:StyleID="Header"' : ''}><Data ss:Type="${typeof value === 'number' ? 'Number' : 'String'}">${xml(value)}</Data></Cell>`
  ).join('') + '</Row>'
  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#123955" ss:Pattern="Solid"/></Style></Styles>
${tables.map(({title, headers, rows}, index) =>
    `<Worksheet ss:Name="${xml((index+1)+' '+title.slice(0,27))}"><Table>
${headers.map((_, i) => `<Column ss:Width="${i ? 145 : 245}"/>`).join('')}
${makeRow(headers, true)}${rows.map(row => makeRow(row)).join('')}
</Table></Worksheet>`).join('\n')}
</Workbook>`
}
