<script setup lang="ts">
import { t } from '../i18n';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { FolderOpen, Play, Pause, Square, SkipBack, SkipForward, Trash2, Film, LoaderCircle } from '@lucide/vue';
import type { ToolTab } from '../core/workspace';
import type { ToolResult } from '../core/types';
import { decodeBase64Bytes } from '../core/encoding';
import { validateSvgaMetadata } from '../core/svga';
import { parseSvga } from '../core/svga-format';
import type { SvgaMovie } from '../core/svga-format';
import { SvgaRenderer } from '../core/svga-render';

const props = defineProps<{ tab: ToolTab }>();
const emit = defineEmits<{ (e:'open'):void; (e:'clear'):void; (e:'loaded', tab: ToolTab, value: ToolResult):void }>();
const canvas = ref<HTMLCanvasElement>();
const loading = ref(false), error = ref(''), playing = ref(false), loop = ref(true), frame = ref(0);
const phase = ref(t("正在读取本地动画…")), warnings=ref<string[]>([]);
const background = ref('checker');
const meta = ref<({ format: string; fileBytes: number } & ReturnType<typeof validateSvgaMetadata>) | null>(null);
const duration = computed(() => meta.value ? meta.value.duration.toFixed(2) : '0.00');
let renderer: SvgaRenderer | undefined, worker: Worker | undefined, generation = 0, animation = 0;
let cancelParse: (()=>void)|undefined;
function pause(){
  cancelAnimationFrame(animation);animation=0;playing.value=false;
}
function dispose(){
  pause();cancelParse?.();cancelParse=undefined;worker?.terminate();worker=undefined;
  renderer?.destroy();renderer=undefined;
}
function parseLocal(bytes:Uint8Array):Promise<SvgaMovie>{
  // Use a bundled same-origin module Worker, never Blob workers or eval.
  // Older WebViews may lack module workers; parse the same bounded data locally.
  return new Promise((resolve,reject)=>{
    let local:Worker;
    const fallback=()=>{try { resolve(parseSvga(bytes)); }catch(e){ reject(e); }};
    try{local=new Worker(new URL('../workers/svga.worker.ts',import.meta.url),{type:'module'});}
    catch{fallback();return;}
    worker=local;
    let settled=false;
    const finish=()=>{if(settled)return false;settled=true;local.terminate();if(worker===local){worker=undefined;cancelParse=undefined;}return true;};
    cancelParse=()=>{if(finish())reject(Error(t("预览已取消。")));};
    local.onmessage=(e:MessageEvent<{movie?:SvgaMovie;error?:string}>)=>{
      if(!finish())return;if(e.data.movie)resolve(e.data.movie);else reject(Error(e.data.error||t("SVGA 解析失败。")));
    };
    local.onerror=e=>{e.preventDefault();if(finish())fallback();};
    local.onmessageerror=()=>{if(finish())fallback();};
    try{local.postMessage(bytes);}catch{if(finish())fallback();}
  });
}
function draw(value:number) {
  if(!renderer||!meta.value)return;
  frame.value=Math.min(meta.value.frames-1,Math.max(0,Math.floor(value)));
  renderer.draw(frame.value);
}
function seek(value:number){
  pause();
  try{draw(value);}catch(e){error.value=e instanceof Error?e.message:t("帧定位失败。");}
}
function start(){
  if(!renderer||!meta.value||meta.value.frames<2)return;
  pause();if(frame.value>=meta.value.frames-1)draw(0);
  const started=performance.now(), initial=frame.value, token=generation;
  playing.value=true;
  function tick(now:number){
    if(token!==generation||!playing.value||!meta.value)return;
    const {frames,fps}=meta.value;
    const raw=initial+Math.floor((now-started)*fps/1000);
    try{
      if(!loop.value&&raw>=frames){draw(frames-1);pause();return;}
      const next=raw%frames;
      if(next!==frame.value)draw(next);
      animation=requestAnimationFrame(tick);
    }catch(e){pause();error.value=e instanceof Error?e.message:t("动画渲染失败。");}
  }
  animation=requestAnimationFrame(tick);
}
async function load(){
  const token=++generation, tab=props.tab;
  dispose();loading.value=false;error.value='';meta.value=null;frame.value=0;warnings.value=[];
  if(!tab.input)return;
  loading.value=true;phase.value=t("正在读取并解压本地动画…");
  try{
    const bytes=decodeBase64Bytes(tab.input);
    const movie=await parseLocal(bytes);
    if(token!==generation)return;
    const info=validateSvgaMetadata(movie);
    phase.value=t("正在初始化图片和画布…");
    await nextTick();if(token!==generation||!canvas.value)return;
    const localRenderer=new SvgaRenderer(canvas.value,movie);renderer=localRenderer;
    await localRenderer.initialize((loaded,total)=>{
      if(token===generation)phase.value=t("正在解码内嵌图片 ")+loaded+' / '+total+'…';
    });
    if(token!==generation)return;
    meta.value={...info,format:movie.version,fileBytes:bytes.length};warnings.value=movie.warnings;
    const summary=info.width+' × '+info.height+' · '+info.fps+' FPS · '+info.frames+t(" 帧");
    emit('loaded',tab,{kind:'json',output:JSON.stringify({file:tab.fileName,...meta.value},null,2),summary,warnings:movie.warnings});
    if(info.frames>1)start();
  }catch(e){
    if(token===generation){dispose();meta.value=null;error.value=e instanceof Error?e.message:String(e||t("SVGA 无法解析。"));}
  }finally{if(token===generation)loading.value=false;}
}
function cancelLoad(){generation++;dispose();loading.value=false;meta.value=null;error.value=t("已取消预览，可重新解析。");}
function play(){try{if(playing.value)pause();else start();}catch(e){error.value=e instanceof Error?e.message:t("播放失败。");}}
function stop(){seek(0);}
onMounted(()=>{void load();});
watch(()=>props.tab.input,()=>{void load();},{flush:'post'});
onBeforeUnmount(()=>{generation++;dispose();});
</script>

