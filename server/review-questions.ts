/** Shared by the screens and the server. Changing the window here changes it everywhere. */
export const REVIEW_WINDOW_DAYS=14;
export const AVERAGE_MINIMUM=3;
export const COMMENT_LIMIT=1000;
export const scale:[number,string][]=[[5,'Very good'],[4,'Good'],[3,'Mixed'],[2,'Poor'],[1,'Very poor']];
export const topics={
 landlord:[['communication','Communication'],['repairs','Repairs response'],['agreement','Agreement clarity'],['described','Property as described'],['deposit','Deposit handling']],
 tenant:[['communication','Communication'],['care','Care of the property'],['agreement','Keeping to the agreement'],['handover','Handover cooperation'],['cleanliness','Cleanliness'],['neighbours','Respect for neighbours'],['reporting','Reporting problems early'],['access','Allowing agreed visits'],['rules','Following house rules'],['returned','Condition when returned']],
 property:[['condition','Condition'],['accuracy','Listing accuracy'],['facilities','Facilities'],['cleanliness','Cleanliness at move-in'],['water','Water supply and pressure'],['electrics','Electricity and lighting'],['kitchen','Kitchen'],['bathroom','Bathroom'],['cooling','Fans and air conditioning'],['furniture','Furniture and appliances'],['security','Locks and security'],['quiet','Quietness indoors'],['signal','Internet and phone signal'],['parking','Parking'],['value','Value for the rent']],
 area:[['safety','Feeling of safety'],['transport','Public transport'],['shops','Shops and food'],['services','Clinics and schools'],['traffic','Traffic'],['noise','Noise outside'],['clean','Clean streets'],['flooding','Drainage and flooding']]
} as const satisfies Record<string,readonly (readonly [string,string])[]>;
export type About=keyof typeof topics;
export const rentAgain:[string,string][]=[['yes','Yes'],['no','No'],['no_answer','Prefer not to say']];
export const relationshipNames:Record<string,string>={owner:'Owner',agent:'Agent',manager:'Manager'};
export const reportRules:[string,string][]=[['private_information','It shows private information'],['threat','It contains a threat'],['protected','It talks about race, religion, health or another protected matter'],['crime','It accuses someone of a crime'],['not_this_tenancy','It is not about this tenancy']];
