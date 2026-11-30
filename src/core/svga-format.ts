// Static local SVGA reader. Field numbers follow SVGA-Format/proto/svga.proto.
// https://github.com/svga/SVGA-Format/blob/master/proto/svga.proto
// No runtime code generation, eval, network fetch, or archive extraction.
import { prepareSvga, validateSvgaMetadata } from './svga';

export type Matrix = [number, number, number, number, number, number];
export type Color = [number, number, number, number];
export interface ShapeStyle {
  fill?: Color; stroke?: Color; width: number; cap: CanvasLineCap; join: CanvasLineJoin;
  miter: number; dash: number[]; offset: number;
}
export interface Shape {
  type: 'path' | 'rect' | 'ellipse' | 'keep';
  path?: string; geometry?: number[]; transform: Matrix; style: ShapeStyle;
}
export interface Frame {
  alpha: number; layout: [number, number, number, number]; transform: Matrix; clip: string; shapes: Shape[];
}
export interface Sprite { imageKey: string; matteKey: string; frames: Frame[] }
export interface EmbeddedImage { key: string; bytes: Uint8Array; mime: string }
export interface SvgaMovie {
  version: string; videoSize: {width: number; height: number}; FPS: number; frames: number;
  sprites: Sprite[]; images: EmbeddedImage[]; warnings: string[];
}
const identity = (): Matrix => [1, 0, 0, 1, 0, 0];
const utf8 = new TextDecoder('utf-8', { fatal: true });
type Field = { id: number; wire: number; value: number | Uint8Array };

