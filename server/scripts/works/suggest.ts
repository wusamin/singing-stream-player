import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import dayjs from 'dayjs'
import { suggestWorks } from './matching'
import { DEFAULT_TSV_PATH, toTsv } from './tsv'

// 未名寄せの曲について、紐付け先の候補を TSV に書き出す
// 確認・修正した TSV を works:apply で取り込む
//
//   npm run works:suggest [出力先]

try {
  process.loadEnvFile()
} catch {}

// server/db は import 時に環境変数から接続文字列を組み立てるため、
// .env を読み込んだ後に動的 import する必要がある
const { db } = await import('../../db')
const { songs, videoMetas, works } = await import('../../db/schema')
const { eq } = await import('drizzle-orm')

const main = async () => {
  const outPath = resolve(process.argv[2] ?? DEFAULT_TSV_PATH)

  const songRows = await db
    .select({
      id: songs.id,
      title: songs.metaTitle,
      artist: songs.metaArtist,
      workId: songs.workId,
      publishedAt: videoMetas.publishedAt,
    })
    .from(songs)
    .innerJoin(videoMetas, eq(songs.videoMetaId, videoMetas.id))
  const workRows = await db
    .select({ id: works.id, title: works.title, artist: works.artist })
    .from(works)

  const candidates = suggestWorks(
    songRows.map((row) => ({
      ...row,
      title: row.title ?? '',
      artist: row.artist ?? '',
    })),
    workRows,
  )

  await mkdir(dirname(outPath), { recursive: true })
  await writeFile(
    outPath,
    toTsv(
      candidates.map((row) => ({
        work: row.work,
        confidence: row.confidence,
        work_title: row.workTitle,
        work_artist: row.workArtist,
        title: row.song.title,
        artist: row.song.artist,
        published: dayjs(row.song.publishedAt).format('YYYY-MM-DD'),
        note: row.note,
        song_id: row.song.id,
      })),
    ),
  )

  const groups = new Set(candidates.map((row) => row.work))
  const existing = workRows.filter((work) => groups.has(work.id)).length
  console.log(`wrote ${outPath}`)
  console.log(
    `  songs=${candidates.length} works=${groups.size} (existing=${existing} new=${groups.size - existing})`,
  )
  console.log(
    `  mid=${candidates.filter((row) => row.confidence === 'mid').length} noted=${candidates.filter((row) => row.note !== '').length}`,
  )
}

// postgres のコネクションを閉じないとプロセスが終了しない
await main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
await db.$client.end({ timeout: 5 })
