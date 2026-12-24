import type {AssessmentAnswers,Finding,Rule} from './immigration-types.ts';
type Result={finding:Finding;reason:string};
const result=(finding:Finding,reason:string):Result=>({finding,reason});
const met=(reason:string)=>result('met',reason),unmet=(reason:string)=>result('unmet',reason),unknown=(reason:string)=>result('unknown',reason);
const number=(value?:string,integer=false)=>value&&/^\d+(\.\d+)?$/.test(value)&&Number.isFinite(Number(value))&&(!integer||Number.isInteger(Number(value)))?Number(value):null;
const evidence=(a:AssessmentAnswers,key:string,label:string)=>a.confirmations?.[key]==='met'?met(label+' is reported with specific supporting evidence; the province makes the final decision.'):a.confirmations?.[key]==='unmet'?unmet(label+' is not met.'):unknown('Check '+label+' and its source-specific documentary evidence.');

export function evaluateNsAipRule(rule:Extract<Rule,{kind:'profile'}>,answers:AssessmentAnswers,asOf:string):Result|null{
 const f=answers.facts??{};
 if(rule.check==='aip-ns-integrity'){
  if(asOf<'2026-10-24')return unknown('The current integrity policy was verified October 24, 2026, but its effective-date field is blank. Establish the policy and decision applicable to an earlier assessment.');
  if(f.nsParticipationBar==='yes')return unmet('You report a current applicant/employer participation prohibition or application limit that prevents this provincial application. A general document confirmation cannot override the provincial decision.');
  if(f.nsParticipationBar==='previous')return unknown('Read the actual provincial decision and establish that all applicable sanction periods and limits have ended. An expired-looking date alone is insufficient.');
  if(f.nsParticipationBar!=='no')return unknown('Check whether an applicable current provincial participation prohibition or application limit affects the applicant or employer.');
  if(f.location==='canada'&&f.currentlyWorking==='yes'&&f.authorizedWork==='no')return unmet('The integrity policy prohibits unauthorized Canadian work.');
  return evidence(answers,'ns-aip-integrity-evidence','complete truthful declarations, all paid/unpaid assistance, lawful work, no paid-for-job arrangement and compliance with any applicable provincial decision');
 }
 if(rule.check!=='aip-ns-workplace')return null;
 let trucking:Result|null=null;
 if(f.offerNoc==='73300'){
  if(!['yes','no'].includes(f.nsTruckingOutside??''))trucking=unknown('Does the employer conduct any trucking operations outside Nova Scotia? An individual local assignment is not proof that the employer is exempt.');
  else if(f.nsTruckingOutside==='yes'){
   const start=f.nsTruckingRouteStart,end=f.nsTruckingRouteEnd;
   if(start==='other'&&end==='other')return unmet('The driving route neither starts nor ends in Nova Scotia, contrary to both published route clauses.');
   if(f.nsTruckingPreferred==='yes'){
    if(start==='NS'||end==='NS')trucking=evidence(answers,'ns-aip-trucking-preferred-evidence','current preferred-employer listing, policy section 2 evidence, Nova Scotia driver qualifications and sections 4–5 offer/route/residence/change-reporting requirements');
    else trucking=unknown('For a preferred employer, establish that the offered route starts OR ends in Nova Scotia under section 5.1. Section 3.10 applies only to nonpreferred employers.');
   }else if(f.nsTruckingPreferred==='no'){
    if(start==='other'||end==='other')trucking=unknown('Equally current official English section3.10 says starts AND/OR ends in Nova Scotia, while French section3.10 says starts AND ends. A nonpreferred route with only one Nova Scotia endpoint needs provincial confirmation; neither automatic approval nor categorical exclusion is inferred.');
    else if(start!=='NS'||end!=='NS')trucking=unknown('Identify both Nova Scotia endpoints of the nonpreferred-employer route under section3.10 and document residence/rest-day arrangements.');
    else trucking=evidence(answers,'ns-aip-trucking-nonpreferred-evidence','all section 3 nonpreferred-employer operation, premises, carrier, insurance, fleet, payroll and record requirements plus sections 4–5 offer/route/residence/change-reporting requirements');
   }else trucking=unknown('Establish current preferred-employer participation or the separately documented nonpreferred-employer alternative.');
  }
 }
 if(trucking?.finding==='unmet')return trucking;
 if(!f.nsWorkArrangement)return unknown('Identify commercial on-site work, home-based work or any telework.');
 if(f.nsWorkArrangement==='telework'){
  const residence=number(f.nsResidenceMonths),employees=number(f.nsEstablishedEmployees,true),office=number(f.nsOfficeMonths);
  if(f.nsVirtualOffice==='yes')return unmet('A purely virtual employer without physical Nova Scotia business premises is ineligible.');
  if(f.location==='outside'||f.nsCurrentlyResident==='no'||(f.location==='canada'&&f.currentProvince&&f.currentProvince!=='NS'))return unmet('Telework candidates must currently live in Nova Scotia.');
  if(f.nsWorkAuthorized==='no'||f.authorizedWork==='no')return unmet('The telework policy requires valid work authorization.');
  if(residence!==null&&residence<=36&&residence<12)return unmet('Telework requires at least twelve months of Nova Scotia residence in the preceding thirty-six months.');
  if(office!==null&&office<24)return unmet('The employer must have operated with employees from its Nova Scotia commercial, industrial or retail premises for at least two years.');
  if(employees!==null&&employees<20&&f.nsNsbiSupport==='no')return unmet('Fewer than twenty established Nova Scotia employees requires the published pre-existing relationship and confirmed Invest Nova Scotia (formerly NSBI) support alternative.');
  const resident=f.nsCurrentlyResident==='yes'||f.location==='canada'&&f.currentProvince==='NS';
  const authorized=f.nsWorkAuthorized==='yes'||f.authorizedWork==='yes';
  if(residence===null||residence>36)return unknown('Provide a valid Nova Scotia residence total from zero to thirty-six months within the preceding three years.');
  if(!resident||!authorized||f.nsVirtualOffice!=='no'||employees===null||office===null)return unknown('Establish current Nova Scotia residence, valid work authorization, physical premises, established employee count and two-year office operations.');
  if(employees<20){
   if(!['yes','confirmed'].includes(f.nsNsbiSupport??''))return unknown('A pending support request is insufficient. Verify the pre-existing relationship and written confirmation from Invest Nova Scotia (formerly NSBI).');
   const support=evidence(answers,'ns-aip-nsbi-support-evidence','the pre-existing relationship and written Invest Nova Scotia (formerly NSBI) support');
   if(support.finding!=='met')return support;
  }
  const documents=evidence(answers,'ns-aip-telework-evidence','payroll proving twenty two-year Nova Scotia-resident employees or the supported alternative, two-year premises/lease evidence, integrity records, Nova Scotia labour need and telework rationale');
  if(documents.finding!=='met')return documents;
  return trucking??documents;
 }
 if(['home','service-home'].includes(f.nsWorkArrangement)){
  if(f.offerNoc==='73300'){
   if(f.nsTruckingOutside==='yes'&&f.nsTruckingPreferred==='no')return unmet('The external-route nonpreferred trucking policy requires nonresidential Nova Scotia office premises; a residential home office does not meet section 3.2.');
   return trucking??met('Home/service policies expressly do not apply to trucking, and the employer reports entirely Nova Scotia trucking operations outside the external-route policy. Ordinary employer evidence remains necessary.');
  }
  if(f.offerSector==='trucking')return met('The on-site and service-home policies expressly do not apply to trucking-sector employers or employees. This scope exemption does not waive ordinary offer, employer, endorsement or integrity conditions; the separate truck-driver policy applies when relevant.');
  if(!['health','education','construction','manufacturing','other'].includes(f.offerSector??''))return unknown('Identify the employer’s sector before applying home/service requirements: both policies expressly exclude trucking-sector employers or employees. Ordinary programme requirements remain separate.');
  const staff=number(f.nsHomeQualifiedEmployees,true);
  if(staff!==null&&staff<2)return unmet('This home-business policy requires at least two full-time employees other than the owner/director, each employed for two years.');
  if(f.nsHomeResidents==='no')return unmet('The employer and existing employees must reside full-time in Nova Scotia.');
  if(f.nsHomeNsWork==='no')return unmet('The employer premises and the candidate’s principal duties must be based in Nova Scotia.');
  if(f.nsHomeLabourNeed==='no')return unmet('The employer must demonstrate the actual on-site or off-site labour need under the applicable home-business policy.');
  if(f.nsWorkArrangement==='home'&&f.nsHomeSeparateAccess==='no')return unmet('The on-site home office must be accessible without entering residential space.');
  const onSite=number(f.nsHomeOnsiteEmployees,true);
  if(f.nsWorkArrangement==='home'&&onSite!==null&&onSite<1)return unmet('On-site home businesses need at least one full-time non-owner/director employee who has worked on site for two years.');
  if(f.nsWorkArrangement==='service-home'&&f.nsServiceOutside==='yes'&&f.nsServiceDayStart==='other'&&f.nsServiceDayEnd==='other')return unmet('For service-home duties outside the province, the workday must start OR end in Nova Scotia. Neither end is reported in Nova Scotia.');
  if(staff===null||f.nsHomeResidents!=='yes'||f.nsHomeNsWork!=='yes'||f.nsHomeLabourNeed!=='yes')return unknown('Establish two qualifying full-time two-year employees, full-time Nova Scotia-resident employer/staff, Nova Scotia premises/principal duties and the actual relevant labour need.');
  if(f.nsWorkArrangement==='home'){
   if(onSite===null||f.nsHomeSeparateAccess!=='yes')return unknown('Establish a qualifying two-year on-site employee and office access without entering residential space. A separate exterior entrance is preferred, not mandatory.');
   return evidence(answers,'ns-aip-home-evidence','the full on-site home policy, two-year payroll/PD7A, Nova Scotia IDs, commercial-use zoning, job/schedule and access evidence, plus any actually requested settlement plan or site visit');
  }
  if(!['yes','no'].includes(f.nsServiceOutside??''))return unknown('Will these off-site service duties take the candidate outside Nova Scotia at all?');
  if(f.nsServiceOutside==='yes'&&f.nsServiceDayStart!=='NS'&&f.nsServiceDayEnd!=='NS')return unknown('Document that an outside-province service workday starts OR ends in Nova Scotia. This is not the trucking policy’s unresolved AND/OR clause.');
  return evidence(answers,'ns-aip-service-home-evidence','the full service-home policy, two-year payroll/PD7A, Nova Scotia IDs, commercial-use zoning, actual off-site duties/workplaces and any outside-province day-start/end evidence, plus any actually requested settlement plan');
 }
 if(f.nsWorkArrangement==='commercial')return trucking??met('You report on-site commercial-premises work. An employer whose trucking operations stay entirely within Nova Scotia is outside the external-route trucking policy; ordinary employer and integrity requirements remain separate.');
 return unknown('Identify the applicable workplace arrangement.');
}
