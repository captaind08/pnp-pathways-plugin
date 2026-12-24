import type {AssessmentAnswers,EducationPeriod,Finding,Rule} from './immigration-types.ts';
import {isNoc2021Code,noc2021Teer} from './noc-2021.ts';
import {evaluateEcaProvider} from './eca-rules.ts';
type Result={finding:Finding;reason:string};
type Eval=(rule:Rule,a:AssessmentAnswers,asOf:string)=>Result;
export type NlCheck='offer'|'status'|'pgwp-exclusion'|'exclusions'|'graduate'|'ee-education'|'ee-grid'|'business-status'|'business-education'|'business-experience'|'business-investment'|'business-policy'|'business-mode'|'graduate-business-education'|'graduate-business-operation'|'business-mobility'|'employer'|'aip-authorization'|'aip-code'|'aip-status'|'graduate-business-salary'|'age';
const yes=(reason:string):Result=>({finding:'met',reason}),no=(reason:string):Result=>({finding:'unmet',reason}),unknown=(reason:string):Result=>({finding:'unknown',reason});
const all=(parts:Result[])=>parts.find(p=>p.finding==='unmet')??parts.find(p=>p.finding==='unknown')??yes(parts.map(p=>p.reason).join(' '));
const any=(parts:Result[])=>parts.find(p=>p.finding==='met')??parts.find(p=>p.finding==='unknown')??no(parts.map(p=>p.reason).join(' '));
const number=(s?:string)=>s!==undefined&&/^\d+(\.\d+)?$/.test(s)&&Number.isFinite(Number(s))?Number(s):null;
const date=(s?:string)=>{if(!s||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const d=new Date(s+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?d:null;};
const months=(d:Date,n:number)=>{const v=new Date(d),day=v.getUTCDate();v.setUTCDate(1);v.setUTCMonth(v.getUTCMonth()+n);v.setUTCDate(Math.min(day,new Date(Date.UTC(v.getUTCFullYear(),v.getUTCMonth()+1,0)).getUTCDate()));return v;};
export function evaluateNewfoundland(rule:Extract<Rule,{kind:'nl'}>,a:AssessmentAnswers,asOf:string,evaluate:Eval):Result{
 const f=a.facts??{},checkedDate=date(asOf);if(!checkedDate)return unknown('Check the assessment date.');const now:Date=checkedDate;
 const manual=(key:string,label?:string)=>evaluate({kind:'manual',key,...(label?{label}:{})},a,asOf);
 const choice=(value:string|undefined,want:string,label:string)=>!value||value==='unknown'?unknown('Provide '+label+'.'):value===want?yes(label+' reported.'):no(label+' is not met.');
 const minimum=(value:string|undefined,min:number,label:string)=>{const n=number(value);return n===null?unknown('Provide '+label+'.'):n>=min?yes(label+' reaches the published minimum.'):no(label+' is below the published minimum.');};
 function provincialException(scope:string,reason:string):Result{if(f.nlDiscretion==='approved')return manual('nl-approved-'+scope+'-exception','The final OIM letter expressly exempts this exact '+scope+' criterion with the required authorization; an application or discussion is not approval');return f.nlDiscretion==='pending'?unknown(reason+' A requested exception is not approval.'):no(reason);}
 function actualPgwp(fourMonths=false):Result{
  const canonical=f.status==='work'&&f.permitType==='pgwp';
  if(f.nlCurrentPgwp==='no')return canonical?unknown('The current PGWP answer contradicts the reported PGWP document; clarify the actual permit.'):no('You report that you do not hold the required current PGWP.');
  if(f.nlCurrentPgwp!=='yes'&&!canonical)return unknown('Establish whether you hold an actual current PGWP; another status or permit type does not establish it.');
  const expiry=date(f.nlPgwpExpiry??(canonical?f.statusExpiry:undefined));
  if(!expiry)return unknown('Provide the actual PGWP expiry. A visitor/study document expiry is not substituted.');
  if(expiry<now)return no('The actual reported PGWP has expired.');
  if(fourMonths&&expiry<months(now,4))return provincialException('permit','The actual PGWP has less than four calendar months remaining.');
  return yes(fourMonths?'The actual reported PGWP reaches four calendar months.':'An actual current valid PGWP is reported.');
 }
 function legalStatus(graduate=false):Result{
  if(f.location==='canada'){
   if(f.status==='refugee'||f.refugeeClaim==='yes'||f.nlRefugeeClaim==='yes')return no('An in-Canada refugee-claimant work permit does not establish the required temporary status.');
   if(f.currentlyWorking==='yes'&&f.authorizedWork==='no')return no('A provincial application or nomination does not authorize the reported unauthorized Canadian work.');
   if(f.status==='none'||f.status==='restoration')return no('Unrestored lost Canadian status does not establish eligibility.');
  }
  if(graduate)return actualPgwp(true);
  if(f.location==='outside')return yes('The in-Canada status-document condition does not apply while outside Canada. Actual lawful residence remains documentary.');
  if(f.location!=='canada')return unknown('Provide your current residence.');
  const expiry=date(f.statusExpiry);if(!expiry||!f.status)return unknown('Provide the actual Canadian status, permit basis and expiry date.');
  if(expiry<now&&f.status!=='maintained')return no('The reported Canadian status has expired; a minimum-permit-duration exception does not restore lost status.');
  if(f.status==='maintained')return provincialException('permit','The ordinary provincial rule requires an actual permit with four months remaining; maintained status is not that document.');
  if(!['work','study','visitor'].includes(f.status))return unknown('Check the accepted current temporary-status document.');
  if(expiry<months(now,4))return provincialException('permit','The reported permit has less than four calendar months remaining.');
  return yes('The actual reported status document reaches four calendar months; lawful work remains separate.');
 }
 function credential(e:EducationPeriod,level:number):Result{
  if(e.completed==='no'||e.recognized==='no')return no('The credential is not completed or recognized.');
  const n=number(e.level),end=date(e.end);if(n!==null&&n<level||end&&end>now)return no('The credential does not meet the required completed level or date.');
  if(e.completed!=='yes'||e.recognized!=='yes'||n===null||!end||!e.province||!e.institution.trim()||!e.credential.trim())return unknown('Complete the actual credential, institution, recognition and dates.');
  return yes('Actual completed recognized education reaches the stated level.');
 }
 function education(level:number,ee=false):Result{
  const candidates=(a.educationHistory??[]).map(e=>{
   const base=credential(e,level);if(base.finding!=='met')return base;
   if(e.province!=='outside')return base;
   if(f.eca==='no')return no('A foreign-only credential needs an appropriate immigration ECA.');
   const issued=date(f.ecaDate),equivalent=number(f.ecaLevel);if(equivalent!==null&&equivalent<level)return no('The ECA equivalency is below this education condition.');
   const anchor=!ee&&date(f.nlEoiDate)||now;
   if(issued&&(issued>anchor||(ee?issued<=months(anchor,-60):issued<months(anchor,-60))))return no('The reported ECA is outside the applicable five-year period.');
   if(f.eca!=='yes'||!issued||equivalent===null)return unknown('Provide the actual designated immigration ECA, issue date and Canadian equivalency.');
   if(!f.ecaProvider)return unknown('Identify the actual designated immigration ECA issuer.');
   if(!['CES','ICAS','WES','IQAS','ICES','MCC','PEBC','CACB'].includes(f.ecaProvider))return no('The reported ECA issuer is not a designated immigration assessment organization.');
   if(ee){const provider=evaluateEcaProvider(a,'Express Entry');if(provider.finding!=='met')return provider;}
   return manual(ee?'nl-ee-eca-evidence':'nl-business-eca-evidence','The actual designated immigration ECA and documents establish the stated Canadian equivalency and applicable validity period');
  });
  return candidates.length?any(candidates):a.facts?.educationComplete==='yes'?no('No actual completed qualifying credential is reported.'):unknown('Add the actual completed education and any required ECA.');
 }
 if(rule.check==='offer'){
  if(f.offerSeasonal==='yes')return no('A seasonal/cyclical offer does not establish the required continuous full-time year and eligible provincial position.');
  if(f.hasOffer==='no'||f.offerProvince&&f.offerProvince!=='NL')return no('A genuine Newfoundland and Labrador job or offer is required.');
  const parts:Result[]=[choice(f.hasOffer,'yes','An actual job offer'),choice(f.offerProvince,'NL','Newfoundland and Labrador offer location')];
  parts.push(minimum(f.offerHours,30,'Paid weekly offer hours'));
  const duration=number(f.offerDurationMonths??f.nlOfferMonths);
  if(f.offerPermanent==='yes')parts.push(yes('Permanent offer duration reported.'));
  else if(duration!==null&&duration>=12)parts.push(yes('Offer duration reaches twelve months.'));
  else if(duration!==null)parts.push(provincialException('offer-duration','The offer is shorter than twelve months.'));
  else parts.push(unknown('Provide actual offer permanence or contract duration.'));
  parts.push(choice(f.nlOfferExtension,'yes','Employer-verified reasonable extension prospect'),choice(f.nlOfferSalaryWage,'yes','Salary or hourly pay rather than commission'),choice(f.offerQualified,'yes','Actual NOC qualifications and required licence'));
  const share=number(f.nlEmployerOwnership);parts.push(share===null?unknown('Provide your actual ownership of the employing business.'):share>10?no('Employee ownership exceeds ten per cent.'):yes('Employee ownership does not exceed ten per cent.'));
  if(!isNoc2021Code(f.offerNoc)||f.offerNocConfirmed!=='yes')parts.push(unknown('Verify an actual NOC2021 code against duties; title alone is insufficient.'));
  if(rule.scope==='ee'&&isNoc2021Code(f.offerNoc)&&Number(noc2021Teer(f.offerNoc))>3)parts.push(no('The enhanced offer must be TEER0–3.'));
  return all(parts);
 }
 if(rule.check==='status')return legalStatus(rule.scope==='graduate');
 if(rule.check==='pgwp-exclusion')return f.permitType==='pgwp'||f.nlCurrentPgwp==='yes'?no('Current Skilled Worker policy expressly excludes PGWP holders, including a current holder outside Canada; check Graduate or Express Entry.'):f.nlCurrentPgwp==='no'?yes('You explicitly report no current PGWP.'):unknown('Do you hold a current PGWP? Physical location alone does not establish its absence.');
 if(rule.check==='exclusions'){
  if(f.refugeeClaim==='yes'&&f.location==='canada'||f.nlRefugeeClaim==='yes'&&f.location==='canada')return no('The current in-Canada refugee-claim exclusion applies.');
  for(const [key,label] of [['nlCriminalHistory','Applicable applicant/family criminal record'],['nlCustodyDispute','Unresolved custody or child-support dispute'],['nlMisrepresentation','Applicant or employer misrepresentation'],...(rule.scope==='graduate'?[['nlScholarshipReturn','Unfulfilled sponsored-study return obligation']]:[])] as string[][])if(f[key]==='yes')return no(label+' is reported.');
  return yes('Known reported exclusion answers do not establish an exclusion; complete truthful source-specific documentary review remains required.');
 }
 if(rule.check==='graduate'){
  const noc=f.offerNoc,teer=isNoc2021Code(noc)?noc2021Teer(noc):undefined,parts:Result[]=[];
  if(teer==='5')return no('The graduate category does not admit ordinary TEER5 offers.');
  if(f.nlStudiesCompleted==='no')return no('Completed Canadian studies are required.');
  const candidates=(a.educationHistory??[]).map(e=>{
   if(e.province==='outside')return no('The graduate credential must be completed in Canada.');
   const valid=credential(e,2);if(valid.finding!=='met')return valid;
   const institution=e.nlInstitutionType,local=['mun','cna'].includes(institution??'');
   if(local&&e.province!=='NL')return unknown('The local MUN/CNA classification contradicts the actual credential province.');
   const special=local&&noc==='44101';let result:Result[]=[];
   if(!teer)result.push(unknown('Verify actual offered NOC duties.'));
   else if(teer==='4'&&!special)result.push(f.nlGraduateInDemand==='no'?no('The actual TEER4 occupation is not established as provincially in demand.'):f.nlGraduateInDemand==='yes'?manual('nl-graduate-demand-evidence','The actual offered duties and OIM evidence establish the current in-demand TEER4 occupation; a title match alone is insufficient'):unknown('The published list contains titles rather than an automatic NOC mapping; establish the actual in-demand determination.'));
   if(special)return all([...result,yes('The specific MUN/CNA NOC44101 policy waives field-of-study and in-demand-list conditions; all other programme conditions remain.')]);
   if(!institution)return unknown('Identify the actual Canadian institution and its category.');
   if(institution==='outside-public'){
    if(e.province==='NL')return unknown('Outside-province institution classification contradicts the credential province.');
    result.push(choice(f.nlFieldRelated,'yes','Direct relationship between the actual job and this credential'));
    result.push(evaluate({kind:'work',years:100,months:12,province:'NL',allowStudent:true,allowSelfEmployment:true},a,asOf));
   }else if(e.province!=='NL')return unknown('The local institution classification contradicts the actual study province.');
   else if(f.nlFieldRelated==='yes')result.push(yes('Job related to the actual completed credential reported.'));
   else if(local)result.push(all([choice(f.nlNocNeedsPostsecondary,'yes','Actual NOC requires post-secondary education'),choice(f.nlCareerAdvancement,'yes','Reasonable career advancement'),choice(f.nlRecentRelatedTraining,'yes','Related skill, experience or training within five years')]));
   else if(f.nlFieldRelated==='no')result.push(provincialException('field-of-study','The ordinary job must relate to the completed credential; the stated local alternative is MUN/CNA specific.'));
   else result.push(unknown('Establish the job relationship to this completed credential.'));
   return all(result);
  });
  return all([parts.length?all(parts):yes('Graduate occupation reviewed.'),candidates.length?any(candidates):unknown('Add the actual Canadian graduate credential and institution; naming a college alone is insufficient.')]);
 }
 if(rule.check==='ee-education')return education(2,true);
 if(rule.check==='ee-grid'){
  const n=number(f.nlPoints);if(n!==null&&(!Number.isInteger(n)||n>100))return unknown('Enter a verified whole-number NL provincial worksheet total from0to100, separate from federalFSW67 andCRS.');
  if(n!==null&&n<67&&f.nlEeGridAmbiguity==='no')return no('The verified unambiguous provincial worksheet total is below67.');
  if(n===null)return unknown('Provide the actual current provincial worksheet total.');
  if(f.nlEeGridAmbiguity==='yes'&&n<67)return unknown('The reported provisional total is below67; a contradictory point award needs actual OIM resolution and a corrected documented qualifying total.');
  if(f.nlEeGridAmbiguity==='yes')return manual('nl-ee-grid-clarification','An actual OIM determination resolves the specific work/language-award ambiguity and confirms this provincial total; an applicant-selected favourable reading is insufficient');
  if(n===null||f.nlEeGridAmbiguity!=='no')return unknown('Provide the actual current provincial worksheet total and identify whether inconsistent work/language award wording affects it.');
  const language=evaluate({kind:'any',rules:[{kind:'language',language:'english',minimum:5},{kind:'language',language:'french',minimum:5}]},a,asOf);
  if(language.finding==='unmet')return unknown('Federal FST component4 may qualify federally, but this provincial grid has no CLB4 award row; obtain the applicable provincial point decision.');
  return all([language,n>=67?yes('The unambiguous provincial worksheet reaches67.'):no('The provincial worksheet is below67.'),manual('nl-ee-grid-evidence','Actual current AnnexA documents substantiate each award, education/training and work eligibility; work-table contradictions are not used to manufacture a qualifying total')]);
 }
 if(rule.check==='business-status'){
  if(f.location==='canada'){
   if(f.currentlyWorking==='yes'&&f.authorizedWork==='no')return no('Current unauthorized Canadian work cannot establish lawful business operation.');
   if(['none','restoration'].includes(f.status??''))return no('Unrestored lost Canadian status excludes this business applicant.');
   const expiry=date(f.statusExpiry);if(expiry&&expiry<now&&f.status!=='maintained')return no('The reported Canadian status has expired.');
   if(f.status==='maintained')return manual('nl-business-maintained-status','The actual timely extension, underlying status and continued lawful residence/work establish this maintained-status case; a restoration request is not substituted');
   if(!expiry||!['work','study','visitor'].includes(f.status??''))return unknown('Establish actual lawful Canadian status.');
  }else if(f.location!=='outside')return unknown('Provide actual current residence and lawful status.');
  return yes('Reported residence/status does not establish the published unlawful-residence exclusion. Specific declarations and supporting documents remain required.');
 }
 if(rule.check==='business-education')return education(1);
 if(rule.check==='business-experience'){
  const owner=all([minimum(f.ownerYears,2,'Active owner-management years'),minimum(f.nlBusinessOwnerShare,25,'Equity held during qualifying owner-management'),choice(f.nlBusinessOwnerRecent,'yes','Two qualifying owner years in the preceding five years')]);
  const manager=all([minimum(f.managerYears,5,'Qualifying senior-management years'),choice(f.nlBusinessManagerRecent,'yes','Five senior-management years in the preceding ten years'),choice(f.nlBusinessManagerQualified,'yes','Actual senior-management duties and authority')]);
  return any([owner,manager]);
 }
 if(rule.check==='business-investment'){
  const equity=number(f.investment),share=number(f.ownership);
  if(equity===null)return unknown('Provide actual proposed eligible personal investment.');
  if(share===0)return no('The reported zero equity ownership cannot establish personal equity investment.');
  if(equity>=1000000)return manual('nl-ie-million-equity','Actual documents establish at least CAD1million personal equity investment under the specific ownership alternative');
  return all([minimum(f.investment,200000,'Eligible personal investment'),minimum(f.ownership,33.3,'Proposed business equity percentage')]);
 }
 if(rule.check==='business-policy'){
  const parts=[choice(f.businessProvince,'NL','Actual business destination'),choice(f.nlBusinessActiveManagement,'yes','Active local day-to-day management')];
  if(f.nlBusinessHome==='yes')parts.push(manual('nl-business-home-approval','The actual provincial acceptance establishes this specific home-based business economic-benefit exception; a licence or applicant opinion is insufficient'));
  else parts.push(choice(f.nlBusinessHome,'no','Ordinary non-home business premises'));
  return all(parts);
 }
 if(rule.check==='business-mode'){
  const mode=rule.scope??f.nlBusinessType;if(!['new','purchase'].includes(mode??''))return unknown('Choose the actual new-business or purchase mode.');
  if(f.nlBusinessType&&f.nlBusinessType!==mode)return no('This named subpathway does not match the actual business mode.');
  if(mode==='new')return all([minimum(f.newJobs,1,'Qualifying full-time-equivalent new jobs'),manual('nl-business-new-job','The actual new-business plan/current operation meets the category citizen/PR, relationship, year-round full-time-equivalent, wage and directly related job requirements')]);
  return all([minimum(f.nlPurchaseOwnerYears,5,'Same previous owner business-operation years'),manual('nl-business-purchase','Actual acquisition, fair-value, active business, staff-retention and terms evidence meet the purchase rules')]);
 }
 if(rule.check==='graduate-business-education'){
  const candidates=(a.educationHistory??[]).map(e=>{
   if(e.province&&e.province!=='NL'||e.nlInstitutionType&&!['mun','cna'].includes(e.nlInstitutionType))return no('This category requires the actual Memorial University or CNA credential in Newfoundland and Labrador.');
   const parts=[credential(e,2),choice(e.nlCredentialType,'degree-diploma','An actual degree or diploma'),minimum(e.nlAcademicYears,2,'Full-time academic study years'),choice(e.fullTime,'yes','Full-time study throughout'),choice(e.nlInPerson,'yes','In-person study')],end=date(e.end),anchor=date(f.nlEoiDate)||now;
   if(end&&end<months(anchor,-24))parts.push(no('The credential was completed more than two years before EOI.'));else if(!end||!e.nlInstitutionType)parts.push(unknown('Provide actual MUN/CNA classification and completion date.'));
   return all(parts);
  });
  const pgwp=actualPgwp();
  return all([pgwp,candidates.length?any(candidates):unknown('Add the actual completed MUN/CNA degree/diploma and its two academic years;24calendar months is not substituted.')]);
 }
 if(rule.check==='business-mobility'){if(f.nlPreviousProvince==='no'){if(f.location==='canada'&&f.currentProvince&&f.currentProvince!=='NL')return unknown('Current residence in another Canadian province/territory contradicts the reported absence of prior residence; clarify actual residence and business-stage applicability.');return yes('No prior Canadian province/territory residence is reported.');}if(f.nlPreviousProvince==='yes')return manual('nl-business-mobility-instructions','The actual OIM instructions reconcile the prior-province twelve-month employment policy with this business category and its later establishment/nomination stage; the worker exemption is not assumed');return unknown('Provide actual prior Canadian province/territory residence history.');}
 if(rule.check==='graduate-business-salary')return all([choice(f.nlSalaryMeetsLico,'yes','Actual salary reaches the applicable LICO'),manual('nl-ige-salary-basis','Actual current salary/payroll and the applicable Statistics Canada LICO basis, or OIM clarification, substantiate this case; a generic settlement-funds table is not substituted')]);
 if(rule.check==='age'){const n=number(f.age);if(n===null)return unknown('Provide actual age.');if(n>=21&&(rule.scope==='graduate-business'||n<=59))return yes('Age meets this category minimum/range.');return provincialException('age','Reported age is outside this category’s published range.');}
 if(rule.check==='employer'||rule.check==='aip-authorization'){
  const knownDual=f.nlJvaApproved==='yes'&&f.nlAipOccupationAuthorized==='yes';
  const duplicate=f.nlSameNocBothApprovals==='yes'||knownDual?f.nlLmdoException==='yes'?manual('nl-lmdo-dual-authorization','Actual LMDO written permission permits both JVA and AIP authorization for this precise employer and NOC'):f.nlLmdoException==='no'?no('The same employer/NOC has both approvals without the required LMDO exception.'):unknown('Establish the actual LMDO exception for both approvals.'):f.nlSameNocBothApprovals==='no'?yes('No same-NOC dual approval is reported.'):unknown('Check whether JVA and AIP authorization overlap for the same employer and NOC.');
  if(rule.check==='aip-authorization')return all([choice(f.nlAipOccupationAuthorized,'yes','Current employer authorization/space for the actual AIP occupation'),duplicate,manual('nl-aip-current-authorization','Actual employer/NOC authorization, expiry/update and currently valid space are verified against the current provincial instructions; a company designation alone is insufficient')]);
  const permitted=rule.scope==='graduate'||f.nlWorkPermitValidForJob==='yes'?yes('Actual work authority/category makes a separate JVA unnecessary.'):rule.scope==='ee'&&f.nlLmiaApproved==='yes'?yes('The EE policy LMIA alternative is reported.'):f.nlJvaApproved==='yes'?yes('An actual current JVA for this job is reported.'):f.nlJvaApproved==='no'&&f.nlWorkPermitValidForJob==='no'?no('The required job approval/actual authority is not established.'):unknown('Establish a current JVA, or this category’s exact actual job-authorization alternative.');
  return all([permitted,duplicate]);
 }
 if(rule.check==='aip-code')return choice(f.nlAipEmployerCode,'yes','Required employer invitation code for the AIP EOI');
 if(rule.check==='aip-status'){if(f.nlExistingApproval==='continuing'&&f.status==='maintained')return f.authorizedWork==='no'?no('Continuing endorsement does not authorize otherwise unauthorized work.'):unknown('This is an existing endorsement/permit-extension case: actual timely filing, IPDO notice, employer support and continuing lawful authority need stage-specific review; a new four-month intake is not automatically imposed or cancelled.');return evaluate({kind:'profile',check:'aip-nl-status'},a,asOf);}
 if(rule.check==='graduate-business-operation')return all([choice(f.businessProvince,'NL','Actual current business province'),minimum(f.ownership,33.3,'Actual current business ownership'),minimum(f.nlBusinessMonths,12,'Current business operating months'),choice(f.nlBusinessContinuous,'yes','Full continuous current operating year'),choice(f.nlBusinessActiveManagement,'yes','Active daily management'),choice(f.nlBusinessProfitSupport,'yes','Actual business revenue/profit supports economic establishment'),f.nlSalaryMeetsLico==='no'?no('Reported current salary does not meet the applicable LICO.'):manual('nl-ige-salary-basis','Actual current salary/payroll and the applicable Statistics Canada LICO basis, or OIM clarification, substantiate this family/business case; a settlement-funds or sponsorship table is not substituted')]);
 return unknown('This Newfoundland and Labrador condition needs source-specific review.');
}
