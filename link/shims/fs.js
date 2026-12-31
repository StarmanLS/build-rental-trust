import all from 'migrations';
export const readFile=async u=>{const n=/(\d{3})-[^/]*\.sql/.exec(String(u));if(!n||!all[n[1]])throw Error('File not available');return all[n[1]]};
