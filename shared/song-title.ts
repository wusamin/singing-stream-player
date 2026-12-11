// 曲名の表記ゆれを吸収するための関数。名寄せスクリプトとローカルの紐付け画面の両方で使う
// shared/utils に置くと自動 import されて名前が衝突しやすいので、明示的に import して使う
//   アプリ: import { ... } from '#shared/song-title'
//   スクリプト: 相対パスで import（tsx は Nuxt のエイリアスを解決しない）

// アレンジ違いは別の楽曲として扱うので、これを含む括弧は補足とみなさずに残す
const ARRANGEMENT =
  /ver|version|バージョン|ヴァージョン|アレンジ|arrange|remix|アカペラ|acoustic|アコースティック|オルゴール|piano|ピアノ/i

// NFKC 後の文字列に使う。全角の括弧は半角になっている
const BRACKETS = /【[^】]*】|\[[^\]]*\]|\([^)]*\)/g

// 大文字小文字、全角半角、空白と記号の違いを吸収する
// 記号だけのタイトルで空になる場合は記号を残す
export const normalizeSongText = (value: string): string => {
  const nfkc = value.normalize('NFKC').toLowerCase()
  const stripped = nfkc.replace(/[\s\p{P}\p{S}]/gu, '')
  return stripped === '' ? nfkc.replace(/\s/g, '') : stripped
}

// 【アンコール】や (ゲスト：すい) のような、その回についての補足を除く
export const stripSongAnnotations = (value: string): string => {
  const nfkc = value.normalize('NFKC')
  const stripped = nfkc
    .replace(BRACKETS, (segment) => (ARRANGEMENT.test(segment) ? segment : ''))
    .trim()
  return stripped === '' ? nfkc.trim() : stripped
}

// 同じ楽曲の候補にまとめるキー
export const songGroupKey = (title: string): string =>
  normalizeSongText(stripSongAnnotations(title))

// アレンジ違いの括弧も除いたキー。別の楽曲だが確認を促すために使う
export const songLooseKey = (title: string): string =>
  normalizeSongText(title.normalize('NFKC').replace(BRACKETS, '')) ||
  songGroupKey(title)
