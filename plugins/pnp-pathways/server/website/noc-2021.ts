import {NOC2021_CODES} from './noc-2021-codes.ts';

const codes=new Set<string>(NOC2021_CODES);
export function isNoc2021Code(value:unknown):value is string{return typeof value==='string'&&codes.has(value);}
export function noc2021Teer(value:unknown):string|undefined{return isNoc2021Code(value)?value[1]:undefined;}
export function noc2021Correction(value?:string):string|undefined{return value&&!isNoc2021Code(value)?'Enter an existing five-digit NOC2021 code from the official directory. A job title or a plausible-looking number does not establish a code.':undefined;}
