import type {AssessmentAnswers,EducationRule,Finding,Rule,WorkRule} from './immigration-types.ts';
import {isNoc2021Code,noc2021Teer} from './noc-2021.ts';
type Result={finding:Finding;reason:string};
const yes=(reason:string):Result=>({finding:'met',reason}),no=(reason:string):Result=>({finding:'unmet',reason}),unknown=(reason:string):Result=>({finding:'unknown',reason});
const date=(v?:string)=>{if(!v||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v?d:null;};
const joinResults=(parts:Result[])=>parts.find(p=>p.finding==='unmet')??parts.find(p=>p.finding==='unknown')??yes('The actual reported conditions and specific documentary evidence are met.');
const confirmation=(a:AssessmentAnswers,key:string):Result=>a.confirmations?.[key]==='met'?yes('The specific supporting documents are reported.'):a.confirmations?.[key]==='unmet'?no('The specific documentary condition is not met.'):unknown('Check the actual supporting evidence for this condition.');
// Cook is the explicitly documented trade scenario. Other provincial branch
// classifications need actual evidence; federal FST prefixes are not imported.
const isTrade=(noc?:string)=>noc==='63200';
function talentHistory(a:AssessmentAnswers,health:boolean):AssessmentAnswers{
 return {...a,workHistory:a.workHistory?.map(w=>{
  if(w.selfEmployed!=='yes'||noc2021Teer(w.noc)==='0')return w;
  const evidence=a.confirmations?.['sk-talent-self-employment-certification'];
  const licensed=health&&['32101','31301'].includes(w.noc)&&(a.confirmations?.['sk-health-standard-education']==='met'||a.confirmations?.['sk-health-special-education']==='met');
  return licensed||evidence==='met'?w:evidence==='unmet'||w.noc==='22221'?{...w,paid:'no'}:{...w,paid:''};
 })};
}
export function evaluateSaskatchewanLanguage(rule:Extract<Rule,{kind:'profile'}>,a:AssessmentAnswers,asOf:string,evaluate:(r:Rule,a:AssessmentAnswers,d:string)=>Result):Result|null{
 if(!['sk-health-language','sk-tech-language','sk-oid-language','sk-experience-language'].includes(rule.check))return null;
 if(rule.check==='sk-experience-language'){
  if(['0','1','2','3'].includes(a.facts?.offerTeer??''))return yes('This Experience route has no universal TEER 0–3 provincial test minimum; actual employer/regulator requirements remain.');
  const normal:Rule={kind:'any',rules:[{kind:'language',language:'english',minimum:4,acceptedTests:['IELTS General Training','CELPIP General','PTE Core']},{kind:'language',language:'french',minimum:4,acceptedTests:['TEF Canada','TCF Canada']}]},actual=evaluate(normal,a,asOf),previous=date(asOf);previous?.setUTCDate(previous.getUTCDate()-1);
  if(actual.finding==='met')return actual;
  const exact=normal.rules.some(r=>{if(r.kind!=='language')return false;const d=date(a[r.language]?.date);if(!d)return false;d.setUTCFullYear(d.getUTCFullYear()+2);return d.toISOString().slice(0,10)===asOf&&evaluate(r,a,previous!.toISOString().slice(0,10)).finding==='met';});
  return exact?unknown('The Experience checklist permits not more than two years while general SINP guidance says less than two years; this exact anniversary needs clarification.'):actual;
 }
 if(rule.check==='sk-oid-language'){
  const normal:Rule={kind:'any',rules:[{kind:'language',language:'english',minimum:4,acceptedTests:['IELTS General Training','CELPIP General','PTE Core']},{kind:'language',language:'french',minimum:4,acceptedTests:['TEF Canada','TCF Canada']}]},actual=evaluate(normal,a,asOf),f=a.facts??{};
  if(actual.finding==='met')return actual;
  if(f.skNativeLanguageBasis==='citizen')return confirmation(a,'sk-native-citizen');
  if(f.skNativeLanguageBasis==='pr-only')return unknown('General language guidance includes permanent residents; the OID checklist Note 3 specifies citizens. A PR-only exemption remains unverified.');
  const previous=date(asOf);previous?.setUTCDate(previous.getUTCDate()-1);
  if(normal.rules.some(r=>{if(r.kind!=='language')return false;const d=date(a[r.language]?.date);if(!d)return false;d.setUTCFullYear(d.getUTCFullYear()+2);return d.toISOString().slice(0,10)===asOf&&evaluate(r,a,previous!.toISOString().slice(0,10)).finding==='met';}))return unknown('OID not-more-than-two-year wording conflicts with general less-than-two-year guidance at the exact anniversary.');
  return f.skNativeLanguageBasis==='none'?actual:unknown('Identify the actual native-language exemption basis or provide a valid accepted test.');
 }
 const f=a.facts??{},test:Rule={kind:'any',rules:[{kind:'language',language:'english',minimum:5,acceptedTests:['IELTS General Training','CELPIP General','PTE Core']},{kind:'language',language:'french',minimum:5,acceptedTests:['TEF Canada','TCF Canada']}]},actual=evaluate(test,a,asOf);
 if(actual.finding==='met')return actual;
 const health=rule.check==='sk-health-language';
 const previous=date(asOf);previous?.setUTCDate(previous.getUTCDate()-1);
 if(health&&(['english','french'] as const).some(lang=>{const d=date(a[lang]?.date);if(!d)return false;d.setUTCFullYear(d.getUTCFullYear()+2);return d.toISOString().slice(0,10)===asOf&&evaluate(test.rules[lang==='english'?0:1],a,previous!.toISOString().slice(0,10)).finding==='met';}))return unknown('The exact two-year anniversary conflicts between the Health checklist (not more than two years) and general language page (less than two years). Obtain clarification.');
 if(['citizen','pr-only'].includes(f.skNativeLanguageBasis??'')&&!(health&&f.offerNocConfirmed==='yes'&&f.offerTeer===noc2021Teer(f.offerNoc)&&['4','5'].includes(noc2021Teer(f.offerNoc)??'')))return unknown('The claimed native English/French citizen or permanent-resident test alternative conflicts with this pathway’s current checklist. A waiver is not established.');
 const supportingEmployment=a.workHistory?.some(w=>w.province==='SK'&&w.employer?.trim().toLowerCase()===f.offerEmployer?.trim().toLowerCase()&&(!w.end||date(w.end)&&+date(w.end)!+86400000>=+date(asOf)!));
 if(!health&&f.location==='canada'&&f.currentProvince==='SK'&&f.currentlyWorking==='yes'&&(supportingEmployment||f.workHistoryComplete!=='yes'))return unknown('Employer-assessed language requires actual employment by the supporting employer and conflicts with checklist Note 5. No test waiver is inferred.');
 if(f.skNativeLanguageBasis!=='none'&&!['citizen','pr-only'].includes(f.skNativeLanguageBasis??''))return unknown('Identify whether an actual native-language exemption is claimed; no exception is inferred.');
 return actual;
}
function agricultureHistory(a:AssessmentAnswers):AssessmentAnswers{
 const evidence=a.confirmations?.['sk-agri-self-employment-certification'];return {...a,workHistory:a.workHistory?.map(w=>w.selfEmployed==='yes'&&noc2021Teer(w.noc)!=='0'?(evidence==='met'?w:evidence==='unmet'?{...w,paid:'no'}:{...w,paid:''}):w)};
}
export function evaluateSaskatchewanRule(rule:Extract<Rule,{kind:'profile'}>,a:AssessmentAnswers,asOf:string,work:(r:WorkRule,a:AssessmentAnswers,d:string)=>Result,education:(r:EducationRule,a:AssessmentAnswers,d:string)=>Result):Result|null{
 const f=a.facts??{},now=date(asOf);if(!now)return unknown('Check the assessment date.');
 if(rule.check==='sk-demand-family-count'){
  const size=/^\d+$/.test(f.familySize??'')?Number(f.familySize):null,dependants=/^\d+$/.test(f.accompanyingDependants??'')?Number(f.accompanyingDependants):null;
  if(f.accompanyingDependants&&!/^\d+$/.test(f.accompanyingDependants))return unknown('Correct the accompanying family count before using the settlement-funds table.');
  const minimum=Math.max(f.accompanyingSpouse==='yes'?2:1,1+(dependants??0));
  return size!==null&&size<minimum?unknown('The reported total family size is smaller than the accompanying spouse/dependants already reported. Correct the total; accompanying dependants include spouse and children, and nonaccompanying family may increase the required total.'):yes('No contradiction is established between the collected total and accompanying-family minimum; actual complete provincial family definition and bank evidence remain required.');
 }
 if(rule.check==='sk-eo-work'){
  const history=talentHistory(a,false),year=work({kind:'work',years:10,months:12,hours:1560,match:'offer',allowStudent:true,allowSelfEmployment:true},history,asOf);
  if(['pgwp','sowp'].includes(f.permitType??''))return joinResults([year,work({kind:'work',years:null,months:6,province:'SK',match:'offer',sameOfferEmployer:true,allowStudent:true,allowSelfEmployment:false},history,asOf)]);
  if(f.location==='canada'&&f.permitType==='other')return joinResults([year,confirmation(a,'sk-eo-actual-permit-extra')]);
  return year;
 }
 if(rule.check==='sk-demand-status'){
  if(f.location==='outside')return yes('An overseas no-offer applicant does not universally need a Canadian permit, job offer or current employment.');
  if(f.currentlyWorking==='yes'&&f.authorizedWork==='no')return unknown('Actual current Canadian work is reported unauthorized. Establish its lawful-status/permit-condition consequences with the programme; an unexpired card alone does not resolve this and no permanent exclusion is inferred.');
  if(!f.location||!f.status)return unknown('Establish lawful current Canadian status or actual overseas residence.');
  if(f.status==='maintained')return confirmation(a,'sk-demand-maintained-status');
  const expiry=date(f.statusExpiry);return expiry&&expiry<now?no('The actual Canadian status is expired without an established maintained/lawful alternative.'):expiry?yes('The reported Canadian status has not expired; exact lawful basis and settlement intent remain documentary.'):unknown('Provide actual valid Canadian status expiry and evidence.');
 }
 if(['sk-oid-education','sk-ee-education'].includes(rule.check)){
  const ee=rule.check==='sk-ee-education',trade=isTrade(f.assessmentNoc)||a.confirmations?.['sk-demand-highschool-trade-evidence']==='met',periods=a.educationHistory??[];let incomplete=false;
  for(const e of periods){const end=date(e.end),level=Number(e.level),months=Number(e.months);if(e.completed==='no'||e.recognized==='no')continue;if(end&&end>now){if(!ee)incomplete=true;continue;}if(!end||e.completed!=='yes'||!e.level||!e.province){incomplete=true;continue;}
   const highSchoolTrade=trade&&level===1;if(!highSchoolTrade&&(level<2||e.months&&months<12))continue;if(!highSchoolTrade&&!e.months){incomplete=true;continue;}
   if(highSchoolTrade)return confirmation(a,(ee?'sk-saskatchewan-express-entry':'sk-occupations-in-demand')+'-review-occupation-specific-status-and-educational-evidence');
   if(e.province==='outside'){if(f.eca==='no')continue;if(f.eca!=='yes'){incomplete=true;continue;}}
   return yes('An actual completed related one-year-or-longer credential is reported; designated ECA, subject relationship and professional evidence remain separately required. No universal provincial ECA age is invented.');
  }
  return incomplete||f.educationComplete!=='yes'?unknown('Complete actual credential, date, duration, equivalency and any actual licensed trade-training alternative.'):no('No actual completed qualifying education or licensed high-school trade-training alternative is established.');
 }
 if(['sk-oid-work','sk-ee-work'].includes(rule.check)){
  const history=talentHistory(a,false),matched={...history,facts:{...f,offerNoc:f.assessmentNoc,offerNocConfirmed:f.assessmentNocConfirmed}},base:WorkRule={kind:'work',years:10,months:12,match:'offer',fullTimeOnly:true,allowStudent:true,allowSelfEmployment:true};
  if(rule.check==='sk-oid-work')return work(base,matched,asOf);
  const professional=work(base,matched,asOf),trade=work({...base,years:5,months:24},matched,asOf),canadian=work({...base,years:3,months:12,canadianOnly:true,allowStudent:false,allowSelfEmployment:false},matched,asOf);
  if(canadian.finding==='met')return canadian;
  const equivalent=work({...base,years:3,months:12,hours:1560,canadianOnly:true,fullTimeOnly:false,allowStudent:false,allowSelfEmployment:false},matched,asOf);
  if(equivalent.finding==='met'&&professional.finding!=='met'&&trade.finding!=='met')return unknown('Actual Canadian part-time CEC equivalence is established, but the provincial generic checklist says full-time 30-hour work. This specific alternative needs clarification; neither permission nor categorical rejection is inferred.');
  if(isTrade(f.assessmentNoc)||a.confirmations?.['sk-ee-trade-branch']==='met')return trade.finding==='met'?trade:canadian.finding==='unknown'?canadian:trade;
  if(['22220','22221'].includes(f.assessmentNoc??'')||a.confirmations?.['sk-ee-professional-branch']==='met')return professional;
  if(professional.finding==='unmet'&&trade.finding==='unmet'&&canadian.finding==='unmet')return professional;
  return unknown('Establish the actual provincial professional/tradesperson classification or qualifying Canadian alternative. Federal FST code groups do not define the provincial branch. Part-time-only CEC equivalence also needs clarification against provincial full-time wording.');
 }
 if(rule.check==='sk-epa-clock')return a.confirmations?.['sk-epa-within-both-clocks']==='met'?yes('Actual EPA evidence establishes submission within both 60-day interpretations, timely applicant validation and the actual unexpired portal deadline.'):unknown('Confirm actual approval/identification dates, timely validation and that the application is within both 60-day interpretations and actual portal expiry. A generic offer confirmation cannot resolve a later attachment.');
 if(rule.check==='sk-health-occupation')return ['21100','41300','41301','42201'].includes(f.offerNoc??'')?unknown('This upper-table occupation is absent from the narrower checklist. Source permission is unresolved even if ordinary occupation documents are confirmed.'):yes('This reported code is outside the four disputed Health table additions; other occupation/setting checks remain.');
 if(rule.check==='sk-agri-occupation'){
  if(f.offerNoc==='14401')return unknown('NOC 14401 is listed in the table but omitted from the separate checklist occupation line; actual permission needs clarification.');
  if(['75101','94140','94141','94143','94204','95106'].includes(f.offerNoc??''))return a.confirmations?.['sk-agri-common-naics11']==='met'?yes('Actual employer records establish NAICS 11, present in both current source versions; expanded-only sectors are not assumed eligible.'):unknown('For this starred occupation, establish actual employer NAICS 11 common to both lists. Expanded-only sector permission remains source-conflicted.');
  return yes('This code is outside the starred-sector/list discrepancy; actual eligible agricultural employer evidence remains required.');
 }
 if(rule.check==='sk-tech-licensing'){
  if(f.offerNoc==='21112')return a.confirmations?.['sk-tech-sia-licence']==='met'?yes('The actual Saskatchewan Institute of Agrologists licence satisfies the common source requirement.'):unknown('Provide the actual SIA licence; articling-only wording differs and is not silently treated as equivalent.');
  if(['21310','21311','21320','21322','21330','21331','21332','21231','21211'].includes(f.offerNoc??''))return a.confirmations?.['sk-tech-apegs-evidence']==='met'?yes('The actual applicable APEGS approval or assigned-examinations letter establishes the common supported alternative.'):unknown('The differing professional lists need actual applicable APEGS approval/examinations evidence; omission from one list is not a waiver.');
  return yes('This code is outside the differing SIA/APEGS lists; actual job qualifications and any applicable licensing still require evidence.');
 }
 if(rule.check==='sk-ece-qualification')return f.assessmentNoc==='42202'?a.confirmations?.['sk-ece-common-qualification']==='met'?yes('Actual Level II/III qualification or the exact preapproval and assessment-sheet alternative is evidenced.'):unknown('ECE Level I-only wording conflicts with the document list; establish actual Level II/III or exact preapproval and assessment-sheet evidence.'):yes('This actual occupation is outside the ECE qualification discrepancy.');
 if(['sk-talent-status','sk-tech-status'].includes(rule.check)){
  if(f.location==='outside')return yes('An overseas talent applicant is not universally required to hold a Canadian work permit.');
  if(rule.province==='EO'&&f.currentlyWorking==='yes'&&f.authorizedWork==='no')return unknown('Current unauthorized work needs actual status/integrity clarification. The specific EO lost-status paragraph does not itself authorize work or waive capped-sector rules.');
  if(f.authorizedWork==='no'&&f.currentlyWorking==='yes')return no('The reported current Canadian work is unauthorized.');
  if(rule.check==='sk-tech-status'&&f.permitType==='pgwp')return unknown('FAQ permits Tech PGWP applicants but the EPA eligibility enumeration omits Tech, including a maintained continuation of that permit. Obtain actual current permission.');
  if(f.status==='maintained'){if(rule.check==='sk-tech-status'&&f.permitType!=='lmia'&&a.confirmations?.['sk-tech-maintained-permit-basis']!=='met')return unknown('Establish the actual underlying maintained permit basis. A PGWP/study-only continuation retains its source conflict; generic maintained status does not erase it.');return f.authorizedWork==='yes'?yes('Actual maintained status and continuing lawful work are reported; specific permit evidence remains required.'):unknown('Establish actual maintained status and continuing lawful authorization.');}
  const expiry=date(f.statusExpiry);if(expiry&&expiry<now){if(rule.province==='EO'&&['pgwp','sowp'].includes(f.permitType??''))return unknown('EO specifically discusses PGWP/SOWP lost-status applicants with immediately preceding supporting-employer work, while lawful-status/capped rules remain. Establish actual current permission; no restoration or work authorization is inferred.');return no('The ordinary current permit/status is expired without an actual maintained-status alternative.');}
  if(f.status==='study')return unknown('Study-only talent access conflicts: FAQ/EPA say Students only, while the points selector lists completed Saskatchewan priority-sector graduates in talent routes.');
  if(!f.location||!f.status||!expiry)return unknown('Provide the actual current Canadian status and its valid expiry or actual maintained-status alternative.');
  if(f.currentlyWorking==='yes'&&f.authorizedWork!=='yes')return unknown('Establish actual authorization for the current Canadian work.');
  return yes('The typed current status validity check passes; stream, permit and sector-specific supporting evidence remains separate.');
 }
 if(['sk-health-education','sk-health-ee-education','sk-tech-education','sk-tech-ee-education'].includes(rule.check)){
  const health=rule.check.startsWith('sk-health'),ee=rule.check.includes('-ee-'),special=health&&['33101','33102','33103','33109',...(!ee?['44101']:[])].includes(f.offerNoc??'');
  const history={...a,educationHistory:a.educationHistory?.map(e=>date(e.end)&&date(e.end)!>now?{...e,completed:'no'}:e)};
  const credential=(months:number)=>{
   const eligible={...history,educationHistory:history.educationHistory?.filter(e=>e.province!=='outside'||!health&&!ee||f.eca!=='no').map(e=>Number(e.level)>=4?{...e,months:String(Math.max(months,Number(e.months)||0))}:e)};
   const base=education({kind:'education',level:2,months},eligible,asOf);
   if(base.finding!=='met')return base;
   const canadian=eligible.educationHistory?.some(e=>e.province!=='outside'&&e.completed==='yes'&&Number(e.level)>=2&&Number(e.months)>=months&&date(e.end)&&date(e.end)!<=now);
   return (health||ee)&&!canadian&&f.eca!=='yes'?unknown('Provide actual designated foreign credential equivalency evidence; no universal provincial ECA age is inferred.'):base;
  };
  if(!health)return credential(24);
  const standard=joinResults([credential(24),confirmation(a,'sk-health-standard-education')]);
  if(!special)return standard;
  const alternative=confirmation(a,'sk-health-special-education'),twoYear=joinResults([credential(24),alternative]),oneYear=joinResults([credential(12),work({kind:'work',years:5,months:24,match:'offer',allowStudent:true,allowSelfEmployment:true},talentHistory(a,true),asOf),alternative]);
  return [standard,twoYear,oneYear].find(r=>r.finding==='met')??[standard,twoYear,oneYear].find(r=>r.finding==='unknown')??no('No actual completed qualifying health education/work alternative is established.');
 }
 if(['sk-health-work','sk-health-ee-work','sk-tech-work'].includes(rule.check)){
  const health=rule.check!=='sk-tech-work',history=talentHistory(a,health),year=work({kind:'work',years:5,months:12,match:'offer',allowStudent:true,allowSelfEmployment:true},history,asOf),key=health?(rule.check==='sk-health-ee-work'?'sk-health-ee-year':'sk-health-full-year'):'sk-tech-full-year';
  if(year.finding==='met')return joinResults([year,confirmation(a,key)]);
  if(rule.check==='sk-health-ee-work')return year;
  const currentJob=history.workHistory?.some(w=>w.province==='SK'&&w.noc===f.offerNoc&&w.employer?.trim().toLowerCase()===f.offerEmployer?.trim().toLowerCase()&&(!w.end||date(w.end)&&+date(w.end)!+86400000>=+now));
  const local=f.location==='outside'||f.currentProvince&&f.currentProvince!=='SK'||f.currentlyWorking==='no'||!currentJob&&f.workHistoryComplete==='yes'?no('The reported facts do not establish current work in the supporting Saskatchewan job for the local alternative.'):work({kind:'work',years:null,months:6,hours:780,province:'SK',match:'offer',sameOfferEmployer:true,fullTimeOnly:true,allowStudent:true,allowSelfEmployment:true},history,asOf);
  if(local.finding==='met')return unknown('The actual six-month local route conflicts with the same-page general one-year wording. No automatic waiver or universal extra year is inferred.');
  return year.finding==='unknown'||local.finding==='unknown'?unknown('Complete actual paid authorized related work dates, hours and relevant supporting-employer/location evidence.'):year;
 }
 if(rule.check==='sk-agri-native'){
  if(f.skNativeLanguageBasis==='none')return no('No native-language exemption is claimed; an old confirmation cannot override this answer.');
  if(f.skNativeLanguageBasis==='pr-only')return unknown('The actually claimed permanent-resident-only exemption needs its specific current source; citizenship is not inferred.');
  if(f.skNativeLanguageBasis!=='citizen'||f.offerNocConfirmed!=='yes'||!isNoc2021Code(f.offerNoc)||f.offerTeer!==noc2021Teer(f.offerNoc))return unknown('Identify the actual citizen exemption basis and verified occupation/TEER before applying the designated-trade exception.');
  const c=a.confirmations?.['sk-native-citizen'];return c==='met'?yes('The specific native citizen/zero-language-points evidence is reported, including that a TEER 4/5 designated-trade mandatory test is not being waived.'):c==='unmet'?no('The specific native-citizen evidence alternative is not met.'):unknown('Check actual native language, citizenship and the designated-trade test exception; not every TEER 4/5 agricultural occupation is a designated trade.');
 }
 if(rule.check==='sk-student-graduation')return education({kind:'education',level:2,province:'SK'},{...a,educationHistory:a.educationHistory?.filter(e=>e.recognized!=='no')},asOf);
 if(rule.check==='sk-agri-status'||rule.check==='sk-existing-status'||rule.check==='sk-student-status'){
  const agriculture=rule.check==='sk-agri-status',student=rule.check==='sk-student-status';
  if(agriculture&&f.location==='outside')return yes('An overseas Agriculture applicant is not universally required to hold a Canadian permit.');
  if(f.authorizedWork==='no'&&(f.currentlyWorking==='yes'||!agriculture))return no('The reported current work is not legally authorized.');
  if(!agriculture&&f.permitType==='sowp')return no('An ordinary SOWP is excluded from this Experience stream; an actual VOWP has a separate current permit basis.');
  if(!agriculture&&!student&&f.permitType==='pgwp')return no('An ordinary PGWP is excluded from Existing Work Permit, including its maintained continuation.');
  if(student&&f.status!=='study'&&f.permitType==='lmia')return no('An ordinary LMIA permit is not a listed Students permit; a genuine VOWP has its own actual permit basis.');
  if(f.status==='maintained')return f.authorizedWork==='yes'?yes('Actual maintained status and continuing lawful work authorization are reported; the source-specific capped/permit documentary conditions remain separate.'):unknown('Establish actual maintained status and continuing work authorization; restoration is not substituted.');
  if(f.status&& !['work',...(agriculture?['study','visitor']:student?['study']:[])].includes(f.status))return no('The reported status does not establish this stream’s required current permit/authorization.');
  const expiry=date(f.statusExpiry);if(expiry&&expiry<now)return no('The actual current permit/status document is expired and no actual maintained-status alternative is reported.');
  if(!f.status||!expiry)return unknown('Provide the actual current permit/status and valid expiry, or the real maintained-status alternative.');
  if(agriculture)return f.status==='study'?unknown('Study-permit-only Agriculture permission conflicts with current FAQ/EPA Student-only wording; do not infer permission.'):yes('The typed current Canadian permit/status validity check passes; actual stream/sector eligibility remains documentary.');
  if(student&&f.status==='study')return yes('A current study permit is reported; completed Saskatchewan education and actual related priority-sector offer remain independently required.');
  return f.status==='work'&&['pgwp','lmia','other'].includes(f.permitType??'')?yes('The current unexpired permit is reported; the exact ordinary/CUAET/Francophone/VOWP category and occupation restrictions still need their specific evidence.'):unknown('Establish the actual stream-eligible permit category; other permits are not automatically rejected or accepted by their generic label.');
 }
 if(rule.check==='sk-agri-year')return work({kind:'work',years:3,months:12,match:'offer',fullTimeOnly:true,allowStudent:true,allowSelfEmployment:true},agricultureHistory(a),asOf);
 if(!['sk-agri-local','sk-existing-work','sk-student-work'].includes(rule.check))return null;
 const student=rule.check==='sk-student-work',existing=rule.check==='sk-existing-work';
 const periods=((rule.check==='sk-agri-local'?agricultureHistory(a):a).workHistory??[]).map(w=>existing?(w.validPermit==='no'||w.temporaryResidentStatus==='no'?{...w,authorized:'no'}:w.validPermit!=='yes'?{...w,authorized:''}:w):w.temporaryResidentStatus==='no'?{...w,authorized:'no'}:w);
 const history={...a,workHistory:periods},base:WorkRule={kind:'work',years:null,months:6,province:'SK',...(student?{}:{match:'offer',sameOfferEmployer:true,fullTimeOnly:true}),consecutive:existing,allowStudent:true,allowSelfEmployment:true,weeklyHoursCap:168};
 const combined=work({...base,hours:780},history,asOf),calendar=work(base,history,asOf),hours=work({...base,months:0,hours:780},history,asOf);
 if(combined.finding==='met')return yes('The actual paid authorized Saskatchewan work establishes both six calendar months and 780 hours, with this stream’s employer/occupation/continuity conditions. Actual related-field/permit/leave/remote-work evidence remains separate.');
 if(calendar.finding==='met'||hours.finding==='met')return unknown('The reported work does not establish six calendar months and 780 hours together in this stream’s qualifying period. The source uses parenthetical and/or alternative wording; obtain stream-specific confirmation rather than inventing a universal conjunction or a shorter-calendar waiver.');
 return calendar.finding==='unknown'||hours.finding==='unknown'?unknown('Complete actual paid hours, dates, authorization, Saskatchewan location and this stream’s required employer/occupation evidence.'):calendar;
}
