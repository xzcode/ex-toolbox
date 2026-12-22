<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ChevronLeft, ChevronRight, Plus, X } from '@lucide/vue';
import { getTool } from '../core/catalog';
import { t } from '../i18n';
import ToolIcon from './ToolIcon.vue';
import type { useWorkspace } from '../composables/useWorkspace';

const props = defineProps<{ workspace: ReturnType<typeof useWorkspace> }>();
const emit = defineEmits<{
  (e: 'select-tool', id: string): void;
  (e: 'close-tool', id: string): void;
  (e: 'open-search'): void;
}>();
const { openTools, toolId, state, jobs, batchJobs, binaryJobs } = props.workspace;
const strip = ref<HTMLElement>();
const canScrollLeft = ref(false);
const canScrollRight = ref(false);
const groups = computed(() => {
  const busy = new Set([...jobs.value, ...batchJobs.value, ...binaryJobs.value]);
  const details = new Map<string, boolean>();
  for (const tab of state.value.tabs) {
    details.set(tab.toolId, (details.get(tab.toolId) ?? false) || busy.has(tab.id));
  }
  return openTools.value.map(id => ({
    id, name: t(getTool(id)?.name ?? id), busy: details.get(id) ?? false,
  }));
});
function measure() {
  const el = strip.value;
  if (!el) return;
  canScrollLeft.value = el.scrollLeft > 1;
  canScrollRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
}
function revealSelected() {
  const el = strip.value;
  const tab = el?.querySelector<HTMLElement>('.opened-tool.active');
  if (el && tab) {
    const view = el.getBoundingClientRect(), rect = tab.getBoundingClientRect();
    if (rect.left < view.left) el.scrollLeft += rect.left - view.left;
    else if (rect.right > view.right) el.scrollLeft += rect.right - view.right;
  }
  measure();
}
watch([toolId, () => groups.value.map(g => g.id + ':' + g.name).join('|')], async () => { await nextTick(); revealSelected(); }, { flush: 'post' });
let observer: ResizeObserver | undefined;
onMounted(() => {
  if (strip.value) { observer = new ResizeObserver(measure); observer.observe(strip.value); }
  revealSelected();
});
onBeforeUnmount(() => observer?.disconnect());
function scroll(direction: number) {
  if (strip.value) strip.value.scrollLeft += direction * Math.max(100, strip.value.clientWidth * .75);
}
function wheel(event: WheelEvent) {
  const el = strip.value;
  if (!el || el.scrollWidth <= el.clientWidth || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
  event.preventDefault();
  el.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientWidth : 1);
}
function focusTab(id: string) {
  void nextTick(() => strip.value?.querySelector<HTMLElement>('[data-tool-tab="'+id+'"]')?.focus());
}
function keydown(event: KeyboardEvent, id: string) {
  const ids = openTools.value;
  const index = ids.indexOf(id);
  let target: string | undefined;
  if (event.key === 'ArrowRight') target = ids[(index + 1) % ids.length];
  else if (event.key === 'ArrowLeft') target = ids[(index + ids.length - 1) % ids.length];
  else if (event.key === 'Home') target = ids[0];
  else if (event.key === 'End') target = ids.at(-1);
  else if (event.key === 'Delete' && ids.length > 1) {
    event.preventDefault();
    emit('close-tool', id);
    focusTab(ids[index + 1] ?? ids[index - 1]!);
    return;
  }
  if (!target) return;
  event.preventDefault();
  emit('select-tool', target);
  focusTab(target);
}
</script>

<template>
  <div class="opened-tools-bar">
    <button v-if="canScrollLeft || canScrollRight" class="icon-button tool-scroll-button" type="button"
      :aria-label="t('向左滚动工具标签')" :disabled="!canScrollLeft" @click="scroll(-1)"><ChevronLeft :size="15" /></button>
    <div ref="strip" class="opened-tools-strip" role="tablist" :aria-label="t('已打开的工具')" @scroll.passive="measure" @wheel="wheel">
      <div v-for="group in groups" :key="group.id" class="opened-tool" :class="{ active: toolId === group.id }">
        <button type="button" role="tab" :data-tool-tab="group.id" :aria-selected="toolId === group.id"
          :tabindex="toolId === group.id ? 0 : -1" :title="group.name"
          @click="emit('select-tool', group.id)" @keydown="keydown($event, group.id)">
          <ToolIcon :id="group.id" :size="15" />
          <span class="opened-tool-name">{{ group.name }}</span>
          <span v-if="group.busy" class="tool-running-dot" :aria-label="t('正在处理')"></span>
        </button>
        <button v-if="groups.length > 1" type="button" class="opened-tool-close"
          :title="t('关闭工具并保留工作台历史')" :aria-label="t('关闭工具 {0}',group.name)"
          @click.stop="emit('close-tool',group.id)"><X :size="13" /></button>
      </div>
    </div>
    <button v-if="canScrollLeft || canScrollRight" class="icon-button tool-scroll-button" type="button"
      :aria-label="t('向右滚动工具标签')" :disabled="!canScrollRight" @click="scroll(1)"><ChevronRight :size="15" /></button>
    <button class="icon-button tab-add-button opened-tool-add" type="button" :aria-label="t('打开其他工具')" :title="t('打开其他工具')" @click="emit('open-search')"><Plus :size="17" /></button>
  </div>
</template>

<style scoped>
.opened-tools-bar { display:flex; flex:1; min-width:0; align-items:center; gap:3px; user-select:none; }
.opened-tools-strip { min-width:0; flex:0 1 auto; display:flex; gap:3px; align-items:stretch; overflow-x:auto; overflow-y:hidden; scrollbar-width:none; padding:3px 1px; }
.opened-tools-strip::-webkit-scrollbar { display:none; }
.opened-tool { display:flex; flex:0 0 auto; align-items:center; max-width:230px; border:1px solid transparent; border-radius:6px; color:var(--secondary); }
.opened-tool:hover { background:var(--hover); color:var(--text); }
.opened-tool.active { background:var(--accent-soft); border-color:color-mix(in srgb,var(--accent) 42%,var(--border)); color:var(--accent); box-shadow:inset 0 -2px var(--accent); }
.opened-tool > button[role=tab] { min-width:0; min-height:29px; padding:0 9px; gap:6px; justify-content:flex-start; font-size:12px; white-space:nowrap; }
.opened-tool.active > button[role=tab] { font-weight:650; }
.opened-tool > button[role=tab] > svg { flex-shrink:0; }
.opened-tool-name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.opened-tool-close { width:23px; height:25px; flex-shrink:0; margin-right:3px; border-radius:4px; color:var(--muted); }
.opened-tool-close:hover { background:var(--danger-soft); color:var(--danger); }
.opened-tool > button:focus-visible,.tool-scroll-button:focus-visible,.opened-tool-add:focus-visible { outline:2px solid var(--accent); outline-offset:-2px; }
.tool-scroll-button { width:23px; height:28px; }
.tool-scroll-button:disabled { opacity:.35; }
.opened-tool-add { margin-right:auto; }
.tool-running-dot { flex:0 0 6px; height:6px; background:var(--accent); border-radius:50%; }
</style>
