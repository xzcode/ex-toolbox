import { describe, expect, it } from 'vitest';
import { inspectBankCard, inspectIdentity, luhnValid } from '../src/core/number-validation';
import { executeTool } from '../src/core/engine';
import { defaultOptions, getTool } from '../src/core/catalog';

describe('bank card rules',()=>{
 it('accepts public payment test numbers and rejects mutated checksum',()=>{
  expect(luhnValid('4242424242424242')).toBe(true);
  expect(luhnValid('4242424242424243')).toBe(false);
  expect(luhnValid('0000000000000000')).toBe(false);
  expect(inspectBankCard('4242 4242-4242 4242')).toMatchObject({valid:true,luhn:true,networks:['Visa']});
  expect(inspectBankCard('4242424242424243')).toMatchObject({valid:false,luhn:false});
 });
 it('recognizes Mastercard 2-series and Amex',()=>{
  expect(inspectBankCard('2223003122003222')).toMatchObject({networks:['Mastercard'],length:16});
  expect(inspectBankCard('378282246310005')).toMatchObject({networks:['American Express'],valid:true});
 });
 it('rejects malformed and incorrect lengths',()=>{
  for(const n of ['','4242','4242424242424242e0','42424242424242420000','0000000000000000'])
   expect(inspectBankCard(n)).toMatchObject({valid:false});
  expect(inspectBankCard('3782822463100050')).toMatchObject({valid:false});
 });
 it('defaults to masked output and only exposes BIN when explicitly selected',()=>{
  const m=inspectBankCard('４２４２ ４２４２ ４２４２ ４２４２');
  expect(m.number).toBe('••••••••••••4242');
  expect(m).not.toHaveProperty('prefix6');
  expect(inspectBankCard('4242424242424242',{bin:true,reveal:true})).toMatchObject({number:'4242424242424242',prefix6:'424242',prefix8:'42424242'});
 });
 it('does not assign an issuer or force ambiguous network overlaps into one brand',()=>{
  expect(inspectBankCard('6221260000000000')).toMatchObject({networks:['Discover','UnionPay']});
  expect(inspectBankCard('6200000000000001')).toMatchObject({valid:null,status:'partial'});
  expect(inspectBankCard('9900000000000000')).not.toHaveProperty('issuer');
 });
});
describe('identity card rules',()=>{
 const today=new Date(2026,11,2);
 it('matches the published mainland checksum example and historical birth date',()=>{
  expect(inspectIdentity('11010519491231002x','CN',{today})).toMatchObject({valid:true,checksum:true,birthDate:'1949-12-31',sexCode:'F',province:'北京市',district:'朝阳区',addressSnapshot:'2023-06-30'});
  expect(inspectIdentity('110105194912310020','CN',{today})).toMatchObject({valid:false,checksum:false});
  expect(inspectIdentity('11010519491231002X','CN',{today}).number).toBe('•'.repeat(18));
 });
 it('rejects impossible Gregorian dates, future dates, malformed regions and zero sequence',()=>{
  for(const n of ['11010519000229002X','11010520270101002X','00000019491231002X','11000019491231002X','11010519491231000X','11010519491231002XX'])
   expect(inspectIdentity(n,'CN',{today})).toMatchObject({valid:false});
 });
 it('handles leap days and recognizes a historical or unlisted district without asserting a match',()=>{
  const legacy=inspectIdentity('110105000229002','CN',{today,legacy:true});
  expect(legacy).toMatchObject({valid:false});
  expect(inspectIdentity('110105960229002','CN',{today,legacy:true})).toMatchObject({valid:null,birthDate:'1996-02-29',checksum:null});
  expect(inspectIdentity('110199491231002','CN',{today,legacy:true})).toMatchObject({valid:null,addressMatch:false});
 });
 it('keeps legacy compatibility opt-in and does not generate a replacement ID',()=>{
  expect(inspectIdentity('110105491231002','CN',{today})).toMatchObject({valid:false});
  expect(inspectIdentity('110105491231002','CN',{today,legacy:true})).toMatchObject({valid:null,checksum:null,birthDate:'1949-12-31'});
 });
 it('supports Hong Kong bracket or compact check digits',()=>{
  expect(inspectIdentity('A123456(A)','HK')).toMatchObject({valid:false});
  expect(inspectIdentity('A123456(3)','HK')).toMatchObject({valid:true});
  expect(inspectIdentity('A1234563','HK')).toMatchObject({valid:true});
  expect(inspectIdentity('A123456(3','HK')).toMatchObject({valid:false});
 });
 it('supports Taiwan resident and new UI format, rejects old UI format',()=>{
  expect(inspectIdentity('A123456789','TW')).toMatchObject({valid:true,type:'national-id',sexCode:'M'});
  expect(inspectIdentity('A123456788','TW')).toMatchObject({valid:false});
  expect(inspectIdentity('A800000005','TW')).toMatchObject({type:'new-ui'});
  expect(inspectIdentity('AB12345678','TW')).toMatchObject({valid:false});
 });
 it('Malaysia only checks structure and reports ambiguous centuries',()=>{
  expect(inspectIdentity('010101-14-0001','MY',{today})).toMatchObject({valid:null,birthDateCandidates:['1901-01-01','2001-01-01'],placeCode:'14',checksum:null});
  expect(inspectIdentity('990231-14-0001','MY',{today})).toMatchObject({valid:false});
  expect(inspectIdentity('010101-140001','MY',{today})).toMatchObject({valid:false});
 });
});
describe('shared workspace integration',()=>{
 it('runs mixed batch lines independently, supports language choices and exports masked JSON',async()=>{
  const opts={...defaultOptions(getTool('bank-card')!),language:'zh-CN'};
  const r=await executeTool({toolId:'bank-card',action:'validate',input:'4242424242424242\n\n4242424242424243\r\ninvalid',options:opts});
  expect(r.stats).toEqual({total:3,passed:1,failed:2,partial:0});
  expect(r.summary).toContain('3 条'); expect(r.output).not.toContain('4242424242424242');
  expect(JSON.parse(r.output).map((v:{valid:boolean})=>v.valid)).toEqual([true,false,false]);
  expect(JSON.parse(r.output).map((v:{line:number})=>v.line)).toEqual([1,3,4]);
 });
 it('rejects unsupported region and empty input rather than guessing',async()=>{
  const r={toolId:'identity-card',action:'validate',input:'11010519491231002X',options:{region:'XX'}};
  await expect(executeTool(r)).rejects.toThrow();
  await expect(executeTool({...r,input:'  ',options:{region:'CN'}})).rejects.toThrow();
 });
});
