/** Shared by the screens and the server. Changing the window here changes it everywhere. */
export const REVIEW_WINDOW_DAYS=14;
export const AVERAGE_MINIMUM=3;
export const COMMENT_LIMIT=1000;
export const scale:[number,string][]=[[5,'Very good'],[4,'Good'],[3,'Mixed'],[2,'Poor'],[1,'Very poor']];
export const topics={
 landlord:[['communication','Communication'],['repairs','Repairs response'],['agreement','Agreement clarity'],['described','Property as described'],['deposit','Deposit handling']],
 tenant:[['communication','Communication'],['care','Care of the property'],['agreement','Keeping to the agreement'],['handover','Handover cooperation']],
 property:[['condition','Condition'],['accuracy','Listing accuracy'],['facilities','Facilities']]
} as const satisfies Record<string,readonly (readonly [string,string])[]>;
export type About=keyof typeof topics;
export const rentAgain:[string,string][]=[['yes','Yes'],['no','No'],['no_answer','Prefer not to say']];
export const relationshipNames:Record<string,string>={owner:'Owner',agent:'Agent',manager:'Manager'};
export const reportRules:[string,string][]=[['private_information','It shows private information'],['threat','It contains a threat'],['protected','It talks about race, religion, health or another protected matter'],['crime','It accuses someone of a crime'],['not_this_tenancy','It is not about this tenancy']];
