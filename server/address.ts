// Shared by the server rule and the on-screen warning, so both agree on what counts as a different place.
/** Ignores letter case, repeated spaces and spaces beside punctuation. A space between two digits still matters: "1 12" is not "11 2". */
export const placeKey=(value:unknown)=>String(value??'').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').replace(/ ?([^\p{L}\p{N}\s]) ?/gu,'$1').trim();
export const samePlace=(a:unknown,b:unknown)=>placeKey(a)===placeKey(b);
