<script setup lang="ts">
import type { Song, Tag } from '~/composables/useSong'

const props = defineProps<{
  song: Song
  allTags: Tag[]
  selectedTagIds: string[]
  loading: boolean
  saving: boolean
  errorMessage: string | null
}>()

const emit = defineEmits<{
  toggle: [tagId: string]
  save: []
  close: []
}>()

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    emit('close')
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4"
    @click.self="emit('close')"
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tag-editor-title"
      class="w-full max-w-[420px] rounded-md bg-white p-4 shadow-lg"
    >
      <h2 id="tag-editor-title" class="text-sm text-gray-500">タグを編集</h2>
      <div class="mt-1 text-lg font-bold">{{ props.song.meta.title }}</div>
      <div class="text-sm">{{ props.song.meta.artist }}</div>

      <div class="mt-4 min-h-[64px]">
        <div v-if="props.loading" class="text-sm text-gray-500">
          読み込み中…
        </div>
        <div
          v-else-if="props.allTags.length === 0"
          class="text-sm text-gray-500"
        >
          登録済みのタグがありません
        </div>
        <div v-else class="flex max-h-[240px] flex-wrap gap-2 overflow-y-auto">
          <button
            v-for="tag in props.allTags"
            :key="tag.id"
            class="tag-chip"
            :class="
              props.selectedTagIds.includes(tag.id) ? 'tag-chip-active' : ''
            "
            :aria-pressed="props.selectedTagIds.includes(tag.id)"
            :disabled="props.saving"
            @click="emit('toggle', tag.id)"
          >
            {{ tag.name }}
          </button>
        </div>
      </div>

      <div v-if="props.errorMessage" class="mt-2 text-sm text-red-600">
        {{ props.errorMessage }}
      </div>

      <div class="mt-4 flex justify-end gap-2">
        <button
          class="rounded-md px-4 py-1 text-sm hover:bg-gray-100"
          :disabled="props.saving"
          @click="emit('close')"
        >
          キャンセル
        </button>
        <button
          class="rounded-md bg-[#d86b98] px-4 py-1 text-sm text-white disabled:opacity-50"
          :disabled="props.loading || props.saving"
          @click="emit('save')"
        >
          {{ props.saving ? '保存中…' : '保存' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style lang="css" scoped>
.tag-chip {
  @apply rounded-full border border-[#d86b98] bg-white px-3 py-[2px] text-sm text-[#d86b98];
  transition: background-color 0.2s ease;
}

.tag-chip:hover {
  @apply bg-[#ffd8dd];
}

.tag-chip-active,
.tag-chip-active:hover {
  @apply bg-[#d86b98] text-white;
}
</style>
