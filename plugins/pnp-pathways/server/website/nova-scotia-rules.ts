import type {AssessmentAnswers,Finding,Rule,WorkRule} from './immigration-types.ts';
import {isNoc2021Code,noc2021Teer} from './noc-2021.ts';
type Result={finding:Finding;reason:string};
type Evaluate=(rule:Rule,a:AssessmentAnswers,asOf:string)=>Result;
export type NsCheck='offer'|'status'|'exclusions'|'secondary'|'construction-work'|'construction-education'|'graduate'|'graduate-language'|'physician'|'ee-work'|'ee-language'|'ee-physician'|'ee-letter'|'business-finance'|'business-language'|'business-education'|'graduate-business'|'business-policy'|'funds';
const yes=(reason:string):Result=>({finding:'met',reason}),no=(reason:string):Result=>({finding:'unmet',reason}),unknown=(reason:string):Result=>({finding:'unknown',reason});
const all=(parts:Result[])=>parts.find(p=>p.finding==='unmet')??parts.find(p=>p.finding==='unknown')??yes(parts.map(p=>p.reason).join(' '));
const any=(parts:Result[])=>parts.find(p=>p.finding==='met')??parts.find(p=>p.finding==='unknown')??no(parts.map(p=>p.reason).join(' '));
const date=(v?:string)=>{if(!v||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const d=new Date(v+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v?d:null;};
const num=(v?:string)=>v!==undefined&&/^\d+(\.\d+)?$/.test(v)&&Number.isFinite(Number(v))?Number(v):null;
const years=(d:Date,n:number)=>{const v=new Date(d);v.setUTCFullYear(v.getUTCFullYear()+n);return v;};
const choice=(v:string|undefined,want:string,label:string)=>!v||v==='unknown'?unknown('Provide '+label+'.'):v===want?yes(label+' reported.'):no(label+' is not met.');
export function evaluateNovaScotia(rule:Extract<Rule,{kind:'ns'}>,a:AssessmentAnswers,asOf:string,evaluate:Evaluate):Result{
 const f=a.facts??{},checked=date(asOf);if(!checked)return unknown('Check the assessment date.');const now:Date=checked;
 const manual=(key:string)=>evaluate({kind:'manual',key},a,asOf);
 function education(level=1,eca=false,edgeClarification=false):Result{
  if(a.educationHistory===undefined)return unknown('Add actual completed education and equivalency where required.');
  const usable=a.educationHistory.filter(e=>e.completed!=='no'&&e.recognized!=='no');
  const candidates=usable.filter(e=>e.completed==='yes'&&e.recognized==='yes'&&num(e.level)!>=level);
  const ecaDate=date(f.ecaDate),at=edgeClarification&&f.nsEoiStage==='processing'?date(f.nsEoiIntakeDate):now;
  if(!at||at>now)return unknown('Provide the actual original NSNP EOI date for this specified provincial ECA clock.');
  if(edgeClarification&&eca&&candidates.length&&candidates.every(e=>e.province==='outside')&&f.eca==='yes'&&num(f.ecaLevel)!>=level&&ecaDate&&+years(ecaDate,5)===+at)return unknown('The provincial ECA is exactly five years old at EOI. Verify the provincial wording and separate later federal validity; no automatic anniversary permission is assumed.');
  const answer={...a,educationHistory:usable,facts:{...f,educationComplete:f.educationComplete??'yes'}};
  const r=evaluate({kind:'education',level,eca},answer,at.toISOString().slice(0,10));if(r.finding!=='met')return r;
  const qualifying=usable.filter(e=>e.completed==='yes'&&num(e.level)!>=level&&date(e.end)&&date(e.end)!<=now);
  if(!qualifying.some(e=>e.recognized==='yes'))return unknown('Establish recognition of the actual completed institution and credential.');
  if(eca&&qualifying.every(e=>e.province==='outside')){
   if(!['CES','ICAS','WES','IQAS','ICES','MCC','PEBC','CACB'].includes(f.ecaProvider??''))return unknown('Identify the actual designated immigration ECA provider. Any occupation-specific federal provider rule remains separate.');
  }
  return r;
 }
 function status():Result{
  if(f.location==='outside')return yes('Outside Canada: establish lawful residence in the actual country through the documentary condition.');
  if(f.location!=='canada')return unknown('Provide current residence and actual lawful status.');
  if(f.currentlyWorking==='yes'&&f.authorizedWork==='no')return no('Known unauthorized Canadian work does not meet the requirements.');
  const expiry=date(f.statusExpiry),submitted=f.nsEoiStage==='processing'?date(f.nsEoiIntakeDate):now;
  if(f.status==='restoration')return no('Lost status or a restoration request does not establish the valid temporary status required for a new EOI.');
  if(f.nsEoiStage==='processing'){
   if(!submitted||submitted>now)return unknown('Provide the actual existing EOI submission date.');
   if(!expiry)return unknown('Provide the actual status-document expiry at intake.');
   if(expiry<submitted)return no('The reported status was expired at the actual EOI submission.');
   if(f.status==='maintained'||expiry<now)return manual('ns-existing-status-evidence');
  }else if(f.status==='maintained'||expiry&&expiry<now)return f.nsEoiStage==='new'?no('A new NSNP EOI requires valid unexpired temporary status; maintained status is not accepted for new submission.'):unknown('Establish new EOI versus an actual existing file and its original submission date.');
  if(!expiry||!['work','study','visitor','other'].includes(f.status??''))return unknown('Provide the actual unexpired Canadian temporary status document.');
  if(f.currentlyWorking==='yes'&&f.authorizedWork==='no')return no('Known unauthorized Canadian work does not meet the requirements.');
  return yes('The reported Canadian status is valid at the relevant submission date; continuing eligibility and documents remain required.');
 }
 function work(r:Omit<WorkRule,'kind'>,input=a):Result{
  if(input.workHistory===undefined)return unknown('Add actual paid work history, dates, duties and authorization.');
  const periods=input.workHistory.map(w=>w.nsNonArmsLength==='yes'?{...w,paid:'no'}:w.nsNonArmsLength!=='no'&&w.selfEmployed!=='yes'?{...w,nocConfirmed:''}:w);
  return evaluate({kind:'work',allowSelfEmployment:false,allowStudent:true,...r},{...input,workHistory:periods,facts:{...input.facts,workHistoryComplete:input.facts?.workHistoryComplete??'yes'}},asOf);
 }
 function tests(minimum:number,issued=false):Result{
  const at=f.nsEoiStage==='processing'?f.nsEoiIntakeDate:asOf;
  if(!date(at)||date(at)!>now)return unknown('Provide the actual original EOI date for this existing-file language check.');
  return any((['english','french'] as const).map(language=>{
   const report=a[language],clock=date(issued?report?.issuedDate:report?.date);
   if(clock&&+years(clock,2)===+date(at)!)return unknown('The report is exactly two years old at provincial submission. Check the precise provincial wording and separate federal validity; no automatic anniversary permission is assumed.');
   return evaluate({kind:'language',language,minimum,acceptedTests:language==='english'?['IELTS General Training','CELPIP General','PTE Core']:['TEF Canada','TCF Canada'],...(issued?{validityDate:'issued' as const}:{})},a,at!);
  }));
 }
 function ownership(value?:string):Result{const n=num(value);return n===null||n>100?unknown('Provide actual ownership from zero to100%.'):n>=100/3?yes('Ownership reaches at least one-third.'):n>=33.33?unknown('A rounded33.33% needs confirmation of the exact one-third equity requirement.'):no('Ownership is below one-third.');}
 const lico=(family:number)=>[30526,38002,46720,56724,64336,72560,80784][Math.min(family,7)-1]+Math.max(0,family-7)*8224;
 function income(field:string):Result{const family=num(f.familySize),annual=num(f[field]);if(family===null||!Number.isInteger(family)||family<1||annual===null)return unknown('Provide the actual annual income and total family size for the guide-linked Federal Income Table 2025 (LICO).');return annual>=lico(family)?yes('Reported annual income reaches the guide-linked LICO for the actual family size.'):no('Reported annual income is below the guide-linked LICO for the actual family size.');}
 const fieldNumber=(field:string,min:number,label:string)=>num(f[field])===null?unknown('Provide '+label+'.'):num(f[field])!>=min?yes(label+' reaches the minimum.'):no(label+' is below the published minimum.');
 if(rule.check==='status')return status();
 if(rule.check==='secondary')return education(1,rule.scope==='eca');
 if(rule.check==='offer')return all([choice(f.hasOffer,'yes','Actual job offer'),choice(f.offerProvince,'NS','Nova Scotia job location'),fieldNumber('offerHours',30,'Guaranteed paid weekly hours'),choice(f.offerSeasonal,'no','Year-round nonseasonal work'),choice(f.offerPermanent,'yes','Permanent offer with no end date'),choice(f.offerQualified,'yes','Actual job qualifications and licensing'),evaluate({kind:'profile',check:'occupation',occupationField:'offerNoc'},a,asOf)]);
 if(rule.check==='exclusions'){
  const graduate=rule.scope==='graduate',business=rule.scope==='business';
  const parts=[status()];
  if(!graduate&&f.currentPostSecondary==='yes')parts.push(no('Current Canadian post-secondary enrolment is excluded in this NSNP category.'));
  if(f.nsNominationLast12==='yes')parts.push(no('An NSNP nomination or AIP endorsement within the preceding12months is excluded.'));
  if(!business&&(f.nsApplicantOwnership==='yes'||f.nsCurrentSelfEmployed==='yes'))parts.push(no('Current worker employment that you own, co-own or control, or current self-employment, is excluded; unrelated past business ownership is not an automatic blanket bar.'));
  const planned=[f.nsIntendedNoc,...(f.hasOffer==='yes'&&f.offerProvince==='NS'&&f.offerAccept!=='no'?[f.offerNoc]:[])];
  if(rule.scope==='ee'&&planned.some(n=>isNoc2021Code(n)&&Number(noc2021Teer(n!))>3))parts.push(no('Known intended or accepted Nova Scotia TEER4/5 work is outside the provincial Express Entry stream. A skilled federal primary occupation does not erase a different actual planned job.'));
  if(!graduate&&f.misrepresentationRefusal==='yes'){
   const d=date(f.misrepresentationDate);parts.push(!d||d>now?unknown('Establish the actual misrepresentation finding and date.'):years(d,5)>now?no('The reported immigration misrepresentation finding is within five years.'):manual('ns-old-misrepresentation-evidence'));
  }
  return all(parts);
 }
 if(rule.check==='construction-work'){
  const periods=a.workHistory?.map(w=>w.nsRelated==='no'?{...w,paid:'no'}:w.noc===f.offerNoc||w.nsRelated==='yes'?w:{...w,nocConfirmed:''});
  return all([choice(f.nsEmployerNaics,'23','Construction employer NAICS23'),work({years:5,months:12,hours:1560,weeklyHoursCap:168},{...a,workHistory:periods})]);
 }
 if(rule.check==='construction-education'){
  const teer=isNoc2021Code(f.offerNoc)?noc2021Teer(f.offerNoc):undefined;
  return all([any([education(),choice(f.nsConstructionTraining,'yes','Actual completed construction-specific industry training')]),teer===undefined?unknown('Verify the actual offered occupation before choosing its construction language threshold.'):tests(['4','5'].includes(teer)?4:5,true)]);
 }
 if(rule.check==='graduate'){
  if(a.educationHistory===undefined)return unknown('Add the actual recent Nova Scotia programme.');
  const at=f.nsEoiStage==='processing'?date(f.nsEoiIntakeDate):now;
  if(!at||at>now)return unknown('Provide the actual EOI submission date for the graduate three-year completion clock.');
  const noc=f.offerNoc,minimum=noc==='33102'?24:30,types=noc==='33102'?['certificate','diploma','degree']:noc==='42202'?['diploma','degree']:['32102','32124'].includes(noc??'')?['diploma']:[];
  if(!types.length)return no('The offer is outside the current graduate occupation list.');
  let incomplete=false;
  for(const e of a.educationHistory){
   const end=date(e.end),weeks=num(e.nsWeeks),portion=num(e.nsProvincePercent);
   if(e.completed==='no'||e.province&&e.province!=='NS'||e.recognized==='no'||e.nsEligibleDli==='no'||e.nsStudyRelated==='no'||e.nsCredentialType&&!types.includes(e.nsCredentialType)||weeks!==null&&weeks<minimum||portion!==null&&portion<50||end&&years(end,3)<at)continue;
   if(end&&+years(end,3)===+at){incomplete=true;continue;}
   if(e.completed!=='yes'||e.province!=='NS'||!end||end>at||e.recognized!=='yes'||e.nsEligibleDli!=='yes'||e.nsStudyRelated!=='yes'||!e.nsCredentialType||weeks===null||portion===null||portion>100||!e.institution.trim()||!e.credential.trim()){incomplete=true;continue;}
   return yes('The actual completed eligible NSDLI programme meets the occupation-specific credential, weeks, recent-completion and50%physical-study conditions.');
  }
  return incomplete?unknown('Complete actual eligible DLI, credential type, dates, programme weeks, related field and physical NS study evidence.'):no('No reported programme meets the Nova Scotia Graduate requirements.');
 }
 if(rule.check==='graduate-language'){
  const basis=f.nsGraduateLanguageBasis;
  const alternate=basis==='native'?manual('ns-graduate-native-language'):basis==='documents'?manual('ns-graduate-documentary-language'):undefined;
  return alternate?any([tests(5),alternate]):!basis?any([tests(5),unknown('Identify any applicable native-language or specific teaching/employment documentary alternative before excluding it.')]):tests(5);
 }
 function physician(ee=false):Result{
  if(!isNoc2021Code(f.offerNoc))return unknown('Verify the actual physician occupation.');
  if(!['31100','31101','31102'].includes(f.offerNoc!))return no('This physician route is limited to NOC31100,31101or31102.');
  const employer=f.nsPhysicianEmployer??(['nova scotia health','nova scotia health authority','nsh','nsha'].includes(f.offerEmployer?.toLowerCase()??'')?'NSH':f.offerEmployer?.toLowerCase()==='iwk'?'IWK':undefined);
  const qualification=f.nsPhysicianQualification;
  const q=qualification==='mcc'?all([choice(f.ecaProvider,'MCC','Medical Council of Canada ECA'),evaluate({kind:'date',field:'ecaDate',mode:'withinYears',years:5},a,asOf),choice(f.eca,'yes','Actual immigration ECA')]):qualification===(ee?'canadian-medical-training':'licensing')?manual(ee?'ns-physician-canadian-training':'ns-physician-licensing'):unknown('Establish the route-specific MCC ECA or licensing/Canadian-medical-training alternative.');
  return all([choice(f.hasOffer,'yes','Accepted physician opportunity'),choice(f.offerProvince,'NS','Nova Scotia opportunity'),!employer?unknown('Identify actual NSH or IWK physician employer.'):['NSH','IWK'].includes(employer)?yes('Eligible public health authority reported.'):no('The opportunity is not from NSH or IWK.'),choice(f.offerQualified,'yes','Actual physician licensure and credential eligibility'),choice(f.nsPhysicianTwoYear,'yes','Two-year Nova Scotia service commitment'),q]);
 }
 if(rule.check==='physician')return physician();
 if(rule.check==='ee-work'){
  let missing=false;
  const periods=a.workHistory?.map(w=>{
   if(w.province!=='NS')return w;
   if(w.nsPhysicallyInProvince==='no')return {...w,paid:'no'};
   if(w.nsPhysicallyInProvince!=='yes'){missing=true;return {...w,nocConfirmed:''};}
   if(w.nsPgwpDependent==='yes'){
    if(w.nsPgwpStudyProvince&&w.nsPgwpStudyProvince!=='NS')return {...w,paid:'no'};
    if(w.nsPgwpStudyProvince!=='NS'){missing=true;return {...w,nocConfirmed:''};}
   }else if(w.nsPgwpDependent!=='no'){missing=true;return {...w,nocConfirmed:''};}
   return w;
  });
  const r=work({years:3,months:12,hours:1560,province:'NS',maxTeer:3,weeklyHoursCap:30,allowStudent:false},{...a,workHistory:periods});
  if(r.finding==='unmet'&&missing)return unknown('Establish actual physical Nova Scotia residence/work and any PGWP study basis for each counted period.');
  return all([r,education(1,true)]);
 }
 if(rule.check==='ee-language'){
  const noc=f.assessmentNoc??f.federalPrimaryNoc,teer=noc2021Teer(noc??'');
  if(!teer||Number(teer)>3)return unknown('Identify the actual skilled occupation for the provincial language threshold.');
  return tests(Number(teer)<=1?7:5,true);
 }
 function letter(physicianRoute=false):Result{
  const parts=[choice(f.nsEeLoi,'yes','Actual Nova Scotia nomination-stream Letter of Interest in Express Entry')];
  if(physicianRoute){const issued=date(f.nsEeLoiDate),at=f.nsEoiStage==='processing'?date(f.nsEoiIntakeDate):now;if(!issued||!at||issued>at||at>now)parts.push(unknown('Provide actual Letter of Interest issue and EOI submission dates.'));else parts.push((+at-+issued)/86400000<=30?yes('Physician EOI is within30calendar days of the Letter of Interest.'):no('The physician EOI is more than30calendar days after the Letter of Interest.'));}
  return all(parts);
 }
 if(rule.check==='ee-physician')return all([physician(true),letter(true)]);
 if(rule.check==='ee-letter')return all([letter(),fieldNumber('age',21,'Age'),education(1,true)]);
 if(rule.check==='business-language')return tests(rule.scope==='graduate'?7:5);
 if(rule.check==='business-education')return education(1,true,true);
 if(rule.check==='business-policy'){
  const parts=[choice(f.businessProvince,'NS','Actual Nova Scotia business'),choice(f.nsBusinessActiveManagement,'yes','Active local day-to-day management')];
  if(f.nsBusinessHome==='yes')parts.push(f.nsBusinessHomeApproval==='yes'?manual('ns-business-home-approval'):unknown('Home-based business exclusion and exceptional provincial-benefit wording need the actual applicable provincial decision; no automatic exception is inferred.'));
  else parts.push(choice(f.nsBusinessHome,'no','Ordinary non-home business premises'));
  return all(parts);
 }
 if(rule.check==='funds'){
  const family=num(f.familySize),funds=num(f.settlementFunds);
  if(family===null||!Number.isInteger(family)||family<1||funds===null)return unknown('Provide actual total family size and accessible settlement resources.');
  if(f.fundsAccessible==='no')return no('Borrowed or inaccessible resources do not meet the settlement condition.');
  const table=[15263,19001,23360,28362,32168,36280,40392],minimum=table[Math.min(family,7)-1]+Math.max(0,family-7)*4112;
  const bank=funds>=minimum?choice(f.fundsAccessible,'yes','Actual legally accessible settlement funds'):f.nsFundsReductionApproved==='yes'?manual('ns-funds-reduction-evidence'):unknown('Resources are below the IRCC Express Entry table referred to by the NS guide. A reduction for residence/job arrangements is discretionary and needs an actual provincial assessment; a generic offer confirmation is insufficient.');
  return all([bank,income('nsFamilyIncome'),!f.nsCountSpouseIncome?unknown('State whether the reported family income includes a spouse’s earnings.'):f.nsCountSpouseIncome==='yes'?choice(f.nsSpouseQualifyingOffer,'yes','Actual eligible permanent Nova Scotia spouse offer supporting the included income'):yes('No spouse income included.')]);
 }
 if(rule.check==='business-finance'){
  const hrm=f.nsBusinessHrm;if(!['yes','no'].includes(hrm??''))return unknown('Establish whether the actual business municipality is within HRM; a city name alone is insufficient.');
  const owner=num(f.ownerYears),manager=num(f.managerYears),share=num(f.nsBusinessOwnerShare);
  const experience=any([owner===null?unknown('Provide qualifying owner-manager years.'):owner<3?no('Owner-manager experience is below3years.'):share===null?unknown('Provide the actual equity held during qualifying ownership experience.'):share>=100/3?yes('Reported active owner-manager years and one-third equity reach the minimum.'):no('Qualifying ownership experience needs at least one-third equity.'),manager===null?unknown('Provide qualifying senior-manager years.'):manager>5?choice(f.nsBusinessManagerQualified,'yes','Actual qualifying senior management duties and authority'):no('Senior management experience must be more than5years, not exactly5.')]);
  return all([choice(f.businessProvince,'NS','Actual Nova Scotia business destination'),status(),f.currentPostSecondary==='yes'?no('Current Canadian post-secondary study is excluded from this business category.'):yes('No current Canadian study exclusion reported.'),fieldNumber('netWorth',hrm==='yes'?600000:400000,'Verifiable lawful net worth'),fieldNumber('investment',hrm==='yes'?150000:100000,'Eligible personal investment'),ownership(f.ownership),experience,choice(f.nsBusinessExperienceRecent,'yes','Qualifying business experience within preceding10years')]);
 }
 if(rule.check==='graduate-business'){
  const institutions=a.educationHistory?.map(e=>{
   const academic=num(e.nsAcademicYears),hours=num(e.nsInstructionHours),end=date(e.end);
   return all([choice(e.completed,'yes','Actual completed credential'),choice(e.province,'NS','Nova Scotia credential'),choice(e.recognized,'yes','Recognized institution and credential'),!e.nsCredentialType?unknown('Establish the actual degree or diploma type.'):['degree','diploma'].includes(e.nsCredentialType)?yes('Degree or diploma reported.'):no('A certificate-only credential is not the graduate-business degree/diploma alternative.'),['university','nscc'].includes(e.nsInstitutionType??'')?yes('Recognized NS university or NSCC reported.'):e.nsInstitutionType==='other'?no('An arbitrary private college is not an eligible graduate-business institution.'):unknown('Establish the actual eligible university or NSCC.'),academic===null?unknown('Provide actual full-time academic years; calendar months are not substituted.'):academic>=2?yes('At least two academic years reported.'):no('The credential is shorter than two academic years.'),hours===null?unknown('Provide actual instructional hours per week.'):hours>=15?yes('At least15instructional hours per week reported.'):no('Study below15instructional hours per week does not meet the published full-time definition.'),choice(e.fullTime,'yes','Full-time study throughout'),choice(e.nsInPerson,'yes','In-person study throughout'),choice(e.nsStudyResidence,'yes','Nova Scotia residence during study'),!end||end>now?unknown('Provide the actual past graduation date.'):yes('Past graduation date reported.')]);
  })??[];
  return all([fieldNumber('age',21,'Age'),status(),f.currentPostSecondary==='yes'?no('Current Canadian post-secondary study is excluded from this business category.'):yes('No current Canadian study exclusion reported.'),institutions.length?any(institutions):a.educationHistory===undefined?unknown('Add actual qualifying graduate education.'):no('No completed qualifying two-academic-year NS graduate credential reported.'),choice(f.status,'work','Current valid work status'),choice(f.permitType,'pgwp','Valid post-graduation work permit'),choice(f.businessProvince,'NS','Current business in Nova Scotia'),fieldNumber('nsBusinessMonths',12,'Actual current NS business operation months'),choice(f.nsBusinessContinuous,'yes','One full continuous year of current-business ownership/operation'),ownership(f.ownership),choice(f.nsBusinessActiveManagement,'yes','Actual local day-to-day active management'),income('nsOwnSalary'),choice(f.nsBusinessProfitSupport,'yes','Actual business profitability supporting the applicant')]);
 }
 return unknown('This Nova Scotia condition requires source-specific evidence.');
}
