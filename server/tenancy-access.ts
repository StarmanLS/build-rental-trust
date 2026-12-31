import {z} from 'zod';
import type {QueryPort} from './db';
import {DomainError} from './domain';
import {lastDay} from './lifecycle';
export const uuid=z.string().uuid();
export type Tenancy={id:string,label:string,status:string,landlordId:string,tenantId:string,rent:number,start:string,last:string,closed:string|null,side:'tenant'|'landlord',otherId:string,cancelled:boolean};
export const nameSQL=(u:string)=>`COALESCE(NULLIF((SELECT display_name FROM user_preferences WHERE user_id=${u}),''),(SELECT name FROM auth_user WHERE id=${u}))`;
export const partySQL=(n:string)=>`(t.creator_id=${n} OR EXISTS(SELECT 1 FROM participants m WHERE m.tenancy_id=t.id AND m.user_id=${n}))`;
/** One confirmed tenancy, seen by one of its two people. Everyone else gets "not available". Pass lock to make changes one at a time. */
export async function tenancyFor(tx:QueryPort,actor:string,tid:string,lock=false):Promise<Tenancy>{
 uuid.parse(tid);
 const t=(await tx.query(`SELECT t.id,t.status,t.creator_id,t.rent_minor,p.label,to_char(t.start_date,'YYYY-MM-DD') AS start,to_char(${lastDay},'YYYY-MM-DD') AS last,to_char(t.closed_at AT TIME ZONE 'Asia/Kuala_Lumpur','YYYY-MM-DD') closed,(SELECT user_id FROM participants WHERE tenancy_id=t.id LIMIT 1) tenant_id FROM tenancies t JOIN properties p ON p.id=t.property_id WHERE t.id=$2 AND ${partySQL('$1')}${lock?' FOR UPDATE OF t':''}`,[actor,tid])).rows[0];
 if(!t)throw new DomainError(404,'Tenancy not available');
 if(!t.tenant_id)throw new DomainError(409,'Both people must confirm the tenancy first');
 const landlord=t.creator_id===actor;
 return {id:t.id,label:t.label,status:t.status,landlordId:t.creator_id,tenantId:t.tenant_id,rent:t.rent_minor,start:t.start,last:t.last,closed:t.closed,side:landlord?'landlord':'tenant',otherId:landlord?t.tenant_id:t.creator_id,cancelled:t.status==='cancelled'};
}
