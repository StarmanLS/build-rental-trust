import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {DatabasePort} from './db';
import {DomainError} from './domain';
import {checkText} from './review-text';
export const favouriteId=z.string().uuid();
const LIMIT=60,input=z.object({kind:z.enum(['item','rule']),use:z.enum(['home','business']),value:z.string().trim().min(2).max(300)}).strict().refine(x=>x.kind==='rule'||x.value.length<=40,{message:'Keep an item under 40 letters',path:['value']});
/** Items and rules a person keeps in their account to use again. Only they can see them. */
export class FavouriteService{
 constructor(private db:DatabasePort){}
 async list(actor:string){return (await this.db.query('SELECT id,kind,used_for "use",value FROM favourites WHERE user_id=$1 ORDER BY created_at,value',[actor])).rows as {id:string,kind:'item'|'rule',use:'home'|'business',value:string}[]}
 async add(actor:string,body:unknown){
  const x=input.parse(body);if(checkText(x.value).fix.length)throw new DomainError(422,checkText(x.value).fix[0]);
  return this.db.transaction(async tx=>{
   await tx.query('SELECT id FROM auth_user WHERE id=$1 FOR UPDATE',[actor]);const n=(await tx.query('SELECT count(*)::int n FROM favourites WHERE user_id=$1',[actor])).rows[0].n;if(n>=LIMIT)throw new DomainError(409,`You can keep ${LIMIT} favourites. Remove one first.`);
   await tx.query('INSERT INTO favourites(id,user_id,kind,used_for,value) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',[randomUUID(),actor,x.kind,x.use,x.value]);return {saved:true};
  });
 }
 async remove(actor:string,id:string){if(!(await this.db.query('DELETE FROM favourites WHERE id=$1 AND user_id=$2 RETURNING id',[id,actor])).rows.length)throw new DomainError(404,'Favourite not found');return {removed:true}}
}
