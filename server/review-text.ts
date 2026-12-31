/** Fixed wording checks in English and Malay. They only stop or hold a comment; a person makes every judgement. */
const plain=(s:string)=>s.normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g,'').toLowerCase();
const words=(...list:string[])=>new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.join('|')})(?![\\p{L}\\p{N}])`,'u');
const threat=words("(?:i|we)(?:['’]ll| will| am going to|['’]m going to) (?:kill|hurt|beat|hit|burn|punch|stab|find) (?:you|him|her|them|your)",'(?:saya|aku|kami) (?:akan|nak) (?:bunuh|pukul|belasah|bakar|cari) (?:kau|awak|kamu|dia)','watch your back','you will regret');
const maybeThreat=words('kill\\w*','bunuh','threat\\w*','ugut\\w*','revenge','pukul','belasah');
const protectedMatter=words('race','racial','racist','malay','melayu','chinese','cina','indian','india','bangla\\w*','indonesian?','nepal\\w*','myanmar','african?','foreigners?','orang asing','immigrants?','nationality','warganegara','religio\\w*','agama','muslims?','islam\\w*','christians?','kristian','hindus?','buddhis[tm]\\w*','sikhs?','mosque','church','temple','sick','illness','disease','sakit','hiv','cancer','depress\\w*','mental\\w*','crazy','gila','disab\\w*','oku','wheelchair','women','woman','female','male','man','men','girls?','boys?','perempuan','lelaki','gender','gay','lesbian','lgbt\\w*','transgender','pondan','pregnan\\w*','hamil','divorc\\w*','janda','duda','single mother','ibu tunggal','unmarried','children','kids','baby','politic\\w*','politik','umno','dap','pas supporter','pkr','bersatu');
const crime=words('steal\\w*','stole\\w*','thief','thieves','theft','curi','pencuri','fraud\\w*','scam\\w*','penipu\\w*','tipu','criminal\\w*','jenayah','illegal\\w*','drugs?','dadah','assault\\w*','harass\\w*','molest\\w*','abus\\w*','police','polis','arrest\\w*','launder\\w*','forg(?:ed|ery)','brib\\w*','rasuah','vandal\\w*','trespass\\w*');
const street=words('jalan','jln','lorong','persiaran','lebuh\\w*','taman','street','road','block','blok');
export type TextCheck={fix:string[],concerns:string[]};
export function checkText(raw:string):TextCheck{
 const s=plain(raw),fix:string[]=[],concerns:string[]=[],joined=s.replace(/(\d)[\s().\-–—_]+(?=\d)/g,'$1');
 // Digits are compared without spaces or dashes, so spreading a number out does not hide it.
 const runs=joined.match(/\+?\d+/g)||[];
 if(runs.some(r=>/^\d{12}$/.test(r)))fix.push('Remove the IC number.');
 if(runs.some(r=>/^\+?6?0\d{8,10}$/.test(r)))fix.push('Remove the phone number.');
 if(/[^\s@]+\s*@\s*[^\s@]+\.[a-z]{2,}/.test(s)||/\w+\s*[\[(]at[\])]\s*\w+/.test(s))fix.push('Remove the email address.');
 if(/https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|my|io|me|co|info|site|link)\b/.test(s.replace(/[^\s@]+@[^\s@]+/g,'')))fix.push('Remove the web link.');
 if(/\b[a-z]{1,2}-\d{1,3}-\d{1,3}[a-z]?\b/.test(s)||/(?:\bno\.?\s*)?\d+[a-z]?\s*,?\s*(?:jalan|jln|lorong|persiaran|lebuh\w*)\b/.test(s)||/\b(?:jalan|jln|lorong|persiaran|lebuh\w*)\s+[\w/]*\d/.test(s))fix.push('Remove the address.');
 if(threat.test(s))fix.push('Remove the threat.');else if(maybeThreat.test(s))concerns.push('Possible threat');
 if(!fix.length&&runs.some(r=>r.replace('+','').length>=7))concerns.push('Possible private number');
 if(!fix.length&&street.test(s))concerns.push('Possible address');
 if(protectedMatter.test(s))concerns.push('May mention a protected matter');
 if(crime.test(s))concerns.push('May accuse someone of a crime');
 return {fix,concerns};
}
