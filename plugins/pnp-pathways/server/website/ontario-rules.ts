import type {AssessmentAnswers,Finding,Rule,WorkRule,EducationRule,WorkPeriod} from './immigration-types.ts';
import {isNoc2021Code} from './noc-2021.ts';
import {ontarioInstitutions} from './ontario-institutions.ts';
type Result={finding:Finding;reason:string};
const out=(finding:Finding,reason:string):Result=>({finding,reason});
const date=(v?:string)=>{if(!v||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v?d:null;};
const num=(v?:string)=>v!==undefined&&/^\d+(\.\d+)?$/.test(v)&&Number.isFinite(Number(v))?Number(v):null;
const year=(d:Date,n:number)=>{const v=new Date(d);v.setUTCFullYear(v.getUTCFullYear()+n);return v;};
const any=(parts:Result[])=>parts.find(r=>r.finding==='met')??parts.find(r=>r.finding==='unknown')??parts[0];
const normal=(v:string)=>v.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const licence=(a:AssessmentAnswers):Result=>{const f=a.facts??{};if(f.onLicenceRequired==='no'||f.onLicenceHeld==='no')return out('unmet','No applicable legally mandatory licence exemption is established.');return f.onLicenceRequired==='yes'&&f.onLicenceHeld==='yes'?out('met','The applicant reports holding the actual legally mandatory Ontario/federal occupational authorization; documentary validation remains necessary.'):out('unknown','If relying on licensing, establish that the exact job legally requires the licence and that you actually hold it. A voluntary credential is not an exemption.');};
function graduate(a:AssessmentAnswers,asOf:string):Result{
 const f=a.facts??{},now=date(asOf)!;let missing=false;
 for(const e of a.educationHistory??[]){const end=date(e.end),level=num(e.level),months=num(e.months);if(e.province&&e.province!=='ON'||e.completed==='no'||level!==null&&level<2||e.recognized==='no')continue;if(!end||end>now||e.province!=='ON'||e.completed!=='yes'||level===null){missing=true;continue;}const last=year(end,3);if(last<now)continue;if(+last===+now){missing=true;continue;}
  if(!ontarioInstitutions.some(n=>normal(n)===normal(e.institution))){missing=true;continue;}
  // The law's master's/PhD/OCGC alternative does not add a universal full-time-duration minimum.
  const kind=e.onCredentialType;if(level>=5||kind==='college-graduate-certificate'||!kind&&f.onGraduateCertificate==='yes'&&(a.educationHistory??[]).filter(x=>x.province==='ON').length===1)return out('met','An actual recent Ontario master/doctorate or specifically evidenced Ontario College Graduate Certificate is reported at a listed institution.');
  if(kind&&kind!=='degree-diploma'){if(f.onGraduateCertificate==='yes')missing=true;continue;}
  if(f.onGraduateAcademicYears==='no')continue;
  if(f.onGraduateAcademicYears==='yes'||level>=3&&months!==null&&months>=24&&e.fullTime==='yes')return out('met','The actual listed Ontario degree/diploma and its normal two-full-time-academic-year duration are established; final transcript and completion evidence remain required.');missing=true;
 }
 return missing||f.educationComplete!=='yes'?out('unknown','Establish the exact listed Ontario institution, completion date/type and applicable academic-year evidence. Calendar months alone do not establish a two-year academic credential.'):out('unmet','No actual reported completed credential meets the recent Ontario graduate definition.');
}
export function evaluateOntarioRule(rule:Extract<Rule,{kind:'profile'}>,a:AssessmentAnswers,asOf:string,work:(r:WorkRule,a:AssessmentAnswers,d:string)=>Result,education:(r:EducationRule,a:AssessmentAnswers,d:string)=>Result):Result|null{
 if(!rule.check.startsWith('on-'))return null;const f=a.facts??{},now=date(asOf);if(!now)return out('unknown','Check the assessment date.');
 if(rule.check==='on-legal'){
  if(f.location==='outside')return out('met','Inland temporary-resident status is not required for an applicant applying from outside Canada; Ontario settlement intent remains evidenced separately.');
  if(f.location!=='canada')return out('unknown','Establish whether the application is made from inside Canada.');
  if(f.status==='maintained')return f.onMaintainedEvidence==='yes'?out('met','Actual timely-extension and preserved-status evidence is reported; its continuing authority and conditions still require validation.'):out('unknown','Establish the actual timely extension and preserved status/conditions. An expired permit alone does not establish maintained status.');
  const expiry=date(f.statusExpiry);if(expiry&&expiry<now)return out('unmet','The reported inland status has expired without a reported maintained-status basis.');
  if(!['work','worker','study','visitor'].includes(f.status??'')||!expiry)return out('unknown','Establish actual current Canadian temporary-resident status and its expiry. Other authorities require specific evidence.');
  return out('met','Reported valid temporary-resident status meets this initial inland check; actual status documents, Ontario intent and any interview obligations remain separate.');
 }
 if(rule.check==='on-qualification'){
  if(f.offerQualified==='no')return out('unmet','You report that the actual job qualifications or mandatory licensing requirements are not met.');
  if(f.onLicenceRequired==='yes'&&f.onLicenceHeld==='no')return out('unmet','The job legally requires an authorization which you do not hold.');
  return f.offerQualified==='yes'?out('met','Actual position qualifications are reported; the separate mandatory-licence/equity documentary conditions remain required.'):out('unknown','Establish actual job qualifications and any legally mandatory authorization.');
 }
 if(rule.check==='on-graduate')return graduate(a,asOf);
 if(rule.check==='on-high-language'){
  if(!['73300','73301'].includes(f.offerNoc??''))return out('met','The driver-only statutory language overlap does not apply to this actual NOC.');
  const grad=graduate(a,asOf);if(grad.finding==='met')return out('met','Actual recent Ontario graduation satisfies the exemption retained by both language clauses; its specific evidence confirmation remains separate.');
  const reports=[a.english,a.french],levels=reports.map(r=>r?.scaleConfirmed&&[r.listening,r.reading,r.writing,r.speaking].every(v=>/^\d+$/.test(v??'')&&Number(v)<=12)?[Number(r.listening),Number(r.reading),Number(r.writing),Number(r.speaking)]:null);
  if(levels.some(v=>v&&v.every(n=>n>=6)))return out('met','Actual reported CLB/NCLC6 reaches both overlapping driver language thresholds; approved test/date validation remains required.');
  if(levels.some(v=>v&&v.every(n=>n>=5)))return out('unknown','Non-graduate driver CLB/NCLC5-only evidence falls within the overlap: specific driver5(2) retains paragraph9 CLB6, while group73 trade5(3)–(4) uses CLB5. Obtain authoritative clarification; no easier threshold is assumed.');
  const inadequate=reports.every((r,i)=>r?.test==='Not taken'||levels[i]&&levels[i]!.some(n=>n<5));
  return inadequate&&grad.finding==='unmet'?out('unmet','Neither reported language alternative reaches the lower common threshold and no actual graduate exemption exists.'):out('unknown','Establish actual accepted language evidence or the exact recent Ontario graduate alternative.');
 }
 if(rule.check==='on-high-work'||rule.check==='on-low-work'){
  if(!isNoc2021Code(f.offerNoc)||f.offerNocConfirmed!=='yes')return out('unknown','Verify the actual offered NOC against duties before matching work experience.');
  const positionEvidence=rule.check==='on-low-work'&&a.confirmations?.['on-workforce-priority-teer-4-5-hours-status-and-position-evidence']==='met';
  let missingPosition=false;const scoped={...a,workHistory:(a.workHistory??[]).filter(w=>{if(w.province!=='ON')return false;if(w.onSamePosition==='no'||w.onLawfulResidence==='no')return false;if((w.onSamePosition!=='yes'||w.onLawfulResidence!=='yes')&&!positionEvidence){missingPosition=true;return false;}return true;})};if(missingPosition)scoped.facts={...f,workHistoryComplete:''};
  const clarify=(r:Result)=>r.finding==='unknown'&&missingPosition?out('unknown','Establish the actual exact offered position/location and lawful Ontario residence/work for the counted periods. '+r.reason):r;
  if(rule.check==='on-low-work')return clarify(work({kind:'work',years:2,months:9,hours:1170,hoursWindowMonths:12,province:'ON',match:'offer',sameOfferEmployer:true,fullTimeOnly:true,allowStudent:true,allowSelfEmployment:true},scoped,asOf));
  const driver=['73300','73301'].includes(f.offerNoc),same=(months:number)=>clarify(work({kind:'work',years:1,months,hours:months===6?780:390,province:'ON',match:'offer',sameOfferEmployer:true,fullTimeOnly:true,consecutive:true,allowStudent:true,allowSelfEmployment:true},scoped,asOf));
  const six=same(6);if(driver)return six;
  const grad=graduate(a,asOf),three=same(3),graduateWork=grad.finding==='unmet'?grad:three.finding==='unmet'?three:grad.finding==='met'&&three.finding==='met'?out('met','Actual eligible recent Ontario graduation and three consecutive same-position months/390hours are reported.'):out('unknown','The three-month alternative needs both eligible recent Ontario graduation and actual same-position Ontario work.');
  const codes=[...new Set([f.offerNoc,...(a.workHistory??[]).map(w=>w.noc).filter(n=>f.offerNoc!.startsWith('223')&&n.startsWith('213')||f.offerNoc==='33103'&&n==='31120'||f.offerNoc==='33102'&&['32101','31301'].includes(n))])];
  const standard:WorkRule={kind:'work',years:5,months:24,hours:3120,nocValues:codes,fullTimeOnly:true,allowStudent:true,allowSelfEmployment:true};const ordinary=work(standard,a,asOf);if(ordinary.finding==='met')return ordinary;
  const groups=new Map<string,WorkPeriod[]>();for(const w of a.workHistory??[]){if(!codes.includes(w.noc)||(num(w.hours)??0)<15)continue;const key=w.employer.trim().toLowerCase()+'|'+w.noc;groups.set(key,[...(groups.get(key)??[]),w]);}
  const single=any([...groups.values()].map(periods=>work({...standard,months:48,fullTimeOnly:false},{...a,workHistory:periods},asOf)).concat(out('unmet','No one-position fifteen-hour/four-year equivalent is reported.')));
  // Concurrency is a genuine overlap with at least two actual qualifying jobs totalling thirty hours weekly.
  const rows=(a.workHistory??[]).filter(w=>codes.includes(w.noc)&&w.paid==='yes'&&(w.province==='outside'||w.authorized==='yes')&&w.nocConfirmed==='yes'&&w.duties.trim()&&date(w.start)&&(!w.end||date(w.end))&&(num(w.hours)??0)>0);
  const points=[...new Set(rows.flatMap(w=>[+date(w.start)!,w.end?+date(w.end)!+86400000:+now]))].sort((x,y)=>x-y),derived:WorkPeriod[]=[];
  for(let i=0;i<points.length-1;i++){const start=points[i],end=points[i+1],active=rows.filter(w=>+date(w.start)!<=start&&(!w.end||+date(w.end)!+86400000>=end));if(active.length<2||active.reduce((s,w)=>s+(num(w.hours)??0),0)<30)continue;derived.push({id:'concurrent-'+i,start:new Date(start).toISOString().slice(0,10),end:new Date(end-86400000).toISOString().slice(0,10),province:'outside',noc:f.offerNoc,duties:'Internal intersection of verified concurrent qualifying actual work periods',hours:'30',employer:'Derived concurrent qualifying work',paid:'yes',authorized:'yes',nocConfirmed:'yes'});}
  const concurrent=work({...standard,nocValues:[f.offerNoc],fullTimeOnly:true},{...a,workHistory:derived},asOf);
  return any([six,graduateWork,ordinary,single,concurrent,licence(a)]);
 }
 if(rule.check==='on-high-education'){
  if(!isNoc2021Code(f.offerNoc))return out('unknown','Establish the actual offered NOC before selecting its education alternative.');
  const driver=['73300','73301'].includes(f.offerNoc);
  const exempt=licence(a);if(!driver&&exempt.finding==='met')return exempt;
  const trade=/^(72(?!6)|73|82|83|93(?!2)|6320)/.test(f.offerNoc)||f.offerNoc==='62200',level=trade?1:2;
  let classificationMissing=false;const eligible={...a,educationHistory:(a.educationHistory??[]).filter(e=>{if(e.recognized==='no')return false;if(!driver&&trade)return true;const kind=e.onCredentialType,level=num(e.level);if(kind==='degree-diploma')return true;if(kind==='ontario-college-certificate')return f.offerNoc==='33102'&&e.province==='ON';if(kind){if(level!==null&&level>=4)classificationMissing=true;return false;}if(level!==null&&level>=4)return true;if(level!==null&&level>=2)classificationMissing=true;return false;})};
  const foreign=(eligible.educationHistory??[]).some(e=>e.province==='outside'&&e.completed==='yes'&&(num(e.level)??0)>=level);
  const canadian=education({kind:'education',level:driver?2:level},{...eligible,educationHistory:eligible.educationHistory?.filter(e=>e.province!=='outside')},asOf).finding==='met';
  const provider=f.ecaProvider;if(foreign&&!canadian&&f.eca==='yes'&&!provider)return out('unknown','Identify the actual designated immigration ECA issuer. Ontario base screening does not require a federal primary NOC.');
  if(foreign&&!canadian&&provider&&!['CES','ICAS','WES','IQAS','ICES','MCC','PEBC','CACB'].includes(provider))return out('unmet','The reported issuer is not a documented designated immigration ECA organization.');
  const result=education({kind:'education',level:driver?2:level,eca:true},eligible,asOf);
  if(result.finding==='met'){
   const candidates=(eligible.educationHistory??[]).filter(e=>e.completed==='yes'&&(num(e.level)??0)>=level&&date(e.end)&&date(e.end)!<=now);
   if(!driver&&trade||candidates.some(e=>e.province==='outside'&&(num(f.ecaLevel)??0)>=2||(num(e.level)??0)>=4||e.fullTime==='yes'&&(num(e.months)??0)>=12)||f.onAcademicYearEvidence==='yes')return result;
   return out('unknown','Establish the Canadian programme’s actual one-full-time-academic-year degree/diploma or applicable Ontario33102 certificate evidence; no calendar-month shortcut is assumed.');
  }
  if(driver){const secondary=education({kind:'education',level:1,eca:true},{...a,educationHistory:a.educationHistory?.filter(e=>e.recognized!=='no')},asOf);return secondary.finding==='unmet'?secondary:out('unknown','Secondary-only/incomplete driver credential evidence does not resolve overlapping regulation5(2) and5(3)–(4) requirements. A valid actual postsecondary credential can satisfy both readings.');}
  if(classificationMissing&&result.finding==='unmet')return out('unknown','Establish whether the actual credential/equivalency is a degree or diploma; a generic certificate is not the special Ontario33102 college-certificate alternative.');
  return result.finding==='unmet'&&exempt.finding==='unknown'?out('unknown','Reported education does not establish an ordinary alternative; establish whether a real legally mandatory licence exemption applies.'):result;
 }
 if(rule.check==='on-physician'){
  if(rule.province==='OHIP')return f.onPhysicianOhip==='yes'?out('met','Actual OHIP billing registration is reported; registration evidence remains necessary.'):f.onPhysicianOhip==='no'?out('unmet','Actual OHIP billing registration is not held.'):out('unknown','Establish actual OHIP billing registration; a pending request is not registration.');
  if(rule.province==='CPSO')return f.onPhysicianGoodStanding==='no'||['postgraduate','none'].includes(f.onPhysicianCpsoClass??'')?out('unmet','Actual CPSO good standing or an eligible independent/academic/provisional class is absent.'):f.onPhysicianGoodStanding==='yes'&&['independent','academic','provisional'].includes(f.onPhysicianCpsoClass??'')?out('met','Actual eligible CPSO class and good standing are reported; current official certificate evidence remains necessary.'):out('unknown','Establish actual eligible CPSO certificate class and good standing.');
  if(rule.province==='SELF')return f.onPhysicianSelfEmployment==='no'?out('unmet','Neither current nor planned qualifying self-employed Ontario practice is reported.'):['current','planned'].includes(f.onPhysicianSelfEmployment??'')?out('met','Current or planned qualifying self-employed Ontario practice is reported; no invented operating-history minimum applies.'):out('unknown','Establish current or planned qualifying self-employed Ontario practice.');
  if(f.onPhysicianOhip==='no'||f.onPhysicianGoodStanding==='no'||f.onPhysicianSelfEmployment==='no'||['postgraduate','none'].includes(f.onPhysicianCpsoClass??''))return out('unmet','The actual OHIP/CPSO good-standing/eligible-class or qualifying self-employment condition is not met.');
  if(f.onPhysicianOhip!=='yes'||f.onPhysicianGoodStanding!=='yes'||!['independent','academic','provisional'].includes(f.onPhysicianCpsoClass??'')||!['current','planned'].includes(f.onPhysicianSelfEmployment??''))return out('unknown','Establish actual OHIP billing registration, eligible CPSO class/good standing and current or planned self-employed Ontario practice.');
  return out('met','The specific OHIP/CPSO and current/planned self-employment conditions are reported; actual registration and practice documents remain necessary.');
 }
 return null;
}
