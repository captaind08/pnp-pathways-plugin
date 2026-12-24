import type {AssessmentAnswers,Finding,Rule,WorkRule,EducationRule} from './immigration-types.ts';
import {isNoc2021Code,noc2021Teer} from './noc-2021.ts';
import {evaluateAtlanticRule} from './atlantic-rules.ts';
import {evaluateEcaProvider} from './eca-rules.ts';
import {evaluateAlbertaRule} from './alberta-rules.ts';
import {evaluateSaskatchewanRule} from './saskatchewan-rules.ts';
import {evaluateOntarioRule} from './ontario-rules.ts';
import {evaluateManitobaRule} from './manitoba-rules.ts';

type Evaluation={finding:Finding;reason:string};
const yes=(reason:string):Evaluation=>({finding:'met',reason});
const no=(reason:string):Evaluation=>({finding:'unmet',reason});
const unknown=(reason:string):Evaluation=>({finding:'unknown',reason});
const date=(value?:string)=>{if(!value||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;const d=new Date(value+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===value?d:null;};
const numeric=(value?:string)=>value!==undefined&&/^\d+(\.\d+)?$/.test(value)&&Number.isFinite(Number(value))?Number(value):null;
const year=(d:Date,n:number)=>{const next=new Date(d);next.setUTCFullYear(next.getUTCFullYear()+n);return next;};
const monthsAfter=(d:Date,n:number)=>{const next=new Date(d),day=next.getUTCDate();next.setUTCDate(1);next.setUTCMonth(next.getUTCMonth()+n);const last=new Date(Date.UTC(next.getUTCFullYear(),next.getUTCMonth()+1,0)).getUTCDate();next.setUTCDate(Math.min(day,last));return next;};
function monthsBetween(a:number,b:number){const start=new Date(a),end=new Date(b);let m=(end.getUTCFullYear()-start.getUTCFullYear())*12+end.getUTCMonth()-start.getUTCMonth();if(+monthsAfter(start,m)>b)m--;const base=+monthsAfter(start,m),next=+monthsAfter(start,m+1);return m+(b-base)/(next-base);}
function combine(parts:Evaluation[]):Evaluation{return parts.find(p=>p.finding==='unmet')??(parts.some(p=>p.finding==='unknown')?unknown(parts.filter(p=>p.finding==='unknown').map(p=>p.reason).join(' ')):yes(parts.map(p=>p.reason).join(' ')));}
const choice=(value:string|undefined,expected:string,label:string)=>!value?unknown('Check '+label+'.'):value===expected?yes(label+' confirmed.'):no(label+' is not met.');
export const atlanticIds=['NB','NS','PE','NL'];
export function evaluateWork(rule:WorkRule,answers:AssessmentAnswers,asOf:string):Evaluation{
 const now=date(asOf);if(!now)return unknown('Check the assessment date.');
 const f=answers.facts??{},cutoff=rule.years===null?null:monthsAfter(now,-Math.round(rule.years*12));
 const intervals:{start:number;end:number;hours:number;continues:boolean}[]=[];let incomplete=false;
 const target=rule.match==='offer'?f.offerNoc:rule.match==='primary'?f.assessmentNoc:rule.match==='federal'?f.federalPrimaryNoc:undefined;
 if(rule.match==='federal'&&!isNoc2021Code(target))return unknown('Provide the actual primary NOC used for the federal programme; each counted work period still needs duties verification.');
 if((rule.match==='offer'||rule.match==='primary')&&(!isNoc2021Code(target)||(rule.match==='offer'?f.offerNocConfirmed:f.assessmentNocConfirmed)!=='yes'))return unknown('Confirm the NOC against the actual duties before matching experience.');
 for(const w of answers.workHistory??[]){
  const start=date(w.start),last=w.end?date(w.end):now;
  if(!start||!last||last<start||start>now){incomplete=true;continue;}
  if(cutoff&&last<cutoff)continue;
  if(rule.province&&w.province&&w.province!==rule.province)continue;
  if(rule.canadianOnly&&w.province==='outside')continue;
  const studentExcluded=!rule.allowStudent&&(!rule.excludeCanadianStudentOnly||w.province!=='outside');
  const fundedAcademicWork = rule.federalAcademicCompensation && asOf >= '2026-11-17' && w.province && w.province!=='outside' && w.noc==='41200' && w.federalAcademicCompensation==='yes';
  const paid = w.paid==='yes' || fundedAcademicWork;
  if((!paid&&w.paid==='no')||(!rule.allowSelfEmployment&&w.selfEmployed==='yes')||(studentExcluded&&w.student==='yes'))continue;
  if(w.province!=='outside'&&w.authorized==='no')continue;
  if(!isNoc2021Code(w.noc)){incomplete=true;continue;}
  if(target&&target!==w.noc)continue;
  if(rule.nocValues&&w.noc&&!rule.nocValues.includes(w.noc))continue;
  if((rule.match==='employer'||rule.sameOfferEmployer)&&w.employer&&f.offerEmployer&&w.employer.trim().toLowerCase()!==f.offerEmployer.trim().toLowerCase())continue;
  const hours=numeric(w.hours),teer=isNoc2021Code(w.noc)?Number(noc2021Teer(w.noc)):null;
  if(rule.fullTimeOnly&&hours!==null&&hours<30)continue;
  if(teer!==null&&((rule.minTeer!==undefined&&teer<rule.minTeer)||(rule.maxTeer!==undefined&&teer>rule.maxTeer)))continue;
  if(rule.aip){
   const offerTeer=numeric(f.offerTeer);if(offerTeer===null||offerTeer>4){incomplete=true;continue;}
   const rank=(value:number)=>value===3?2:value;
   const compatible=teer!==null&&rank(teer)>=rank(offerTeer)&&teer<=4;
   const nurseOffer=['33102','44101'].includes(f.offerNoc??'');
   if(!compatible&&!(nurseOffer&&['31301','32101'].includes(w.noc)))continue;
   if(w.province!=='outside'&&w.temporaryResidentStatus==='no')continue;
   if(w.province!=='outside'&&w.temporaryResidentStatus!=='yes'&&w.validPermit!=='yes'){incomplete=true;continue;}
  }
  if(!paid||!w.province||(w.province!=='outside'&&w.authorized!=='yes')||w.nocConfirmed!=='yes'||!/^\d{5}$/.test(w.noc)||!w.duties.trim()||hours===null||hours<=0||hours>168||(!rule.allowSelfEmployment&&!['yes','no'].includes(w.selfEmployed??''))||(studentExcluded&&!['yes','no'].includes(w.student??''))||(rule.province&&!w.province)||((rule.match==='employer'||rule.sameOfferEmployer)&&(!w.employer||!f.offerEmployer))){incomplete=true;continue;}
  const end=Math.min(+now,+last+(w.end?86400000:0)),begin=Math.max(+start,cutoff?+cutoff:-Infinity);
  if(end>begin)intervals.push({start:begin,end,hours:Math.min(hours,rule.weeklyHoursCap??30),continues:!w.end||last>=now});
 }
 // Integrate disjoint intervals; overlapping jobs cannot double-count calendar time or exceed 30 hours/week.
 const points=[...new Set(intervals.flatMap(p=>[p.start,p.end]))].sort((a,b)=>a-b);let totalHours=0,totalMonths=0,runHours=0,runStart:number|undefined;
 const runs:{months:number;hours:number;ongoing:boolean}[]=[],segments:{start:number;end:number;weekly:number}[]=[];
 const finishRun=(end:number)=>{if(runStart===undefined)return;const months=monthsBetween(runStart,end);totalMonths+=months;runs.push({months,hours:runHours,ongoing:end>=+now&&intervals.some(p=>p.continues&&p.end>=+now)});runStart=undefined;runHours=0;};
 for(let i=0;i<points.length-1;i++){
  const a=points[i],b=points[i+1],active=intervals.filter(p=>p.start<=a&&p.end>=b);
  if(active.length){const weekly=Math.min(rule.weeklyHoursCap??30,active.reduce((sum,p)=>sum+p.hours,0));segments.push({start:a,end:b,weekly});const hours=(b-a)/86400000/7*weekly;totalHours+=hours;runHours+=hours;if(runStart===undefined)runStart=a;if(i===points.length-2)finishRun(b);}
  else finishRun(a);
 }
 let windowHours=totalHours;
 if(rule.hoursWindowMonths!==undefined){windowHours=0;for(let end=points[0]??+now;end<=+now;end+=86400000){const begin=+monthsAfter(new Date(end),-rule.hoursWindowMonths);const hours=segments.reduce((sum,s)=>sum+Math.max(0,Math.min(end,s.end)-Math.max(begin,s.start))/86400000/7*s.weekly,0);windowHours=Math.max(windowHours,hours);}}
 const windowMet=rule.hours===undefined||windowHours+1e-8>=rule.hours;
 const sufficient=(months:number,hours:number)=>months+1e-8>=rule.months&&(rule.hours===undefined||hours+1e-8>=rule.hours);
 if(windowMet&&(rule.consecutive?runs.some(run=>(!rule.endsAtAssessment||run.ongoing)&&sufficient(run.months,run.hours)):sufficient(totalMonths,totalHours)&&(!rule.endsAtAssessment||runs.some(run=>run.ongoing))))return yes(`Reported qualifying work meets ${rule.months} months${rule.hours?' and '+rule.hours.toLocaleString('en-CA')+' hours':''}${rule.consecutive?' within one continuous qualifying period':''}${rule.hoursWindowMonths?' including the hours minimum within one '+rule.hoursWindowMonths+'-month period':''}${rule.endsAtAssessment?' continuing through the assessment date':''} within the required window. Employer records must substantiate it.`);
 if(incomplete||f.workHistoryComplete!=='yes')return unknown('Complete the dates, duties, NOC, paid hours and work authorization for all relevant work periods.');
 return no(`The qualifying work reported does not reach ${rule.months} months${rule.hours?' and '+rule.hours.toLocaleString('en-CA')+' hours':''}${rule.hoursWindowMonths?' including the hours minimum within one '+rule.hoursWindowMonths+'-month period':''} in the required window.`);
}
export function evaluateEducation(rule:EducationRule,answers:AssessmentAnswers,asOf:string):Evaluation{
 const now=date(asOf);if(!now)return unknown('Check the assessment date.');let missing=false;
 for(const e of answers.educationHistory??[]){
  if(e.completed==='no'||(rule.province&&e.province&&e.province!==rule.province))continue;
  const level=numeric(e.level),duration=numeric(e.months),end=date(e.end);
  if(level!==null&&level<rule.level||rule.months!==undefined&&duration!==null&&duration<rule.months||rule.fullTime&&e.fullTime==='no')continue;
  if(!end||end>now||e.completed!=='yes'||level===null||!e.province||rule.months!==undefined&&duration===null||rule.fullTime&&e.fullTime!=='yes'){missing=true;continue;}
  if(rule.yearsSince&&year(end,rule.yearsSince)<=now)continue;
  if(rule.eca&&e.province==='outside'){
   const issued=date(answers.facts?.ecaDate),equivalent=numeric(answers.facts?.ecaLevel);
   if(answers.facts?.eca==='no'||issued&&year(issued,5)<=now||equivalent!==null&&equivalent<rule.level)continue;
   if(answers.facts?.eca!=='yes'||!issued||issued>now||equivalent===null){missing=true;continue;}
   if(rule.ecaSystem){const provider=evaluateEcaProvider(answers,rule.ecaSystem);if(provider.finding==='unknown'){missing=true;continue;}if(provider.finding==='unmet')continue;}
  }
  return yes('A reported completed credential meets this education threshold. Institution and document requirements still apply.');
 }
 return missing||answers.facts?.educationComplete!=='yes'?unknown('Provide the completed credential, level, country/province, dates and any required ECA.'):no('No reported completed credential meets this requirement.');
}
export function evaluateProfile(rule:Extract<Rule,{kind:'profile'}>,answers:AssessmentAnswers,asOf:string):Evaluation{
 const atlantic=evaluateAtlanticRule(rule,answers,asOf,evaluateWork);if(atlantic)return atlantic;
 const alberta=evaluateAlbertaRule(rule,answers,asOf,evaluateEducation,evaluateWork);if(alberta)return alberta;
 const saskatchewan=evaluateSaskatchewanRule(rule,answers,asOf,evaluateWork,evaluateEducation);if(saskatchewan)return saskatchewan;
 const ontario=evaluateOntarioRule(rule,answers,asOf,evaluateWork,evaluateEducation);if(ontario)return ontario;
 const manitoba=evaluateManitobaRule(rule,answers,asOf,evaluateWork,evaluateEducation);if(manitoba)return manitoba;
 const f=answers.facts??{},now=date(asOf);if(!now)return unknown('Check the assessment date.');
 if(rule.check==='bc-business-experience'){
  const owner=numeric(f.ownerYears),manager=numeric(f.managerYears);
  if(owner!==null&&owner>3||manager!==null&&manager>4||owner!==null&&manager!==null&&owner>=1&&manager>=2)return yes('The reported totals permit at least one detailed owner-manager/senior-manager alternative. Recent dates, ownership, actual active duties and supervision still need specific documentary review.');
  return owner===null||manager===null?unknown('Provide the owner-manager and senior-manager totals; actual qualifying roles and recent-window evidence remain separate.'):no('The reported totals do not reach more than three owner-manager years, more than four senior-manager years, or the one-owner plus two-senior-year alternative.');
 }
 if(rule.check==='bc-base-ownership'||rule.check==='bc-regional-ownership'){
  const ownership=numeric(f.ownership),equity=numeric(f.investment);if(ownership===null||ownership>100)return unknown('Provide a valid proposed ownership percentage from zero to one hundred.');
  if(rule.check==='bc-regional-ownership')return ownership>=51?yes('The reported proposed ownership reaches the Regional 51% floor.'):no('The proposed Regional ownership is below 51%.');
  if(ownership>=100/3||equity!==null&&equity>=1000000)return yes('The reported ownership reaches one-third or the reported million-dollar equity alternative is available; the actual equity and business evidence still require review.');
  if(ownership>=33.33)return unknown('The overview rounds one-third to 33.33%, while the detailed rule says 33 1/3%. A rounded percentage at this edge needs confirmation; no permission to round down is invented.');
  return equity===null?unknown('Below one-third ownership needs the actual million-dollar equity alternative established.'):no('Below one-third ownership without the million-dollar equity alternative does not qualify.');
 }

 if(rule.check==='yt-student-duration'){
  if(f.location==='outside'||f.status&&f.status!=='study')return yes('The linked student-visa academic-duration discrepancy does not apply to this reported status.');
  if(f.status!=='study')return unknown('Establish whether the current student-visa condition applies.');
  const duration=numeric(f.ytStudentProgrammeMonths);
  if(duration===null||duration<=0)return unknown('Provide the completed academic programme’s duration for this current student-visa case.');
  return duration>=12?yes('The completed academic programme meets even the older linked twelve-month wording; current completion and other qualifications remain separate.'):unknown('The linked older exact criteria require twelve academic-programme months for student-visa applicants; the July 2026 handbook/current page omit duration. This completed shorter-programme case requires current written Yukon clarification, not an assumed repeal or automatic exclusion.');
 }
 if(rule.check==='occupation'){const field=rule.occupationField??'offerNoc',noc=f[field],teer=f[field==='offerNoc'?'offerTeer':'assessmentTeer'];return isNoc2021Code(noc)&&f[field+'Confirmed']==='yes'&&(!teer||teer===noc[1])?yes('You verified the NOC against actual duties. Occupation-specific qualifications and exclusions remain separate checks.'):unknown('Enter an existing official NOC2021 unit-group code, verify it against actual duties, and resolve any TEER disagreement. A job title alone is insufficient.');}
 if(rule.check==='residence'){if(!f.currentProvince||!date(f.residenceStart))return unknown('Provide your province and residence start date.');return f.currentProvince===rule.province&&+monthsAfter(date(f.residenceStart)!,rule.months??0)<=+now?yes('Reported residence meets the duration.'):no('Reported residence does not meet the location and duration.');}
 if(rule.check==='aip-offer'){
  if(f.hasOffer==='no')return no('AIP requires an offer from a designated Atlantic employer.');
  const teer=numeric(f.offerTeer),hours=numeric(f.offerHours),term=numeric(f.offerMonthsAfterPR);
  if(f.offerNocConfirmed==='yes'&&isNoc2021Code(f.offerNoc)&&teer!==null&&Number(f.offerNoc[1])!==teer)return unknown('The NOC and TEER entered disagree; verify the occupation before using its thresholds.');
  const checks=[choice(f.hasOffer,'yes','Job offer'),choice(f.offerProvince,rule.province??'','Atlantic job location'),choice(f.aipDesignated,'yes','Current employer designation'),choice(f.offerSeasonal,'no','Year-round, non-seasonal employment'),choice(f.offerMajorityOwned,'no','No direct or indirect ownership/control above50% by you or your spouse/common-law partner'),choice(f.offerQualified,'yes','Job qualifications and required licences'),choice(f.offerAccept,'yes','Willingness and ability to accept the offer')];
  checks.push(teer===null?unknown('Provide the offer TEER.'):teer>4?no('TEER 5 offers do not qualify for AIP.'):yes('The offer is in TEER 0–4.'));
  checks.push(hours===null?unknown('Provide weekly offered hours.'):hours<30?no('The offer must provide at least 30 hours each week.'):yes('Weekly offered hours meet the minimum.'));
  checks.push(f.offerNocConfirmed!=='yes'||!isNoc2021Code(f.offerNoc)?unknown('Verify an existing official NOC2021 offer code against its actual duties.'):Number(f.offerNoc[1])!==teer?unknown('The NOC and TEER entered disagree.'):yes('The offer NOC is confirmed against duties.'));
  if(teer===4)checks.push(choice(f.offerPermanent,'yes','Permanent offer with no end date'));
  else if(teer!==null&&teer<4)checks.push(f.offerPermanent==='yes'||term!==null&&term>=12?yes('The offer lasts at least one year after permanent residence.'):term!==null?no('The offer needs at least 12 months after permanent residence.'):unknown('Check the offer duration after permanent residence.'));
  return combine(checks);
 }
 if(rule.check==='aip-graduate'){
  if(f.aipGraduate==='no')return no('The Atlantic graduate work-experience exemption is not claimed.');
  const credentialProvince=f.aipGraduateProvince;
  const eligible=atlanticIds.includes(credentialProvince??'')?evaluateEducation({kind:'education',level:2,months:24,yearsSince:2,fullTime:true,province:credentialProvince},answers,asOf):unknown('Identify the Atlantic province that issued the credential and count residence in that same province only.');
  const residence=numeric(f.aipGraduateResidence);
  return combine([choice(f.aipGraduate,'yes','Atlantic graduate exemption'),eligible,choice(f.aipRecognized,'yes','Recognized Atlantic post-secondary institution'),residence===null?unknown('Provide physical residence months in the credential’s Atlantic province during the 24 months before graduation.'):residence>=16&&residence<=24?yes('Residence in the credential’s Atlantic province reaches 16 of the last 24 months before graduation.'):no('Residence in that same credential province must reach 16 of the 24 months before graduation; do not combine different Atlantic provinces.'),choice(f.aipStudyPermit,'yes','Required study/work/training permits'),choice(f.aipLanguageMajority,'no','Language courses were less than half of the programme'),choice(f.aipDistanceMajority,'no','Distance study was less than half of the programme'),choice(f.aipReturnScholarship,'no','No scholarship obligation to return home')]);
 }
 if(rule.check==='aip-education'){const t=numeric(f.offerTeer);return t===null?unknown('Provide the offer TEER to check education.'):t>4?no('TEER 5 is not eligible for AIP.'):evaluateEducation({kind:'education',level:t<=1?2:1,eca:true,ecaSystem:'AIP'},answers,asOf);}
 if(rule.check==='ee-work-authorized'){const value=f.federalWorkAuthorized||f.authorizedWork;return value==='yes'?yes('You report legal authorization to work in Canada; qualifying-offer evidence is checked separately.'):value==='no'?no('You report no legal authorization to work in Canada.'):unknown('Establish legal authorization to work in Canada; current physical presence or current employment is not substituted for the official exemption condition.');}
 if(rule.check==='ee-funds-table'){
  if(asOf<'2025-07-07')return unknown('This federal settlement-funds table does not establish the earlier applicable amount.');
  const size=numeric(f.familySize),funds=numeric(f.settlementFunds);
  if(size===null||!Number.isSafeInteger(size)||size<1||funds===null)return unknown('Provide total federal family size and available settlement funds, or establish a documented federal exemption.');
  const table=[15263,19001,23360,28362,32168,36280,40392],minimum=table[Math.min(size,7)-1]+Math.max(0,size-7)*4112;
  if(funds<minimum)return no(`Reported funds are below the federal CAD $${minimum.toLocaleString('en-CA')} minimum for family size ${size}. Explicit exemptions are evaluated separately.`);
  if(f.fundsAccessible==='no')return no('Borrowed, inaccessible funds or property equity do not meet the federal proof requirement.');
  return f.fundsAccessible==='yes'?yes(`Reported accessible funds reach the federal CAD $${minimum.toLocaleString('en-CA')} family minimum; bank evidence and ongoing availability remain required.`):unknown('Confirm that the funds are legally accessible, unborrowed and available.');
 }
 if(rule.check==='aip-funds'){
  const expiry=date(f.statusExpiry),claimedExemption=f.location==='canada'&&f.currentlyWorking==='yes'&&f.authorizedWork==='yes',exemptionEvidence=answers.confirmations?.['aip-current-work-authorization'];
  const expiryConflict=f.status!=='maintained'&&expiry!==null&&expiry<now;
  if(claimedExemption&&!expiryConflict&&exemptionEvidence==='met')return yes('You report actual current Canadian work and documented legal authorization: the IRPR87.3(2)(g) proof-of-funds exemption applies, including a lawful permit-exempt basis where established.');
  const size=numeric(f.familySize),funds=numeric(f.settlementFunds);
  if(asOf<'2025-07-29')return unknown('This funds table was not applicable on the assessment date.');
  if(size===null||!Number.isSafeInteger(size)||size<1||funds===null)return unknown('Enter total family size and available settlement funds, or establish actual current authorized Canadian work with supporting evidence.');
  const table=[3815,4750,5840,7090,8042,9070,10098],minimum=table[Math.min(size,7)-1]+Math.max(0,size-7)*1028;
  if(funds<minimum){const exemptionRuledOut=f.location==='outside'||f.currentlyWorking==='no'||f.authorizedWork==='no'||exemptionEvidence==='unmet';if(!exemptionRuledOut)return unknown(expiryConflict?'The stated expired non-maintained status conflicts with the current authorization claim. Clarify the actual lawful current-work basis; an employer statement does not resolve it.':'Funds are below the table amount; document actual current Canadian work and legal authorization, which need not universally be a work permit.');return no(`Reported funds are below CAD $${minimum.toLocaleString('en-CA')} for a family of ${size}.`);}
  if(f.fundsAccessible!=='yes')return f.fundsAccessible==='no'?no('Borrowed or inaccessible funds and property equity cannot meet this requirement.'):unknown('Confirm the funds are available, unborrowed and accessible, with bank evidence.');
  return yes(`Reported accessible funds meet CAD $${minimum.toLocaleString('en-CA')} for a family of ${size} (IRCC table updated July 29, 2025; checked October 24, 2026).`);
 }
 if(rule.check==='aip-province'){
  if(rule.province==='NB'){
   if(asOf>='2026-10-14'&&['14400','60030','62020','94142'].includes(f.offerNoc??''))return no('This occupation is excluded by New Brunswick’s October 14, 2026 notice.');
   if(!f.location)return unknown('Provide your current country of residence for New Brunswick’s recruitment restriction.');
   if(f.location==='outside')return combine([choice(f.nbGovernmentRecruitment,'yes','Government-led overseas recruitment'),!f.offerSector?unknown('Check the recruiting sector.'):['health','education','construction'].includes(f.offerSector)?yes('The reported sector is within the overseas recruitment scope.'):no('Overseas recruitment is limited to health care, education and construction.')]);
   return yes('No published NB candidate-location exclusion was identified from these answers. Employer designation and selection still apply.');
  }
  if(rule.province==='PE'){
   if(asOf<'2026-10-22')return unknown('The October 22, 2026 PEI notice does not establish the earlier endorsement rules.');
   if(asOf>='2026-11-26'&&(f.offerNoc==='73300'||!f.offerSector||!['health','construction','manufacturing'].includes(f.offerSector)))return unknown('The November 26 endorsement instructions do not confirm whether the earlier PEI occupation and sector limits have ended. Verify that PEI accepts this position.');
   if(f.offerNoc==='73300')return no('PEI is not accepting AIP transport-truck-driver endorsements.');
   return !f.offerSector?unknown('Provide the employer sector for PEI’s current endorsement restriction.'):['health','construction','manufacturing'].includes(f.offerSector)?yes('The reported sector is within PEI’s October 22, 2026 endorsement scope.'):no('PEI currently accepts AIP endorsement packages only in health care, construction and manufacturing.');
  }
  if(rule.province==='NS')return f.offerNoc==='62020'?no('Nova Scotia is not accepting AIP food service supervisor applications (NOC 62020).'):yes('The general published AIP occupation check passes; status, workplace and employer conditions are checked separately.');
  if(rule.province==='NL')return yes('NL candidate status, prior-province residence, existing approvals and employer evidence are checked separately.');
  return unknown('Check the province-specific endorsement instructions.');
 }
 return unknown('Further evidence is required.');
}
