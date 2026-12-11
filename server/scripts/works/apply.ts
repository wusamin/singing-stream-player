import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import * as R from 'remeda'
import { DEFAULT_TSV_PATH, parseTsv } from './tsv'

// works:suggest で書き出して確認した TSV を取り込み、曲を楽曲に紐付ける
//
//   npm run works:apply [TSV のパス] [--dry-run]
//
// - work が同じ行は同じ楽曲になる。既存の楽曲の ID ならそこに紐付け、それ以外のラベルなら楽曲を作る
// - 新しい楽曲の正式表記は、グループの最初の行の work_title / work_artist を使う
// - work を空にした行は取り込まない
// - 既に名寄せ済みの曲は付け替えない（誤って上書きしないため）

try {
  process.loadEnvFile()
} catch {}

const { db } = await import('../../db')
const { songs, works } = await import('../../db/schema')
const { inArray, sql } = await import('drizzle-orm')

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface Plan {
  // 既存の楽曲への紐付け
  link: { workId: string; songIds: string[] }[]
  // 楽曲を作ってから紐付ける
  create: { label: string; title: string; artist: string; songIds: string[] }[]
}

const buildPlan = async (tsvPath: string): Promise<Plan> => {
  const rows = parseTsv(await readFile(tsvPath, 'utf8')).filter(
    (row) => row.work !== '',
  )
  const errors: string[] = []

  const duplicated = R.pipe(
    rows,
    R.countBy((row) => row.song_id),
    R.entries(),
    R.filter(([, count]) => count > 1),
    R.map(([songId]) => songId),
  )
  if (duplicated.length > 0) {
    errors.push(`同じ曲が複数行あります: ${duplicated.join(', ')}`)
  }

  const songIds = R.unique(rows.map((row) => row.song_id))
  const existingSongs =
    songIds.length === 0
      ? []
      : await db
          .select({ id: songs.id, workId: songs.workId })
          .from(songs)
          .where(inArray(songs.id, songIds))
  const songsById = new Map(existingSongs.map((song) => [song.id, song]))
  for (const songId of songIds) {
    const song = songsById.get(songId)
    if (!song) {
      errors.push(`存在しない曲です: ${songId}`)
    } else if (song.workId !== null) {
      errors.push(`既に名寄せ済みです: ${songId} -> ${song.workId}`)
    }
  }

  const workIds = R.unique(
    rows.map((row) => row.work).filter((work) => UUID.test(work)),
  )
  const existingWorks =
    workIds.length === 0
      ? []
      : await db
          .select({ id: works.id })
          .from(works)
          .where(inArray(works.id, workIds))
  const missingWorks = R.difference(
    workIds,
    existingWorks.map((work) => work.id),
  )
  if (missingWorks.length > 0) {
    errors.push(`存在しない楽曲です: ${missingWorks.join(', ')}`)
  }

  const plan: Plan = { link: [], create: [] }
  for (const [work, members] of Object.entries(
    R.groupBy(rows, (row) => row.work),
  )) {
    const songIdsOfWork = members.map((row) => row.song_id)
    if (UUID.test(work)) {
      plan.link.push({ workId: work, songIds: songIdsOfWork })
      continue
    }
    const [first] = members
    if (!first?.work_title || !first.work_artist) {
      errors.push(`work_title / work_artist が空です: ${work}`)
      continue
    }
    plan.create.push({
      label: work,
      title: first.work_title,
      artist: first.work_artist,
      songIds: songIdsOfWork,
    })
  }

  if (errors.length > 0) {
    throw new Error(`取り込めません\n${errors.map((e) => `  ${e}`).join('\n')}`)
  }
  return plan
}

const applyPlan = async (plan: Plan) => {
  await db.transaction(async (tx) => {
    const linkSongs = async (workId: string, songIds: string[]) => {
      await tx
        .update(songs)
        .set({ workId, updatedAt: sql`now()` })
        .where(inArray(songs.id, songIds))
    }
    for (const { workId, songIds } of plan.link) {
      await linkSongs(workId, songIds)
    }
    for (const { title, artist, songIds } of plan.create) {
      const [created] = await tx
        .insert(works)
        .values({ title, artist })
        .returning({ id: works.id })
      if (!created) {
        throw new Error(`楽曲を作れませんでした: ${title}`)
      }
      await linkSongs(created.id, songIds)
    }
  })
}

const main = async () => {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const tsvPath = resolve(
    args.find((arg) => !arg.startsWith('--')) ?? DEFAULT_TSV_PATH,
  )

  const plan = await buildPlan(tsvPath)
  const count = (items: { songIds: string[] }[]) =>
    items.reduce((sum, item) => sum + item.songIds.length, 0)
  console.log(`${dryRun ? '[dry-run] ' : ''}${tsvPath}`)
  console.log(`  new works=${plan.create.length} (songs=${count(plan.create)})`)
  console.log(
    `  existing works=${plan.link.length} (songs=${count(plan.link)})`,
  )

  if (dryRun) {
    return
  }
  await applyPlan(plan)
  console.log('applied. 配信中の JSON に反映するには npm run publish:json')
}

await main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
await db.$client.end({ timeout: 5 })
