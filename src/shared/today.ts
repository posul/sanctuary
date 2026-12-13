/** Today's date in Sydney (where the family is), as YYYY-MM-DD. */
export const todayIso = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney' }).format(d)
