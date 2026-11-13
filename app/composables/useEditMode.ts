interface Option {
  // ローカルでログインしているときなど、編集できる状態か
  canEdit: Ref<boolean>
}

// 曲データを編集するモード。今はタグの付け外しのみ
// 再生時間などの編集を追加する場合も、このモードの中で扱う
export const useEditMode = ({ canEdit }: Option) => {
  const active = ref(false)

  const start = () => {
    if (canEdit.value) {
      active.value = true
    }
  }

  const finish = () => {
    active.value = false
  }

  const toggle = () => {
    if (active.value) {
      finish()
    } else {
      start()
    }
  }

  // ログアウトなどで編集できなくなったら抜ける
  watch(canEdit, (value) => {
    if (!value) {
      finish()
    }
  })

  return { active, start, finish, toggle }
}
