YªçŠx-®éÜj×¢ëiºÚ+Š§j[h‘éÜ¢éíç}Ó¢Ö¥¢ëiºÙbë5export function acceptedQuantity(produced:number,rejected:number){
  if(!Number.isFinite(produced)||!Number.isFinite(rejected)||produced<=0||rejected<0||rejected>produced)throw new Error("Invalid production quantities");
  return produced-rejected;
}

export function materialBalance(opening:number,movements:{movement:string;quantity:number}[]){
  return movements.reduce((bÛÍí¢G§²ÚîÆ­yÙ;
  const targetMonthIndex=year*12+(month-1)+months;
  const targetYear=Math.floor(targetMonthIndex/12);const targetMonth=((targetMonthIndex%12)+12)%12;
  const lastDay=new Date(Date.UTC(targetYear,targetMonth+1,0)).getUTCDate();
  return `${String(targetYear).padStart(4,"0")}-${String(targetMonth+1).padStart(2,"0")}-${String(Math.min(day,lastDay)).padStart(2,"0")}`;
}
