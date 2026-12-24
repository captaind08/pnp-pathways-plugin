import type {AssessmentAnswers,EducationRule,WorkRule,Finding,Rule} from './immigration-types.ts';
import {isNoc2021Code,noc2021Teer} from './noc-2021.ts';
type Result={finding:Finding;reason:string};
const outcome=(finding:Finding,reason:string):Result=>({finding,reason});
const date=(v?:string)=>{if(!v||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v?d:null;};
const numeric=(v?:string)=>v&&/^\d+(\.\d+)?$/.test(v)&&Number.isFinite(Number(v))?Number(v):null;
function cohort(a:AssessmentAnswers):'pgwp'|'ordinary'|'unknown'{const f=a.facts??{};if(f.permitType==='pgwp')return 'pgwp';if(f.permitType==='lmia')return 'ordinary';if(f.permitType==='other'&&f.abPgwpExtension==='yes')return 'pgwp';if(f.permitType==='other'&&f.abPgwpExtension==='no')return 'ordinary';return 'unknown';}
export function evaluateAlbertaRule(rule:Extract<Rule,{kind:'profile'}>,answers:AssessmentAnswers,asOf:string,education:(r:EducationRule,a:AssessmentAnswers,d:string)=>Result,work:(r:WorkRule,a:AssessmentAnswers,d:string)=>Result):Result|null{
 const f=answers.facts??{},now=date(asOf);if(!now)return outcome('unknown','Check the assessment date.');
 if(rule.check==='ab-foreign-degree-window'){
  const eoi=f.abBusinessEoiDate?date(f.abBusinessEoiDate):now;
  const credential=answers.educationHistory?.find(e=>e.id===f.abForeignDegreeId);
  if(!eoi||!credential)return outcome('unknown','Select the actual foreign degree used for this pathway and check its completion date. The EOI date defaults to today for exploration.');
  const completed=date(credential.end);
  if(credential.province!=='outside'||credential.completed!=='yes'||!completed||completed>now||completed>eoi)return outcome('unknown','Establish the actual completed foreign degree, its date and the relevant EOI date. A future or unrelated credential is not substituted.');
  if(f.eca==='no')return outcome('unmet','The foreign-degree route requires a designated ECA showing Canadian degree equivalence.');
  const anniversary=(years:number)=>{const d=new Date(completed);d.setUTCFullYear(d.getUTCFullYear()+years);return d;};
  if(anniversary(10)<eoi)return outcome('unmet','This degree is older than the ten-year limit on the current eligibility page at the stated EOI date.');
  return anniversary(2)>=eoi?outcome('met','This selected degree falls within both published recency windows. Canadian degree equivalence and qualifying experience remain separate evidence checks.'):outcome('unknown','The current page allows ten years but the linked checklist says two. This degree falls in the disputed interval; obtain AAIP confirmation rather than treating it as automatically eligible or ineligible.');
 }
 if(rule.check==='ab-foreign-family-size'){
  const count=numeric(f.familySize),funds=numeric(f.settlementFunds);
  if(count===null||!Number.isSafeInteger(count)||count<1)return outcome('unknown','Provide the actual total family size before using the published settlement-funds table.');
  if(count>7)return outcome('unknown','The current table stops at seven family members. AAIP must confirm the amount for this family; no additional-member formula is invented.');
  if(f.fundsAccessible==='no'||funds===0)return outcome('unmet','The required settlement funds must be legally accessible and cannot be zero.');
  return outcome('met','This family size has a published table row. The correct community amount, six-month support and actual accessible funds still require the separate evidence check.');
 }
 if(rule.check==='ab-primary-offer-match'){
  if(!isNoc2021Code(f.offerNoc)||!isNoc2021Code(f.federalPrimaryNoc)||f.offerNocConfirmed!=='yes')return outcome('unknown','Establish actual offered duties/NOC and the actual primary NOC in the federal profile.');
  return outcome(f.offerNoc===f.federalPrimaryNoc?'met':'unmet','The actual primary Express Entry occupation must match the offered/current employment occupation exactly.');
 }
 if(rule.check==='ab-conditional-working-status'){
  if(f.currentlyWorking==='no'||f.location==='outside'||f.location==='canada'&&f.currentProvince&&f.currentProvince!=='AB')return outcome('met','The Alberta-current-worker permit condition is not triggered by the reported work/residence facts; other pathway conditions remain.');
  if(f.location!=='canada'||f.currentProvince!=='AB'||f.currentlyWorking!=='yes')return outcome('unknown','Establish whether you are currently working in Alberta before applying the conditional permit/status rule.');
  if(f.authorizedWork==='no'||f.status&& !['work','maintained'].includes(f.status))return outcome('unmet','A person already working in Alberta must hold a valid work permit or actual maintained status and lawful work authorization.');
  if(f.status==='maintained')return f.authorizedWork==='yes'?outcome('met','Maintained status is explicitly permitted for this pathway, with actual lawful work authorization.'):outcome('unknown','Establish continuing lawful work authorization under the actual maintained status.');
  const expiry=date(f.statusExpiry);if(expiry&&expiry<now)return outcome('unmet','The reported work permit has expired and no actual maintained-status alternative is reported.');
  return f.status==='work'&&expiry&&f.authorizedWork==='yes'?outcome('met','The actual Alberta worker reports a valid unexpired work permit and lawful work authorization.'):outcome('unknown','Establish the actual valid work permit, expiry and lawful work authorization.');
 }
 if(rule.check==='ab-tourism-status'){
  if(f.location==='outside'||f.currentProvince&&f.currentProvince!=='AB'||f.currentlyWorking==='no'||f.authorizedWork==='no')return outcome('unmet','Tourism requires actually living and currently working with legal authorization in Alberta.');
  if(f.status&&f.status!=='work')return outcome('unmet','Tourism requires its actual valid work permit; maintained or other status is not a substitute.');
  const expiry=date(f.statusExpiry);if(expiry&&expiry<now)return outcome('unmet','The reported Tourism work permit has expired.');
  if(f.permitType==='pgwp')return outcome('unmet','An ordinary PGWP is not one of the Tourism stream permitted work-permit bases.');
  if(f.permitType==='other'&&answers.confirmations?.['ab-tourism-wildfire-permit']==='unmet')return outcome('unmet','The other permit is not established as the specific IRCC wildfire temporary-special-measures alternative.');
  if(f.location!=='canada'||f.currentProvince!=='AB'||f.currentlyWorking!=='yes'||f.authorizedWork!=='yes'||f.status!=='work'||!expiry)return outcome('unknown','Establish actual Alberta residence/current employment, lawful work authorization and an unexpired work permit.');
  if(f.permitType==='lmia')return outcome('met','The actual valid LMIA-based work permit is reported; eligible occupation and actual LMIA/document evidence remain separate.');
  return f.permitType==='other'&&answers.confirmations?.['ab-tourism-wildfire-permit']==='met'?outcome('met','The specific valid IRCC wildfire temporary-special-measures permit is reported; its actual documentary basis must be supplied.'):outcome('unknown','Establish either the positive-LMIA permit or the actual IRCC wildfire temporary-special-measures permit; other permit categories are not generally admitted.');
 }
 if(rule.check==='ab-tourism-work'){
  const eligible=['54100','60030','60031','62020','62200','63200','64300','64301','64314','64320','64322','65200','65201','65210','65310','65311','65312','65320'];
  const periods=(answers.workHistory??[]).map(w=>w.temporaryResidentStatus==='no'?{...w,authorized:'no'}:w.temporaryResidentStatus!=='yes'&&w.validPermit!=='yes'?{...w,authorized:''}:w);
  const base:WorkRule={kind:'work',years:null,months:6,province:'AB',sameOfferEmployer:true,nocValues:eligible,fullTimeOnly:true,consecutive:true,allowStudent:true,weeklyHoursCap:168};
  const history={...answers,workHistory:periods},calendar=work(base,history,asOf);if(calendar.finding==='met')return calendar;
  const hours=work({...base,months:0,hours:780},history,asOf);
  if(hours.finding==='met')return outcome('unknown','The reported consecutive eligible work reaches 780 actual hours but fewer than six calendar months. The work subsection says six months OR 780 hours, while the offer subsection says six months (780 hours); obtain AAIP clarification rather than inventing a waiver or a universal conjunction.');
  return calendar.finding==='unknown'||hours.finding==='unknown'?outcome('unknown','Complete the actual eligible Alberta paid/authorized full-time work, dates and same-employer evidence.'):calendar;
 }
 if(rule.check==='ab-rural-status'){
  if(asOf<'2026-01-01')return outcome('unknown','Establish the Rural Renewal residence/permit policy applicable before January 1, 2026.');
  if(f.location==='outside')return outcome('met','Outside-Canada applicants are permitted; a Canadian work permit is not universally required.');
  if(f.location!=='canada')return outcome('unknown','Provide current country of residence.');
  if(f.status&&f.status!=='work')return outcome('unmet','A Canadian-resident Rural Renewal applicant needs a valid work permit under the January 1, 2026 rules.');
  const expiry=date(f.statusExpiry);if(expiry&&expiry<now)return outcome('unmet','The Canadian work permit has expired.');
  return f.status==='work'&&expiry?outcome('met','Reported Canadian work-permit status is unexpired; actual community and endorsement evidence remains separate.'):outcome('unknown','Establish the actual valid Canadian work permit and expiry date.');
 }
 if(rule.check==='ab-rural-occupation'){
  if(!isNoc2021Code(f.offerNoc))return outcome('unknown','Provide an actual NOC 2021 unit group for the offered job.');
  if(f.offerQualified==='no')return outcome('unmet','You report that the actual job qualifications or required licence are not met.');
  const teer=noc2021Teer(f.offerNoc);if(f.offerTeer!==teer)return outcome('unknown','Resolve the offered NOC and TEER mapping.');
  if(asOf<'2026-01-01')return outcome('unknown','Verify the residence-based occupation policy applicable before January 1, 2026.');
  if(Number(teer)>3&&(f.location==='outside'||f.location==='canada'&&f.currentProvince&&f.currentProvince!=='AB'))return outcome('unmet','TEER 4/5 offers require Alberta residence and a valid permit; outside-Alberta applicants are limited to TEER 0–3.');
  if(!f.location||f.location==='canada'&&!f.currentProvince||f.offerQualified!=='yes')return outcome('unknown','Establish actual residence, job qualifications and licensing.');
  return outcome('met','The typed residence/TEER and job-qualification checks pass; full exclusions, partial-NOC duties and licensing evidence remain separate.');
 }
 if(rule.check==='ab-rural-work'){
  if(!isNoc2021Code(f.offerNoc)||f.offerNocConfirmed!=='yes')return outcome('unknown','Verify the actual offered NOC against its duties before applying Rural Renewal Table 2.');
  const teer=Number(noc2021Teer(f.offerNoc)),ranges=[[0,1],[0,2],[1,4],[1,4],[2,5],[5,5]],range=ranges[teer];
  if(!range)return outcome('unknown','Establish the actual offered TEER.');
  const periods=(answers.workHistory??[]).map(w=>{
   if(w.province==='outside')return w;
   if(w.temporaryResidentStatus==='no')return {...w,authorized:'no'};
   if(w.temporaryResidentStatus!=='yes'&&w.validPermit!=='yes')return {...w,authorized:''};
   if(w.student==='yes'&&f.permitType==='pgwp'&&w.province==='AB'){
    const c=answers.confirmations?.['ab-rural-paid-coop-'+w.id];return c==='met'?{...w,student:'no'}:c==='unmet'?w:{...w,student:'',authorized:''};
   }
   return w;
  });
  const ordinary=work({kind:'work',years:1.5,months:12,fullTimeOnly:true,minTeer:range[0],maxTeer:range[1],...(teer===5?{match:'offer' as const}:{}),allowStudent:false,excludeCanadianStudentOnly:true,allowSelfEmployment:true},{...answers,workHistory:periods},asOf);
  if(ordinary.finding==='met'||f.permitType!=='pgwp')return ordinary;
  const candidate=education({kind:'education',level:2,province:'AB',months:24},answers,asOf),claim=answers.confirmations?.['ab-rural-community-graduate'];
  if(candidate.finding==='met'&&claim==='met')return outcome('met','A PGWP holder reports the actual two-year post-secondary credential from an IRCC DLI in the designated community, establishing the separate Rural Renewal work-experience exemption.');
  if(candidate.finding==='met'&&claim!=='unmet'||candidate.finding==='unknown'&&claim!=='unmet')return outcome('unknown','Establish whether the actual two-year Alberta credential was at an IRCC DLI in the endorsing designated community; the specific PGWP graduate exemption is not inferred from a generic diploma or confirmation.');
  return ordinary;
 }
 if(rule.check==='ab-rural-education'||rule.check==='ab-tourism-education'){
  if(f.abTradeCertificate==='yes')return outcome('met','The valid Alberta Qualification/AIT-recognized trade-certificate alternative is claimed; actual recognition and any AAIP assessment request still require evidence.');
  const canadian=education({kind:'education',level:1},{...answers,educationHistory:answers.educationHistory?.filter(e=>e.province&&e.province!=='outside')},asOf);if(canadian.finding==='met')return canadian;
  const foreign=answers.educationHistory?.some(e=>e.province==='outside'&&e.completed==='yes'&&date(e.end)&&date(e.end)!<=now&&Number(e.level)>=1);
  if(foreign){const level=numeric(f.ecaLevel);if(f.eca==='no'||level!==null&&level<1)return outcome('unmet','The foreign-credential route lacks the required ECA or reports below-secondary equivalence.');const issued=date(f.ecaDate);return f.eca==='yes'&&level!==null&&issued&&issued<=now&&['WES','CES','ICAS','IQAS','ICES','CACB','MCC','PEBC'].includes(f.ecaProvider??'')?outcome('met','A completed foreign credential and designated ECA reporting at least high-school equivalence are provided; no AOS permit/credential restrictions or unsourced ECA age limit are imported.'):outcome('unknown','Establish the designated ECA, issue date and high-school-or-higher equivalence.');}
  return f.educationComplete==='yes'?outcome('unmet','No completed secondary-or-higher credential or valid trade-certificate alternative is reported.'):outcome('unknown','Complete the credential history and applicable ECA/trade alternative.');
 }
 if(rule.check==='ab-rural-funds'){
  const required=f.location==='outside'||f.location==='canada'&&f.currentlyWorking==='no';
  if(f.location==='canada'&&f.currentProvince==='AB'&&f.currentlyWorking==='yes'&&f.authorizedWork==='yes')return outcome('met','The reported actual authorized Alberta employment does not trigger the published outside-Canada/not-working funds condition; requested evidence remains separate.');
  if(!required)return outcome('unknown','Establish the actual work/residence trigger. A working applicant outside Alberta cannot assume a funds waiver because the checklist has a broader bank-evidence request.');
  const funds=numeric(f.settlementFunds),count=numeric(f.familySize);
  if(f.fundsAccessible==='no'||funds===0)return outcome('unmet','Required Rural Renewal funds are inaccessible or zero, failing every published community/family minimum.');
  if(funds===null||count===null||!Number.isSafeInteger(count)||count<1||f.fundsAccessible!=='yes')return outcome('unknown','Provide the actual family count and unencumbered legally accessible funds.');
  const low=[8922,11107,13655,16579,18803,21208,23611],high=[11093,13810,16977,20613,23379,26367,29356],n=Math.min(count,7)-1,minimum=low[n]+Math.max(0,count-7)*2404,maximum=high[n]+Math.max(0,count-7)*2989;
  return funds<minimum?outcome('unmet','Reported funds are below even the lowest applicable published community-population minimum.'):funds>=maximum?outcome('met','Reported accessible funds reach the verified minimum for every published population bracket at this family size; actual bank/ownership/history evidence is still required.'):outcome('unknown','The amount depends on the actual designated-community population bracket; establish the applicable table row rather than assuming one.');
 }
 if(rule.check==='ab-aos-pgwp'||rule.check==='ab-aos-ordinary'){
  const actual=cohort(answers);return actual==='unknown'?outcome('unknown','Identify whether this permit is a PGWP or a covered PGWP-extension public-policy permit; those holders have distinct Alberta requirements.'):outcome(actual===(rule.check==='ab-aos-pgwp'?'pgwp':'ordinary')?'met':'unmet','The reported permit cohort determines which experience minimum applies; ordinary foreign-work alternatives do not replace the Alberta PGWP minimum.');
 }
 if(rule.check==='ab-aos-status'){
  if(f.location==='outside'||f.currentProvince&&f.currentProvince!=='AB')return outcome('unmet','AOS requires currently living and working in Alberta.');
  if(f.status&&f.status!=='work')return outcome('unmet','AOS requires an eligible valid work permit; maintained, restoration, visitor and other non-work status are not substituted.');
  if(f.currentlyWorking==='no'||f.authorizedWork==='no')return outcome('unmet','You must currently be working with legal authorization in Alberta.');
  const expiry=date(f.statusExpiry);if(expiry&&expiry<now)return outcome('unmet','The reported work permit has expired. A documentary attestation cannot override this known failure.');
  if(f.location!=='canada'||f.currentProvince!=='AB'||f.status!=='work'||f.currentlyWorking!=='yes'||f.authorizedWork!=='yes'||!expiry||!f.permitType)return outcome('unknown','Establish current Alberta residence/work, eligible work-permit basis, legal authorization and a valid expiry date.');
  return outcome('met','The typed Alberta residence, current authorized work and unexpired work-permit checks pass. Eligibility of the actual permit basis and exclusions still require documentary evidence.');
 }
 if(rule.check!=='ab-aos-education')return null;
 const actual=cohort(answers);if(actual==='unknown')return outcome('unknown','Establish the permit cohort before choosing ordinary education or the Alberta PGWP credential requirement.');
 if(actual==='pgwp'){
  const result=education({kind:'education',level:2,province:'AB',months:12},answers,asOf);
  return result.finding==='met'?outcome('met','The reported completed Alberta post-secondary credential meets the basic location/length threshold. Public funding, ministry-approved type and current/prior-study relationship still require the specific source evidence.'):result;
 }
 if(f.abTradeCertificate==='yes')return outcome('met','You claim the expressly listed valid Alberta Qualification/AIT-recognized trade-certificate education alternative. Actual validity/recognition and any AAIP assessment request still require evidence.');
 const canadian=education({kind:'education',level:1},{...answers,educationHistory:answers.educationHistory?.filter(e=>e.province&&e.province!=='outside')},asOf);
 if(canadian.finding==='met')return canadian;
 const foreign=answers.educationHistory?.some(e=>e.province==='outside'&&e.completed==='yes'&&date(e.end)&&date(e.end)! <= now);
 if(foreign){
  const equivalent=numeric(f.ecaLevel);
  if(f.eca==='no'||equivalent!==null&&equivalent<1)return outcome('unmet','The sole reported foreign-credential route has no required ECA or its stated equivalence is below Canadian high-school completion. A valid Canadian/trade alternative would be assessed separately.');
  if(f.eca!=='yes'||equivalent===null)return outcome('unknown','Establish the designated immigration ECA and completed Canadian high-school-or-higher equivalence.');
  if(f.ecaProvider==='other')return outcome('unmet','AOS requires an assessment from an IRCC-designated organization.');
  return outcome('met','You report a completed foreign credential with the required ECA high-school-or-higher equivalence. The source-specific designation/credential evidence remains required; no unsourced universal provincial five-year ECA-age limit is added.');
 }
 return answers.facts?.educationComplete==='yes'?outcome('unmet','No completed Canadian/foreign qualifying credential or claimed valid trade-certificate alternative is reported.'):outcome('unknown','Provide completed credential history or the applicable documented trade-certificate alternative.');
}