<template>
  <div class="svga-preview">
    <div class="svga-toolbar"><button class="secondary-button" type="button" @click="emit('open')"><FolderOpen :size="16"/>{{ t("打开 SVGA 文件") }}</button><span class="file-name">{{ tab.fileName || t("未选择文件") }}</span><button v-if="tab.input" type="button" class="small-action" @click="emit('clear')"><Trash2 :size="14"/>{{ t("清空") }}</button></div>
    <div class="svga-layout">
      <div class="svga-stage" :data-background="background">
        <canvas v-show="meta" ref="canvas" :aria-label="t('SVGA 动画画布')"></canvas>
        <div v-if="loading" class="svga-empty"><LoaderCircle :size="30" class="spin"/><strong>{{ phase }}</strong><button type="button" class="secondary-button" @click="cancelLoad">{{ t("取消解析") }}</button></div>
        <div v-else-if="!meta" class="svga-empty"><Film :size="38"/><strong>{{ error ? t("无法预览该文件") : t("打开或拖入 .svga 文件") }}</strong><span>{{ error || t("支持 SVGA 1.x / 2.x · 本地文件") }}</span><button v-if="tab.input" type="button" class="secondary-button" @click="load">{{ t("重新解析") }}</button><button v-else type="button" class="small-action" @click="emit('open')">{{ t("选择本地文件") }}</button></div>
      </div>
      <div class="svga-info">
        <strong>{{ t("动画属性") }}</strong>
        <dl><dt>{{ t("版本") }}</dt><dd>{{ meta?.format ?? '—' }}</dd><dt>{{ t("画布") }}</dt><dd>{{ meta ? meta.width + ' × ' + meta.height + ' px' : '—' }}</dd><dt>{{ t("帧率") }}</dt><dd>{{ meta ? meta.fps + ' FPS' : '—' }}</dd><dt>{{ t("总帧数") }}</dt><dd>{{ meta?.frames ?? '—' }}</dd><dt>{{ t("时长") }}</dt><dd>{{ meta ? duration + ' s' : '—' }}</dd><dt>{{ t("图层") }}</dt><dd>{{ meta?.layers ?? '—' }}</dd><dt>{{ t("文件大小") }}</dt><dd>{{ meta ? (meta.fileBytes / 1024).toFixed(1) + ' KiB' : '—' }}</dd></dl>
        <label>{{ t("背景") }}<select v-model="background" :aria-label="t('预览背景')"><option value="checker">{{ t("透明棋盘格") }}</option><option value="white">{{ t("白色") }}</option><option value="dark">{{ t("深色") }}</option></select></label>
        <label class="loop-control"><input v-model="loop" type="checkbox"/>{{ t("循环播放") }}</label>
        <small>{{ t("仅在设备上处理。当前播放器不支持音频。") }}</small><small v-for="warning in warnings" :key="warning" class="svga-warning">{{ warning }}</small>
      </div>
    </div>
    <div class="svga-controls">
      <button type="button" class="icon-button" :aria-label="t('上一帧')" :disabled="!meta" @click="seek(frame-1)"><SkipBack :size="16"/></button>
      <button type="button" class="primary-button" :aria-label="playing?t('暂停动画'):t('播放动画')" :disabled="!meta" @click="play"><Pause v-if="playing" :size="15"/><Play v-else :size="15"/>{{ playing ? t("暂停") : t("播放") }}</button>
      <button type="button" class="icon-button" :aria-label="t('停止动画')" :disabled="!meta" @click="stop"><Square :size="16"/></button>
      <button type="button" class="icon-button" :aria-label="t('下一帧')" :disabled="!meta" @click="seek(frame+1)"><SkipForward :size="16"/></button>
      <input type="range" :aria-label="t('动画帧进度')" min="0" :max="Math.max(0,(meta?.frames??1)-1)" :value="frame" :disabled="!meta" @input="seek(Number(($event.target as HTMLInputElement).value))"/>
      <span class="frame-label">{{ meta ? frame + 1 : 0 }} / {{ meta?.frames ?? 0 }} {{ t("帧") }}</span>
    </div>
    <p v-if="error && meta" class="svga-error" role="status">{{ error }}</p>
  </div>
