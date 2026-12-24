import type {AssessmentAnswers,Finding,Rule} from './immigration-types.ts';
import {isNoc2021Code} from './noc-2021.ts';
import {allocateQuebecWork} from './quebec-work-allocation.ts';
import {evaluateQuebecAdmission} from './quebec-admission-rules.ts';
type Evaluation={finding:Finding;reason:string};
const yes=(reason:string):Evaluation=>({finding:'met',reason}),no=(reason:string):Evaluation=>({finding:'unmet',reason}),unknown=(reason:string):Evaluation=>({finding:'unknown',reason});
const date=(v?:string)=>{if(!v||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v?d:null;};
const num=(v?:string)=>v!==undefined&&/^\d+(\.\d+)?$/.test(v)&&Number.isFinite(+v)?+v:null;
const after=(d:Date,m:number)=>{const r=new Date(d),day=r.getUTCDate();r.setUTCDate(1);r.setUTCMonth(r.getUTCMonth()+m);r.setUTCDate(Math.min(day,new Date(Date.UTC(r.getUTCFullYear(),r.getUTCMonth()+1,0)).getUTCDate()));return r;};
function months(a:number,b:number){const start=new Date(a),end=new Date(b);let n=(end.getUTCFullYear()-start.getUTCFullYear())*12+end.getUTCMonth()-start.getUTCMonth();if(+after(start,n)>b)n--;return n+(b-+after(start,n))/(+after(start,n+1)-+after(start,n));}
export function evaluateQuebec(rule:Extract<Rule,{kind:'quebec'}>,answers:AssessmentAnswers,asOf:string):Evaluation{
 const admission=evaluateQuebecAdmission(rule,answers,asOf);if(admission)return admission;
 const now=date(asOf);if(!now)return unknown('Check the assessment date.');const f=answers.facts??{};
 if(rule.check==='occupation'){
  if(!isNoc2021Code(f.assessmentNoc))return unknown('Provide an actual official NOC 2021 unit group for the intended regulated occupation.');
  if(f.assessmentNocConfirmed==='no')return no('You indicated that this primary NOC does not match the actual duties.');
  return f.assessmentNocConfirmed==='yes'&&f.assessmentTeer===f.assessmentNoc[1]?yes('The actual primary NOC and duties are established; reserved activity, authority and documentary recognition remain separate.'):unknown('Verify the actual primary duties and resolve the NOC/TEER mapping.');
 }
 if(rule.check==='regulatory-document'){
  const type=f.qcRegulatoryType,recognition=type==='partial-recognition'||type==='full-recognition',accepted=['regular-permit','restrictive-permit','temporary-permit','teaching-brevet','teaching-probation','competency-certificate','qualification-certificate','apprentice-card','candidate-attestation','partial-recognition','full-recognition'];
  if(['none','acknowledgement','ordinary-refusal','teaching-tolerance'].includes(type??''))return no('This is not an accepted regulatory authorization or actual partial/full recognition. A refusal with a qualifying bridging prescription must instead be established as actual partial recognition.');
  if(!type||!accepted.includes(type))return unknown('Identify the exact accepted regulatory document class and governing authority.');
  const issued=date(f.qcRegulatoryIssued);if(!issued||issued>now)return unknown('Provide the actual regulatory issue/recognition decision date; it cannot be in the future.');
  if(recognition)return +after(issued,60)>=+now?yes('Actual partial/full recognition is within five years. It does not need to authorize independent professional practice.'):no('The recognition decision is more than five years old.');
  const valid=f.qcRegulatoryValid,expiry=date(f.qcRegulatoryExpiry);
  if(valid==='yes')return expiry&&expiry<now||expiry&&expiry<issued?unknown('Resolve the current-validity claim and contradictory regulatory expiry date.'):yes('The reported authorization is still valid; its original issue date need not be within five years.');
  if(valid!=='no'||!expiry||expiry>now||expiry<issued)return unknown('Establish current validity or the authorization’s actual last valid date.');
  return +after(expiry,60)>=+now?yes('The authorization was valid within the preceding five years.'):no('The authorization was last valid more than five years ago.');
 }
 if(rule.check==='work'){
  if(rule.stream===4&&f.assessmentNocConfirmed==='no')return no('The claimed primary occupation is expressly inconsistent with actual duties.');
  const primary=f.assessmentNoc;if(!isNoc2021Code(primary)||f.assessmentNocConfirmed!=='yes')return unknown('Verify the actual primary NOC against duties.');
  const cutoff=+after(now,-60),intervals:{start:number;end:number;hours:number;qc:boolean;intern:boolean}[]=[];let missing=false;
  for(const w of answers.workHistory??[]){
   const start=date(w.start),last=w.end?date(w.end):now;if(!start||!last||last<start||start>now){missing=true;continue;}
   const end=Math.min(+now,+last+(w.end?86400000:0)),begin=Math.max(+start,cutoff);if(end<=begin)continue;
   if(!w.province||!isNoc2021Code(w.noc)){missing=true;continue;}
   const qc=w.province==='QC';if(rule.stream!==2?w.noc!==primary:qc?w.noc!==primary:w.noc[0]!==primary[0])continue;
   if(w.authorized==='no'||qc&&w.qcExcludedSector==='yes')continue;
   if(w.nocConfirmed==='no')continue;
   const intern=w.qcCompulsoryInternship==='yes';
   if(w.paid==='no'&&!intern){if(w.qcCompulsoryInternship!=='no')missing=true;continue;}
   const hours=num(w.hours);
   if(w.authorized!=='yes'||w.nocConfirmed!=='yes'||!w.duties.trim()||hours===null||hours<=0||hours>168||!['yes','no'].includes(w.paid)||!['yes','no'].includes(w.qcCompulsoryInternship??'')||intern&&w.qcInternshipEvidence!=='yes'||qc&&w.qcExcludedSector!=='no'||w.qcSchedule!=='ordinary'){missing=true;continue;}
   intervals.push({start:begin,end,hours:Math.min(30,hours),qc,intern});
  }
  // Allocate each calendar segment once. Paid ordinary work precedes the limited
  // compulsory-study exception; Quebec internships precede foreign internships.
  const points=[...new Set(intervals.flatMap(i=>[i.start,i.end]))].sort((a,b)=>a-b);
  let qp=0,fp=0,qi=0,fi=0,runStart:number|undefined;const segments:{duration:number;qp:number;fp:number;qi:number;fi:number}[]=[];
  for(let i=0;i<points.length-1;i++){
   const a=points[i],b=points[i+1],active=intervals.filter(v=>v.start<=a&&v.end>=b);let remaining=30;
   if(!active.length){runStart=undefined;continue;}runStart??=a;
   // A shared continuous-run anchor makes elapsed calendar-month measure additive.
   // Splitting a period or adding an overlapping job cannot manufacture a day.
   const elapsed=months(runStart,b)-months(runStart,a);
   const segment={duration:elapsed,qp:0,fp:0,qi:0,fi:0};
   for(const category of ['qp','fp','qi','fi'] as const)segment[category]=elapsed*Math.min(30,active.filter(v=>v.qc===(category[0]==='q')&&v.intern===(category[1]==='i')).reduce((s,v)=>s+v.hours,0))/30;
   segments.push(segment);
   for(const category of ['qp','fp','qi','fi']){
    const qc=category[0]==='q',intern=category[1]==='i',hours=Math.min(remaining,active.filter(v=>v.qc===qc&&v.intern===intern).reduce((s,v)=>s+v.hours,0)),value=elapsed*hours/30;remaining-=hours;
    if(category==='qp')qp+=value;else if(category==='fp')fp+=value;else if(category==='qi')qi+=value;else fi+=value;
   }
  }
  const qcIntern=Math.min(qi,3),foreignIntern=Math.min(fi,Math.max(0,3-qcIntern));
  const allocation=rule.stream===2?allocateQuebecWork(segments):{qc:qp+qcIntern,foreign:fp+foreignIntern};if(!allocation)return unknown('The overlapping work and internship allocation needs individual evidence review.');
  const {qc,foreign}=allocation,total=rule.stream!==2?qp+fp+Math.min(qi+fi,3):qc+foreign,minimum=rule.stream===4?36:rule.stream===1?12:24;
  if(total+1e-8>=minimum&&(rule.stream!==2||qc+1e-8>=12))return yes(`Reported lawful qualifying work reaches ${minimum} full-time-equivalent months in five years${rule.stream===2?', including twelve Quebec primary-occupation months and at most twelve outside Quebec':''}. Concurrent work/overtime cannot inflate time; compulsory diploma internships contribute at most three months in total. Evidence must substantiate all counted periods.`);
  if(missing||f.workHistoryComplete!=='yes')return unknown('Complete the qualifying work dates, paid hours, lawful acquisition, actual duties, compulsory-internship identity/evidence and past Quebec employer-sector facts. Nonstandard schedules need an individual evidence-based workload assessment.');
  return no(`The complete qualifying history does not establish ${minimum} full-time-equivalent months in five years${rule.stream===2?' including twelve in Quebec in the primary occupation; outside-Quebec experience is capped at twelve months and must share the first NOC digit':''}. Ordinary unpaid work is excluded; compulsory diploma internships contribute at most three months.`);
 }
 if(rule.check==='education'){
  let missing=false;
  for(const e of answers.educationHistory??[]){
   if(e.completed==='no'||e.recognized==='no')continue;const level=num(e.level),end=date(e.end),type=e.qcCredentialType;
   if(level!==null&&level<1)continue;
   if(rule.stream===1&&['general-secondary','preuniversity','aens'].includes(type??''))continue;
   if(!end||end>now||e.completed!=='yes'||e.recognized!=='yes'||!e.province||!type||level===null){missing=true;continue;}
   if(!['general-secondary','preuniversity','aens','vocational','college-technical','university','dep-asp'].includes(type)) {missing=true;continue;}
   if(rule.stream===2&&(type==='general-secondary'||type==='preuniversity'||type==='aens'&&e.province==='QC'))return yes('Completed recognized DES, pre-university DEC or Quebec AENS meets the Stream 2 education alternative; vocational programme hours do not apply to a general DES.');
   if(type==='aens')continue;
   if(rule.stream===2&&type==='dep-asp'){missing=true;continue;}
   if(rule.stream===1&&e.qcDirectProfession==='no')continue;
   if(rule.stream===1&&e.qcDirectProfession!=='yes'){missing=true;continue;}
   const value=e.province==='QC'?num(type==='university'?e.qcCredits:e.qcProgramHours):num(e.qcFullTimeYears);
   const minimum=e.province==='QC'?(type==='university'?30:rule.stream===2&&['vocational','dep-asp'].includes(type)?600:900):1;
   if(value===null){missing=true;continue;}if(value<minimum)continue;
   return yes('A completed recognized qualifying credential meets the actual programme hours/credits or foreign full-time study-year minimum. An unrelated field, RAC, documented completion pending diploma, and the applicable DEP/ASP alternative remain possible; immigration ECA is not imposed.');
  }
  return missing||f.educationComplete!=='yes'?unknown('Provide completed recognized credential type and exact applicable programme hours, university credits or full-time study-year equivalence; a calendar duration or general confirmation is insufficient.'):no('The complete education history contains no completed recognized credential meeting this stream’s qualifying education alternative.');
 }
 const prefix=rule.spouse?'qcSpouseFrench':'qcFrench',basis=f[prefix+'Submission'];
 if(basis==='order'&&rule.allowOrder){
  const type=f[prefix+'OrderType'],issued=date(f[prefix+'OrderIssued']);
  if(['temporary-permit','amf','other'].includes(type??''))return no('This record is not an accepted regular Quebec professional-order permit, order linguistic-requirement attestation or OQLF order-exam success record. Regulatory authorization is a separate requirement.');
  if(!['regular-permit','linguistic-attestation','oqlf'].includes(type??''))return unknown('Identify the actual accepted Stream 3 professional-order/OQLF French document.');
  if(!issued||issued>now)return unknown('Provide the actual order-document issue or OQLF success date.');
  if(type==='regular-permit'){
   const expiry=date(f[prefix+'OrderExpiry']),valid=f[prefix+'OrderValid'];
   if(valid==='yes'){if(expiry&&expiry<now||expiry&&expiry<issued)return unknown('Resolve the current-validity claim and order-permit expiry date.');}
   else if(valid!=='no'||!expiry||expiry>now||expiry<issued)return unknown('Establish current regular-permit validity or its actual last valid date.');
   else if(+after(expiry,24)<+now)return no('The regular professional-order permit expired more than two years ago for French evidence, independently of its five-year regulatory eligibility window.');
  }else if(+after(issued,24)<+now)return no('The order linguistic attestation or OQLF success record is more than two years old.');
  const evidence=answers.confirmations?.[prefix+'-professional-order'];
  return evidence==='met'?yes('Accepted Stream 3 order/OQLF evidence establishes Quebec oral 7 and written 5, with the exact two-year boundary included; this also covers the accompanying spouse oral minimum.'):evidence==='unmet'?no('The submitted order/OQLF French evidence is not established.'):unknown('Verify the actual professional-order/OQLF document and its linguistic scope.');
 }
 if(basis==='school'){
  const evidence=answers.confirmations?.[prefix+'-school-diploma'];return evidence==='met'?yes('Only an accepted French/Belgian/French-Swiss secondary diploma is submitted. No language-test expiry is imported onto this school-diploma alternative.'):evidence==='unmet'?no('No accepted school diploma is established.'):unknown('Verify the exact accepted school diploma submitted.');
 }
 if(basis==='none')return no('No accepted French evidence is submitted.');
 if(!['test','both'].includes(basis??''))return unknown('Identify which French evidence is actually submitted: standardized results, accepted school diploma, or both. The most recent submitted standardized result controls, including when a school diploma is also submitted.');
 const skills=['Listening','Speaking',...(rule.written?['Reading','Writing']:[])],levels=skills.map(s=>num(f[prefix+s]));
 if(levels.some(v=>v===null||!Number.isInteger(v)||v<1||v>12))return unknown('Correct every required Quebec-scale level to a whole number from 1 to 12 using the Quebec correspondence table. CLB/NCLC and fractional raw test scores are separate.');
 if(levels.some((v,i)=>(v??0)<(i<2?(rule.oral??0):(rule.written??0))))return no('The controlling submitted standardized result is below a required Quebec French component threshold; an accompanying school diploma cannot override it.');
 const result=rule.spouse?null:answers.french,test=f[prefix+'Test']||result?.test,selectedDifferent=!!f[prefix+'Test']&&f[prefix+'Test']!==result?.test,testDate=date(f[prefix+'Date']||(!selectedDifferent?result?.date:undefined));
 if(!testDate||testDate>now)return unknown('Provide the actual date of the most recent submitted approved French standardized result; it cannot be in the future.');
 if(+after(testDate,24)<+now)return no('The controlling submitted French result is more than two years old. Quebec includes the exact two-year anniversary.');
 const accepted=['TCF Québec','TCF Quebec','TCF Canada','TCF','TEFAQ','TEF Québec','TEF Quebec','TEF Canada','TEF','DELF','DALF'];
 if(!test||!accepted.includes(test))return unknown('Identify the exact accepted Quebec standardized test/diploma and approved provider.');
 if(f[prefix+'MostRecent']!=='yes')return unknown('Confirm this is the most recent standardized result actually submitted, not an older or unsubmitted result.');
 const evidence=answers.confirmations?.[prefix+'-test-evidence'];return evidence==='met'?yes('Required Quebec levels, approved-provider documentary evidence and the most recent submitted result within the inclusive two-year limit are established.'):evidence==='unmet'?no('The submitted test documentary evidence is not established.'):unknown('Verify the accepted approved-provider report, required components and Quebec correspondence.');
}
