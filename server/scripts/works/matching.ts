import {
  songGroupKey as groupKeyOf,
  songLooseKey as looseKeyOf,
  normalizeSongText as normalize,
  stripSongAnnotations as stripAnnotations,
} from '../../../shared/song-title'

// 名寄せ候補の判定。DB には依存させず、suggest から入力を渡す
// 同じ楽曲かどうかの最終判断は人が TSV で行うので、ここは候補を出すだけ

export interface SongInput {
  id: string
  title: string
  artist: string
  workId: string | null
  publishedAt: Date
}

export interface WorkInput {
  id: string
  title: string
  artist: string
}

// high: グループの主な表記とタイトル・アーティストとも一致する
// mid : タイトルだけ、または【アンコール】などの補足を除くと一致する。要確認
export type Confidence = 'high' | 'mid'

export interface CandidateRow {
  // 既存の楽曲の ID か、新しく作る楽曲のラベル
  work: string
  confidence: Confidence
  workTitle: string
  workArtist: string
  song: SongInput
  note: string
}

// 表記が完全に揃っているかの判定に使う
const exactKeyOf = (title: string, artist: string): string =>
  `${normalize(title)}|${normalize(artist)}`

const levenshtein = (a: string, b: string): number => {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        (prev[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    }
    prev = current
  }
  return prev[b.length] ?? 0
}

// 誤字の可能性がある組。短いタイトル同士は偶然似るので対象にしない
const isSimilar = (a: string, b: string): boolean => {
  const length = Math.max(a.length, b.length)
  if (Math.min(a.length, b.length) < 3 || length < 4) {
    return false
  }
  return levenshtein(a, b) <= Math.max(1, Math.floor(length * 0.2))
}

// 最も多い値。同数なら短いほうを代表にする
const mostFrequent = (values: string[]): string => {
  const counts = new Map<string, number>()
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  return (
    [...counts.entries()].sort(
      ([a, countA], [b, countB]) => countB - countA || a.length - b.length,
    )[0]?.[0] ?? ''
  )
}

interface Group {
  key: string
  work: string
  workTitle: string
  workArtist: string
  // 既存の楽曲かどうか。既存なら work は楽曲の ID
  existing: boolean
  songs: SongInput[]
  // 主な表記。行ごとの確度の判定に使う
  mainExactKey: string
  notes: string[]
}

export const suggestWorks = (
  songs: SongInput[],
  works: WorkInput[],
): CandidateRow[] => {
  const worksById = new Map(works.map((work) => [work.id, work]))

  // 名寄せ済みの曲と楽曲の正式表記から、キーごとの既存の楽曲を引けるようにする
  const workIdsByKey = new Map<string, Set<string>>()
  const exactKeysByWorkId = new Map<string, string[]>()
  const addWorkKey = (key: string, workId: string) => {
    const ids = workIdsByKey.get(key) ?? new Set<string>()
    ids.add(workId)
    workIdsByKey.set(key, ids)
  }
  for (const work of works) {
    addWorkKey(groupKeyOf(work.title), work.id)
  }
  for (const song of songs) {
    if (song.workId === null) {
      continue
    }
    addWorkKey(groupKeyOf(song.title), song.workId)
    const keys = exactKeysByWorkId.get(song.workId) ?? []
    keys.push(exactKeyOf(song.title, song.artist))
    exactKeysByWorkId.set(song.workId, keys)
  }

  const unlinkedByKey = new Map<string, SongInput[]>()
  for (const song of songs) {
    if (song.workId !== null) {
      continue
    }
    const key = groupKeyOf(song.title)
    unlinkedByKey.set(key, [...(unlinkedByKey.get(key) ?? []), song])
  }

  const usedLabels = new Set<string>()
  const uniqueLabel = (base: string): string => {
    let label = base
    for (let i = 2; usedLabels.has(label); i++) {
      label = `${base} #${i}`
    }
    usedLabels.add(label)
    return label
  }

  const groups: Group[] = [...unlinkedByKey.entries()].map(([key, members]) => {
    const exactKeys = members.map((song) => exactKeyOf(song.title, song.artist))
    const candidates = [...(workIdsByKey.get(key) ?? [])]
    const existing =
      candidates.length === 1 ? worksById.get(candidates[0] ?? '') : undefined
    if (existing) {
      return {
        key,
        work: existing.id,
        workTitle: existing.title,
        workArtist: existing.artist,
        existing: true,
        songs: members,
        mainExactKey: mostFrequent(
          exactKeysByWorkId.get(existing.id) ?? exactKeys,
        ),
        notes: [],
      }
    }
    const workTitle = mostFrequent(
      members.map((song) => stripAnnotations(song.title)),
    )
    return {
      key,
      work: uniqueLabel(workTitle),
      workTitle,
      workArtist: mostFrequent(members.map((song) => song.artist.trim())),
      existing: false,
      songs: members,
      mainExactKey: mostFrequent(exactKeys),
      notes:
        candidates.length > 1
          ? [`同じキーの既存の楽曲が複数あります: ${candidates.join(', ')}`]
          : [],
    }
  })

  // 別のグループにしたが、アレンジ違いや誤字の可能性があるものを注記する
  // 既存の楽曲も比較対象に含める
  const targets = [
    ...groups.map((group) => ({
      key: group.key,
      loose: looseKeyOf(group.songs[0]?.title ?? ''),
      label: group.work,
      group,
    })),
    ...works
      .filter((work) => !groups.some((group) => group.work === work.id))
      .map((work) => ({
        key: groupKeyOf(work.title),
        loose: looseKeyOf(work.title),
        label: `${work.title}（既存: ${work.id}）`,
        group: undefined,
      })),
  ]
  for (const [i, a] of targets.entries()) {
    for (const b of targets.slice(i + 1)) {
      if (a.key === b.key) {
        continue
      }
      const reason =
        a.loose === b.loose
          ? 'アレンジ違い？'
          : isSimilar(a.key, b.key)
            ? '似ている'
            : undefined
      if (!reason) {
        continue
      }
      a.group?.notes.push(`${reason}: ${b.label}`)
      b.group?.notes.push(`${reason}: ${a.label}`)
    }
  }

  const rows = groups.map((group) =>
    [...group.songs]
      .sort((a, b) => a.publishedAt.getTime() - b.publishedAt.getTime())
      .map(
        (song): CandidateRow => ({
          work: group.work,
          confidence:
            exactKeyOf(song.title, song.artist) === group.mainExactKey
              ? 'high'
              : 'mid',
          workTitle: group.workTitle,
          workArtist: group.workArtist,
          song,
          note: group.notes.join(' / '),
        }),
      ),
  )

  // 確認が必要なグループを先に並べる
  const needsReview = (group: CandidateRow[]) =>
    group.some((row) => row.confidence === 'mid' || row.note !== '')
  return rows
    .sort(
      (a, b) =>
        Number(needsReview(b)) - Number(needsReview(a)) ||
        (a[0]?.work ?? '').localeCompare(b[0]?.work ?? '', 'ja'),
    )
    .flat()
}
