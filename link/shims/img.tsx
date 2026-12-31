import {useEffect,useState} from 'react';
import {fetch} from './env.js';
export default function DemoImg({src,...rest}:any){const [u,setU]=useState<string>();useEffect(()=>{let o:string,on=true;fetch(src).then(r=>{if(r.ok&&on){o=URL.createObjectURL(new Blob([r.bytes]));setU(o)}});return()=>{on=false;if(o)URL.revokeObjectURL(o)}},[src]);return <img src={u} {...rest}/>}
