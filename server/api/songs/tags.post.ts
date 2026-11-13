import { and, inArray } from 'drizzle-orm'
import * as R from 'remeda'
import { db } from '../../db'
import { songTags, songs, tags } from '../../db/schema'

interface Body {
  songIds: string[]
  // 全曲に付ける
  add: string[]
  // 全曲から外す
  remove: string[]
}

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((i) => typeof i === 'string')

const isBody = (value: unknown): value is Body =>
  typeof value === 'object' &&
  value !== null &&
  isStringArray((value as Body).songIds) &&
  isStringArray((value as Body).add) &&
  isStringArray((value as Body).remove)

const badRequest = (message: string) =>
  createError({ statusCode: 400, statusMessage: message })

// 複数曲のタグをまとめて付け外しする。1 曲の編集もこれを使う
// add / remove に含まれないタグは各曲の状態をそのまま残す
export default defineEventHandler(async (event) => {
  assertDevServer()
  await requireUser(event)

  const body = await readBody(event)
  if (!isBody(body)) {
    throw badRequest('Bad Request')
  }
  const songIds = R.unique(body.songIds)
  const add = R.unique(body.add)
  const remove = R.unique(body.remove)

  if (songIds.length === 0) {
    throw badRequest('songIds is empty')
  }
  const conflicted = R.intersection(add, remove)
  if (conflicted.length > 0) {
    throw badRequest(`Both added and removed: ${conflicted.join(', ')}`)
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

  const tagIds = [...add, ...remove]
  if (tagIds.length > 0) {
    const existingTags = await db
      .select({ id: tags.id })
      .from(tags)
      .where(inArray(tags.id, tagIds))
    const unknownTags = R.difference(
      tagIds,
      existingTags.map((i) => i.id),
    )
    if (unknownTags.length > 0) {
      throw badRequest(`Unknown tags: ${unknownTags.join(', ')}`)
    }
  }

  await db.transaction(async (tx) => {
    if (remove.length > 0) {
      await tx
        .delete(songTags)
        .where(
          and(
            inArray(songTags.songId, songIds),
            inArray(songTags.tagId, remove),
          ),
        )
    }
    if (add.length > 0) {
      // 既に付いている曲もあるので、重複は無視する
      await tx
        .insert(songTags)
        .values(
          songIds.flatMap((songId) => add.map((tagId) => ({ songId, tagId }))),
        )
        .onConflictDoNothing()
    }
  })

  return { songIds, add, remove }
})
