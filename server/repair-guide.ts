/** Shared by the form and the server. Simple checks only: nothing that needs tools, a ladder or opening anything. */
export const repairKinds:Record<string,{name:string,tips:string[]}>={
 water:{name:'Water or pipes',tips:['Close the tap or the valve under the sink.','Put a bucket under the leak.','Keep plugs and wires away from the water.']},
 electric:{name:'Power or lights',tips:['Check whether the neighbours have power too.','See if one switch in the fuse box is down. If it falls again, leave it off.','Never touch a burnt or wet socket.']},
 aircon:{name:'Air conditioner',tips:['Try new batteries in the remote.','Check that it is set to cool.','Switch it off if water drips near a socket.']},
 appliance:{name:'Appliance',tips:['Check the plug and the wall switch.','Try another appliance in the same socket.']},
 door:{name:'Door, lock or window',tips:['Try the spare key.','If the home cannot be locked, choose “Danger or no way to live there”.']},
 damp:{name:'Damp or mould',tips:['Open the windows when it is dry outside.','Move furniture a little away from the wall.','Photograph the whole wall, then close up.']},
 pests:{name:'Pests',tips:['Keep food closed and bins covered.','Photograph where they come in.']},
 other:{name:'Something else',tips:[]},
};
export const urgencies:Record<string,{name:string,detail:string,days:number}>={
 danger:{name:'Danger or no way to live there',detail:'Sparks, flooding, no water, or a door that cannot lock',days:1},
 soon:{name:'Needs attention soon',detail:'It works badly or is getting worse',days:3},
 routine:{name:'Can wait a little',detail:'Small and not getting worse',days:7},
};
export const visitTimes:Record<string,string>={morning:'Morning, 9 to 12',afternoon:'Afternoon, 12 to 5',evening:'Evening, 5 to 8'};
/** A fault reported this soon after moving in probably started before it. */
export const EARLY_DAYS=14;
