import { eq, inArray } from 'drizzle-orm'
import * as R from 'remeda'
import { db } from '../../../db'
import { songTags, songs, tags } from '../../../db/schema'

interface Body {
  tagIds: string[]
}

const isBody = (value: unknown): value is Body =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as Body).tagIds) &&
  (value as Body).tagIds.every((i) => typeof i === 'string')

// 曲に付いているタグを、指定したタグの集合で置き換える
export default defineEventHandler(async (event) => {
  assertDevServer()
  await requireUser(event)

  const songId = getRouterParam(event, 'id')
  const body = await readBody(event)
  if (!songId || !isBody(body)) {
    throw createError({ statusCode: 400, statusMessage: 'Bad Request' })
  }
  const tagIds = R.unique(body.tagIds)

  const song = await db
    .select({ id: songs.id })
    .from(songs)
    .where(eq(songs.id, songId))
    .then((rows) => rows[0])
  if (!song) {
    throw createError({ statusCode: 404, statusMessage: 'Song Not Found' })
  }

  if (tagIds.length > 0) {
    const existing = await db
      .select({ id: tags.id })
      .from(tags)
      .where(inArray(tags.id, tagIds))
    const unknown = R.difference(
      tagIds,
      existing.map((i) => i.id),
    )
    if (unknown.length > 0) {
      throw createError({
        statusCode: 400,
        statusMessage: `Unknown tags: ${unknown.join(', ')}`,
      })
    }
  }

  await db.transaction(async (tx) => {
    await tx.delete(songTags).where(eq(songTags.songId, songId))
    if (tagIds.length > 0) {
      await tx
        .insert(songTags)
        .values(tagIds.map((tagId) => ({ songId, tagId })))
    }
  })

  return { songId, tagIds }
})
