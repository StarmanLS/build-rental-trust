/** Today's date in Malaysia, whatever time zone the computer uses. */
export const malaysiaToday=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
