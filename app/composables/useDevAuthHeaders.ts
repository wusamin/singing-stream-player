import type { User } from 'firebase/auth'

// 開発サーバー専用の編集 API に付ける認証ヘッダー
export const devAuthHeaders = async (user: User | null) => {
  if (!user) {
    throw new Error('ログインしていません')
  }
  return { Authorization: `Bearer ${await user.getIdToken()}` }
}
