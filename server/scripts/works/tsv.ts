// 名寄せ候補の TSV。Excel で開いても文字化けしないよう BOM を付ける
// private な曲も含むので、リポジトリ外（ignore 済みの .data）に置く

export const DEFAULT_TSV_PATH = '.data/works/candidates.tsv'

export const COLUMNS = [
  'work',
  'confidence',
  'work_title',
  'work_artist',
  'title',
  'artist',
  'published',
  'note',
  'song_id',
] as const

export type Column = (typeof COLUMNS)[number]
export type Row = Record<Column, string>

const BOM = '﻿'

// 値にタブや改行が入ると列がずれるので空白にする
const sanitize = (value: string) => value.replace(/[\t\r\n]+/g, ' ')

export const toTsv = (rows: Row[]): string =>
  `${BOM}${[COLUMNS, ...rows.map((row) => COLUMNS.map((column) => row[column]))]
    .map((cells) => cells.map(sanitize).join('\t'))
    .join('\n')}\n`

// 列の並べ替えや追加をされても読めるよう、ヘッダーの名前で列を引く
export const parseTsv = (text: string): Row[] => {
  const [header, ...lines] = text
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
  const names = (header ?? '').split('\t').map((name) => name.trim())
  const missing = COLUMNS.filter((column) => !names.includes(column))
  if (missing.length > 0) {
    throw new Error(`TSV に列がありません: ${missing.join(', ')}`)
  }
  return lines.map((line) => {
    const cells = line.split('\t')
    return Object.fromEntries(
      COLUMNS.map((column) => [
        column,
        (cells[names.indexOf(column)] ?? '').trim(),
      ]),
    ) as Row
  })
}
