import type {AssessmentAnswers,EducationRule,Finding,Rule,WorkRule} from './immigration-types.ts';
import {isNoc2021Code,noc2021Teer} from './noc-2021.ts';
type Result={finding:Finding;reason:string};
type Evaluate=(rule:Rule,answers:AssessmentAnswers,asOf:string)=>Result;
export type NbCheck='exclusions'|'offer'|'education'|'experience'|'priority'|'graduate'|'mahe'|'graduate-language'|'ee-primary'|'ee-employment'|'critical-language'|'critical-work'|'critical-employer'|'pccg-programme'|'pccg-deadline'|'pccg-residence'|'si-work'|'si-residence'|'si-priority'|'si-remote'|'si-funds'|'selection'|'business-experience'|'business-mode'|'business-policy'|'business-points'|'pccg-cohort'|'language-dates'|'aip-education';
const result=(finding:Finding,reason:string):Result=>({finding,reason});
const yes=(s:string)=>result('met',s),no=(s:string)=>result('unmet',s),unknown=(s:string)=>result('unknown',s);
const date=(s?:string)=>{if(!s||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const d=new Date(s+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?d:null;};
const number=(s?:string)=>s!==undefined&&/^\d+(\.\d+)?$/.test(s)&&Number.isFinite(Number(s))?Number(s):null;
const month=(d:Date,n:number)=>{const v=new Date(d),day=v.getUTCDate();v.setUTCDate(1);v.setUTCMonth(v.getUTCMonth()+n);v.setUTCDate(Math.min(day,new Date(Date.UTC(v.getUTCFullYear(),v.getUTCMonth()+1,0)).getUTCDate()));return v;};
const all=(parts:Result[])=>parts.find(x=>x.finding==='unmet')??parts.find(x=>x.finding==='unknown')??yes(parts.map(x=>x.reason).join(' '));
const any=(parts:Result[])=>parts.find(x=>x.finding==='met')??parts.find(x=>x.finding==='unknown')??no(parts.map(x=>x.reason).join(' '));
const choice=(value:string|undefined,want:string,label:string)=>!value||value==='unknown'?unknown('Provide '+label+'.'):value===want?yes(label+' reported.'):no(label+' is not met.');
const normalized=(s?:string)=>s?.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')??'';
export const nbPccgProgrammes=[
 ['eastern-child-youth','Eastern: Child and Youth Care with Addictions Support Worker','Eastern College','42201','10'],
 ['eastern-ece','Eastern: Early Childhood Education','Eastern College','42202','10'],
 ['eastern-medical-admin','Eastern: Medical Administrative Specialist','Eastern College','13112','10'],
 ['eastern-psw','Eastern: Personal Support Worker','Eastern College','33102,44101','8'],
 ['oulton-ece','Oulton: Early Childhood Education / Educational Assistant','Oulton College','42202,43100','10'],
 ['oulton-child-youth','Oulton: Child and Youth Care / Human Services Counsellor','Oulton College','42201','10'],
 ['oulton-medical-office','Oulton: Medical Office Administration','Oulton College','13112','10'],
 ['oulton-lab-assistant','Oulton: Medical Laboratory Assistant','Oulton College','33101','10'],
 ['oulton-lab-technology','Oulton: Medical Laboratory Technology','Oulton College','32120','10'],
 ['oulton-practical-nurse','Oulton: Practical Nurse','Oulton College','32101','10'],
 ['oulton-paramedic','Oulton: Primary Care Paramedic','Oulton College','32102','10'],
] as const;
export function evaluateNewBrunswick(rule:Extract<Rule,{kind:'nb'}>,a:AssessmentAnswers,asOf:string,evaluate:Evaluate):Result{
 const f=a.facts??{},now=date(asOf);if(!now)return unknown('Check the assessment date.');const scope=rule.scope??'';
 const manual=(key:string)=>evaluate({kind:'manual',key},a,asOf);
 const education=(r:Omit<EducationRule,'kind'>)=>{
  if(a.educationHistory===undefined)return unknown('Add the actual completed education and any foreign equivalency evidence.');
  const v=evaluate({kind:'education',...r},{...a,facts:{...f,educationComplete:f.educationComplete??(a.educationHistory.length?'yes':'')}},asOf);
  if(v.finding!=='met')return v;
  const qualifying=a.educationHistory.filter(e=>e.completed==='yes'&&number(e.level)!>=r.level&&(!r.province||e.province===r.province)&&(!r.months||number(e.months)!>=r.months));
  return qualifying.some(e=>e.recognized==='yes')?v:qualifying.some(e=>e.recognized===undefined||e.recognized==='')?unknown('Establish that the actual qualifying credential and institution are recognized.'):no('The reported qualifying credentials are not recognized.');
 };
 const work=(r:Omit<WorkRule,'kind'>,answers=a)=>{
  if(answers.workHistory===undefined)return unknown('Add the actual paid work history, dates, duties and authorization.');
  // A supplied history is evaluated as reported. Missing periods/fields remain unknown;
  // an explicit unpaid/short/unrelated history cannot be rescued by a broad confirmation.
  const factual=answers.workHistory.map(w=>w.nocConfirmed==='no'?{...w,paid:'no'}:w);
  return evaluate({kind:'work',...r},{...answers,workHistory:factual,facts:{...answers.facts,workHistoryComplete:answers.facts?.workHistoryComplete??(factual.length?'yes':'')}},asOf);
 };
 const residence=(months:number)=>{
  if(f.location==='outside'||f.currentProvince&&f.currentProvince!=='NB')return no('This condition requires actual New Brunswick residence.');
  const start=date(f.residenceStart);if(!start||start>now||!f.currentProvince||f.location!=='canada')return unknown('Provide actual NB residence location and start date.');
  if(month(start,months)>now)return no('Reported NB residence is shorter than '+months+' months.');
  return yes('Reported NB residence reaches '+months+' months; the required address/status records remain evidence checks.');
 };
 const status=()=>{
  if(f.location==='outside')return yes('Canadian temporary-status document rules do not apply while outside Canada; lawful residence evidence remains required.');
  if(f.location!=='canada')return unknown('Provide the current country of residence.');
  if(f.currentlyWorking==='yes'&&f.authorizedWork==='no')return no('Known unauthorized Canadian work is excluded.');
  if(f.status==='maintained')return manual('nb-pnp-maintained-status');
  if(f.status==='restoration')return unknown('Restoration does not itself establish lawful current status or work authorization. The Critical guide has differing restoration/legal-status wording; obtain actual applicable evidence and clarification.');
  const expiry=date(f.statusExpiry);if(!expiry||!f.status)return unknown('Provide the actual current status and expiry, or documented maintained status.');
  if(expiry<now)return no('The reported non-maintained Canadian status has expired.');
  return ['work','study','visitor'].includes(f.status)?yes('Reported Canadian temporary status is unexpired.'):unknown('Establish the actual lawful temporary-resident basis.');
 };
 const offer=(permanent=false,candidateOnly=false)=>{
  const hours=number(f.offerHours),parts=[choice(f.hasOffer,'yes','An actual job offer'),choice(f.offerProvince,'NB','NB job location'),choice(f.offerFullTime,'yes','Full-time offer'),hours===null?unknown('Provide guaranteed weekly paid offer hours.'):hours>=30?yes('Offer reaches30 hours per week.'):no('The offer is below30 hours per week.'),choice(f.offerSeasonal,'no','Non-seasonal work'),choice(f.offerQualified,'yes','Actual job education/licensing qualifications')];
  if(permanent)parts.push(choice(f.offerPermanent,'yes','Permanent employment'));
  if(candidateOnly){if(f.nbPilotMajorityShareholder==='yes'||f.nbPilotSelfEmployment==='yes')parts.push(no('The pilot excludes the actual candidate-majority-shareholder or own-business/self-employment job.'));else {if(f.nbPilotMajorityShareholder!=='no'&&f.offerMajorityOwned!=='no')parts.push(unknown('Establish actual candidate majority shareholding. The combined applicant/spouse/control AIP answer does not identify candidate shareholding.'));parts.push(choice(f.nbPilotSelfEmployment,'no','No own-business or self-employed pilot job'));}}
  else if(f.nbSupportingEmployerMajorityShareholder==='yes')parts.push(no('The applicant or spouse/common-law partner is a majority shareholder in the supporting employer.'));
  else if(f.nbSupportingEmployerMajorityShareholder!=='no'&&f.offerMajorityOwned!=='no')parts.push(unknown('Establish actual applicant/spouse majority SHAREHOLDING. The AIP control/ownership answer alone does not identify shareholder status.'));

  if(f.offerNocConfirmed==='no')parts.push(no('The reported offered NOC does not match the actual duties.'));
  else if(!isNoc2021Code(f.offerNoc)||f.offerNocConfirmed!=='yes')parts.push(unknown('Verify an existing offered NOC against actual duties.'));
  return all(parts);
 };
 const graduate=()=>all([education({level:2,province:'NB'}),choice(f.nbGraduatePgwpEligible,'yes','PGWP-eligible NB programme'),residence(6),status()]);
 const mahe=()=>{
  const completed=a.educationHistory?.some(e=>e.completed==='yes'&&date(e.end)&&date(e.end)!<=now&&normalized(e.institution+' '+e.credential).includes('mahe')&&normalized(e.institution+' '+e.credential).includes('nursing'));
  return all([choice(f.nbMaheUnbDegree,'yes','Completed exact MAHE–UNB Dual Degree Nursing programme'),completed?yes('Actual completed MAHE nursing credential reported.'):a.educationHistory===undefined?unknown('Add the actual completed dual-degree credential.'):no('No completed MAHE–UNB nursing credential is reported.'),choice(f.nbNanbTemporaryRegistration,'yes','Valid temporary NANB registration'),f.offerNoc==='31301'?yes('RN NOC31301 offer reported.'):f.offerNoc?no('The nursing exception requires an RN NOC31301 offer.'):unknown('Provide the actual RN offer NOC.')]);
 };
 if(rule.check==='exclusions'){
  const critical=scope==='critical',business=scope==='business',ee=scope==='ee',parts:Result[]=[];
  if(f.currentPostSecondary==='yes')parts.push(critical||business?f.nbCurrentStudiesFullTime==='yes'?no('Full-time Canadian postsecondary studies are excluded by the pilot.'):f.nbCurrentStudiesFullTime==='no'?yes('The pilot does not impose a blanket exclusion on part-time study.'):unknown('The pilot excludes full-time Canadian studies; provide the actual study schedule.'):no('Current Canadian postsecondary enrolment is excluded.'));
  else parts.push(choice(f.currentPostSecondary,'no','No current excluded Canadian studies'));
  parts.push(choice(f.activeImmigrationApplication,'no','No active provincial immigration application'));
  if(f.misrepresentationRefusal==='yes'){
   const refused=date(f.misrepresentationDate);parts.push(!refused||refused>now?unknown('Provide the actual misrepresentation-refusal date.'):month(refused,60)>now?no('A misrepresentation refusal within five years is excluded.'):critical?unknown('The pilot guide conflicts between a five-year bar and any past misrepresentation refusal. Obtain clarification for this older refusal.'):yes('The reported refusal is outside the five-year bar.'));
  }else parts.push(choice(f.misrepresentationRefusal,'no','Misrepresentation-refusal history'));
  if(f.refugeeClaim==='yes'||f.nbClaimOutcome==='active'||f.nbClaimOutcome==='failed')parts.push(critical&&f.location==='outside'?yes('The pilot wording concerns unresolved/failed claimants living in Canada; full admissibility remains separate.'):no('The reported active/failed Canadian claim is excluded.'));
  else if(f.nbClaimHistory==='yes')parts.push(ee||critical||business?f.nbClaimOutcome==='approved'?yes('This source list does not add approved claims to the active/failed exclusion; actual status and other rules still apply.'):unknown('Clarify the actual claim outcome; this guide has a narrower active/failed exclusion.'):no('This pathway excludes active, approved or failed Canadian refugee/H&C claims.'));
  else parts.push(choice(f.nbClaimHistory,'no','Canadian refugee/H&C claim history'));
  if((critical||business)&&f.nbOtherProvinceProperty==='yes')parts.push(no('The pilot excludes property/business ownership in another Canadian province or territory.'));
  parts.push(status());return all(parts);
 }
 if(rule.check==='offer')return offer(scope==='permanent');
 if(rule.check==='education')return education({level:1,eca:true});
 if(rule.check==='experience')return all([work({years:null,months:6,province:'NB',match:'employer',fullTimeOnly:true,allowStudent:true,allowSelfEmployment:false,endsAtAssessment:true}),residence(6),status(),choice(f.currentlyWorking,'yes','Current NB employment'),choice(f.authorizedWork,'yes','Current authorized work')]);
 if(rule.check==='priority')return all([choice(f.nbGovernmentRecruitment,'yes','NB government-led recruitment'),relatedWork(5,12)]);
 function relatedWork(years:number,months:number,critical=false,source=a):Result{
  const input={...source,workHistory:source.workHistory?.map(w=>{if(critical&&(w.nbInternship==='yes'||w.student==='yes'))return {...w,paid:'no'};if(w.noc===f.offerNoc)return w;if(f.nbWorkRelated==='no'||a.confirmations?.['nb-related-work-'+w.id]==='unmet')return {...w,paid:'no'};if(f.nbWorkRelated==='yes'||a.confirmations?.['nb-related-work-'+w.id]==='met')return w;return {...w,nocConfirmed:''};})};
  return work({years,months,hours:1560,allowStudent:!critical,allowSelfEmployment:true},input);
 }
 if(rule.check==='graduate')return graduate();
 if(rule.check==='mahe')return mahe();
 if(rule.check==='graduate-language')return all([education({level:2,province:'NB'}),['english','french'].includes(f.nbGraduateInstruction??'')?yes('English/French NB instruction reported.'):f.nbGraduateInstruction==='other'?no('The reported programme was not taught in English/French.'):unknown('Provide the completed NB programme’s language of instruction.'),['0','1','2','3'].includes(f.offerTeer??'')?yes('Offer TEER0–3 reported.'):f.offerTeer?no('TEER4/5 has no graduate language-report exemption.'):unknown('Provide the offered NOC/TEER.')]);
 if(rule.check==='ee-primary'){
  const verified=f.assessmentNocConfirmed==='yes'&&isNoc2021Code(f.assessmentNoc),teer=noc2021Teer(f.assessmentNoc);
  return all([choice(f.expressEntry,'yes','Actual active Express Entry profile'),evaluate({kind:'date',field:'expressExpiry',mode:'future'},a,asOf),!verified?f.assessmentNocConfirmed==='no'?no('The primary NOC does not match actual duties.'):unknown('Verify the actual primary NOC against duties.'):Number(teer)>3?no('The provincial primary occupation must be TEER0–3.'):yes('Verified skilled primary occupation reported.'),work({years:10,months:12,hours:1560,match:'primary',consecutive:true,minTeer:0,maxTeer:3,allowStudent:true,allowSelfEmployment:true})]);
 }
 if(rule.check==='ee-employment')return all([offer(),choice(f.currentlyWorking,'yes','Current NB employment'),choice(f.authorizedWork,'yes','Current authorized work'),work({years:null,months:12,province:'NB',fullTimeOnly:true,consecutive:true,endsAtAssessment:true,minTeer:0,maxTeer:3,allowStudent:true,allowSelfEmployment:false}),residence(12),status()]);
 if(rule.check==='critical-employer'){
  const employers=['cookeaquaculture','jdirving','groupesavoie','groupewestco','imperialmanufacturing','mccainfoods'];const actual=normalized(f.offerEmployer);return all([offer(false,true),choice(f.nbEmployerParticipating,'yes','Actual participating Critical Worker employer'),actual?employers.some(x=>actual.startsWith(x))?yes('A named pilot employer is reported; actual employer participation/support still needs evidence.'):no('The reported legal employer is not one of the six named pilot employers.'):unknown('Provide the actual pilot employer legal name.'),f.nbRemoteWork==='yes'?all([residence(12),status(),choice(f.authorizedWork,'yes','Authorized remote work')]):f.nbRemoteWork==='no'?yes('No remote arrangement is claimed.'):unknown('Establish whether this actual pilot job is remote.')]);
 }
 if(rule.check==='critical-language'){
  const tests={kind:'any' as const,rules:[{kind:'language' as const,language:'english' as const,minimum:4,validityDate:'issued' as const,acceptedTests:['IELTS General Training','CELPIP General','PTE Core']},{kind:'language' as const,language:'french' as const,minimum:4,validityDate:'issued' as const,acceptedTests:['TEF Canada','TCF Canada']}]};
  const normal=evaluate(tests,a,asOf);return normal.finding==='met'?normal:a.confirmations?.['nb-critical-language-attestation']==='met'?unknown('A signed employer language attestation is reported, but the guide also requires valid test results for completeness. Acceptance needs official clarification.'):normal;
 }
 if(rule.check==='critical-work')return relatedWork(5,12,true);
 if(rule.check==='pccg-programme'){
  const row=nbPccgProgrammes.find(r=>r[0]===f.nbPccgProgramme);if(!f.nbPccgProgramme)return unknown('Select the actual completed participating college/programme pair.');if(!row)return no('The actual programme is not an eligible published pilot programme.');
  if(!row[3].split(',').includes(f.offerNoc??''))return f.offerNoc?no('The offered occupation does not match this exact published programme pair.'):unknown('Provide the offered NOC.');
  const credentials=a.educationHistory?.filter(e=>normalized(e.institution)===normalized(row[2]));if(a.educationHistory===undefined)return unknown('Add the actual completed college credential.');if(!credentials?.length)return no('The reported credential is not from the named participating college.');
  const candidates=credentials.map(e=>{if(e.completed==='no'||e.province&&e.province!=='NB'||number(e.months)!==null&&number(e.months)!<Number(row[4]))return no('The actual named-college credential is incomplete, outside NB or too short.');return all([choice(e.completed,'yes','Completed participating credential'),choice(e.province,'NB','NB campus'),date(e.end)&&date(e.end)!<=now?yes('Completion date has passed.'):unknown('Provide the actual past completion date.'),number(e.months)===null?unknown('Provide actual programme duration.'):yes('Duration reaches the published minimum.'),choice(e.recognized,'yes','Recognized credential')]);});return any(candidates);
 }
 if(rule.check==='pccg-deadline'){
  const completion=date(f.nbPccgCompletionDate),end=a.educationHistory?.find(e=>e.end===f.nbPccgCompletionDate);if(!completion)return unknown('Provide the completion date on the final transcript.');if(completion>now)return no('The pilot requires completed studies; the reported completion date is in the future.');if(!end)return unknown('The final-transcript completion date must match the actual credential record.');if((+now-+completion)/86400000>90)return no('The90-day offer, nomination and T13 application window has passed for a new initial application.');
  if(f.status==='study'&&date(f.statusExpiry)&&date(f.statusExpiry)!<now)return no('The reported study permit expired before a current timely T13 application was established.');return yes('The reported completion is within90 days. Actual nomination and timely T13 filing must still occur before the applicable deadline; they are not presumed.');
 }
 if(rule.check==='pccg-residence')return residence(6);
 if(rule.check==='si-work'){
  const checked={...a,workHistory:a.workHistory?.map(w=>w.selfEmployed!=='yes'?w:w.nbSiSelfEmploymentSector==='retail-food-accommodation'?{...w,paid:'no'}:w.nbSiSelfEmploymentProof!=='yes'||w.nbSiSelfEmploymentSector!=='other'?{...w,nocConfirmed:''}:w)};
  const qualifyingWork = (years:number) => scope==='workers'?relatedWork(years,12,false,checked):work({years,months:12,hours:1560,allowStudent:true,allowSelfEmployment:true},checked);
  const withinTen = qualifyingWork(10);
  const normal = asOf >= '2026-12-01' && withinTen.finding==='met' && qualifyingWork(5).finding!=='met'
    ? unknown('The overview uses a five-year work period and the detailed guide uses ten years. Obtain provincial confirmation if relying on older work.')
    : withinTen;
  return any([normal,all([education({level:2,province:'NB',months:12}),manual('nb-si-graduate-exemption')])]);
 }
 const strategicInvitation = date(f.nbSiInvitationDate);
 const strategicTransition = strategicInvitation && f.nbSiInvitationDate! < '2026-12-01';
 const strategicInvitationUnclear = !!f.nbSiInvitationDate && (!strategicInvitation || strategicInvitation > now);
 if(rule.check==='si-residence') {
  const minimum = asOf < '2026-12-01' || strategicTransition ? 6 : 12;
  const normal = strategicInvitationUnclear
   ? unknown('Check the issue date on your Strategic Initiative invitation.')
   : all([residence(minimum),status()]);
  return any([normal,all([choice(f.nbGovernmentRecruitment,'yes','NB government recruitment mission'),choice(f.hasOffer,'yes','Actual government-recruitment offer'),manual('nb-si-mission-exemption')])]);
 }
 if(rule.check==='si-priority'){
  const named=(a.educationHistory??[]).filter(e=>['universitedemoncton','ccnb','collegecommunautairedunouveaubrunswick'].includes(normalized(e.institution)));const qualification={...a,educationHistory:named};const graduateRoute=evaluate({kind:'education',level:2,province:'NB',months:12},qualification,asOf);
  const minimum = asOf < '2026-12-01' || strategicTransition ? 0 : 6;
  const graduateResidence = strategicInvitationUnclear
   ? unknown('Check the issue date on your Strategic Initiative invitation.')
   : residence(minimum);
  return any([all([choice(f.nbSiLetterOfInterest,'yes','Actual NB Letter of Interest'),manual('nb-si-priority-loi')]),all([graduateResidence,graduateRoute,choice(f.nbSiStudyPhysicalPresence,'yes','Studies in person entirely in NB'),choice(f.nbSiIntendedOccupationMatchesStudy,'yes','Intended occupation matches completed studies'),f.hasOffer==='yes'?yes('Actual employment offer reported.'):choice(f.nbSiWorkingNbContact,'yes','Required WorkingNB contact'),manual('nb-si-priority-graduate')])]);
 }
 if(rule.check==='si-remote'){
  const since=date(f.nbSiRemoteStart),employerProvince=f.nbSiRemoteEmployerProvince;return all([residence(12),status(),choice(f.nbSiRemote,'yes','Actual remote employment'),!employerProvince?unknown('Provide the remote employer province.'):['QC','outside'].includes(employerProvince)?no('The remote category requires a Canadian employer outside Quebec.'):['AB','BC','SK','MB','ON','NB','NS','PE','NL','NT','YT','NU'].includes(employerProvince)?yes('Employer is in Canada outside Quebec.'):unknown('Check the remote employer province.'),!since||since>now?unknown('Provide the actual remote-employment start date.'):month(since,12)<=now?yes('Remote employment reaches12 months.'):no('Remote employment is shorter than12 months.'),choice(f.authorizedWork,'yes','Authorized remote employment')]);
 }
 if(rule.check==='si-funds'){
  if(f.location==='canada'&&f.currentProvince==='NB')return status();if(f.hasOffer==='yes')return offer(scope==='permanent');return evaluate({kind:'profile',check:'ee-funds-table'},a,asOf);
 }

 if(rule.check==='aip-education'){
  const input={...a,educationHistory:a.educationHistory?.filter(e=>e.province==='outside'||e.recognized!=='no')};return evaluate({kind:'profile',check:'aip-education'},input,asOf);
 }
 if(rule.check==='language-dates'){

  const r=scope==='french'?a.french:a.english;if(!r?.issuedDate)return yes('No additional report-date fact is asserted; the applicable test validity rule still applies.');const issued=date(r.issuedDate),taken=date(r.date);if(!issued||!taken||issued>now||issued<taken)return unknown('Correct the actual language report issue date; it cannot be future-dated or precede the test.');return yes('Provided report issue date is chronologically consistent.');
 }
 if(rule.check==='pccg-cohort'){
  if(f.nbPccgCohortVerified==='no')return no('The actual cohort is not confirmed as eligible under the limited extension.');if(f.nbPccgCohortVerified!=='yes')return unknown('The public page does not publish a complete registration cutoff/cohort table. Obtain actual ImmigrationNB confirmation for this exact registered programme and completion cohort.');return manual('nb-pccg-official-cohort');
 }
 if(rule.check==='business-experience'){

  const owner=number(f.ownerYears),manager=number(f.managerYears),share=number(f.nbBusinessOwnerShare),employees=number(f.nbBusinessEmployeesSupervised);
  const common=[choice(f.nbBusinessExperienceRecent,'yes','Two qualifying years within the preceding five years'),employees===null?unknown('Provide the actual supervised employee count.'):employees>=2?yes('At least two employees supervised.'):no('The qualifying role requires at least two employees.')];
  return all([...common,any([all([owner===null?unknown('Provide active owner-management years.'):owner>=2?yes('Owner-management reaches two years.'):no('Owner-management is shorter than two years.'),share===null?unknown('Provide actual historical ownership.'):share>=51?yes('Historical ownership reaches51%.'):no('Historical ownership is below51%.')]),all([manager===null?unknown('Provide senior-management years.'):manager>=2?yes('Senior management reaches two years.'):no('Senior management is shorter than two years.'),choice(f.nbBusinessManagerQualified,'yes','Actual qualifying senior-management authority')])])]);
 }
 if(rule.check==='business-mode'){
  if(!f.nbBusinessType)return unknown('Choose the actual proposed business mode.');
  if(f.nbBusinessType==='purchase'){const years=number(f.nbPurchaseOwnerYears);return all([years===null?unknown('Provide the actual same-prior-owner business years.'):years>=3?yes('The purchase reaches the three-year same-owner minimum.'):no('The purchase is below the three-year same-owner minimum.'),manual('nb-business-purchase-retention')]);}
  if(['new','agriculture'].includes(f.nbBusinessType)){const jobs=number(f.newJobs);return all([jobs===null?unknown('Provide proposed qualifying new jobs.'):jobs>=1?yes('At least one new qualifying job planned.'):no('The selected new-business mode needs the qualifying job.'),manual('nb-business-new-job')]);}
  return no('The proposed business mode is not established as eligible.');
 }
 if(rule.check==='business-policy')return choice(f.nbBusinessActiveManagement,'yes','Planned active local New Brunswick management');
 if(rule.check==='business-points'){
  const score=number(f.nbBusinessPoints);if(score===null||score>100||!Number.isInteger(score))return unknown('Provide a valid whole-number NB business worksheet total0–100.');if(score<65)return no('The reported business worksheet is below65.');
  if(number(f.investment)===500000){const safe=number(f.nbBusinessGridSafeTotal);if(safe===null||!Number.isInteger(safe)||safe>score)return unknown('The guide omits an exact500000 investment row. Provide the independently supported subtotal excluding that disputed award.');if(safe<65)return unknown('This total may rely on the omitted exact500000 award; actual provincial clarification is required.');return manual('nb-business-exact500k-safe-total');}
  return yes('The reported business worksheet reaches65 without the exact500000 investment-row issue.');
 }
 if(rule.check==='selection'){
  const sector=f.employerNaics;if(asOf>='2026-02-03'&&sector?.replace(/\D/g,'').startsWith('72'))return no('The current notice restricts selection of accommodation/food-service employers (NAICS72). This finding is separate from minimum eligibility.');
  if(scope==='experience'&&asOf>='2026-05-04'&&asOf<'2026-12-02')return !f.offerSector?unknown('Provide the actual employer sector for the dated invitation priorities.'):['health','education','construction'].includes(f.offerSector)?yes('Reported sector is within the dated Experience invitation priorities.'):no('The dated Experience notice limits invitations to health care, education and construction.');
  return yes('Check the applicable draw and retain evidence of the actual employer sector and invitation.');
 }
 return unknown('This NB condition needs specific evidence.');
}
