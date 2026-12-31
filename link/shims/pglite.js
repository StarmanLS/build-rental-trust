import {PGlite as Base} from '@pglite-real';
export let options={};export const setOptions=o=>{options=o};
export class PGlite extends Base{constructor(dir){super(dir,options)}}
