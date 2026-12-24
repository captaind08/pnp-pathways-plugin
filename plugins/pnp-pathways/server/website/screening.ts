import {isNoc2021Code} from './noc-2021.ts';
import type {AssessmentAnswers,Criterion,Finding,Program,Rule,ScreeningResult} from './immigration-types.ts';

export {CATALOGUE_VERSION} from './research-version.ts';
import {CATALOGUE_VERSION} from './research-version.ts';
import {evaluateWork,evaluateEducation,evaluateProfile} from './profile-rules.ts';
import {evaluateQuebec} from './quebec-rules.ts';
import {evaluateSaskatchewanLanguage} from './saskatchewan-rules.ts';
import {evaluateNsSkilledRule} from './ns-skilled-rules.ts';
import {evaluateNewBrunswick} from './new-brunswick-rules.ts';
import {evaluateNovaScotia} from './nova-scotia-rules.ts';
import {evaluatePei} from './pei-rules.ts';
import {evaluateNewfoundland} from './newfoundland-rules.ts';
import {evaluateTerritory} from './territory-rules.ts';
export function validDate(value:string|undefined):Date|null {
 if(!value||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const date=new Date(value+'T12:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?date:null;
}
function anniversary(date:Date,years:number){const next=new Date(date);next.setUTCFullYear(next.getUTCFullYear()+years);return next;}
type Evaluation={finding:Finding;reason:string};
const outcome=(value:boolean,yes:string,no:string):Evaluation=>({finding:value?'met':'unmet',reason:value?yes:no});
const unknown=(reason:string):Evaluation=>({finding:'unknown',reason});
export function evaluateRule(rule:Rule,answers:AssessmentAnswers,asOf:string):Evaluation {
 const now=validDate(asOf);if(!now)return unknown('The assessment date is invalid.');
 if(rule.kind==='territory')return evaluateTerritory(rule,answers,asOf,evaluateRule);
 if(rule.kind==='nl')return evaluateNewfoundland(rule,answers,asOf,evaluateRule);
 if(rule.kind==='ns')return evaluateNovaScotia(rule,answers,asOf,evaluateRule);
 if(rule.kind==='pei')return evaluatePei(rule,answers,asOf,evaluateRule);
 if(rule.kind==='nb')return evaluateNewBrunswick(rule,answers,asOf,evaluateRule);
 if(rule.kind==='work')return evaluateWork(rule,answers,asOf);
 if(rule.kind==='education')return evaluateEducation(rule,answers,asOf);
 if(rule.kind==='profile')return evaluateSaskatchewanLanguage(rule,answers,asOf,evaluateRule)??evaluateNsSkilledRule(rule,answers,asOf,evaluateWork,evaluateEducation,evaluateRule)??evaluateProfile(rule,answers,asOf);
 if(rule.kind==='quebec')return evaluateQuebec(rule,answers,asOf);
 if(rule.kind==='unknown')return unknown(rule.reason);
 if(rule.kind==='effective'){
  if(!validDate(rule.on))return unknown('The policy transition date requires verification.');
  const active=asOf<rule.on?rule.before:rule.onOrAfter;
  return evaluateRule(active,answers,asOf);
 }
 if(rule.kind==='manual'){
  const value=answers.confirmations?.[rule.key];
  return value==='met'?{finding:'met',reason:'You confirmed this condition after reading its source. Supporting evidence is still required.'}:value==='unmet'?{finding:'unmet',reason:'You indicated that this condition is not met.'}:unknown('Read this condition and check the supporting evidence.');
 }
 if(rule.kind==='all'||rule.kind==='any'){
  if(!rule.rules.length)return unknown('No requirements have been documented for this condition.');
  const parts=rule.rules.map(r=>evaluateRule(r,answers,asOf));
  const finding:Finding=rule.kind==='all'?(parts.some(p=>p.finding==='unmet')?'unmet':parts.some(p=>p.finding==='unknown')?'unknown':'met'):(parts.some(p=>p.finding==='met')?'met':parts.some(p=>p.finding==='unknown')?'unknown':'unmet');
  const relevant=rule.kind==='any'&&finding==='met'?parts.filter(p=>p.finding==='met'):parts;
  return {finding,reason:relevant.map(p=>p.reason).join(' ')};
 }
 if(rule.kind==='language'){
  const result=answers[rule.language];
  if(result?.test==='Not taken')return {finding:'unmet',reason:'You reported that you have not taken a language test. Check any explicit evidence exemption separately.'};
  if(!result?.test||!result.date)return unknown('Provide a test name, date, and component levels.');
  const testDate=validDate(result.date);if(!testDate||testDate>now)return unknown('Check the language test date.');
  const date=rule.validityDate==='issued'?validDate(result.issuedDate):testDate;
  if(!date||date>now||date<testDate)return unknown('Provide the result issuance date required by this programme and check that it is not before the test date.');
  if(anniversary(date,rule.validYears??2)<=now)return {finding:'unmet',reason:'The language result has reached its validity limit on the assessment date.'};
  if(rule.acceptedTests&&!rule.acceptedTests.includes(result.test))return {finding:'unmet',reason:'The selected test is not accepted for this condition.'};
  if(!result.scaleConfirmed)return unknown('Confirm component levels against the official CLB/NCLC equivalency chart. Raw test scores are not CLB/NCLC levels.');
  const skills=rule.skills??['listening','reading','writing','speaking'];
  const levels=skills.map(skill=>result[skill as keyof typeof result]);
  if(levels.some(v=>typeof v!=='string'||!/^\d+(\.\d+)?$/.test(v)||!Number.isFinite(Number(v))||!Number.isInteger(Number(v))||Number(v)<0||Number(v)>12))return unknown('Provide a whole-number CLB/NCLC benchmark level from 0 to 12 for every required language skill. Use the official equivalency chart; fractional raw test scores belong in the optional original-score fields.');
  return outcome(levels.every(v=>Number(v)>=rule.minimum),`Every required component reaches level ${rule.minimum}.`,`At least one required component is below level ${rule.minimum}.`);
 }
 if(rule.kind==='familyFunds'){
  const funds=answers.facts?.[rule.field],dependants=answers.facts?.[rule.dependantsField];
  if(!funds||!/^\d+(\.\d+)?$/.test(funds)||!dependants||!/^\d+$/.test(dependants))return unknown('Provide available funds and the number of accompanying dependants; do not substitute the federal family-size definition.');
  const amount=Number(funds),count=Number(dependants),minimum=rule.base+rule.perDependant*count;
  if(!Number.isFinite(amount)||!Number.isSafeInteger(count)||!Number.isFinite(minimum))return unknown('Check the available-funds amount and accompanying-dependant count.');
  return outcome(amount>=minimum,`Reported funds meet CAD$${minimum.toLocaleString('en-CA')} for this accompanying family count.`,`Reported funds are below CAD$${minimum.toLocaleString('en-CA')} for this accompanying family count.`);
 }
 if(rule.kind==='familyTableFunds'){
  if(!validDate(rule.validFrom)||!validDate(rule.validUntil)||asOf<rule.validFrom||asOf>rule.validUntil)return unknown('The family-funds table is not verified for this assessment date.');
  const spouse=answers.facts?.[rule.spouseField],minor=answers.facts?.[rule.minorField],adult=answers.facts?.[rule.adultChildField],funds=answers.facts?.[rule.field];
  if(!['yes','no'].includes(spouse??'')||!/^\d+$/.test(minor??'')||!/^\d+$/.test(adult??'')||!/^\d+(\.\d+)?$/.test(funds??''))return unknown('Provide accompanying-spouse status, dependent children by age, and available funds using this programme’s family definition.');
  const minors=Number(minor),adults=Number(adult),amount=Number(funds);
  if(!Number.isSafeInteger(minors)||!Number.isSafeInteger(adults)||!Number.isFinite(amount))return unknown('Check the family counts and funds.');
  if(spouse==='no'&&adults>0)return unknown('The published table does not explicitly show one principal applicant with an adult dependent child; obtain confirmation of the applicable row.');
  const table=spouse==='yes'?rule.twoAdults:rule.oneAdult,extra=spouse==='yes'?rule.extraMinorTwo:rule.extraMinorOne;
  const last=table.length-1,minimum=table[Math.min(minors,last)]+Math.max(0,minors-last)*extra+adults*rule.extraAdult;
  if(!Number.isFinite(minimum))return unknown('The applicable family table row needs verification.');
  return outcome(amount>=minimum,`Reported funds meet the verified three-month family minimum of CAD$${minimum.toLocaleString('en-CA')}.`,`Reported funds are below the verified three-month family minimum of CAD$${minimum.toLocaleString('en-CA')}.`);
 }
 if(rule.kind==='number'){
  const raw=answers.facts?.[rule.field];
  if(rule.worksheetMaximum!==undefined&&(raw===undefined||raw.trim()===''||!/^\d+(\.\d+)?$/.test(raw)||!Number.isSafeInteger(Number(raw))||Number(raw)>rule.worksheetMaximum))return unknown(`Correct the worksheet total: enter a whole number from 0 to ${rule.worksheetMaximum}, checked against the official worksheet. An impossible total cannot establish eligibility.`);
  if(raw===undefined||raw.trim()===''||raw==='unknown'||!/^\d+(\.\d+)?$/.test(raw))return unknown('Provide a valid number for this condition.');
  const value=Number(raw);
  if(!Number.isFinite(value))return unknown('Check the number entered.');
  return outcome((rule.min===undefined||value>=rule.min)&&(rule.max===undefined||value<=rule.max),'The reported number meets this threshold.','The reported number does not meet this threshold.');
 }
 if(rule.kind==='choice'){
  const value=answers.facts?.[rule.field];
  if(value===undefined||value===''||value==='unknown')return unknown('This information has not been established.');
  return outcome(rule.values.includes(value),'Your answer meets this condition.','Your answer does not meet this condition.');
 }
 if(rule.kind==='codeSet'){
  const value=answers.facts?.[rule.field]?.trim();
  if(!isNoc2021Code(value))return unknown('Provide an existing official five-digit NOC2021 unit-group code verified against actual duties; a title or plausible-looking number is insufficient.');
  const listed=(rule.values.includes(value)||!!rule.prefixes?.some(prefix=>value.startsWith(prefix)))&&!rule.excludedPrefixes?.some(prefix=>value.startsWith(prefix));
  return outcome(rule.exclude?!listed:listed,'The reported code passes this published occupation-list check; duties and qualifications still need evidence.','The reported code does not meet the published occupation-list condition.');
 }
 if(rule.kind==='date'){
  const date=validDate(answers.facts?.[rule.field]);
  if(!date)return unknown('Provide a valid date for this condition.');
  if(rule.mode==='future')return outcome(date>=now,'The reported date has not passed.','The reported date has passed.');
  if(date>now)return unknown('A past event cannot have a future date.');
  return outcome(rule.inclusive?anniversary(date,rule.years??2)>=now:anniversary(date,rule.years??2)>now,'The date is within the required period.','The date falls outside the required period.');
 }
 return unknown('This condition requires further research.');
}
export function evaluateCriterion(criterion:Criterion,answers:AssessmentAnswers,asOf:string){return {...criterion,...evaluateRule(criterion.rule,answers,asOf),manualKey:criterion.rule.kind==='manual'?criterion.rule.key:undefined};}
export function screenProgram(program:Program,answers:AssessmentAnswers,asOf:string):ScreeningResult {
 const findings=program.criteria.map(c=>evaluateCriterion(c,answers,asOf));
 const unavailable=['Closed','Superseded','Paused'].includes(program.intake)||(!!program.effectiveDate&&program.effectiveDate>asOf)||(!!program.endedAt&&program.endedAt<asOf);
 const researchGap=!program.screeningReady||program.verification!=='Source checked'||program.gaps.length>0||program.intake==='Verification pending'||findings.length===0;
 const minimumFindings=findings.filter(f=>f.group!=='Selection'&&(!f.phase||f.phase==='Application'));
 const status:ScreeningResult['status']=unavailable?'Not currently available':minimumFindings.some(f=>f.finding==='unmet')?'Requirements not met':researchGap||minimumFindings.some(f=>f.finding==='unknown')?'More information needed':'Potential pathway';
 return {programId:program.id,status,intake:program.endedAt&&program.endedAt<asOf&&!['Closed','Superseded'].includes(program.intake)?'Paused':program.intake,findings,missing:[...findings.filter(f=>f.finding==='unknown').map(f=>f.label),...program.gaps],version:CATALOGUE_VERSION,assessmentDate:asOf};
}
export function screenCatalogue(programs:Program[],answers:AssessmentAnswers,asOf:string){
 const order={'Potential pathway':0,'More information needed':1,'Requirements not met':2,'Not currently available':3};
 return programs.filter(p=>(!answers.destinations?.length||answers.destinations.includes(p.province))&&(!answers.categories?.length||((p.category!=='Business'||answers.categories.includes('Business'))&&p.categories.some(c=>answers.categories!.includes(c))))).map(p=>screenProgram(p,answers,asOf)).sort((a,b)=>order[a.status]-order[b.status]||a.programId.localeCompare(b.programId));
}
export function assessmentComplete(answers:AssessmentAnswers){return !!answers.submitted&&!!answers.categories?.length;}
export function isScreeningUnavailable(result:ScreeningResult){return result.status==='Not currently available'||result.intake==='Verification pending';}
