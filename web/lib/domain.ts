export function acceptedQuantity(produced:number,rejected:number){
  if(!Number.isFinite(produced)||!Number.isFinite(rejected)||produced<=0||rejected<0||rejected>produced)throw new Error("Invalid production quantities");
  return produced-rejected;
}

export function materialBalance(opening:number,movements:{movement:string;quantity:number}[]){
  return movements.reduce((balance,item)=>balance+(item.movement==="Inward"?1:-1)*item.quantity,opening);
}

export function finishedBalance(movements:{direction:number;quantity:number;ownership?:string;owner_party?:string}[],ownership?:string,ownerParty=""){
  return movements.filter(m=>ownership===undefined||(m.ownership===ownership&&(m.owner_party??"")===ownerParty)).reduce((balance,item)=>balance+item.direction*item.quantity,0);
}

export function assertSufficientStock(available:number,requested:number){
  if(!Number.isFinite(available)||!Number.isFinite(requested)||requested<=0||requested>available)throw new Error("Insufficient stock");
}

export function addCalendarMonths(date:string,months:number){
  const [year,month,day]=date.split("-").map(Number);
  if(!year||!month||!day||!Number.isInteger(months))throw new Error("Invalid date or calibration interval");
  const targetMonthIndex=year*12+(month-1)+months;
  const targetYear=Math.floor(targetMonthIndex/12);const targetMonth=((targetMonthIndex%12)+12)%12;
  const lastDay=new Date(Date.UTC(targetYear,targetMonth+1,0)).getUTCDate();
  return `${String(targetYear).padStart(4,"0")}-${String(targetMonth+1).padStart(2,"0")}-${String(Math.min(day,lastDay)).padStart(2,"0")}`;
}
