import type {AssessmentAnswers,Finding,Rule,WorkRule} from './immigration-types.ts';
import {isNoc2021Code} from './noc-2021.ts';
type Result={finding:Finding;reason:string};
type Evaluate=(rule:Rule,answers:AssessmentAnswers,asOf:string)=>Result;
export type TerritoryCheck='nt-offer'|'nt-status'|'nt-entry-work'|'nt-fr-work'|'nt-fr-transport'|'yt-offer'|'yt-work'|'yt-status'|'yt-policy-status'|'nt-business-mode'|'nt-business-plan'|'yt-business-experience'|'yt-business-personal'|'yt-business-ownership';
const yes=(reason:string):Result=>({finding:'met',reason}),no=(reason:string):Result=>({finding:'unmet',reason}),unknown=(reason:string):Result=>({finding:'unknown',reason});
const num=(v?:string)=>v!==undefined&&/^\d+(\.\d+)?$/.test(v)&&Number.isFinite(Number(v))?Number(v):null;
const date=(v?:string)=>{if(!v||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const d=new Date(v+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v?d:null;};
const all=(parts:Result[])=>parts.find(p=>p.finding==='unmet')??parts.find(p=>p.finding==='unknown')??yes(parts.map(p=>p.reason).join(' '));
const any=(parts:Result[])=>parts.find(p=>p.finding==='met')??parts.find(p=>p.finding==='unknown')??no(parts.map(p=>p.reason).join(' '));
const choice=(v:string|undefined,want:string,label:string)=>!v?unknown('Provide '+label+'.'):v===want?yes(label+' reported.'):no(label+' is not met.');
export function evaluateTerritory(rule:Extract<Rule,{kind:'territory'}>,a:AssessmentAnswers,asOf:string,evaluate:Evaluate):Result{
 const f=a.facts??{},scope=rule.scope??'',now=date(asOf);if(!now)return unknown('Check assessment date.');
 const manual=(key:string)=>evaluate({kind:'manual',key},a,asOf);
 const work=(r:Omit<WorkRule,'kind'>)=>a.workHistory===undefined?unknown('Add actual work periods, duties, dates, employer and paid hours.'):evaluate({kind:'work',...r},a,asOf);
 const education=()=>{
  if(a.educationHistory===undefined)return unknown('Add actual education and foreign equivalency.');
  const recognized=a.educationHistory.filter(e=>e.recognized!=='no');
  const result=evaluate({kind:'education',level:1,eca:true},{...a,educationHistory:recognized},asOf);
  return result.finding==='met'&&!recognized.some(e=>e.completed==='yes'&&num(e.level)!>=1&&e.recognized==='yes')?unknown('Establish recognition of the actual qualifying credential and institution.'):result;
 };
 if(rule.check==='nt-offer'||rule.check==='yt-offer'){
  const yt=rule.check==='yt-offer',hours=num(f.offerHours),permanent=f.offerPermanent??(f.offerDuration==='permanent'?'yes':f.offerDuration?'no':undefined);
  return all([choice(f.hasOffer,'yes','Actual job offer'),choice(f.offerProvince,yt?'YT':'NT','Job location in the territory'),choice(permanent,'yes','No-end-date permanent offer'),choice(f.offerSeasonal,'no','Year-round non-seasonal offer'),hours===null?unknown('Provide guaranteed weekly paid hours.'):hours>=(yt?35:30)&&(!yt||hours<=40)?yes('Weekly offer hours meet the published requirement.'):no(yt?'Yukon requires35–40weekly hours.':'The offer is below30weekly hours.'),choice(f.offerQualified,'yes','Actual job education and licensing qualifications'),f.offerNocConfirmed==='no'?no('The offered NOC does not match actual duties.'):!isNoc2021Code(f.offerNoc)||f.offerNocConfirmed!=='yes'?unknown('Verify an actual NOC against the offered duties.'):yes('Offered NOC verified against duties.'),choice(yt?f.ytRemoteOutside:f.ntRemoteOutside,'no','No work performed remotely outside the territory')]);
 }
 if(rule.check==='nt-status'||rule.check==='yt-status'){
  const yt=rule.check==='yt-status',fr=scope==='francophone',parts:Result[]=[];
  if(!yt&&!fr&&f.ntValidWorkPermit==='no')parts.push(no('An explicitly absent required Employer-Driven work permit cannot be replaced by a status label or general confirmation.'));
  if(f.refugeeClaim==='yes'||f.ntRefugeeClaimant==='yes')parts.push(no('A current refugee claim is excluded.'));
  if(yt&&f.ytBusinessRefugeeClaimant==='yes')parts.push(no('The reported refugee status or current refugee request is excluded from Yukon worker applications.'));
  if(yt&&f.ytBusinessImmigrationDenied==='yes')parts.push(no('The reported prior Canadian immigration denial is excluded by the Yukon worker conditions.'));
  if(f.offerQualified==='no')parts.push(no('Actual job qualifications are not met.'));
  if(f.location==='canada'){
   if(yt&&f.status==='visitor')parts.push(no('The Yukon handbook excludes current visitors. An unexpired visitor document does not satisfy this worker route.'));
   if(f.authorizedWork==='no'&&f.currentlyWorking==='yes')parts.push(no('Reported Canadian work is unauthorized.'));
   if(f.status==='maintained')parts.push(manual(yt?'yt-maintained-status':'nt-maintained-status'));
   else {
    const expiry=date(f.statusExpiry);
    if(!f.status||!expiry)parts.push(unknown('Provide actual Canadian status and expiry or documented maintained authorization.'));
    else if(expiry<now)parts.push(no('Reported non-maintained Canadian status has expired.'));
    else if(!yt&&!['work'].includes(f.status))parts.push(f.ntValidWorkPermit==='yes'?yes('A separate actual valid work permit is reported.'):f.ntValidWorkPermit==='no'?no('Visitor or study status alone does not establish the required valid work permit.'):unknown('Establish an actual valid work permit; visitor or study status alone is insufficient.'));
   }
  }else if(f.location==='outside'){
   if(!yt&&!fr)parts.push(choice(f.ntValidWorkPermit,'yes','Actual valid work permit required by Employer-Driven information'));
  }else parts.push(unknown('Provide current location.'));
  const foreign=a.educationHistory?.filter(e=>e.completed==='yes'&&e.province==='outside');
  if(!yt&&foreign?.length&&!a.educationHistory?.some(e=>e.completed==='yes'&&e.province!=='outside'&&e.recognized!=='no')){
   if(f.eca==='no')parts.push(no('Reported foreign education lacks the required immigration ECA.'));
   else {const issued=date(f.ecaDate);if(issued){const expiry=new Date(issued);expiry.setUTCFullYear(expiry.getUTCFullYear()+5);if(issued>now)parts.push(unknown('Correct the future-dated ECA issue date before assessing validity.'));else if(expiry<=now)parts.push(no('Foreign ECA has reached its five-year limit.'));}}
  }
  if(a.educationHistory?.length&&a.educationHistory.every(e=>e.recognized==='no'))parts.push(no('All reported education credentials are explicitly unrecognized.'));
  return all(parts.length?parts:[yes('No known contradictory status or qualification fact; full source evidence remains required.')]);
 }
 if(rule.check==='yt-policy-status'){
  const parts=[choice(f.ytBusinessRefugeeClaimant,'no','No current refugee status or refugee-status request'),choice(f.ytBusinessImmigrationDenied,'no','No prior Canadian immigration refusal')];
  if(f.location==='canada'){
   if(f.status==='maintained')parts.push(unknown('The recovered 2021 policy excludes implied status, while the 2026 handbook provides a maintained-status procedure. Obtain Yukon clarification for this actual case; a general evidence confirmation does not resolve it.'));
   else if(f.status!=='work')parts.push(choice(f.ytValidWorkPermit,'yes','Actual valid inland work permit required by policy 1.3.2'));
  }else if(f.location!=='outside')parts.push(unknown('Provide current location.'));
  return all(parts);
 }
 if(rule.check==='yt-business-ownership'){
  const ownership=num(f.ownership),parts:Result[]=[];
  parts.push(ownership===null?unknown('Provide your actual business equity percentage.'):ownership>100?unknown('Ownership cannot exceed100percent.'):ownership>=100/3?yes('Equity reaches the published one-third minimum.'):ownership>=33.33?unknown('A rounded33.33percent entry does not prove exact one-third equity; verify the share records.'):no('Equity is below the one-third minimum.'));
  if(ownership!==null&&ownership<100)parts.push(choice(f.ytBusinessPartnerStatus,'yes','All partners are Canadian citizens or permanent residents'));
  parts.push(choice(f.ytBusinessOtherApplicants,'no','No partnership with another YBNP applicant'),choice(f.ytBusinessHomeBased,'no','Business premises outside the applicant’s home'));
  if(f.ytBusinessMode==='purchase'){
   const years=num(f.ytBusinessSellerYears);parts.push(choice(f.ytBusinessSellerEligible,'yes','Citizen/PR seller who registered and operated the Yukon business'),years===null?unknown('Provide the prior owner’s Yukon operating period.'):years>=1?yes('Prior Yukon operation reaches one year.'):no('Prior Yukon operation is below one year.'),choice(f.ytBusinessPriorNomineeOwner,'no','No YBNP candidate/nominee owner during the previous five years'));
  }else if(f.ytBusinessMode!=='new')parts.push(unknown('Identify a new business or an existing-business purchase.'));
  const ordinary=all(parts);
  if(ordinary.finding!=='met'&&f.ytBusinessExceptionApproved==='yes')return manual('yt-business-specific-exception');
  return ordinary;
 }
 if(rule.check==='nt-entry-work'){
  const base={years:null,months:12,hours:1560,province:'NT',match:'offer' as const,fullTimeOnly:true,allowStudent:true,allowSelfEmployment:false,endsAtAssessment:true};
  const ordinary=all([choice(f.ntEntrySamePosition,'yes','Same actual nominating-employer position'),work({...base,sameOfferEmployer:true}),manual('nt-entry-same-employer')]);
  if(f.ntEntryTransferApproved==='no')return ordinary;
  const transferred=all([choice(f.ntEntryTransferApproved,'yes','Actual preapplication NTNP abuse-transfer approval'),work(base),manual('nt-entry-abuse-transfer')]);
  return any([ordinary,transferred]);
 }
 if(rule.check==='nt-fr-work'){
  const base={years:10,match:'offer' as const,fullTimeOnly:true,allowStudent:true,allowSelfEmployment:true};
  const one=all([work({...base,months:12,hours:1560}),manual('nt-fr-one-year')]);
  const six=all([work({...base,months:6,hours:780,province:'NT'}),manual('nt-fr-six-months')]);
  return all([education(),choice(f.ntWorkRelated,'yes','Work in the actual nominated occupation'),any([one,six])]);
 }
 if(rule.check==='nt-fr-transport'){
  if(f.location==='canada')return yes('The overseas applicant-only transport undertaking does not apply to this inland case.');
  return all([choice(f.location,'outside','Current overseas location'),choice(f.ntFrTransport,'yes','Employer-funded applicant round-trip transport without recovery'),manual('nt-fr-travel')]);
 }
 if(rule.check==='yt-work'){
  const months=scope==='critical'?6:scope==='express'?6:12;
  if(a.workHistory===undefined)return unknown('Add actual relevant full-time work history.');
  let incomplete=false;
  const eligible=a.workHistory.filter(w=>{
   if(w.ytRelated==='no'||w.ytFullTime==='no'||w.ytCoop==='yes'||w.student==='yes'||w.paid==='no'||w.nocConfirmed==='no')return false;
   if(w.ytRelated!=='yes'||w.ytFullTime!=='yes'||w.ytCoop!=='no'){incomplete=true;return false;}
   if(w.selfEmployed==='yes'&&w.ytSelfEmploymentProof!=='yes'){if(w.ytSelfEmploymentProof!=='no')incomplete=true;return false;}
   return true;
  });
  const result=evaluate({kind:'work',years:10,months,allowStudent:false,allowSelfEmployment:true},{...a,workHistory:eligible},asOf);
  const education=a.educationHistory===undefined?unknown('Add the actual completed secondary credential or equivalent.'):evaluate({kind:'education',level:1},{...a,educationHistory:a.educationHistory.filter(e=>e.recognized!=='no')},asOf);
  return all([result.finding==='met'?all([result,eligible.some(w=>w.selfEmployed==='yes')?manual('yt-self-employment-good-standing'):yes('Relevant employee history reported.')]):incomplete?unknown('Establish each counted period’s actual full-time schedule, directly related duties, non-co-op status and any self-employment good-standing evidence.'):result,education]);
 }
 if(rule.check==='yt-business-experience'){
  const owner=num(f.ownerYears),manager=num(f.managerYears),relevant=num(f.ytRelevantWorkYears),additional=num(f.ytAdditionalNonManagerialYears);
  const management=owner!==null&&owner>=3||manager!==null&&manager>=3?yes('At least three actual ownership or senior-management years reported.'):owner===null||manager===null?unknown('Provide actual ownership and senior-management years.'):no('Neither ownership nor senior management reaches three years.');
  const experience=relevant===null?unknown('Provide actual relevant work experience without double-counting overlapping dates.'):relevant<5?no('Fewer than five relevant years reported.'):additional===null||additional<5?unknown('The current form asks five additional non-managerial/non-entrepreneurial years, while current eligibility wording is broader. An overlap-only claim needs Yukon clarification; no automatic eight-year rule or overlap permission is inferred.'):yes('Five additional relevant non-managerial years reported, satisfying both published wordings.');
  return all([management,experience,choice(f.ytBusinessEducation,'yes','Required secondary and business-qualification education evidence')]);
 }
 if(rule.check==='nt-business-mode')return choice(f.ntBusinessMode,scope,'Actual proposed business mode');
 if(rule.check==='nt-business-plan'){
  if(scope==='personal'){
   if(f.businessProvince&&f.businessProvince!=='NT')return no('The actual proposed business destination is outside Northwest Territories.');
   const parts=[choice(f.ntRefugeeClaimant,'no','No current refugee claim'),choice(f.ntBusinessOtherPnpApplication,'no','No active application in another provincial/territorial programme')];
   if(f.location==='canada'){const expiry=date(f.statusExpiry);parts.push(f.status==='maintained'?manual('nt-business-maintained-status'):!expiry||!f.status?unknown('Provide actual lawful inland status and expiry.'):expiry<now?no('Actual inland status is expired.'):yes('Reported inland status is unexpired.'));}
   else if(f.location!=='outside')parts.push(unknown('Provide actual current location.'));
   return all(parts);
  }
  if(scope==='staffing'){
   const ft=num(f.ntFullTimeJobs),pt=num(f.ntPartTimeJobs);
   if(!['yes','no'].includes(f.ntYellowknife??''))return unknown('Identify the actual business location.');
   if(f.ntYellowknife==='yes')return ft!==null&&ft<1||pt!==null&&pt<1?no('Yellowknife staffing requires at least one full-time plus one part-time NWT-resident job.'):ft===null||pt===null?unknown('Provide both planned full-time and part-time NWT-resident staff counts.'):yes('Planned staffing reaches one full-time plus one part-time NWT-resident job.');
   return ft!==null&&ft>=1||pt!==null&&pt>=2?yes('Planned staffing reaches one full-time or two part-time NWT-resident jobs.'):ft===null||pt===null?unknown('Establish one full-time or two part-time NWT-resident jobs.'):no('Outside Yellowknife staffing requires one full-time or two part-time NWT-resident jobs.');
  }
  if(f.ntBusinessActivity==='home-based')return no('Home-based businesses are excluded.');
  if(f.ntBusinessActivity==='restaurant'&&f.ntYellowknife==='yes')return no('Restaurants in Yellowknife are excluded.');
  const parts=[!f.ntBusinessActivity?unknown('Identify actual proposed business activity.'):yes('The reported activity still requires the full source exclusion review.')];
  if(f.ntBusinessActivity==='restaurant'&&!['yes','no'].includes(f.ntYellowknife??''))parts.push(unknown('Establish whether this restaurant is in Yellowknife.'));
  if(f.ntBusinessMode==='purchase'){
   const years=num(f.ntPurchaseOwnerYears);parts.push(years===null?unknown('Provide continuous years under the same prior owner.'):years>=3?yes('The prior-owner period reaches three years.'):no('The purchase has fewer than three years with the same prior owner.'));
   parts.push(choice(f.ntPurchaseJobsRetained,'yes','Existing jobs and wages retained'));
  }else if(f.ntBusinessMode!=='new')parts.push(unknown('Identify a new business or actual purchase.'));
  return all(parts);
 }
 if(rule.check==='yt-business-personal'){
  if(f.businessProvince&&f.businessProvince!=='YT')return no('The actual proposed business destination is outside Yukon.');
  if(scope==='activity')return f.ytBusinessSector==='excluded'?no('The proposed sector or activity is explicitly excluded.'):f.ytBusinessSector==='strategic'?yes('A listed strategic sector is reported; full source business review remains required.'):unknown('Establish that the actual activity is in a listed eligible strategic sector.');
  const parts=[choice(f.ytBusinessRefugeeClaimant,'no','No refugee status or active refugee request'),choice(f.ytBusinessImmigrationDenied,'no','No prior Canadian immigration denial'),choice(f.ytBusinessOtherPnpApplication,'no','No active other provincial/territorial application'),choice(f.ytBusinessActiveManagement,'yes','Active Yukon management and residence commitment'),choice(f.ytBusinessAlreadyStarted,'no','Yukon business not already started or purchased before application')];
  return all(parts);
 }
 return unknown('The territory condition needs its applicable verified facts.');
}
