import { getAuth } from 'firebase-admin/auth'
import type { H3Event } from 'h3'

// 編集系の API は開発サーバー専用にする
// nuxt build（告知用コンテナ）では Nitro サーバーが含まれるため、ハンドラ側でも塞いでおく
export const assertDevServer = () => {
  if (!import.meta.dev) {
    throw createError({ statusCode: 404, statusMessage: 'Not Found' })
  }
}

// ログインしていれば誰でも許可する（ローカル限定のため UID の許可リストは見ない）
export const requireUser = async (event: H3Event) => {
  const idToken = getHeader(event, 'authorization')?.replace(/^Bearer /, '')
  if (!idToken) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }
  try {
    return await getAuth().verifyIdToken(idToken)
  } catch {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }
}