// Read only the actual field bytes. Unknown fields are skipped safely;
// length-delimited messages are bounded by their parent, not by advertised sizes.
function* fields(data: Uint8Array): Generator<Field> {
  let pos = 0;
  function take(size: number): Uint8Array {
    if (!Number.isSafeInteger(size) || size < 0 || size > data.length - pos) throw Error('SVGA Protobuf 字段截断或长度无效。');
    const part = data.subarray(pos, pos + size); pos += size; return part;
  }
  function varint(): number {
    let value = 0, factor = 1;
    for (let i = 0; i < 10; i++) {
      const b = take(1)[0]!;
      if (i === 9 && b > 1) throw Error('SVGA Protobuf 整数无效。');
      value += (b & 127) * factor;
      if (!(b & 128)) return value;
      factor *= 128;
    }
    throw Error('SVGA Protobuf 整数过长。');
  }
  while (pos < data.length) {
    const tag = varint(), id = Math.floor(tag / 8), wire = tag % 8;
    if (!Number.isSafeInteger(tag) || id < 1 || id > 0x1fffffff) throw Error('SVGA Protobuf 字段标识无效。');
    if (wire === 0) yield { id, wire, value: varint() };
    else if (wire === 2) yield { id, wire, value: take(varint()) };
    else if (wire === 5) { const b = take(4); yield { id, wire, value: new DataView(b.buffer, b.byteOffset, 4).getFloat32(0, true) }; }
    else if (wire === 1) yield { id, wire, value: take(8) };
    else throw Error('SVGA Protobuf 字段类型不支持。');
  }
}
function bytes(f: Field): Uint8Array {
  if (f.wire !== 2 || !(f.value instanceof Uint8Array)) throw Error('SVGA Protobuf 消息类型无效。');
  return f.value;
}
function text(f: Field) { return utf8.decode(bytes(f)); }
function num(f: Field, wire = 5): number {
  if (f.wire !== wire || typeof f.value !== 'number' || !Number.isFinite(f.value)) throw Error('SVGA Protobuf 数值无效。');
  return f.value;
}
function floats(data: Uint8Array, defaults: number[]): number[] {
  for (const f of fields(data)) if (f.id <= defaults.length) defaults[f.id - 1] = num(f);
  return defaults;
}
const styleDefaults = (): ShapeStyle => ({width: 0, cap: 'butt', join: 'miter', miter: 4, dash: [], offset: 0});
function styleProto(data: Uint8Array): ShapeStyle {
  const s = styleDefaults(); let dash = 0, gap = 0;
  for (const f of fields(data)) {
    switch (f.id) {
      case 1: s.fill = floats(bytes(f), [0,0,0,0]) as Color; break;
      case 2: s.stroke = floats(bytes(f), [0,0,0,0]) as Color; break;
      case 3: s.width = num(f); break;
      case 4: s.cap = (['butt','round','square'] as const)[num(f,0)] ?? 'butt'; break;
      case 5: s.join = (['miter','round','bevel'] as const)[num(f,0)] ?? 'miter'; break;
      case 6: s.miter = num(f) || 4; break;
      case 7: dash = num(f); break;
      case 8: gap = num(f); break;
      case 9: s.offset = num(f); break;
    }
  }
  if (dash > 0 || gap > 0) s.dash = [Math.max(0,dash),Math.max(0,gap)];
  return s;
}
function shapeProto(data: Uint8Array): Shape {
  const shape: Shape = {type:'path', transform:identity(), style:styleDefaults()};
  for (const f of fields(data)) {
    switch (f.id) {
      case 1: shape.type = (['path','rect','ellipse','keep'] as const)[num(f,0)] ?? 'path'; break;
      case 2: for (const a of fields(bytes(f))) if (a.id === 1) shape.path = text(a); break;
      case 3: shape.geometry = floats(bytes(f), [0,0,0,0,0]); break;
      case 4: shape.geometry = floats(bytes(f), [0,0,0,0]); break;
      case 10: shape.style = styleProto(bytes(f)); break;
      case 11: shape.transform = floats(bytes(f), identity()) as Matrix; break;
    }
  }
  return shape;
}
const emptyFrame = (): Frame => ({alpha:0, layout:[0,0,0,0], transform:identity(), clip:'', shapes:[]});
function frameProto(data: Uint8Array): Frame {
  const frame = emptyFrame();
  for (const f of fields(data)) {
    switch(f.id) {
      case 1: frame.alpha = num(f); break;
      case 2: frame.layout = floats(bytes(f), [0,0,0,0]) as Frame['layout']; break;
      case 3: frame.transform = floats(bytes(f), identity()) as Matrix; break;
      case 4: frame.clip = text(f); break;
      case 5: frame.shapes.push(shapeProto(bytes(f))); break;
    }
  }
  return frame;
}
function spriteProto(data: Uint8Array): Sprite {
  const sprite: Sprite = {imageKey:'', matteKey:'', frames:[]};
  for (const f of fields(data)) {
    if (f.id === 1) sprite.imageKey = text(f);
    else if (f.id === 2) { if(sprite.frames.length>=3600)throw Error('SVGA 图层帧数超出安全范围。');sprite.frames.push(frameProto(bytes(f))); }
    else if (f.id === 3) sprite.matteKey = text(f);
  }
  return sprite;
}
const emptyMovie = (): SvgaMovie => ({version:'2.0',videoSize:{width:0,height:0},FPS:20,frames:0,sprites:[],images:[],warnings:[]});
function movieProto(data: Uint8Array) {
  const movie = emptyMovie(), imageData = new Map<string,Uint8Array>(), audios = new Set<string>();
  for (const f of fields(data)) {
    switch (f.id) {
      case 1: movie.version = text(f) || movie.version; break;
      case 2:
        for (const p of fields(bytes(f))) {
          if(p.id === 1) movie.videoSize.width = num(p);
          else if(p.id === 2) movie.videoSize.height = num(p);
          else if(p.id === 3) movie.FPS = num(p,0) || 20;
          else if(p.id === 4) movie.frames = num(p,0);
        }
        break;
      case 3: {
        let key = '', value = new Uint8Array(0) as Uint8Array;
        for (const p of fields(bytes(f))) { if(p.id===1) key=text(p); else if(p.id===2) value=bytes(p); }
        if (key) imageData.set(key,value);
        break;
      }
      case 4: if(movie.sprites.length>=512)throw Error('SVGA 图层数量超出安全范围。');movie.sprites.push(spriteProto(bytes(f))); break;
      case 5: for(const p of fields(bytes(f))) if(p.id===1) audios.add(text(p)); break;
    }
  }
  return {movie,imageData,audios};
}
function object(v: unknown): Record<string,unknown> { return v && typeof v==='object' && !Array.isArray(v) ? v as Record<string,unknown> : {}; }
function finite(v: unknown, fallback=0): number {
  if (v === undefined || v === null) return fallback;
  const n=typeof v==='number'||typeof v==='string'?Number(v):NaN;
  if(!Number.isFinite(n)) throw Error('SVGA 动画包含无效数值。');
  return n;
}
function string(v: unknown): string { return typeof v==='string' ? v : ''; }
function matrix(v: unknown): Matrix {
  const m=object(v);return [finite(m.a,1),finite(m.b),finite(m.c),finite(m.d,1),finite(m.tx),finite(m.ty)];
}
function rgba(v: unknown): Color | undefined {
  if(v===undefined||v===null)return undefined;
  const c=object(v), a=Array.isArray(v)?v:[c.r,c.g,c.b,c.a];
  return [finite(a[0]),finite(a[1]),finite(a[2]),finite(a[3],1)];
}
function jsonStyle(v: unknown): ShapeStyle {
  const s=object(v), d=styleDefaults();
  d.fill=rgba(s.fill);d.stroke=rgba(s.stroke);d.width=finite(s.strokeWidth);d.miter=finite(s.miterLimit,4)||4;
  d.cap=typeof s.lineCap==='string'&&['butt','round','square'].includes(s.lineCap)?s.lineCap as CanvasLineCap: (['butt','round','square'] as const)[finite(s.lineCap)]??'butt';
  d.join=typeof s.lineJoin==='string'&&['miter','round','bevel'].includes(s.lineJoin)?s.lineJoin as CanvasLineJoin: (['miter','round','bevel'] as const)[finite(s.lineJoin)]??'miter';
  if(Array.isArray(s.lineDash))d.dash=s.lineDash.map(x=>Math.max(0,finite(x)));
  else if(s.lineDashI||s.lineDashII)d.dash=[Math.max(0,finite(s.lineDashI)),Math.max(0,finite(s.lineDashII))];
  d.offset=finite(s.lineDashIII);return d;
}
function jsonShape(v: unknown): Shape {
  const s=object(v);
  const type=typeof s.type==='string'?s.type: (['shape','rect','ellipse','keep'] as const)[finite(s.type)]??'shape';
  const a=object(s.args??s.pathArgs??s[type]);
  const shape:Shape={type:type==='rect'||type==='ellipse'||type==='keep'?type:'path',transform:matrix(s.transform),style:jsonStyle(s.styles)};
  if(shape.type==='path')shape.path=string(a.d);
  if(shape.type==='rect')shape.geometry=[finite(a.x),finite(a.y),finite(a.width),finite(a.height),finite(a.cornerRadius)];
  if(shape.type==='ellipse')shape.geometry=[finite(a.x),finite(a.y),finite(a.radiusX),finite(a.radiusY)];
  return shape;
}
function movieJson(data:Uint8Array) {
  const spec=object(JSON.parse(utf8.decode(data))), p=object(spec.movie), box=object(p.viewBox), movie=emptyMovie();
  movie.version=string(spec.version)||string(spec.ver)||'1.x';
  movie.videoSize={width:finite(box.width),height:finite(box.height)};
  movie.FPS=finite(p.fps,20)||20;movie.frames=finite(p.frames);
  if(!Array.isArray(spec.sprites))throw Error('SVGA 1.x 缺少图层。');
  movie.sprites=spec.sprites.map(value=>{
    const s=object(value);
    return {imageKey:string(s.imageKey),matteKey:string(s.matteKey),frames:Array.isArray(s.frames)?s.frames.map(value=>{
      const f=object(value), l=object(f.layout);
      return {alpha:finite(f.alpha),layout:[finite(l.x),finite(l.y),finite(l.width),finite(l.height)] as Frame['layout'],transform:matrix(f.transform),clip:string(f.clipPath),shapes:Array.isArray(f.shapes)?f.shapes.map(jsonShape):[]};
    }):[]};
  });
  const imageData=new Map<string,Uint8Array>();
  for(const [key,value] of Object.entries(object(spec.images)))imageData.set(key,new TextEncoder().encode(string(value)||key+'.png'));
  const audios=new Set<string>();
  if(Array.isArray(spec.audios))for(const a of spec.audios)audios.add(string(object(a).audioKey));
  return {movie,imageData,audios};
}
function imageMime(b:Uint8Array):string {
  if(b.length>=24&&[137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n))return 'image/png';
  if(b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
  if(b.length>=16&&String.fromCharCode(...b.subarray(0,4))==='RIFF'&&String.fromCharCode(...b.subarray(8,12))==='WEBP')return 'image/webp';
  return '';
}
function audio(b:Uint8Array) {
  return (b.length>=3&&b[0]===73&&b[1]===68&&b[2]===51)||(b.length>=2&&b[0]===255&&(b[1]!&224)===224)||
    (b.length>=12&&String.fromCharCode(...b.subarray(8,12))==='WAVE')||(b.length>=12&&String.fromCharCode(...b.subarray(4,8))==='ftyp')||(b.length>=4&&String.fromCharCode(...b.subarray(0,4))==='OggS');
}
function archiveImage(files:Record<string,Uint8Array>|undefined,key:string,value:Uint8Array):Uint8Array {
  if(imageMime(value)||!files)return value;
  let name='';try{name=utf8.decode(value);}catch{/* binary data */}
  const plain=key.replace(/\.matte$/,'');
  // Older exporters map a layer name to an extensionless texture filename.
  for(const candidate of [name,key,plain])if(candidate){
    const image=files[candidate]??files[candidate+'.png']??files[candidate+'.jpg']??files[candidate+'.jpeg']??files[candidate+'.webp'];
    if(image)return image;
  }
  return value;
}
export function parseSvga(input:Uint8Array):SvgaMovie {
  const prepared=prepareSvga(input), files=prepared.files;
  const {movie,imageData,audios}=files
    ? files['movie.binary']?movieProto(files['movie.binary']):movieJson(files['movie.spec']!)
    : movieProto(prepared.payload!);
  validateSvgaMetadata(movie);
  // Resolve "keep" within each sprite, never across sprite boundaries.
  for(const sprite of movie.sprites) {
    let previous:Shape[]=[];
    for(const frame of sprite.frames) {
      frame.alpha=Math.min(1,Math.max(0,frame.alpha));
      if(frame.shapes[0]?.type==='keep')frame.shapes=previous;
      else previous=frame.shapes;
    }
  }
  let skippedAudio=audios.size>0;
  const referenced = new Set(movie.sprites.flatMap(s=>[s.imageKey,s.imageKey.replace(/\.matte$/,'')]));
  for(const [key,raw] of imageData) {
    if(audios.has(key)){skippedAudio=true;continue;}
    const b=archiveImage(files,key,raw),mime=imageMime(b);
    if(!mime) {
      if(audio(b)||(!referenced.has(key)&&/^audio/i.test(key))){skippedAudio=true;continue;}
      if(!referenced.has(key))continue;
      throw Error('SVGA 内嵌图片 "'+key+'" 格式无效或不受支持。');
    }
    if(mime==='image/png'){
      const view=new DataView(b.buffer,b.byteOffset,b.byteLength),w=view.getUint32(16),h=view.getUint32(20);
      if(!w||!h||w>4096||h>4096||w*h>8_388_608)throw Error('SVGA 内嵌图片 "'+key+'" 尺寸超出安全范围。');
    }
    movie.images.push({key,bytes:b.slice(),mime});
  }
  // Some ZIP variants omit an images map and reference archive filenames.
  if(files)for(const key of referenced)if(key&&!key.endsWith('.vector')&&!movie.images.some(i=>i.key===key)){
    const b=archiveImage(files,key,new Uint8Array(0)), mime=imageMime(b);
    if(mime)movie.images.push({key,bytes:b.slice(),mime});
  }
  if(skippedAudio)movie.warnings.push('已跳过内嵌音频；动画可正常预览。');
  for(const s of movie.sprites)if(s.imageKey&&!s.imageKey.endsWith('.vector')&&!movie.images.some(i=>i.key===s.imageKey||i.key===s.imageKey.replace(/\.matte$/,''))&&!s.frames.some(f=>f.shapes.length)){
    movie.warnings.push('未找到图层 "'+s.imageKey+'" 的内嵌图片。');
  }
  return movie;
}
