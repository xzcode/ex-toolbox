import type { Frame, Shape, ShapeStyle, Sprite, SvgaMovie } from './svga-format';

type Bitmap = HTMLImageElement;
const color = (c: [number,number,number,number]) =>
  'rgba('+c.slice(0,3).map(v=>Math.round(Math.max(0,Math.min(1,v))*255)).join(',')+','+Math.max(0,Math.min(1,c[3]))+')';
const reset = (ctx:CanvasRenderingContext2D) => {
  ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
};
function context(canvas: HTMLCanvasElement) {
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('当前环境无法初始化 SVGA Canvas 2D。');
  return ctx;
}
function pathFor(shape:Shape):Path2D|null {
  if(shape.type==='path')return shape.path?new Path2D(shape.path):null;
  const g=shape.geometry;
  if(!g)return null;
  const path=new Path2D();
  if(shape.type==='ellipse'){
    path.ellipse(g[0]!,g[1]!,Math.abs(g[2]!),Math.abs(g[3]!),0,0,Math.PI*2);
  }else if(shape.type==='rect'){
    const [x,y,w,h,r=0]=g as [number,number,number,number,number?];
    const radius=Math.max(0,Math.min(r,Math.abs(w)/2,Math.abs(h)/2));
    if(!radius)path.rect(x,y,w,h);
    else {
      // roundRect is not available in older Safari/WKWebView.
      const left=Math.min(x,x+w),right=Math.max(x,x+w),top=Math.min(y,y+h),bottom=Math.max(y,y+h);
      path.moveTo(left+radius,top);path.arcTo(right,top,right,bottom,radius);
      path.arcTo(right,bottom,left,bottom,radius);path.arcTo(left,bottom,left,top,radius);
      path.arcTo(left,top,right,top,radius);path.closePath();
    }
  }else return null;
  return path;
}
function paint(ctx:CanvasRenderingContext2D,path:Path2D,s:ShapeStyle){
  if(s.fill){ctx.fillStyle=color(s.fill);ctx.fill(path);}
  if(s.stroke&&s.width>0){
    ctx.strokeStyle=color(s.stroke);ctx.lineWidth=s.width;ctx.lineCap=s.cap;ctx.lineJoin=s.join;
    ctx.miterLimit=s.miter>0?s.miter:4;ctx.setLineDash(s.dash);ctx.lineDashOffset=s.offset;ctx.stroke(path);
  }
}
export class SvgaRenderer {
  private readonly bitmaps=new Map<string,Bitmap>();
  private readonly paths=new WeakMap<Shape,Path2D|null>();
  private readonly clips=new Map<string,Path2D>();
  private readonly ctx:CanvasRenderingContext2D;
  private group?:CanvasRenderingContext2D;
  private mask?:CanvasRenderingContext2D;
  private disposed=false;
  private cancelImages=new Set<()=>void>();
  constructor(canvas:HTMLCanvasElement,readonly movie:SvgaMovie){
    canvas.width=Math.ceil(movie.videoSize.width);canvas.height=Math.ceil(movie.videoSize.height);
    this.ctx=context(canvas);
  }
  async initialize(onProgress:(loaded:number,total:number)=>void){
    const total=this.movie.images.length;
    let loaded=0;onProgress(0,total);
    // Decode each embedded raster with the WebView's image decoder. No URLs
    // from the input are fetched, and failures reject rather than hang forever.
    for(const entry of this.movie.images){
      if(this.disposed)throw Error('预览已取消。');
      const url=URL.createObjectURL(new Blob([Uint8Array.from(entry.bytes)],{type:entry.mime}));
      const image=new Image();
      await new Promise<void>((resolve,reject)=>{
        const finish=(error?:Error)=>{
          image.onload=null;image.onerror=null;URL.revokeObjectURL(url);this.cancelImages.delete(cancel);
          if(error)reject(error);else resolve();
        };
        const cancel=()=>{finish(Error('预览已取消。'));image.removeAttribute('src');};
        this.cancelImages.add(cancel);
        image.onload=()=>finish();
        image.onerror=()=>finish(Error('SVGA 内嵌图片 "'+entry.key+'" 无法解码。'));
        image.src=url;
      });
      if(this.disposed)throw Error('预览已取消。');
      const w=image.naturalWidth,h=image.naturalHeight;
      if(!w||!h||w>4096||h>4096||w*h>8_388_608)throw Error('SVGA 内嵌图片 "'+entry.key+'" 尺寸超出安全范围。');
      this.bitmaps.set(entry.key,image);
      onProgress(++loaded,total);
    }
    this.draw(0);
  }
  private drawFrame(ctx:CanvasRenderingContext2D,sprite:Sprite,frame:Frame|undefined){
    if(!frame||frame.alpha<=0)return;
    ctx.save();
    try{
      ctx.globalAlpha=frame.alpha;
      ctx.transform(...frame.transform);
      if(frame.clip){
        let clip=this.clips.get(frame.clip);
        if(!clip){clip=new Path2D(frame.clip);this.clips.set(frame.clip,clip);}
        ctx.clip(clip);
      }
      const bitmap=this.bitmaps.get(sprite.imageKey)??this.bitmaps.get(sprite.imageKey.replace(/\.matte$/,''));
      if(bitmap){
        // SVGA stores sprite-local bitmap coordinates and scales via matrix.
        ctx.drawImage(bitmap,0,0);
      }
      for(const shape of frame.shapes){
        let path=this.paths.get(shape);
        if(path===undefined){path=pathFor(shape);this.paths.set(shape,path);}
        if(!path)continue;
        ctx.save();try{ctx.transform(...shape.transform);paint(ctx,path,shape.style);}finally{ctx.restore();}
      }
    }finally{ctx.restore();}
  }
  private layerBuffer():CanvasRenderingContext2D {
    const canvas=document.createElement('canvas');
    canvas.width=this.ctx.canvas.width;canvas.height=this.ctx.canvas.height;
    return context(canvas);
  }
  draw(index:number){
    if(this.disposed)return;
    const ctx=this.ctx, sprites=this.movie.sprites, masks=new Map(sprites.filter(s=>s.imageKey.endsWith('.matte')).map(s=>[s.imageKey,s]));
    reset(ctx);
    let i=0;
    while(i<sprites.length){
      const sprite=sprites[i++]!;
      if(sprite.imageKey.endsWith('.matte'))continue;
      if(!sprite.matteKey){this.drawFrame(ctx,sprite,sprite.frames[index]);continue;}
      const matte=masks.get(sprite.matteKey)??masks.get(sprite.matteKey+'.matte');
      if(!matte){this.drawFrame(ctx,sprite,sprite.frames[index]);continue;}
      const group=this.group??=this.layerBuffer(), mask=this.mask??=this.layerBuffer();
      reset(group);reset(mask);
      this.drawFrame(group,sprite,sprite.frames[index]);
      // Adjacent layers with the same matte form one composited group.
      while(i<sprites.length&&sprites[i]!.matteKey===sprite.matteKey){
        const next=sprites[i++]!;
        if(!next.imageKey.endsWith('.matte'))this.drawFrame(group,next,next.frames[index]);
      }
      this.drawFrame(mask,matte,matte.frames[index]);
      group.globalCompositeOperation='destination-in';
      group.drawImage(mask.canvas,0,0);
      group.globalCompositeOperation='source-over';
      ctx.drawImage(group.canvas,0,0);
    }
  }
  destroy(){
    if(this.disposed)return;this.disposed=true;
    for(const cancel of [...this.cancelImages])cancel();
    this.bitmaps.clear();this.clips.clear();
    if(this.group)this.group.canvas.width=0;
    if(this.mask)this.mask.canvas.width=0;
    this.group=undefined;this.mask=undefined;
    reset(this.ctx);
  }
}
