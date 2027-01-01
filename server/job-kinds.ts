/** Shared by the form and the server. The keys are saved, so never rename one. */
export const jobKinds:Record<string,{name:string,art:string,licence?:string}>={
 plumbing:{name:'Plumbing',art:'drop'},
 electrical:{name:'Electrical',art:'bolt',licence:'Ask for an Energy Commission (ST) registration.'},
 aircon:{name:'Air conditioner',art:'snowflake'},
 cleaning:{name:'Cleaning',art:'bubbles'},
 moving:{name:'Move-out',art:'luggage'},
 building:{name:'Painting and building work',art:'bricks',licence:'Ask for a CIDB registration.'},
 garden:{name:'Garden and outdoor',art:'plant'},
 other:{name:'Other repairs',art:'tools'},
};
/** Where a tenant's repair report goes when the landlord asks vendors for a price. */
export const fromRepair:Record<string,string>={water:'plumbing',electric:'electrical',aircon:'aircon',damp:'building'};
