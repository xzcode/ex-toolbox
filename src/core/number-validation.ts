import type { ToolRequest, ToolResult } from './types';
import divisions from './data/cn-divisions-2023.json';

type Language = 'zh' | 'en';
type Status = 'pass' | 'fail' | 'partial';
type Region = 'CN' | 'HK' | 'TW' | 'MY';
const tr = (lang: Language, zh: string, en: string) => lang === 'zh' ? zh : en;
function language(request: ToolRequest): Language {
  const value = request.options.language;
  return value === 'zh-CN' || (value !== 'en' && typeof navigator !== 'undefined' && /^zh\b/i.test(navigator.language)) ? 'zh' : 'en';
}
function normalize(raw: string) { return raw.trim().replace(/[０-９Ａ-Ｚａ-ｚ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)); }
function masked(value: string, reveal: boolean, suffix = 4) {
  if (reveal) return value;
  const visible = value.length >= 8 ? suffix : 0;
  return '•'.repeat(Math.min(value.length - visible, 32)) + (visible ? value.slice(-visible) : '');
}
const verdict = (status: Status) => ({status, valid: status === 'partial' ? null : status === 'pass'});
const range = (value: string, a: number, b: number) => {
  const len = String(a).length;
  return value.length >= len && Number(value.slice(0, len)) >= a && Number(value.slice(0, len)) <= b;
};
export function luhnValid(value: string): boolean {
  if (!/^\d+$/.test(value) || /^0+$/.test(value)) return false;
  let sum = 0, double = false;
  for (let i = value.length - 1; i >= 0; i--) {
    let n = Number(value[i]); if (double && (n *= 2) > 9) n -= 9;
    sum += n; double = !double;
  }
  return sum % 10 === 0;
}
interface NetworkRule { name: string; lengths: number[]; match: (s: string) => boolean; optionalLuhn?: boolean }
const lengths = (from: number, to: number) => Array.from({length: to-from+1}, (_, i) => from+i);
const networks: NetworkRule[] = [
  {name:'Visa', lengths:[13,16,19], match:s=>s.startsWith('4')},
  {name:'Mastercard', lengths:[16], match:s=>range(s,51,55)||range(s,2221,2720)},
  {name:'American Express', lengths:[15], match:s=>/^(34|37)/.test(s)},
  {name:'Discover', lengths:[16,19], match:s=>s.startsWith('6011')||s.startsWith('65')||range(s,644,649)||range(s,622126,622925)},
  {name:'JCB', lengths:lengths(16,19), match:s=>range(s,3528,3589)},
  {name:'Diners Club', lengths:[14,16,19], match:s=>range(s,300,305)||/^(36|38|39)/.test(s)},
  {name:'UnionPay', lengths:lengths(16,19), match:s=>s.startsWith('62'), optionalLuhn:true},
  {name:'Maestro', lengths:lengths(12,19), match:s=>range(s,500000,509999)||range(s,560000,589999)||range(s,600000,699999)},
];
export function inspectBankCard(raw: string, options: {lang?: Language; reveal?: boolean; bin?: boolean} = {}) {
  const lang=options.lang ?? 'en', n=normalize(raw).replace(/[ \t\u00a0\u3000-]/g,'');
  const base={number:masked(n,!!options.reveal),length:n.length};
  if (!/^\d{12,19}$/.test(n) || /^0+$/.test(n)) return {...base,...verdict('fail'),luhn:null,networks:[],reason:tr(lang,'请输入 12–19 位数字（可含空格或连字符），且不能全为零。','Enter 12–19 digits (spaces or hyphens allowed), not all zero.')};
  const candidates=networks.filter(r=>r.match(n));
  // Maestro uses broad ranges which can overlap more specific networks.
  const specific=candidates.filter(r=>r.name!=='Maestro');
  const matched=specific.length?specific:candidates;
  const plausible=matched.filter(r=>r.lengths.includes(n.length));
  const luhn=luhnValid(n);
  const status: Status= !matched.length ? (luhn?'partial':'fail') : !plausible.length ? 'fail' : luhn ? 'pass' : plausible.some(r=>r.optionalLuhn)?'partial':'fail';
  return {...base,...verdict(status),luhn,networks:plausible.map(r=>r.name),prefixCandidates:matched.map(r=>r.name),...(options.bin?{prefix6:n.slice(0,6),prefix8:n.slice(0,8)}:{}),
    reason:status==='pass'?null:!matched.length?tr(lang,'卡组织未知；只能检查长度及 Luhn。','Unknown network; only length and Luhn can be checked.'):!plausible.length?tr(lang,'长度不符合候选卡组织的常见规则。','Length does not match the candidate network rules.'):status==='partial'?tr(lang,'银联部分卡可能不使用 Luhn；无法确认。','Some UnionPay cards may not use Luhn; inconclusive.'):tr(lang,'Luhn 校验未通过。','Luhn checksum failed.')};
}
function dateString(d: Date) {return String(d.getFullYear()).padStart(4,'0')+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0');}
function validBirth(value: string, today: Date) {
  if(!/^\d{8}$/.test(value))return false;
  const y=Number(value.slice(0,4)),m=Number(value.slice(4,6)),d=Number(value.slice(6,8));
  if(y<1||m<1||m>12||d<1||value>dateString(today))return false;
  const max=[31,y%4===0&&(y%100!==0||y%400===0)?29:28,31,30,31,30,31,31,30,31,30,31][m-1]!;
  return d<=max;
}
const isoDate=(s:string)=>s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6,8);
const cnWeights=[7,9,10,5,8,4,2,1,6,3,7,9,10,5,8,4,2];
const cnProvinces=divisions.provinces as Record<string,string>;
const cnCities=divisions.cities as Record<string,string>;
const cnAreas=divisions.areas as Record<string,string[]>;
const twLetters='ABCDEFGHJKLMNPQRSTUVXYWZIO'; // numeric values 10..35 in Taiwan's defined mapping order
export function inspectIdentity(raw:string, region:Region, options:{lang?:Language; reveal?:boolean; legacy?:boolean; today?:Date}={}) {
  const lang=options.lang??'en', today=options.today??new Date(), n=normalize(raw).toUpperCase();
  // Parsed ID fields can themselves be sensitive; never include the sequence/check digit by default.
  const base={region,number:masked(n,!!options.reveal,0)};
  const error=(zh:string,en:string)=>({...base,...verdict('fail'),reason:tr(lang,zh,en)});
  if(region==='CN'){
    const legacy=/^\d{15}$/.test(n);
    if(!/^\d{17}[0-9X]$/.test(n)&&!(legacy&&options.legacy))return error('中国大陆居民身份证应为18位，旧15位需启用兼容选项。','Mainland China resident ID requires 18 characters; enable legacy mode for 15 digits.');
    const birth=legacy?'19'+n.slice(6,12):n.slice(6,14), addressCode=n.slice(0,6), sequence=legacy?n.slice(12,15):n.slice(14,17);
    const province=cnProvinces[addressCode.slice(0,2)],area=cnAreas[addressCode],city=area?cnCities[area[1]]:cnCities[addressCode.slice(0,4)];
    if(!province||addressCode.endsWith('0000'))return error('地址码不符合中国大陆县级地址结构。','Address code does not match a mainland county-level structure.');
    if(!validBirth(birth,today))return error('出生日期无效或在未来。','Birth date is invalid or in the future.');
    if(sequence==='000')return error('顺序码不能为 000。','Sequence code cannot be 000.');
    const checksum=legacy?null:n[17]==='10X98765432'[cnWeights.reduce((sum,w,i)=>sum+Number(n[i])*w,0)%11];
    const status:Status=checksum===false?'fail':legacy||!area?'partial':'pass';
    return {...base,...verdict(status),type:legacy?'legacy-15':'resident-18',checksum,birthDate:isoDate(birth),sexCode:Number(sequence[2])%2?'M':'F',addressCode,province,city:city??null,district:area?.[0]??null,addressSnapshot:divisions.snapshot,addressMatch:!!area,
      reason:checksum===false?tr(lang,'身份证校验码错误。','ID checksum failed.'):legacy?tr(lang,'旧15位证件无校验码，仅校验结构；不转换为新号码。','Legacy 15-digit ID has no check digit; structure only.'):!area?tr(lang,'未匹配2023统计区划快照，可能是历史区划或非标准地址码。','Not found in the 2023 statistical division snapshot; historical or nonstandard code possible.'):null};
  }
  if(region==='HK'){
    const m=/^([A-Z]{1,2})(\d{6})(?:\(([0-9A])\)|([0-9A]))$/.exec(n);
    if(!m)return error('香港身份证格式应为1–2个字母、6位数字和校验字符（0–9或A）。','HKID requires 1–2 letters, 6 digits and a check character (0–9 or A).');
    const head=m[1]!,digits=m[2]!,check=(m[3]??m[4])!;
    const a=head.length===1?36:head.charCodeAt(0)-55,b=head.charCodeAt(head.length-1)-55;
    const sum=a*9+b*8+[...digits].reduce((v,c,i)=>v+Number(c)*(7-i),0)+(check==='A'?10:Number(check));
    const checksum=sum%11===0;
    return {...base,...verdict(checksum?'pass':'fail'),type:'HKID',checksum,reason:checksum?null:tr(lang,'校验码错误。','Check digit failed.')};
  }
  if(region==='TW'){
    const m=/^([A-Z])([1289])(\d{8})$/.exec(n);
    if(!m)return error('台湾居民身份证或新式统一证号应为1个字母和9位数字；不支持旧式统一证号。','Taiwan ID or new UI number requires one letter and nine digits; old UI numbers are unsupported.');
    const letter=twLetters.indexOf(m[1]!)+10, digits=n.slice(1);
    const sum=Math.floor(letter/10)+(letter%10)*9+[...digits].reduce((v,c,i)=>v+Number(c)*(i===8?1:8-i),0);
    const checksum=sum%10===0;
    return {...base,...verdict(checksum?'pass':'fail'),type:/^[12]$/.test(m[2]!)?'national-id':'new-ui',checksum,sexCode:/^[18]$/.test(m[2]!)?'M':'F',reason:checksum?null:tr(lang,'校验码错误。','Check digit failed.')};
  }
  if(region==='MY'){
    const m=/^(\d{6})(?:-(\d{2})-(\d{4})|(\d{2})(\d{4}))$/.exec(n);
    if(!m)return error('马来西亚身份证应为12位数字，或 YYMMDD-PP-####。','Malaysian ID requires 12 digits or YYMMDD-PP-####.');
    const birth=m[1]!,dates=['19','20'].map(c=>c+birth).filter(d=>validBirth(d,today));
    if(!dates.length)return error('日期字段无效。','Invalid date field.');
    return {...base,...verdict('partial'),type:'MyKad/NRIC',checksum:null,birthDateCandidates:dates.map(isoDate),placeCode:m[2]??m[4],reason:tr(lang,'仅检查结构和日期；世纪可能不明确，未校验发证记录或地点码。','Structure and date only; century may be ambiguous, issue record and place code not checked.')};
  }
  return error('不支持此地区。','Unsupported region.');
}
function process(request:ToolRequest, card:boolean):ToolResult {
  const lang=language(request), lines=request.input.split(/\r\n|\n|\r/).map((s,index)=>({value:s.trim(),line:index+1})).filter(row=>row.value);
  if(!lines.length)throw new Error(tr(lang,'请输入号码，每行一个。','Enter one number per line.'));
  const options={lang,reveal:request.options.reveal===true};
  const rows=lines.map(({value,line})=>({line,...(card?inspectBankCard(value,{...options,bin:request.options.bin===true}):inspectIdentity(value,String(request.options.region??'CN') as Region,{...options,legacy:request.options.legacy===true}))}));
  const passed=rows.filter(r=>r.status==='pass').length,failed=rows.filter(r=>r.status==='fail').length,partial=rows.length-passed-failed;
  return {kind:'json',output:JSON.stringify(rows.length===1?rows[0]:rows,null,2),stats:{total:rows.length,passed,failed,partial},summary:tr(lang,`共 ${rows.length} 条 · ${passed} 通过 · ${failed} 未通过 · ${partial} 不确定`,`${rows.length} total · ${passed} passed · ${failed} failed · ${partial} inconclusive`),warnings:[card?tr(lang,'仅离线检查号码规则；卡组织和 BIN 前缀不是发卡行、账户或交易认证。','Offline rules only; network and BIN prefixes do not verify issuer, account or transaction.'):tr(lang,'仅离线规则校验，不代表真实身份、证件有效期或当前户籍。','Offline rules only; does not verify identity, document validity or current residence.'),tr(lang,'原始输入及历史自动保存到本机。请勿输入无权处理的个人资料，及时清理。','Raw input and history are saved locally. Only process data you are authorized to handle and clear it when done.')]};
}
export const processBankCard=(request:ToolRequest)=>process(request,true);
export const processIdentity=(request:ToolRequest)=>process(request,false);