</template>
<style scoped>
.svga-toolbar {display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--border)}
.file-name {flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--secondary);font-size:12px}
.svga-layout {display:grid;grid-template-columns:minmax(0,1fr) 205px;min-height:360px}
.svga-stage {position:relative;min-height:360px;display:flex;align-items:center;justify-content:center;overflow:hidden;background-color:#eee;background-image:conic-gradient(#d5d5d5 25%,#eee 0 50%,#d5d5d5 0 75%,#eee 0);background-size:20px 20px}
.svga-stage[data-background=white]{background:#fff}.svga-stage[data-background=dark]{background:#25272b}
.svga-stage canvas{display:block;max-width:100%;max-height:500px;object-fit:contain}
.svga-empty {display:flex;flex-direction:column;align-items:center;gap:12px;padding:24px;background:var(--surface);border:1px solid var(--border);border-radius:10px;color:var(--secondary);max-width:85%;text-align:center}
.svga-empty strong{color:var(--text)}.svga-empty span{font-size:12px;overflow-wrap:anywhere}
.svga-info{padding:16px;border-left:1px solid var(--border);display:flex;flex-direction:column;gap:12px}
.svga-info dl{display:grid;grid-template-columns:1fr auto;gap:10px 6px;margin:0;font-size:12px}.svga-info dt{color:var(--secondary)}.svga-info dd{margin:0;text-align:right;overflow-wrap:anywhere}
.svga-info label:not(.loop-control){display:flex;align-items:center;justify-content:space-between;gap:5px;font-size:12px}
.svga-info select{border:1px solid var(--border);border-radius:5px;padding:5px;background:var(--input);color:var(--text);max-width:130px}
.loop-control{display:flex;align-items:center;gap:6px;font-size:12px}.svga-info small{color:var(--muted);line-height:1.6}.svga-info .svga-warning{color:var(--warning);overflow-wrap:anywhere}
.svga-controls{display:flex;align-items:center;gap:8px;padding:12px 15px;border-top:1px solid var(--border)}.svga-controls input[type=range]{flex:1;min-width:50px}.frame-label{white-space:nowrap;font-size:12px;color:var(--secondary)}.svga-error{padding:0 16px;color:var(--danger)}
@media(max-width:750px){.svga-layout{grid-template-columns:1fr}.svga-info{border-left:0;border-top:1px solid var(--border)}}
</style>
