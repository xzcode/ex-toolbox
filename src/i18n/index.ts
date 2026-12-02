import { ref } from 'vue';
import metadata from './metadata.json';
import en from './en.json';
import zhTW from './zh-TW.json';
import ja from './ja.json';
import ko from './ko.json';
import de from './de.json';
import fr from './fr.json';
import es from './es.json';
import pt from './pt.json';
import ru from './ru.json';
import id from './id.json';
import ms from './ms.json';
import type { ToolDefinition } from '../core/types';

export type LocaleCode = keyof typeof metadata;
export type LanguageChoice = 'system' | LocaleCode;
export const localeCodes = Object.keys(metadata) as LocaleCode[];
const dictionaries: Record<LocaleCode, Record<string,string>> = {
  'zh-CN': {}, en, 'zh-TW': zhTW, ja, ko, de, fr, es, pt, ru, id, ms,
};
export const languageOptions = localeCodes.map(code => ({code,label:metadata[code].label,coverage:metadata[code].coverage}));
export function isLanguageChoice(value: unknown): value is LanguageChoice {
  return value === 'system' || (typeof value === 'string' && localeCodes.includes(value as LocaleCode));
}
export function browserLanguages(): string[] {
  return typeof navigator === 'undefined' ? ['zh-CN'] : [...(navigator.languages?.length ? navigator.languages : [navigator.language])];
}
function matchLocale(input: string): LocaleCode | undefined {
  const normalized=input.replace(/_/g,'-').toLowerCase();
  if (/^zh(?:-|$)/.test(normalized)) return /(?:^|-)(?:hant|tw|hk|mo)(?:-|$)/.test(normalized) ? 'zh-TW' : 'zh-CN';
  const base=normalized.split('-')[0]!;
  if (base==='in') return 'id';
  return localeCodes.find(code=>code.toLowerCase()===normalized||code.toLowerCase()===base);
}
export function resolveLocale(choice: LanguageChoice, systemLanguages: readonly string[]): LocaleCode {
  if(choice!=='system')return choice;
  for(const lang of systemLanguages){const match=matchLocale(lang);if(match)return match;}
  return 'en';
}
export const activeLocale=ref<LocaleCode>(resolveLocale('system',browserLanguages()));
export function setLanguage(choice: LanguageChoice, systemLanguages=browserLanguages()) {
  activeLocale.value=resolveLocale(choice,systemLanguages);
  if(typeof document!=='undefined')document.documentElement.lang=activeLocale.value;
}
export function translate(locale: LocaleCode, message: string, ...values: unknown[]): string {
  const lookup=(dictionary:Record<string,string>)=>Object.hasOwn(dictionary,message)?dictionary[message]:undefined;
  const translated=locale==='zh-CN'?message:lookup(dictionaries[locale])??lookup(en)??message;
  return translated.replace(/\{(\d+)\}/g,(match,index:string)=>Number(index)<values.length?String(values[Number(index)]):match);
}
export function t(message: string | null | undefined, ...values: unknown[]): string {
  return translate(activeLocale.value,message??'',...values);
}
export function localizeTool(tool: ToolDefinition): ToolDefinition {
  return {
    ...tool,
    name:t(tool.name), description:t(tool.description),
    inputLabel:tool.inputLabel?t(tool.inputLabel):undefined,
    secondaryInputLabel:tool.secondaryInputLabel?t(tool.secondaryInputLabel):undefined,
    keywords:[...tool.keywords,...tool.keywords.map(k=>t(k)),tool.name,tool.description],
    actions:tool.actions.map(action=>({...action,label:t(action.label)})),
    options:tool.options.map(option=>({...option,label:t(option.label),description:option.description?t(option.description):undefined,choices:option.choices?.map(choice=>({...choice,label:t(choice.label)}))})),
  };
}
export function regionName(code: string, original: string) {
  try { return new Intl.DisplayNames([activeLocale.value],{type:'region',fallback:'none'}).of(code)??original; } catch { return original; }
}
// Stored names are never rewritten. Translate only the exact legacy auto-name shape.
export function displayTabName(name:string, sourceToolName:string): string {
  if(!sourceToolName||!name.startsWith(sourceToolName+' '))return name;
  const suffix=name.slice(sourceToolName.length+1);
  if(!/^\d+( 副本)*$/.test(suffix))return name;
  return t(sourceToolName)+' '+suffix.replace(/副本/g,()=>t('副本'));
}
