<script setup lang="ts">
import type { Tag, Work } from '~/composables/useSong'

// 絞り込み条件をまとめるパネル
const props = defineProps<{
  tags: Tag[]
  // 絞り込み中の楽曲。workId が JSON に無い楽曲を指している場合は undefined
  work: Work | undefined
}>()

const tagIds = defineModel<string[]>('tagIds', { required: true })
const workId = defineModel<string | undefined>('workId', { required: true })
const keyword = defineModel<string>('keyword', { required: true })

// 楽曲は行のボタンから選ぶので、ここでは表示と解除だけを行う
const workLabel = computed(() =>
  props.work ? `${props.work.title} / ${props.work.artist}` : '不明な曲',
)

const toggleTag = (tagId: string) => {
  tagIds.value = tagIds.value.includes(tagId)
    ? tagIds.value.filter((i) => i !== tagId)
    : [...tagIds.value, tagId]
}

// 閉じたパネルに隠れる条件の数。テキスト検索は常に見えているので数えない
// 条件を追加したらここにも足す
const activeCount = computed(
  () => tagIds.value.length + (workId.value === undefined ? 0 : 1),
)

const hasAnyCondition = computed(
  () => activeCount.value > 0 || keyword.value !== '',
)

const clear = () => {
  tagIds.value = []
  workId.value = undefined
  keyword.value = ''
}

// 開閉状態は閲覧者ごとの好みなので localStorage に持つ
// プライベートブラウズなどで使えない場合は閉じた状態で動けばよい
const STORAGE_KEY = 'song-filter-open'

const readOpen = (): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

const isOpen = ref(readOpen())

watch(isOpen, (value) => {
  try {
    localStorage.setItem(STORAGE_KEY, value ? '1' : '0')
  } catch {}
})
</script>

<template>
  <div class="filter-panel">
    <div class="flex items-center gap-2 px-2 h-[36px]">
      <button
        class="flex items-center gap-1 text-sm font-medium hover:text-[#d86b98]"
        :aria-expanded="isOpen"
        aria-controls="song-filter-body"
        @click="isOpen = !isOpen"
      >
        <Icon name="material-symbols:filter-list" class="w-[20px] h-[20px]" />
        絞り込み
        <span v-if="activeCount > 0" class="filter-count">
          {{ activeCount }}
        </span>
        <Icon
          name="material-symbols:expand-more"
          class="w-[20px] h-[20px] transition-transform"
          :class="isOpen ? 'rotate-180' : ''"
        />
      </button>
      <!-- 閉じていても何で絞り込んでいるか分かるように、選択中の条件だけ並べる -->
      <div
        v-if="!isOpen && activeCount > 0"
        class="no-scrollbar flex-1 min-w-0 flex items-center gap-1 overflow-x-auto"
      >
        <button
          v-if="workId !== undefined"
          class="tag-chip tag-chip-active work-chip"
          :title="`${workLabel} の絞り込みを外す`"
          @click="workId = undefined"
        >
          <Icon name="material-symbols:music-note" class="w-[14px] h-[14px]" />
          {{ workLabel }}
        </button>
        <button
          v-for="tag in tags.filter((t) => tagIds.includes(t.id))"
          :key="tag.id"
          class="tag-chip tag-chip-active"
          :title="`${tag.name} を外す`"
          @click="toggleTag(tag.id)"
        >
          {{ tag.name }}
        </button>
      </div>
      <button
        v-if="hasAnyCondition"
        class="ml-auto text-sm text-gray-500 underline text-nowrap hover:text-[#d86b98]"
        @click="clear"
      >
        解除
      </button>
    </div>
    <!-- テキスト検索はよく使うので、パネルを閉じていても出しておく -->
    <div class="px-2 pb-2">
      <div class="keyword-box">
        <Icon
          name="material-symbols:search"
          class="w-[18px] h-[18px] shrink-0 text-gray-400"
        />
        <input
          v-model="keyword"
          type="search"
          class="keyword-input"
          placeholder="曲名・アーティストで絞り込み"
          aria-label="曲名・アーティストで絞り込み"
        />
        <button
          v-if="keyword !== ''"
          class="shrink-0 text-gray-400 hover:text-[#d86b98]"
          title="入力を消す"
          @click="keyword = ''"
        >
          <Icon name="material-symbols:close" class="w-[18px] h-[18px]" />
        </button>
      </div>
    </div>
    <div
      v-show="isOpen"
      id="song-filter-body"
      class="px-2 pb-2 flex flex-col gap-2"
    >
      <div v-if="workId !== undefined" class="flex items-center gap-2 text-sm">
        <span class="text-gray-500 text-nowrap">同じ曲</span>
        <button
          class="tag-chip tag-chip-active work-chip min-w-0"
          :title="`${workLabel} の絞り込みを外す`"
          @click="workId = undefined"
        >
          <Icon name="material-symbols:music-note" class="w-[14px] h-[14px]" />
          <span class="truncate">{{ workLabel }}</span>
          <Icon name="material-symbols:close" class="w-[14px] h-[14px]" />
        </button>
      </div>
      <div
        v-if="tags.length > 0"
        class="flex flex-wrap gap-2 max-h-[120px] overflow-y-auto"
      >
        <button
          v-for="tag in tags"
          :key="tag.id"
          class="tag-chip"
          :class="tagIds.includes(tag.id) ? 'tag-chip-active' : ''"
          :aria-pressed="tagIds.includes(tag.id)"
          @click="toggleTag(tag.id)"
        >
          {{ tag.name }}
        </button>
      </div>
    </div>
  </div>
</template>

<style lang="css" scoped>
.filter-panel {
  @apply mb-2 rounded-sm bg-white;
}

.filter-count {
  @apply min-w-[18px] rounded-full bg-[#d86b98] px-1 text-xs leading-[18px] text-white;
}

.tag-chip {
  @apply shrink-0 text-nowrap rounded-full border border-[#d86b98] bg-white px-3 py-[2px] text-sm text-[#d86b98];
  transition: background-color 0.2s ease;
}

.tag-chip:hover {
  @apply bg-[#ffd8dd];
}

.tag-chip-active,
.tag-chip-active:hover {
  @apply bg-[#d86b98] text-white;
}

.work-chip {
  @apply flex items-center gap-1;
}

.keyword-box {
  @apply flex items-center gap-1 rounded-sm border border-gray-300 px-2 h-[32px];
}

.keyword-box:focus-within {
  @apply border-[#d86b98];
}

.keyword-input {
  @apply flex-1 min-w-0 bg-transparent text-sm outline-none;
}

/* 独自の消去ボタンを出すので、ブラウザ標準のものは隠す */
.keyword-input::-webkit-search-cancel-button {
  -webkit-appearance: none;
}

.no-scrollbar {
  scrollbar-width: none;
}
</style>
