import {sha256} from '@noble/hashes/sha2.js';
import {Buffer} from 'buffer';
export const randomUUID=()=>{const b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;const h=Buffer.from(b).toString('hex');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-')};
export const randomBytes=n=>Buffer.from(crypto.getRandomValues(new Uint8Array(n)));
export const createHash=()=>{const h=sha256.create();const o={update(v){h.update(typeof v==='string'?new TextEncoder().encode(v):new Uint8Array(v));return o},digest(){return Buffer.from(h.digest()).toString('hex')}};return o};
export const timingSafeEqual=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);

export const randomInt=(a,b)=>{const [lo,hi]=b===undefined?[0,a]:[a,b];return lo+crypto.getRandomValues(new Uint32Array(1))[0]%(hi-lo)};
export const createHmac=()=>{throw Error('Not available here')};
