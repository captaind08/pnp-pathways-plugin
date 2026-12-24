import type {AssessmentAnswers,EducationRule,Finding,Rule,WorkRule} from './immigration-types.ts';
import {isNoc2021Code} from './noc-2021.ts';
type Result={finding:Finding;reason:string};
const yes=(reason:string):Result=>({finding:'met',reason}),no=(reason:string):Result=>({finding:'unmet',reason}),unknown=(reason:string):Result=>({finding:'unknown',reason});
const date=(v?:string)=>{if(!v||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v?d:null;};
const combine=(parts:Result[])=>parts.find(p=>p.finding==='unmet')??parts.find(p=>p.finding==='unknown')??yes(parts.map(p=>p.reason).join(' '));
export function evaluateNsSkilledRule(rule:Extract<Rule,{kind:'profile'}>,answers:AssessmentAnswers,asOf:string,work:(r:WorkRule,a:AssessmentAnswers,d:string)=>Result,education:(r:EducationRule,a:AssessmentAnswers,d:string)=>Result,evaluate:(r:Rule,a:AssessmentAnswers,d:string)=>Result):Result|null{
 const f=answers.facts??{},now=date(asOf);if(!now)return unknown('Check the assessment date.');
 if(rule.check==='ns-skilled-status'){
  if(f.offerQualified==='no')return no('You report that the actual job qualifications or required licence are not met.');
  const enrolled=answers.educationHistory?.some(e=>e.province&&e.province!=='outside'&&e.completed==='no'&&Number(e.level)>=2&&date(e.start)&&date(e.start)!<=now&&(!date(e.end)||date(e.end)!>=now));
  if(f.status==='study'&&enrolled)return no('Current Canadian post-secondary study is excluded from this general Skilled Worker category.');
  const secondary=education({kind:'education',level:1},answers,asOf);if(secondary.finding==='unmet')return secondary;
  if(f.location==='outside')return combine([secondary,f.offerQualified==='yes'?yes('Job qualifications reported.'):unknown('Establish actual job qualifications.')]);
  if(f.location!=='canada')return unknown('Provide current residence and lawful-status evidence.');
  const expiry=date(f.statusExpiry);
  if(f.nsEoiStage==='processing'){
   const submitted=date(f.nsEoiIntakeDate);if(!submitted||submitted>now)return unknown('Provide the actual existing NSNP EOI submission/intake date; the assessment date cannot replace it.');
   if(!expiry||expiry<submitted)return no('The reported status document was not valid at the existing EOI submission.');
   if(f.status==='maintained'||expiry<now)return unknown('Existing-file continuing status eligibility needs actual NSNP assessment; AIP processing permissions are not imported.');
  }else if(f.status==='maintained'||expiry&&expiry<now)return f.nsEoiStage==='new'?no('A new NSNP EOI requires valid, unexpired temporary-resident status; maintained or expired status does not qualify for new submission.'):unknown('Establish whether this is a prospective new NSNP EOI or an actual existing processing file, with its submission date; the new-EOI exclusion is not silently applied to an unspecified continuing file.');
  if(!expiry||!['work','study','visitor','other'].includes(f.status??''))return unknown('Establish the actual valid temporary-status document at NSNP submission and continuing eligibility.');
  return combine([secondary,f.offerQualified==='yes'?yes('Reported qualifications, completed secondary education and unexpired status pass the typed checks.'):unknown('Establish actual job qualifications.')]);
 }
 if(rule.check==='ns-skilled-work'){
  if(!isNoc2021Code(f.offerNoc)||f.offerNocConfirmed!=='yes')return unknown('Verify the actual offered NOC and duties before establishing related experience.');
  if(f.permitType==='pgwp'&&f.offerTeer==='5')return no('PGWP holders with TEER 5 offers are excluded from the general Skilled Worker category.');
  let relatedMissing=false;
  const periods=(answers.workHistory??[]).filter(w=>{
   if(w.nsRelated==='no')return false;
   if(w.noc===f.offerNoc)return true;
   if(w.nsRelated==='yes')return true;
   const c=answers.confirmations?.['ns-skilled-related-work-'+w.id];if(c==='met')return true;if(c!=='unmet')relatedMissing=true;return false;
  });
  // This source requires calendar duration AND actual paid hours, not a universal
  // thirty-hour experience floor or an imported federal overtime/hour cap.
  const employeePeriods=periods.map(w=>w.nsNonArmsLength==='yes'?{...w,paid:'no'}:w.nsNonArmsLength!=='no'&&w.selfEmployed!=='yes'?{...w,nocConfirmed:''}:w);
  const history={...answers,workHistory:employeePeriods,facts:{...f,...(relatedMissing?{workHistoryComplete:''}:{})}},base:WorkRule={kind:'work',years:5,months:12,hours:1560,weeklyHoursCap:168,allowStudent:true,allowSelfEmployment:false};
  const total=work(base,history,asOf);if(!['4','5'].includes(f.offerTeer??''))return total;
  const employer=work({...base,months:6,hours:undefined,match:'employer'},history,asOf);return combine([total,employer]);
 }
 if(rule.check!=='ns-skilled-language')return null;
 if(!['0','1','2','3','4','5'].includes(f.offerTeer??''))return unknown('Establish the actual offered TEER for the general Skilled Worker language requirement.');
 const lower=['4','5'].includes(f.offerTeer??''),basis=f.nsSkilledLanguageBasis;let alternative:Result|undefined;
 if(!lower&&(basis==='native'||basis==='documents')){
  const key=basis==='native'?'ns-skilled-native-language':'ns-skilled-documentary-language',c=answers.confirmations?.[key];alternative=c==='met'?yes(basis==='native'?'Actual English/French first-language evidence is reported; nationality is not the exemption.':'Specific transcripts/main-language instruction or communication records and/or employment history/references establish CLB/NCLC 5 ability; a Canadian diploma alone does not.'):c==='unmet'?no('The claimed specific language-evidence alternative is not established.'):unknown('Check the actual first-language or CLB/NCLC 5 transcript/reference evidence for this claimed alternative.');if(alternative.finding==='met')return alternative;
 }
 const ability=(language:'english'|'french'):Result|undefined=>{
  const r=answers[language],accepted=language==='english'?['IELTS General Training','CELPIP General','PTE Core']:['TEF Canada','TCF Canada'];
  if(r?.test==='Not taken')return no('No approved test was taken for this language.');
  if(r?.test&&!accepted.includes(r.test))return no('The reported test variant is not accepted for this requirement.');
  if(r?.scaleConfirmed&&(['listening','reading','writing','speaking'] as const).some(k=>/^\d+$/.test(r[k]??'')&&Number(r[k])<=12&&Number(r[k])<(lower?4:5)))return no('A confirmed component is below the required CLB/NCLC '+(lower?4:5)+'.');
 };
 const abilityResults=(['english','french'] as const).map(ability);
 if(abilityResults.every(r=>r?.finding==='unmet')&&(lower||basis==='test'||basis==='none'||alternative?.finding==='unmet'))return no('Neither reported test can satisfy the required components; no established applicable alternative is reported. Submission timing cannot override this known failure.');
 if(!['new','processing'].includes(f.nsEoiStage??''))return unknown('Identify prospective-new-EOI versus actual existing NSNP submission before applying report issue-date validity; a narrative or AIP intake date is not substituted.');
 let submitted=asOf;if(f.nsEoiStage==='processing'){const d=date(f.nsEoiIntakeDate);if(!d||d>now)return unknown('Provide the actual existing NSNP submission/intake date for report validity; today is not substituted.');submitted=f.nsEoiIntakeDate;}
 const tests=(['english','french'] as const).map(language=>{
  const failed=ability(language);if(failed)return failed;
  const r=answers[language],issued=date(r?.issuedDate),test=date(r?.date),at=date(submitted)!;
  if(issued&&test&&issued>=test&&issued<=at){const anniversary=new Date(issued);anniversary.setUTCFullYear(anniversary.getUTCFullYear()+2);if(+anniversary===+at)return unknown('The report is exactly two years old at actual NSNP submission; inclusive versus exclusive boundary is not explicit in the recovered guide wording. Obtain confirmation or unambiguously current evidence.');}
  return evaluate({kind:'language',language,minimum:lower?4:5,validityDate:'issued',acceptedTests:language==='english'?['IELTS General Training','CELPIP General','PTE Core']:['TEF Canada','TCF Canada']},answers,submitted);
 });
 const met=tests.find(t=>t.finding==='met');if(met)return met;
 if(alternative)return alternative.finding==='unmet'&&tests.some(t=>t.finding==='unknown')?tests.find(t=>t.finding==='unknown')!:alternative;
 if(!lower&&!basis)return unknown('A weak or absent test does not rule out the unasked English/French first-language or specific CLB/NCLC 5 transcript/reference alternative. Identify the evidence basis.');
 return tests.find(t=>t.finding==='unknown')??no(lower?'TEER 4/5 requires a current approved test reaching CLB/NCLC 4 in every component, even for native speakers.':'No reported approved test reaches CLB/NCLC 5; the sole test route/no-alternative claim does not meet this requirement.');
}
