import { eq, inArray, sql } from 'drizzle-orm'
import * as R from 'remeda'
import { db } from '../../db'
import { songs, works } from '../../db/schema'

// 複数曲をまとめて同じ楽曲に紐付ける。1 曲の編集もこれを使う
// - workId を指定: 既存の楽曲に紐付ける
// - create を指定: 楽曲を作ってから紐付ける
// - workId に null を指定: 紐付けを外す
// 既に紐付いている曲も付け替える（TSV の取り込みと違い、画面で対象を確認してから送るため）
// 曲が 1 曲も紐付かなくなった楽曲は消さずに残す。検索で選び直せるようにするため
type Body = {
  songIds: string[]
} & (
  | { workId: string | null; create?: undefined }
  | { workId?: undefined; create: { title: string; artist: string } }
)

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((i) => typeof i === 'string')

const isBody = (value: unknown): value is Body => {
  if (!isObject(value) || !isStringArray(value.songIds)) {
    return false
  }
  const { workId, create } = value
  if (create === undefined) {
    return workId === null || typeof workId === 'string'
  }
  return (
    workId === undefined &&
    isObject(create) &&
    typeof create.title === 'string' &&
    typeof create.artist === 'string'
  )
}

const badRequest = (message: string) =>
  createError({ statusCode: 400, statusMessage: message })

export default defineEventHandler(async (event) => {
  assertDevServer()
  await requireUser(event)

  const body = await readBody(event)
  if (!isBody(body)) {
    throw badRequest('Bad Request')
  }
  const songIds = R.unique(body.songIds)
  if (songIds.length === 0) {
    throw badRequest('songIds is empty')
  }

  const existingSongs = await db
    .select({ id: songs.id })
    .from(songs)
    .where(inArray(songs.id, songIds))
  const unknownSongs = R.difference(
    songIds,
    existingSongs.map((i) => i.id),
  )
  if (unknownSongs.length > 0) {
    throw badRequest(`Unknown songs: ${unknownSongs.join(', ')}`)
  }

  const create = body.create && {
    title: body.create.title.trim(),
    artist: body.create.artist.trim(),
  }
  if (create && (create.title === '' || create.artist === '')) {
    throw badRequest('title and artist are required')
  }

  if (typeof body.workId === 'string') {
    const [work] = await db
      .select({ id: works.id })
      .from(works)
      .where(eq(works.id, body.workId))
    if (!work) {
      throw badRequest(`Unknown work: ${body.workId}`)
    }
  }

  const workId = await db.transaction(async (tx) => {
    let workId = body.workId ?? null
    if (create) {
      const [created] = await tx
        .insert(works)
        .values(create)
        .returning({ id: works.id })
      if (!created) {
        throw new Error('Failed to create work')
      }
      workId = created.id
    }
    await tx
      .update(songs)
      .set({ workId, updatedAt: sql`now()` })
      .where(inArray(songs.id, songIds))
    return workId
  })

  return { songIds, workId }
})
