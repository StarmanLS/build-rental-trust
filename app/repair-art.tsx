import type {ReactNode} from 'react';
const art:Record<string,ReactNode>={
 water:<><path d="M20 5S9 18 9 26a11 11 0 0 0 22 0C31 18 20 5 20 5Z" fill="#7fb6d6"/><path d="M15 26a5 5 0 0 0 5 5" stroke="#fff" strokeWidth="2.500"/></>,
 electric:<><circle cx="20" cy="17" r="11" fill="#fdd98b"/><path d="M16 30h8m-7 4h6" stroke="#8a5b0b" strokeWidth="3"/><path d="m21 9-5 9h7l-4 8" stroke="#d9982a" strokeWidth="2.800"/></>,
 aircon:<><rect x="5" y="9" width="30" height="13" rx="4" fill="#cfe5f1"/><path d="M10 18h20" stroke="#3c84ad" strokeWidth="2.500"/><path d="M12 27q-3 3 0 6m8-6q-3 3 0 6m8-6q-3 3 0 6" stroke="#7fb6d6" strokeWidth="2.500"/></>,
 appliance:<><rect x="9" y="5" width="22" height="30" rx="4" fill="#8fcdaf"/><circle cx="20" cy="23" r="7" fill="#fff"/><circle cx="20" cy="23" r="4" fill="#bfe3d0"/><path d="M14 10h5" stroke="#167753" strokeWidth="2.500"/></>,
 door:<><rect x="10" y="5" width="20" height="30" rx="2" fill="#d3ad82"/><rect x="14" y="9" width="12" height="9" rx="1" fill="#b98f62"/><circle cx="26" cy="22" r="2" fill="#f5bd4f"/></>,
 damp:<><rect x="6" y="7" width="28" height="26" rx="3" fill="#efe7db"/><path d="M34 18c-7-2-7 5-13 4s-4 7-11 6v5h21a3 3 0 0 0 3-3Z" fill="#7dbb95"/><circle cx="18" cy="16" r="2.500" fill="#a9cfb6"/><circle cx="26" cy="13" r="1.800" fill="#a9cfb6"/></>,
 pests:<><ellipse cx="20" cy="23" rx="7" ry="9" fill="#8a6547"/><circle cx="20" cy="12" r="4" fill="#6b4c33"/><path d="M13 20 7 17m6 7H6m7 5-5 4m19-13 6-3m-6 7h7m-7 5 5 4M18 8l-3-4m7 4 3-4" stroke="#6b4c33" strokeWidth="2"/></>,
 other:<><path d="M25 6a9 9 0 0 0-8 12L6 29l5 5 11-11A9 9 0 0 0 34 14l-5 4-5-2-1-5Z" fill="#ef7f8c"/></>,
};
export default function KindArt({name}:{name:string}){return <svg className="kind-art" viewBox="0 0 40 40" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{art[name]||art.other}</svg>}
