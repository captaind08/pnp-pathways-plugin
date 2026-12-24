import type {AssessmentAnswers,Finding,Rule,WorkRule} from './immigration-types.ts';
import {isNoc2021Code} from './noc-2021.ts';
type Result={finding:Finding;reason:string};
type Evaluate=(rule:Rule,a:AssessmentAnswers,asOf:string)=>Result;
export type PeiCheck='offer'|'skilled'|'critical'|'intermediate'|'graduate'|'demand'|'ee-permit'|'exclusions'|'telework'|'trucking'|'business-education'|'business-language-study'|'business-ownership';
const yes=(reason:string):Result=>({finding:'met',reason}),no=(reason:string):Result=>({finding:'unmet',reason}),unknown=(reason:string):Result=>({finding:'unknown',reason});
const all=(parts:Result[])=>parts.find(p=>p.finding==='unmet')??parts.find(p=>p.finding==='unknown')??yes(parts.map(p=>p.reason).join(' '));
const any=(parts:Result[])=>parts.find(p=>p.finding==='met')??parts.find(p=>p.finding==='unknown')??no(parts.map(p=>p.reason).join(' '));
const date=(s?:string)=>{if(!s||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const d=new Date(s+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?d:null;};
const num=(s?:string)=>s!==undefined&&/^\d+(\.\d+)?$/.test(s)&&Number.isFinite(Number(s))?Number(s):null;
const months=(d:Date,n:number)=>{const v=new Date(d),day=v.getUTCDate();v.setUTCDate(1);v.setUTCMonth(v.getUTCMonth()+n);v.setUTCDate(Math.min(day,new Date(Date.UTC(v.getUTCFullYear(),v.getUTCMonth()+1,0)).getUTCDate()));return v;};
const choice=(s:string|undefined,want:string,label:string)=>!s||s==='unknown'?unknown('Provide '+label+'.'):s===want?yes(label+' reported.'):no(label+' is not met.');
export function evaluatePei(rule:Extract<Rule,{kind:'pei'}>,a:AssessmentAnswers,asOf:string,evaluate:Evaluate):Result{
 const f=a.facts??{},checkedDate=date(asOf);if(!checkedDate)return unknown('Check the assessment date.');const now:Date=checkedDate;
 const manual=(key:string)=>evaluate({kind:'manual',key},a,asOf);
 function education(level:number,minMonths=0,province?:string,recent=false,publicPei=false):Result{
  if(a.educationHistory===undefined)return unknown('Add the actual education history.');
  let incomplete=false;
  for(const e of a.educationHistory){
   if(e.completed==='no'||e.recognized==='no'||province&&e.province&&e.province!==province||recent&&e.province==='outside')continue;
   const n=num(e.level),duration=num(e.months),end=date(e.end);if(n!==null&&n<level||minMonths&&duration!==null&&duration<minMonths||end&&end>now||recent&&end&&end<months(now,-60))continue;
   if(publicPei&&e.pePubliclyFunded==='no')continue;
   if(rule.check==='business-language-study'&&e.fullTime==='no')continue;
   if(publicPei&&e.peCredentialType==='other')continue;
   if(e.completed!=='yes'||n===null||!end||!e.credential.trim()||!e.institution.trim()||!e.province||minMonths&&duration===null||e.recognized!=='yes'||publicPei&&e.pePubliclyFunded!=='yes'||publicPei&&e.peCredentialType!=='degree-diploma'||rule.check==='business-language-study'&&e.fullTime!=='yes'){incomplete=true;continue;}
   return yes('The actual completed recognized credential meets the published level, duration and location conditions. Documentary equivalency and institution evidence remain required.');
  }
  return incomplete?unknown('Complete the actual credential dates, duration, recognition and applicable degree/diploma or publicly funded PEI evidence.'):no('No reported completed credential meets these published education conditions.');
 }
 function work(r:Omit<WorkRule,'kind'>,input=a):Result{
  if(input.workHistory===undefined)return unknown('Add the actual paid work dates, hours, duties and employer.');
  return evaluate({kind:'work',allowStudent:true,allowSelfEmployment:true,...r},{...input,facts:{...input.facts,workHistoryComplete:input.facts?.workHistoryComplete??'yes'}},asOf);
 }
 function relatedWork(monthCount:number,canadianOnly=false,lmia=false):Result{
  const periods=a.workHistory?.map(w=>{
   const relation=w.peRelated==='no'?'no':w.noc===f.offerNoc?'yes':w.peRelated;
   if(relation==='no'||lmia&&w.peLmia==='no')return {...w,paid:'no'};
   if(relation!=='yes'||lmia&&w.peLmia!=='yes')return {...w,nocConfirmed:''};
   return w;
  });
  return work({years:null,months:monthCount,fullTimeOnly:canadianOnly,canadianOnly},{...a,workHistory:periods});
 }
 function status(permit=false):Result{
  if(f.location==='outside')return permit?no('This route requires current lawful Canadian work and the specified permit.'):yes('Canadian permit expiry is not a current condition while outside Canada; lawful residence evidence remains required.');
  if(f.location!=='canada')return unknown('Provide your current country of residence.');
  if(f.currentlyWorking==='yes'&&f.authorizedWork==='no')return no('Known unauthorized Canadian work is excluded.');
  if(f.status==='maintained')return permit?all([manual('pe-maintained-work'),choice(f.authorizedWork,'yes','Continuing authorized work')]):manual('pe-maintained-status');
  if(f.status==='restoration')return unknown('Restoration alone does not establish lawful status or permission to work; provide the actual basis and applicable PEI instructions.');
  const expiry=date(f.statusExpiry);if(!expiry||!f.status)return unknown('Provide the actual status and expiry.');
  if(expiry<now)return no('The reported Canadian status has expired.');
  if(permit&&f.status!=='work')return no('This condition requires a valid work permit.');
  return ['work','study','visitor'].includes(f.status)?yes('The reported status is unexpired.'):unknown('Establish actual lawful Canadian status.');
 }
 const currentEmployer=()=>all([choice(f.currentlyWorking,'yes','Current employment'),choice(f.authorizedWork,'yes','Current authorized work'),work({years:null,months:0,province:'PE',match:'employer',fullTimeOnly:true,endsAtAssessment:true})]);
 if(rule.check==='offer'){
  const hours=num(f.offerHours),duration=num(f.offerDurationMonths);
  return all([choice(f.hasOffer,'yes','Actual job offer'),choice(f.offerProvince,'PE','PEI employment location'),choice(f.offerFullTime,'yes','Full-time offer'),hours===null?unknown('Provide actual guaranteed paid offer hours.'):hours>=30?yes('The offer reaches30hours weekly.'):no('The offer is below30hours weekly.'),choice(f.offerSeasonal,'no','Non-seasonal employment'),rule.scope==='permanent'?choice(f.offerPermanent,'yes','Permanent offer'):f.offerPermanent==='yes'?yes('Permanent offer reported.'):f.offerPermanent==='no'?duration===null?unknown('Provide actual contract duration in months.'):duration>=24?yes('The contract reaches24months.'):no('The contract is shorter than24months.'):unknown('Is this offer permanent or fixed-term?'),choice(f.offerQualified,'yes','Actual job qualifications and licensing')]);
 }
 if(rule.check==='skilled')return all([education(2,24),work({years:5,months:24,fullTimeOnly:true}),...(rule.scope==='outside'?[]:[status(true),currentEmployer()])]);
 if(rule.check==='critical')return all([education(1),any([work({years:5,months:24,fullTimeOnly:true}),education(2,24,undefined,true)]),work({years:null,months:6,province:'PE',match:'employer',fullTimeOnly:true,consecutive:true,endsAtAssessment:true}),status(true),currentEmployer()]);
 if(rule.check==='intermediate')return all([education(1),any([work({years:5,months:24,fullTimeOnly:true}),education(2,24,undefined,true)]),relatedWork(6,true,true),status(),f.location==='outside'||f.location==='canada'&&f.currentProvince&&f.currentProvince!=='PE'?choice(f.peEmployerAuthorized,'yes','Prior outside-PEI recruitment authorization'):f.currentProvince==='PE'?yes('No outside-PEI recruitment condition is triggered.'):unknown('Provide current residence to check prior recruitment authorization.')]);
 if(rule.check==='graduate')return all([education(2,0,'PE',false,true),status(true),choice(f.pePermitType??f.permitType,'pgwp','Valid post-graduation work permit')]);
 if(rule.check==='demand')return all([education(1),relatedWork(12),f.location==='outside'?choice(f.peEmployerAuthorized,'yes','Prior overseas recruitment authorization'):f.location==='canada'?yes('No overseas recruitment condition is triggered.'):unknown('Provide current residence to check overseas authorization.')]);
 if(rule.check==='ee-permit'){
  const permit=f.pePermitType??f.permitType,studyProvince=f.peStudyProvince;
  if(!permit)return unknown('Provide the actual work-permit basis, including any outside-PEI study basis.');
  if(!['pgwp','spousal-study'].includes(permit))return permit==='other'?manual('pe-ee-other-permit'):yes('This permit category does not trigger the outside-PEI-study extra rule.');
  if(!studyProvince)return unknown('Where was the relevant study completed? For a study-linked spousal permit, use the spouse’s institution.');
  if(studyProvince==='PE')return yes('PEI study does not trigger the outside-PEI-study extra condition.');
  const expiry=date(f.statusExpiry);
  return all([work({years:null,months:9,province:'PE',match:'employer',fullTimeOnly:true,consecutive:true,endsAtAssessment:true}),expiry?expiry>=months(now,4)?yes('At least four calendar months remain on the permit at this assessment/EOI date.'):no('Less than four calendar months remain on the permit.'):unknown('Provide the actual permit expiry at the EOI date.'),status(true)]);
 }
 if(rule.check==='trucking')return f.offerNoc!=='73300'?isNoc2021Code(f.offerNoc)?yes('The special trucking NOC is not offered.'):unknown('Verify the actual offer NOC.'):all([work({years:null,months:12,nocValues:['73300']}),choice(f.peLongHaul,'yes','At least12months of actual long-haul driving')]);
 if(rule.check==='telework')return f.peTelework==='no'?yes('No telework reported.'):f.peTelework==='yes'?all([choice(f.currentProvince,'PE','Actual PEI residence'),choice(f.peVirtualEmployer,'no','Employer with a physical PEI business'),manual('pe-telework-policy')]):unknown('Does this job include any telework?');
 if(rule.check==='business-education')return education(1);
 if(rule.check==='business-language-study'){
  const completed=education(4,36);
  if(completed.finding==='unmet'&&a.educationHistory?.some(e=>e.completed==='yes'&&e.recognized!=='no'&&Number(e.level)>=1))return unknown('The guide differs between a three-year bachelor-or-higher language alternative and broader education wording. A shorter/lower credential needs PEI clarification; an independently valid test can satisfy the test alternative.');
  return all([completed,choice(f.peEnglishFrenchStudy,'yes','Qualifying English/French-taught degree'),manual('pe-business-language-degree')]);
 }
 if(rule.check==='business-ownership'){
  const mode=rule.scope??f.peBusinessType,ownership=num(f.ownership),investment=num(f.investment),operating=num(f.peBusinessExistingMonths);
  if(investment!==null&&investment<150000)return no('Eligible equity investment is belowCAD150,000.');
  if(rule.scope&&['new','purchase'].includes(rule.scope)){
   if(!['new','purchase'].includes(f.peBusinessType??''))return unknown('Choose whether you will start a new business or purchase an existing business before checking this specific pathway.');
   if(rule.scope!==f.peBusinessType)return no(rule.scope==='new'?'This pathway is for a new business; you selected purchase of an existing business.':'This pathway is for purchasing an existing business; you selected a new business.');
  }
  if(!mode)return unknown('Is this a new business or purchase of an existing business?');
  if(ownership===null||investment===null)return unknown('Provide actual ownership and eligible investment.');
  if(ownership<0||ownership>100)return unknown('Ownership must be from0to100%.');
  if(investment<150000)return no('Eligible equity investment is belowCAD150,000.');
  if(mode==='purchase')return all([ownership>=100/3||investment>=1000000?yes('The purchase ownership orCAD1million equity alternative is met.'):no('A purchase needs at least one-third ownership orCAD1million eligible equity.'),operating===null?unknown('How many months has the purchased business ordinarily operated?'):operating>=12?yes('The existing business reaches12months ordinary operation.'):no('The existing business has operated for fewer than12months.')]);
  if(mode==='new')return ownership===100?yes('Full new-business ownership reported.'):f.peBusinessOwnershipException==='no'?no('New-business ownership below100% requires an actual approved significant-economic-benefit exception.'):f.peBusinessOwnershipException==='yes'?manual('pe-business-approved-equity-exception'):unknown('A new business below100% ownership needs an actual approved exception, not an assumed purchase alternative.');
  return unknown('Choose the actual business ownership mode.');
 }
 if(rule.check==='exclusions'){
  const parts=[status(),choice(f.activeImmigrationApplication,'no','No active PEI/other provincial application')];
  if(a.workHistory?.some(w=>(!w.end||date(w.end)&&date(w.end)!>=now)&&w.selfEmployed==='yes'))parts.push(no('Reported current self-employment is an exclusion under the workforce guide.'));
  if(f.peShareholder==='yes')parts.push(no('A workforce application cannot be based on a job with a business in which the applicant is a shareholder.'));
  if(f.peCommissionOnly==='yes')parts.push(no('A commission-only sales position is excluded.'));
  if(f.location==='canada'&&f.refugeeClaim==='yes')parts.push(no('An unresolved or failed refugee/H&C claimant living in Canada is excluded by the guide.'));
  else if(f.location==='canada')parts.push(choice(f.refugeeClaim,'no','No unresolved/failed refugee/H&C claim'));
  if(f.misrepresentationRefusal==='yes'){
   const refused=date(f.misrepresentationDate);parts.push(!refused||refused>now?unknown('Provide the actual misrepresentation refusal date.'):months(refused,24)>now?no('The PEI guide prohibits reapplication within two years of a PEI misrepresentation refusal; other refusals also require review.'):unknown('The general exclusion list and two-year process rule differ. An older refusal needs provincial clarification.'));
  }else parts.push(choice(f.misrepresentationRefusal,'no','No prior misrepresentation refusal'));
  return all(parts);
 }
 return unknown('This PEI condition requires source review.');
}
