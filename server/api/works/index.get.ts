import { asc } from 'drizzle-orm'
import { db } from '../../db'
import { works } from '../../db/schema'

// 紐付け用に全楽曲を返す
// 配信用 JSON の works は出力対象の曲が参照しているものだけなので、編集にはこちらを使う
export default defineEventHandler(async (event) => {
  assertDevServer()
  await requireUser(event)

  return await db
    .select({ id: works.id, title: works.title, artist: works.artist })
    .from(works)
    .orderBy(asc(works.title), asc(works.artist))
})
