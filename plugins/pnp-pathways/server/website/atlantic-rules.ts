import type {AssessmentAnswers,Finding,Rule} from './immigration-types.ts';
import {evaluateNsAipRule} from './ns-aip-rules.ts';
type Result={finding:Finding;reason:string};
const met=(reason:string):Result=>({finding:'met',reason});
const unmet=(reason:string):Result=>({finding:'unmet',reason});
const unknown=(reason:string):Result=>({finding:'unknown',reason});
function date(value?:string){if(!value||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;const d=new Date(value+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===value?d:null;}
function afterMonths(d:Date,months:number){const result=new Date(d),day=result.getUTCDate();result.setUTCDate(1);result.setUTCMonth(result.getUTCMonth()+months);const last=new Date(Date.UTC(result.getUTCFullYear(),result.getUTCMonth()+1,0)).getUTCDate();result.setUTCDate(Math.min(day,last));return result;}
const confirm=(a:AssessmentAnswers,key:string,label:string)=>a.confirmations?.[key]==='met'?met(label+' reported and supported by your confirmation.'):a.confirmations?.[key]==='unmet'?unmet(label+' is not established.'):unknown('Check '+label+' and its official evidence.');
export function evaluateAtlanticRule(rule:Extract<Rule,{kind:'profile'}>,answers:AssessmentAnswers,asOf:string,work:(rule:Extract<Rule,{kind:'work'}>,a:AssessmentAnswers,d:string)=>Result):Result|null{
 const f=answers.facts??{},now=date(asOf);if(!now)return unknown('Check the assessment date.');
 const ns=evaluateNsAipRule(rule,answers,asOf);if(ns)return ns;
 if(rule.check==='aip-nb-status-history'){
  if(f.nbClaimHistory==='yes'||f.refugeeClaim==='yes')return unmet('New Brunswick excludes active, approved or failed Canadian refugee/asylum or humanitarian-and-compassionate claims. A general history confirmation cannot override this reported exclusion.');
  if(f.nbClaimHistory==='unknown')return unknown('Check the broader NB Canadian refugee/asylum and humanitarian-and-compassionate history rule; a no-current-refugee-claim answer alone is not the same history.');
  if(f.location==='outside')return met('Canadian status-document expiry does not apply while outside Canada. Lawful current-country residence and the full NB immigration-history evidence remain required.');
  if(f.location!=='canada')return unknown('Provide the current country of residence for the NB lawful-status check.');
  if(f.currentlyWorking==='yes'&&f.authorizedWork==='no')return unmet('New Brunswick excludes unauthorized Canadian work.');
  if(f.status==='maintained')return answers.confirmations?.['nb-aip-status-history']==='met'?met('You specifically confirmed lawful maintained status, timely extension and continuing work authorization where applicable. The expired original document is not treated as an automatic failure.'):unknown('Establish actual lawful maintained status and any continuing work authorization under the NB status/history evidence condition.');
  const expiry=date(f.statusExpiry);if(!f.status||!expiry)return unknown('Provide Canadian status and its expiry, or an actual documented maintained-status claim.');
  if(expiry<now)return unmet('The reported non-maintained Canadian status has expired. Maintained status is not inferred from an expired visitor record or work permit.');
  return ['work','visitor','study'].includes(f.status)?met('The reported Canadian status is unexpired; the full NB lawful-residence and immigration-history evidence remains separate.'):unknown('Establish the actual lawful Canadian temporary-resident status.');
 }
 if(rule.check==='aip-nb-applicant'){
  if(f.currentPostSecondary==='yes')return unmet('New Brunswick excludes applicants currently enrolled in Canadian post-secondary education.');
  if(f.activeImmigrationApplication==='yes')return unmet('New Brunswick excludes applicants with an immigration application in process in any province, including New Brunswick. EOI-only pool profiles are distinct.');
  if(f.location==='canada'&&f.currentlyWorking==='yes'&&f.authorizedWork==='no')return unmet('Unauthorized Canadian work is excluded.');
  if(f.misrepresentationRefusal==='yes'){
   const refusal=date(f.misrepresentationDate);if(!refusal||refusal>now)return unknown('Provide the misrepresentation-refusal decision date.');
   if(afterMonths(refusal,60)>now)return unmet('A misrepresentation refusal within the past five years prevents an NB application.');
  }
  if(f.currentPostSecondary!=='no'||f.activeImmigrationApplication!=='no'||!['yes','no'].includes(f.misrepresentationRefusal??''))return unknown('Check current Canadian studies, active immigration applications and misrepresentation-refusal history.');
  return met('The reported study, active-application and five-year misrepresentation checks pass. Other status/history exclusions still require evidence.');
 }
 if(rule.check==='aip-ns-status'){
  const stage=f.nsAipEoiStage??(f.nsNpStageEntered==='yes'?undefined:f.nsEoiStage),intakeDate=f.nsAipEoiIntakeDate??(f.nsNpStageEntered==='yes'?undefined:f.nsEoiIntakeDate);
  if(asOf<'2026-06-18')return unknown('The June 18, 2026 checklist does not establish earlier intake rules.');
  if(f.location==='outside')return met('Canadian status-document rules do not apply while outside Canada; lawful residence and passport evidence remain required.');
  if(f.location!=='canada')return unknown('Provide your current country of residence.');
  if(f.status==='maintained'){
   if(!stage)return unknown('Was your EOI already accepted while you held a valid, unexpired status document?');
   if(stage==='new')return unmet('Nova Scotia does not accept maintained status for a new AIP EOI under its June 18, 2026 checklist.');
   const intake=date(intakeDate),expiry=date(f.statusExpiry);
   if(stage!=='processing'||!intake||!expiry||intake>now)return unknown('Provide the accepted EOI intake date and the original status-document expiry.');
   if(intake<date('2026-06-18')!)return unknown('This EOI predates the verified checklist; confirm the applicable intake cohort with Nova Scotia.');
   if(intake>expiry)return unmet('The reported status document had expired before EOI intake.');
   return confirm(answers,'ns-aip-maintained-processing','lawful maintained status during processing, valid status at intake, and any continuing work authorization');
  }
  const expiry=date(f.statusExpiry);
  if(!expiry||!f.status)return unknown('Provide your Canadian status and expiry date.');
  if(expiry<now)return unmet('Expired or restoration-pending Canadian status does not meet Nova Scotia’s AIP intake rule.');
  if(!['work','study','visitor'].includes(f.status))return unknown('Confirm an accepted valid Canadian immigration-status document.');
  if(f.status==='study')return confirm(answers,'ns-aip-dli-enrolment','current DLI enrolment evidence required with the study permit');
  return met('Reported Canadian status is valid and unexpired for a new EOI. Supporting documents remain required.');
 }
 if(rule.check==='aip-nl-status'){
  if(f.refugeeClaim==='yes'&&f.location==='canada')return unmet('Newfoundland and Labrador’s AIP FAQ excludes in-Canada refugee claimants.');
  if(f.location==='outside')return met('The in-Canada work-permit requirement does not apply while outside Canada.');
  if(f.location!=='canada')return unknown('Provide your current country of residence.');
  if(f.refugeeClaim!=='no')return unknown('Check whether the in-Canada refugee-claimant exclusion applies.');
  if(!f.status)return unknown('Provide your current Canadian status.');
  if(f.status!=='work')return unmet('The published NL AIP worker page requires a valid work permit for an in-Canada candidate. Maintained status is not substituted for that document.');
  const expiry=date(f.statusExpiry);if(!expiry)return unknown('Provide your work-permit expiry date.');
  return expiry>=afterMonths(now,4)?met('The reported work permit has at least four calendar months remaining.'):unmet('The published NL AIP worker rule requires at least four months remaining on the work permit before applying.');
 }
 if(rule.check==='aip-nl-mobility'){
  if(asOf<'2025-07-16')return unknown('The verified prior-province policy took effect July 16, 2025.');
  if(f.nlPreviousProvince==='no'){
   if(f.location==='canada'&&['AB','BC','MB','NB','NS','NT','NU','ON','PE','QC','SK','YT'].includes(f.currentProvince??''))return unknown('Your current residence is in another Canadian province or territory, but you report no previous residence outside Newfoundland and Labrador. Clarify that residence history and the applicable twelve-month NL employment policy before relying on this exemption. Work location alone is not treated as proof of residence.');
   return met('You report no residence in another Canadian province/territory before Newfoundland and Labrador.');
  }
  if(f.nlPreviousProvince!=='yes')return unknown('Have you lived in another Canadian province or territory before Newfoundland and Labrador?');
  const experience=work({kind:'work',years:100,months:12,province:'NL',fullTimeOnly:true,consecutive:true,allowStudent:true,allowSelfEmployment:false},answers,asOf);
  if(experience.finding==='met')return met('The reported history reaches twelve consecutive months of full-time NL employment. Residence, pay slips and intention to settle still require evidence.');
  if(f.nlMobilityExemption==='approved')return confirm(answers,'nl-aip-mobility-exemption','OIM’s formally approved prior-province policy exemption and supporting decision');
  if(experience.finding==='unmet'&&f.nlMobilityExemption==='none')return unmet('Twelve consecutive months of full-time NL employment are not established and you report no approved policy exemption.');
  return unknown('Establish twelve consecutive months of full-time NL employment, or OIM’s case-specific policy exemption. An exemption request or an expiring permit alone is insufficient.');
 }
 if(rule.check==='aip-nl-switch'){
  if(['no','continuing'].includes(f.nlExistingApproval??''))return met(f.nlExistingApproval==='continuing'?'You are continuing the same AIP endorsement, not seeking to switch between NLPNP and AIP. Ordinary endorsement validity and change-reporting conditions remain.':'You report no existing approval to switch between NLPNP and AIP.');
  if(f.nlExistingApproval!=='yes')return unknown('Check whether you are seeking to switch between NLPNP and AIP using an existing approval. Continuing the same AIP endorsement is different.');
  if(f.nlSwitchPermission==='none')return unmet('The March 2, 2026 policy does not permit switching an existing approval without an approved exceptional-circumstances exemption.');
  if(f.nlSwitchPermission==='approved')return confirm(answers,'nl-aip-switch-exemption','approved switching exemption, cancellation of the prior approval and a fresh EOI/ITA process');
  return unknown('A program-switch request is not approval. OIM must approve the exceptional-circumstances exemption before a fresh intake.');
 }
 return null;
}
