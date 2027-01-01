/** Shared by the form and the server. Reasons that return the earnest deposit when the agreement is not signed. */
export const offerReasons={
 licence:{name:'The licence is refused',text:'An authority refuses a licence the business needs, although the tenant applied properly.'},
 building:{name:'The building says no',text:'The building’s management or a head landlord refuses this business or its renovation.'},
 supply:{name:'Electricity or water is not enough',text:'The electricity or water supply cannot carry the business and cannot be increased in time.'},
 terms:{name:'We cannot agree on the other terms',text:'Both people tried, but could not agree on the other terms of the tenancy agreement.'},
} as const;
export type OfferReason=keyof typeof offerReasons;
export const directNames={earnest:'Earnest deposit',renovation:'Renovation deposit'} as const;
export type DirectKind=keyof typeof directNames;
