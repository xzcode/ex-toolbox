import {describe,expect,it} from 'vitest';
import {parseSvga} from '../src/core/svga-format';
import {legacySvga,modernSvga,complexSvga,renamedLegacySvga} from './fixtures/svga';
import {zipSync,unzlibSync,zlibSync} from 'fflate';
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

describe('CSP-compatible static SVGA reader',()=>{
  it('decodes ZIP and zlib/protobuf without dynamic code generation',()=>{
    for(const bytes of [legacySvga(),modernSvga(),renamedLegacySvga()]){
      const v=parseSvga(bytes);
      expect(v.videoSize).toEqual({width:64,height:48});
      expect(v.frames).toBe(2);expect(v.FPS).toBe(12);
      expect(v.images[0]?.mime).toBe('image/png');expect(v.sprites[0]?.frames[1]?.transform[4]).toBe(10);
    }
  });
  it('supports ZIP movie.binary and embedded protobuf images',()=>{
    const v=parseSvga(zipSync({'movie.binary':unzlibSync(modernSvga())}));
    expect(v.images[0]?.key).toBe('pixel');expect(v.frames).toBe(2);
  });
  it('skips embedded audio and preserves matte and per-sprite KEEP shapes',()=>{
    const v=parseSvga(complexSvga());
    expect(v.images.map(i=>i.key)).toEqual(['pixel']);
    expect(v.warnings).toContain('已跳过内嵌音频；动画可正常预览。');
    expect(v.sprites[1]?.matteKey).toBe('mask.matte');
    expect(v.sprites[0]?.frames[1]?.shapes[0]?.geometry).toEqual([0,0,1,2,0]);
    expect(v.sprites[2]?.frames[1]?.shapes[0]?.style.fill).toEqual([0,0,1,1]);
  });
  it('reports truncated protobuf immediately instead of hanging',()=>{
    expect(()=>parseSvga(zlibSync(new Uint8Array([10,99,65])))).toThrow(/截断|长度/);
  });
  const sampleDir=process.env.TOOLBOX_SVGA_SAMPLE_DIR;
  if(sampleDir)for(const file of readdirSync(sampleDir).filter(f=>f.endsWith('.svga'))){
    it('parses upstream sample '+file,()=>{
      const v=parseSvga(readFileSync(join(sampleDir,file)));
      expect(v.videoSize.width).toBeGreaterThan(0);expect(v.frames).toBeGreaterThan(0);
      console.log(file,v.version,v.videoSize,v.frames,v.images.length,v.warnings.slice(0,3));
    });
  }
});
