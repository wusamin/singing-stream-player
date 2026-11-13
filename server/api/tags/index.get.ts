import { asc } from 'drizzle-orm'
import { db } from '../../db'
import { tags } from '../../db/schema'

// タグ編集用に、曲に付いていないものも含めた全タグを返す
// 配信用 JSON の tags は使われているものだけなので、編集にはこちらを使う
export default defineEventHandler(async (event) => {
  assertDevServer()
  await requireUser(event)

  return await db
    .select({ id: tags.id, name: tags.name })
    .from(tags)
    .orderBy(asc(tags.sortOrder), asc(tags.id))
})
