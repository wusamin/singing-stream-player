import { asc, count, eq } from 'drizzle-orm'
import { db } from '../../db'
import { songs, works } from '../../db/schema'

// 紐付け用に、全楽曲を紐付いている曲数と一緒に返す
// 配信用 JSON の works は出力対象の曲が参照しているものだけなので、編集にはこちらを使う
export default defineEventHandler(async (event) => {
  assertDevServer()
  await requireUser(event)

  return await db
    .select({
      id: works.id,
      title: works.title,
      artist: works.artist,
      songCount: count(songs.id),
    })
    .from(works)
    .leftJoin(songs, eq(songs.workId, works.id))
    .groupBy(works.id)
    .orderBy(asc(works.title), asc(works.artist))
})
