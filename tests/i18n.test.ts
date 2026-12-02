import { afterEach, describe, expect, it } from 'vitest';
import { tools, defaultOptions } from '../src/core/catalog';
import { activeLocale, displayTabName, isLanguageChoice, localeCodes, localizeTool, resolveLocale, setLanguage, translate } from '../src/i18n';
import native from '../src/i18n/native.json';

afterEach(()=>setLanguage('zh-CN'));
describe('M10 interface locale contract',()=>{
 it('follows preferred locale including scripts, regions and unsupported fallbacks',()=>{
   expect(resolveLocale('system',['zh-HK'])).toBe('zh-TW');
   expect(resolveLocale('system',['zh-Hans-SG'])).toBe('zh-CN');
   expect(resolveLocale('system',['pt-BR'])).toBe('pt');
   expect(resolveLocale('system',['ms-MY'])).toBe('ms');
   expect(resolveLocale('system',['xx-XX','ja-JP'])).toBe('ja');
   expect(resolveLocale('system',['xx-XX'])).toBe('en');
   expect(resolveLocale('de',['zh-CN'])).toBe('de');
   expect(isLanguageChoice('../en')).toBe(false);
   expect(isLanguageChoice('system')).toBe(true);
 });
 it('formats placeholders and safely falls back for missing or prototype keys',()=>{
   expect(translate('en','已导出 {0} 个结果文件。',3)).toBe('Exported 3 result files.');
   expect(translate('zh-CN','已导出 {0} 个结果文件。',3)).toBe('已导出 3 个结果文件。');
   expect(translate('ja','校验银行卡')).toBe('Validate card');
   expect(translate('en','__proto__')).toBe('__proto__');
   expect(translate('en','constructor')).toBe('constructor');
 });
 it('preserves tool IDs, actions, input data and option values in every language',()=>{
   for(const locale of localeCodes){
     setLanguage(locale);
     for(const tool of tools){
       const view=localizeTool(tool);
       expect(view.id).toBe(tool.id);
       expect(view.sampleInput).toBe(tool.sampleInput);
       expect(view.actions.map(a=>a.id)).toEqual(tool.actions.map(a=>a.id));
       expect(defaultOptions(view)).toEqual(defaultOptions(tool));
       expect(view.options.map(o=>o.choices?.map(c=>c.value))).toEqual(tool.options.map(o=>o.choices?.map(c=>c.value)));
       expect(view.name).toBe(native[locale].tools[tool.id as keyof typeof native.en.tools]);
     }
   }
 });
 it('updates language reactively while preserving stored user names',()=>{
   setLanguage('en');
   expect(activeLocale.value).toBe('en');
   expect(displayTabName('字符串拼接 1','字符串拼接')).toBe('String join 1');
   expect(displayTabName('My custom tab','字符串拼接')).toBe('My custom tab');
   setLanguage('ja');expect(activeLocale.value).toBe('ja');
   expect(localizeTool(tools.find(t=>t.id==='bank-card')!).name).toBe('カード番号検証');
 });
});
