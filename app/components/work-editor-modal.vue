<script setup lang="ts">
import type { Song } from '~/composables/useSong'
import type {
  CurrentWork,
  WorkChoice,
  WorkWithCount,
} from '~/composables/useWorkEditor'

const props = defineProps<{
  songs: Song[]
  results: WorkWithCount[]
  currentWork: CurrentWork
  choice: WorkChoice | null
  loading: boolean
  saving: boolean
  canSave: boolean
  errorMessage: string | null
}>()

const query = defineModel<string>('query', { required: true })
const newTitle = defineModel<string>('newTitle', { required: true })
const newArtist = defineModel<string>('newArtist', { required: true })

const emit = defineEmits<{
  select: [choice: WorkChoice]
  save: []
  close: []
}>()

// 対象の曲が紐付いている楽曲の表示。JSON には紐付いている楽曲が必ず含まれる
const currentLabel = computed(() => {
  if (props.currentWork === 'mixed') {
    return '複数の楽曲に分かれています'
  }
  const work = props.songs[0]?.work
  return props.currentWork === null || !work
    ? '未紐付け'
    : `${work.title} / ${work.artist}`
})

const isSelected = (workId: string) =>
  props.choice?.kind === 'existing' && props.choice.workId === workId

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
      aria-labelledby="work-editor-title"
      class="flex max-h-[90svh] w-full max-w-[480px] flex-col rounded-md bg-white p-4 shadow-lg"
    >
      <h2 id="work-editor-title" class="text-sm text-gray-500">
        同じ曲に紐付け
      </h2>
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
      <div class="mt-2 flex items-center gap-2 text-sm">
        <span class="text-gray-500 text-nowrap">現在</span>
        <span class="truncate">{{ currentLabel }}</span>
        <button
          v-if="props.currentWork !== null"
          class="choice-button ml-auto shrink-0 text-nowrap"
          :class="props.choice?.kind === 'unlink' ? 'choice-active' : ''"
          :aria-pressed="props.choice?.kind === 'unlink'"
          :disabled="props.saving"
          @click="emit('select', { kind: 'unlink' })"
        >
          紐付けを外す
        </button>
      </div>

      <label class="mt-4 block text-sm text-gray-500" for="work-editor-query">
        既存の楽曲から選ぶ
      </label>
      <input
        id="work-editor-query"
        v-model="query"
        type="search"
        class="mt-1 w-full rounded-md border px-2 py-1"
        placeholder="曲名かアーティストで検索"
        :disabled="props.saving"
      />
      <div class="mt-2 min-h-[64px] flex-1 overflow-y-auto">
        <div v-if="props.loading" class="text-sm text-gray-500">
          読み込み中…
        </div>
        <div
          v-else-if="props.results.length === 0"
          class="text-sm text-gray-500"
        >
          一致する楽曲がありません
        </div>
        <ul v-else class="flex flex-col gap-1">
          <li v-for="work in props.results" :key="work.id">
            <button
              class="work-option"
              :class="isSelected(work.id) ? 'choice-active' : ''"
              :aria-pressed="isSelected(work.id)"
              :disabled="props.saving"
              @click="emit('select', { kind: 'existing', workId: work.id })"
            >
              <span class="min-w-0 flex-1 truncate text-left">
                <span class="font-medium">{{ work.title }}</span>
                <span class="text-sm"> / {{ work.artist }}</span>
              </span>
              <span
                v-if="props.currentWork === work.id"
                class="shrink-0 text-xs"
              >
                紐付け中
              </span>
              <span class="shrink-0 text-xs tabular-nums">
                {{ work.songCount }}曲
              </span>
            </button>
          </li>
        </ul>
      </div>

      <div
        class="mt-3 rounded-md border p-2"
        :class="props.choice?.kind === 'create' ? 'border-[#d86b98]' : ''"
      >
        <button
          class="flex w-full items-center gap-1 text-sm font-medium"
          :class="props.choice?.kind === 'create' ? 'text-[#d86b98]' : ''"
          :aria-pressed="props.choice?.kind === 'create'"
          :disabled="props.saving"
          @click="emit('select', { kind: 'create' })"
        >
          <Icon name="material-symbols:add" class="w-[18px] h-[18px]" />
          新しい楽曲として登録
        </button>
        <div
          v-if="props.choice?.kind === 'create'"
          class="mt-2 grid grid-cols-[auto_1fr] items-center gap-2 text-sm"
        >
          <label for="work-editor-title-input" class="text-gray-500">
            曲名
          </label>
          <input
            id="work-editor-title-input"
            v-model="newTitle"
            class="rounded-md border px-2 py-1"
            :disabled="props.saving"
          />
          <label for="work-editor-artist-input" class="text-gray-500">
            アーティスト
          </label>
          <input
            id="work-editor-artist-input"
            v-model="newArtist"
            class="rounded-md border px-2 py-1"
            :disabled="props.saving"
          />
          <p class="col-span-2 text-xs text-gray-500">
            正式表記です。一覧には各曲の元の表記が出ます。
          </p>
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
          :disabled="props.loading || props.saving || !props.canSave"
          @click="emit('save')"
        >
          {{ props.saving ? '保存中…' : '保存' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style lang="css" scoped>
.work-option {
  @apply flex w-full items-center gap-2 rounded-md border border-transparent px-2 py-1 hover:bg-[#ffd8dd];
  transition: background-color 0.2s ease;
}

.choice-button {
  @apply rounded-full border border-[#d86b98] px-3 py-[2px] text-sm text-[#d86b98] hover:bg-[#ffd8dd];
}

.choice-active,
.choice-active:hover {
  @apply border-[#d86b98] bg-[#d86b98] text-white;
}
</style>
