import type {AssessmentAnswers,EducationPeriod,Finding,Rule} from './immigration-types.ts';
import {isNoc2021Code} from './noc-2021.ts';
type Result={finding:Finding;reason:string};
const yes=(reason:string):Result=>({finding:'met',reason}),no=(reason:string):Result=>({finding:'unmet',reason}),unknown=(reason:string):Result=>({finding:'unknown',reason});
const num=(v?:string)=>v!==undefined&&/^\d+(\.\d+)?$/.test(v)?+v:null;
const date=(v?:string)=>{if(!v||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v?d:null;};
const after=(d:Date,m:number)=>{const r=new Date(d),day=r.getUTCDate();r.setUTCDate(1);r.setUTCMonth(r.getUTCMonth()+m);r.setUTCDate(Math.min(day,new Date(Date.UTC(r.getUTCFullYear(),r.getUTCMonth()+1,0)).getUTCDate()));return r;};
const evidence=(a:AssessmentAnswers,key:string,description:string):Result=>a.confirmations?.[key]==='met'?yes(description+' Supporting records still need government review.'):a.confirmations?.[key]==='unmet'?no('The actual '+description.toLowerCase()+' is not established.'):unknown('Check the actual '+description.toLowerCase()+' and supporting documents.');
function spanMonths(start:number,end:number){const s=new Date(start),e=new Date(end);let m=(e.getUTCFullYear()-s.getUTCFullYear())*12+e.getUTCMonth()-s.getUTCMonth();if(+after(s,m)>end)m--;return m+(end-+after(s,m))/(+after(s,m+1)-+after(s,m));}
function unionMonths(intervals:{start:number;end:number}[]){let total=0,start:number|undefined,end=0;for(const v of intervals.sort((a,b)=>a.start-b.start)){if(start===undefined){start=v.start;end=v.end;}else if(v.start<=end)end=Math.max(end,v.end);else{total+=spanMonths(start,end);start=v.start;end=v.end;}}return total+(start===undefined?0:spanMonths(start,end));}
function work(a:AssessmentAnswers,now:Date,reception=false):Result{
 const f=a.facts??{},historical=!reception&&f.peqWorkerCohort==='july2020';
 if(!reception&&!['ordinary','july2020'].includes(f.peqWorkerCohort??''))return unknown('Identify the actual ordinary or July21,2020 PEQ worker cohort.');
 if(historical){if(f.peqPresentJuly2020==='no'||f.peqWorkAuthorizedJuly2020==='no')return no('The July21,2020 presence and valid work authorization exception does not apply.');if(f.peqPresentJuly2020!=='yes'||f.peqWorkAuthorizedJuly2020!=='yes')return unknown('Establish actual Quebec presence and valid work permit or other work authorization on July21,2020.');}
 const until=reception?new Date('2025-11-20T00:00:00Z'):new Date(+now+86400000),cutoff=reception?-Infinity:+after(now,historical?-24:-36),intervals:{start:number;end:number}[]=[];
 let missing=false,current=false;
 for(const w of a.workHistory??[]){
  const start=date(w.start),last=w.end?date(w.end):now,hours=num(w.hours);
  if(w.province&&w.province!=='QC'||hours!==null&&hours<30||w.paid==='no'||w.authorized==='no'||w.selfEmployed==='yes'||w.qcExcludedSector==='yes'||w.nocConfirmed==='no')continue;
  if(!historical&&isNoc2021Code(w.noc)&&+w.noc[1]>3)continue;
  if(!start||!last||last<start||start>now||!w.province||!isNoc2021Code(w.noc)||w.nocConfirmed!=='yes'||!w.duties.trim()||hours===null||hours>168||w.paid!=='yes'||w.authorized!=='yes'||w.selfEmployed!=='no'||w.qcExcludedSector!=='no'){missing=true;continue;}
  if(historical&&f.peq2020SameEmployment!=='yes'){if(f.peq2020SameEmployment!=='no')missing=true;continue;}
  const end=Math.min(+until,+last+86400000),begin=Math.max(+start,cutoff);if(end>begin)intervals.push({start:begin,end});
  if(start<=now&&(!w.end||last>=now))current=true;
 }
 const total=unionMonths(intervals),minimum=historical?12:24;
 if(total+1e-8>=minimum&&(reception||current))return yes(reception?'The actual lawful full-time Quebec TEER0–3 history establishes at least24 months already acquired by November19,2025.':'The actual lawful paid full-time Quebec work meets the current-job and '+minimum+'-month rolling requirement. Part-time is excluded and overlapping jobs cannot inflate calendar time.');
 if(!reception&&f.peqRetainedEmployment==='yes')return unknown('A retained-employment temporary-leave alternative needs the actual employment link, approved leave and planned return evidence; it cannot be inferred from an ended job.');
 return missing||f.workHistoryComplete!=='yes'?unknown('Complete the actual paid, lawful, full-time Quebec job history, duties, employer control/sector and applicable cohort evidence.'):no(reception?'The complete history does not establish24 qualifying Quebec TEER0–3 months by November19,2025.':'The complete history does not establish the applicable full-time current job and '+minimum+' qualifying months; part-time cannot be converted to PEQ full-time experience.');
}
function peqCredential(e:EducationPeriod,now:Date,reception:boolean):Result{
 if(e.province&&e.province!=='QC'||e.completed==='no'||e.recognized==='no'||e.fullTime==='no')return no('This is not a completed recognized full-time Quebec credential.');
 const type=e.qcPeqCredentialType,completed=date(e.end),length=num(e.months),presence=num(e.qcPeqQuebecStudyMonths),hours=num(e.qcProgramHours);
 if(type&&!['bachelor','master','doctorate','technical-dec','dep','dep-asp'].includes(type))return no('This diploma type is outside the eligible PEQ degree list.');
 if(!type||!completed||completed>now||e.province!=='QC'||e.completed!=='yes'||e.recognized!=='yes'||e.fullTime!=='yes')return unknown('Identify the exact eligible completed Quebec degree, completion date, recognized institution and full-time study.');
 if(completed>new Date('2025-11-19T00:00:00Z'))return no('The eligible diploma was not held by the November19,2025 reception cutoff.');
 if(!reception&&+after(completed,36)<+now)return no('The diploma was completed more than36 months before this application.');
 if(['dep','dep-asp'].includes(type)){if(hours===null)return unknown('Establish the actual qualifying DEP or sequential DEP+ASP programme hours for the same trade.');if(hours<1800)return no('The actual qualifying vocational programme is below1800 hours.');}
 if(length===null||length<=0||presence===null||presence>length)return unknown('Provide the actual programme duration and time physically in Quebec principally for these studies.');
 if(presence*2<length)return no('Less than half of the study programme was spent physically in Quebec for study.');
 return yes('The actual eligible full-time Quebec credential, required dates, programme duration and at-least-half study presence are established.');
}
function education(a:AssessmentAnswers,now:Date,peq:boolean,reception=false):Result{
 let missing=false;
 for(const e of a.educationHistory??[]){
  if(peq){const r=peqCredential(e,now,reception);if(r.finding==='met')return r;if(r.finding==='unknown')missing=true;continue;}
  if(e.completed==='no'||e.recognized==='no')continue;
  const end=date(e.end),level=num(e.level),type=e.qcCredentialType;
  if(level!==null&&level<1)continue;
  if(!end||end>now||e.completed!=='yes'||e.recognized!=='yes'||!e.province||level===null||!type){missing=true;continue;}
  if(['general-secondary','preuniversity'].includes(type)||type==='university'&&level>=4)return yes('The actual completed recognized DES/equivalent or higher qualifying credential meets the business education alternative; no immigration ECA is imposed.');
  if(['vocational','dep-asp','college-technical','university'].includes(type)){
   const value=e.province==='QC'?num(type==='university'?e.qcCredits:e.qcProgramHours):num(e.qcFullTimeYears),minimum=e.province==='QC'?(type==='university'?30:type==='college-technical'?900:600):1;
   if(value===null){missing=true;continue;}if(value>=minimum)return yes('The actual completed recognized programme meets the applicable Quebec hours/credits or one full-time foreign-study-year alternative.');
  }else missing=true;
 }
 return missing||a.facts?.educationComplete!=='yes'?unknown('Complete the actual recognized credential type, completion and applicable study-duration evidence.'):no('The complete education history contains no eligible completed recognized credential.');
}
function french(rule:Extract<Rule,{kind:'quebec'}>,a:AssessmentAnswers,now:Date):Result{
 const f=a.facts??{},prefix=rule.spouse?'qcSpouseFrench':'qcFrench',basis=f[prefix+'Submission'],business=rule.check==='business-french',graduate=rule.programme==='graduate';
 if(rule.spouse&&f.accompanyingSpouse==='no')return yes('No accompanying spouse French requirement applies.');
 if(business&&basis==='school')return evidence(a,prefix+'-school-diploma','Accepted French/Belgian/French-Swiss secondary school diploma');
 if(business&&['both','mixed'].includes(basis??''))return unknown('Business guides select the most pertinent result for each component, considering its issue date. Have the actual multiple reports/diploma assessed component by component; PSTQ latest-result precedence does not apply.');
 if(!business&&['study','peq-study'].includes(basis??'')){
  const years=num(f[prefix+'StudyYears']);if(years!==null&&years<3||f[prefix+'StudyFullTime']==='no'||f[prefix+'StudyEntirelyFrench']==='no')return no('The actual study record does not establish three full-time secondary/postsecondary years entirely in French.');
  if(years===null||f[prefix+'StudyFullTime']!=='yes'||f[prefix+'StudyEntirelyFrench']!=='yes')return unknown('Establish the actual three full-time French study years and required institutional language attestations.');
  return evidence(a,prefix+'-peq-study','Three qualifying full-time French study years');
 }
 if(!business&&graduate&&!rule.spouse&&basis==='peq-programme'){
  const p=num(f.qcFrenchProgrammePercent);if(p!==null&&p<75)return no('The claimed eligible Quebec programme has less than75% qualifying French courses/credits.');
  if(p===null)return unknown('Establish the actual percentage of qualifying French courses/credits, including the specified thesis/internship/research exceptions.');
  const e=education(a,now,true);if(e.finding!=='met')return e;return evidence(a,prefix+'-peq-study','Eligible Quebec programme French-course evidence');
 }
 if(!business&&rule.programme==='worker'&&!rule.spouse&&f.peqWorkerCohort==='july2020'&&basis==='peq-course')return unknown('Historical article34(3)(c) permits a Quebec-offered intermediate French course7/8 at a Quebec institution. Its actual qualifying course, transcript and the incorporated historical-file conditions need individual evidence review.');
 if(!business&&basis==='order'){
  const type=f[prefix+'OrderType'],issued=date(f[prefix+'OrderIssued']);
  if(['temporary-permit','amf','other'].includes(type??''))return no('This document does not establish the PEQ regular professional-order/OQLF French alternative.');
  if(!['regular-permit','oqlf'].includes(type??'')||!issued||issued>now)return unknown('Identify the actual accepted regular order permit or OQLF regular-permit exam document and its date.');
  if(type==='regular-permit'){
   const expiry=date(f[prefix+'OrderExpiry']),valid=f[prefix+'OrderValid'];
   if(valid==='yes'&&(!expiry||expiry>=now))return evidence(a,prefix+'-professional-order','Current regular professional-order French evidence');
   if(valid!=='no'||!expiry||expiry>now||expiry<issued)return unknown('Resolve the actual regular-permit validity and last valid date.');
   if(+after(expiry,24)<+now)return no('The regular permit expired more than two years ago.');
  }else if(+after(issued,24)<+now)return no('The OQLF success record is more than two years old.');
  return evidence(a,prefix+'-professional-order','Accepted PEQ regular-order or OQLF French evidence');
 }
 if(basis==='none')return no('No accepted French evidence is submitted.');
 if(basis!=='test')return unknown('Identify the actual programme-specific French evidence. PSTQ school/latest-result alternatives do not automatically apply to PEQ or business.');
 const skills=['Listening','Speaking',...(!business&&graduate&&!rule.spouse?['Reading','Writing']:[])],minimum=rule.spouse?4:7;
 const levels=skills.map(s=>num(f[prefix+s]));
 if(levels.some(n=>n===null||!Number.isInteger(n)||n<1||n>12))return unknown('Correct all required actual Quebec French components to whole levels1–12 using the official correspondence table.');
 if(levels.some((n,i)=>(n??0)<(i<2?minimum:5)))return no('The actual selected French evidence is below a required Quebec component minimum.');
 const result=rule.spouse?undefined:a.french,test=f[prefix+'Test']||result?.test,selectedDifferent=!!f[prefix+'Test']&&f[prefix+'Test']!==result?.test,when=date(f[prefix+'Date']||(!selectedDifferent?result?.date:undefined));
 if(!when||when>now)return unknown('Provide the actual accepted report date; it cannot be missing or in the future.');
 const expiry=after(when,24);if(expiry<now)return no('The selected French test is more than two years old.');
 if(!business&&graduate&&+expiry===+now)return unknown('On the exact second anniversary, the graduate checklist says less than two years while the French webpage says two years or less. Obtain confirmation or use unambiguously valid alternative evidence.');
 const accepted=['TCF Québec','TCF Quebec','TCF Canada','TCF','TEFAQ','TEF Québec','TEF Quebec','TEF Canada','TEF','DELF','DALF'];
 if(!test||!accepted.includes(test))return unknown('Identify the actual approved Quebec French test and official provider-issued report from an approved centre.');
 return evidence(a,prefix+'-test-evidence',business?'Current approved business French component reports; the full GPI includes the exact two-year anniversary':'Current approved PEQ French test with required actual components');
}
export function evaluateQuebecAdmission(rule:Extract<Rule,{kind:'quebec'}>,a:AssessmentAnswers,asOf:string):Result|null{
 const now=date(asOf);if(!now)return unknown('Check the assessment date.');
 if(rule.check==='business-education')return education(a,now,false);
 if(rule.check==='business-french'||rule.check==='peq-french')return french(rule,a,now);
 if(rule.check==='peq-work')return work(a,now);
 if(rule.check==='peq-reception')return rule.programme==='graduate'?education(a,now,true,true):work(a,now,true);
 if(rule.check==='peq-education')return education(a,now,true);
 return null;
}
