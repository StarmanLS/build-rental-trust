import type {ReactNode} from 'react';
/** A small moving orb. It marks AI and nothing else, so people can always tell what a machine wrote. */
export const AiOrb=({busy=false}:{busy?:boolean})=><span className={'ai-orb'+(busy?' busy':'')} aria-hidden="true"><i/><i/><i/></span>;
/** The soft coloured frame around anything AI helps with. */
export const AiGlow=({busy=false,label,children}:{busy?:boolean,label?:string,children:ReactNode})=><div className={'ai-glow'+(busy?' busy':'')}><div>{label&&<div className="ai-label"><AiOrb busy={busy}/><strong>{label}</strong></div>}{children}</div></div>;
