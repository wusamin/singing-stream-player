import { getAuth } from 'firebase-admin/auth'
import { listSongs } from '../../domain'

// 配信している JSON と同じ構造を返す
type Response = Awaited<ReturnType<typeof listSongs>>

interface Input {
  channelIds?: string
}

export default defineEventHandler(async (event): Promise<Response> => {
  if (event.method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
  }

  const auth = getAuth()

  const headers = getHeader(event, 'authorization')
  const idToken = headers?.replace('Bearer ', '')

  const token = idToken ? await auth.verifyIdToken(idToken) : null

  const input = getQuery<Input>(event)
  return await listSongs({
    ...input,
    channelIds: input?.channelIds?.split(','),
    authenticated: token !== null,
  })
})
