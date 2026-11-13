<script setup lang="ts">
import type { Song, Tag } from '~/composables/useSong'
import type { TagState } from '~/composables/useTagEditor'

const props = defineProps<{
  songs: Song[]
  allTags: Tag[]
  stateOf: (tagId: string) => TagState
  loading: boolean
  saving: boolean
  hasChanges: boolean
  errorMessage: string | null
}>()

const emit = defineEmits<{
  toggle: [tagId: string]
  save: []
  close: []
}>()

const ariaPressed = (state: TagState) =>
  state === 'all' ? 'true' : state === 'some' ? 'mixed' : 'false'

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
      <template v-if="props.songs.length === 1">
        <div class="mt-1 text-lg font-bold">
          {{ props.songs[0]?.meta.title }}
        </div>
        <div class="text-sm">{{ props.songs[0]?.meta.artist }}</div>
      </template>
      <template v-else>
        <div class="mt-1 text-lg font-bold">{{ props.songs.length }}曲</div>
        <div class="text-sm text-gray-500 truncate">
          {{ props.songs.map((song) => song.meta.title).join('、') }}
        </div>
      </template>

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
            :class="`tag-chip-${props.stateOf(tag.id)}`"
            :aria-pressed="ariaPressed(props.stateOf(tag.id))"
            :title="
              props.stateOf(tag.id) === 'some' ? '一部の曲に付いています' : ''
            "
            :disabled="props.saving"
            @click="emit('toggle', tag.id)"
          >
            <Icon
              v-if="props.stateOf(tag.id) === 'some'"
              name="material-symbols:remove"
              class="w-[14px] h-[14px]"
            />
            {{ tag.name }}
          </button>
        </div>
        <p
          v-if="props.songs.length > 1 && !props.loading"
          class="mt-3 text-xs text-gray-500"
        >
          押すたびに「全曲に付ける → 全曲から外す」を切り替えます。
          触っていないタグは各曲のまま残ります。
        </p>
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
          :disabled="props.loading || props.saving || !props.hasChanges"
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
  @apply flex items-center gap-1 rounded-full border border-[#d86b98] px-3 py-[2px] text-sm;
  transition: background-color 0.2s ease;
}

.tag-chip-none {
  @apply bg-white text-[#d86b98] hover:bg-[#ffd8dd];
}

.tag-chip-some {
  @apply border-dashed bg-[#ffd8dd] text-[#a8496f];
}

.tag-chip-all {
  @apply bg-[#d86b98] text-white;
}
</style>
