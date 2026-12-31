import {readFile} from 'node:fs/promises';
/** Real buildings for the demo. Their photos and licences are listed in demo-photos/CREDITS.md. Unit numbers and people are made up. */
export const buildings:Record<string,string>={'Vista Mutiara':'Vista Mutiara, Kuala Lumpur','Residensi Far East':'Residensi Far East, Kuchai Lama, Kuala Lumpur','UNA Residence':'UNA Residence, Kuala Lumpur','Orion Condominium':'Orion Condominium, Kuala Lumpur','Jalan Yau Tet Shin':'Jalan Yau Tet Shin, Ipoh, Perak'};
export async function outsidePhoto(label:string){const name=Object.keys(buildings).find(b=>label.startsWith(b));if(!name)throw Error(`No photo for ${label}`);return (await readFile(new URL(`./demo-photos/${name.toLowerCase().replace(/ /g,'-')}.jpg`,import.meta.url))).toString('base64')}
/** Photos inside each home to rent, as [place, photo name]. */
export const roomPhotos:Record<string,[string,string][]>={};
