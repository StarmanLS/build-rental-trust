import {useEffect,useState} from 'react';
import {fetch} from './env.js';
// Icons are files beside the page. Everything else comes from the app inside the page.
export default function DemoImg(p:any){return p.src?.startsWith('/art/')?<img {...p} src={p.src.slice(1)}/>:<Saved {...p}/>}
function Saved({src,...rest}:any){const [u,setU]=useState<string>();useEffect(()=>{let o:string,on=true;fetch(src).then(r=>{if(r.ok&&on){o=URL.createObjectURL(new Blob([r.bytes]));setU(o)}});return()=>{on=false;if(o)URL.revokeObjectURL(o)}},[src]);return <img src={u} {...rest}/>}
