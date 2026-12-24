import {noc2021Teer} from './noc-2021.ts';
import {newfoundlandPrompts} from './newfoundland-prompts.ts';
import type {Rule,AssessmentAnswers} from './immigration-types.ts';
export function manualPrompts(rule:Rule,asOf:string,answers?:AssessmentAnswers):{key:string;label:string}[]{
 const f=answers?.facts??{};
 if(rule.kind==='territory'){
  const p:{key:string;label:string}[]=[];
  if(rule.check==='yt-business-ownership'&&f.ytBusinessExceptionApproved==='yes')p.push({key:'yt-business-specific-exception',label:'The actual written Yukon decision explicitly approves every otherwise unmet ownership, partner, premises or seller condition for this proposal. It does not approve an excluded section1.2.6 activity, and an intended request is not approval'});
  if(['nt-status','yt-status'].includes(rule.check)&&f.status==='maintained')p.push({key:rule.check==='nt-status'?'nt-maintained-status':'yt-maintained-status',label:'Actual timely filing, previous status and continuing work conditions establish maintained authorization; restoration alone is insufficient'});
  if(rule.check==='nt-entry-work')p.push(f.ntEntryTransferApproved==='yes'?{key:'nt-entry-abuse-transfer',label:'Actual NTNP preapplication approval and all qualifying work/payroll evidence support the abuse-transfer exception'}:{key:'nt-entry-same-employer',label:'Actual same-position payroll and employment records establish twelve qualifying full-time months immediately before applying; approved leave itself is excluded'});
  if(rule.check==='nt-fr-work')p.push({key:'nt-fr-one-year',label:'The actual references establish one full-time nominated-occupation year in ten years'},{key:'nt-fr-six-months',label:'Alternatively, actual references establish six full-time NWT months in the nominated occupation'});
  if(rule.check==='nt-fr-transport'&&f.location==='outside')p.push({key:'nt-fr-travel',label:'The employer’s applicant-only round-trip overseas transport undertaking is documented and the costs will not be recovered'});
  if(rule.check==='yt-work'&&answers?.workHistory?.some(w=>w.selfEmployed==='yes'))p.push({key:'yt-self-employment-good-standing',label:'Every counted self-employment period has independent business registration, tax, licensing and good-standing evidence'});
  if(rule.check==='nt-business-plan'&&rule.scope==='personal'&&f.status==='maintained')p.push({key:'nt-business-maintained-status',label:'Actual lawful maintained status is documented for this inland Business application'});
  return p;
 }
 if(rule.kind==='nl')return newfoundlandPrompts(rule,answers);
 if(rule.kind==='nb'){
  const prompts:{key:string;label:string}[]=[];
  if(f.status==='maintained'&&['exclusions','experience','graduate','ee-employment','si-residence','si-remote','si-funds'].includes(rule.check))prompts.push({key:'nb-pnp-maintained-status',label:'Actual timely filing, underlying status and continuing work conditions establish lawful maintained status; an expired document or restoration request is not substituted'});
  if(rule.check==='si-work'&&answers?.educationHistory?.some(e=>e.province==='NB'&&e.completed==='yes'&&Number(e.level)>=2&&Number(e.months)>=12))prompts.push({key:'nb-si-graduate-exemption',label:'The actual recognized completed NB DLI credential is at least one year and supports this explicit experience exemption; it does not create work points'});
  if(rule.check==='si-residence'&&f.nbGovernmentRecruitment==='yes')prompts.push({key:'nb-si-mission-exemption',label:'An actual accepted offer from a GNB-led recruitment mission supports the specific residence exemption'});
  if(rule.check==='si-priority')prompts.push(f.nbSiLetterOfInterest==='yes'?{key:'nb-si-priority-loi',label:'I have the actual ImmigrationNB Letter of Interest and satisfy the specific Priority route conditions'}:{key:'nb-si-priority-graduate',label:'The completed qualifying Moncton/CCNB programme, physical NB study, current NB residence, intended occupation and WorkingNB contact where needed are documented'});
  if(rule.check==='critical-language')prompts.push({key:'nb-critical-language-attestation',label:'Only if applicable: the participating employer supplied the signed language attestation. The guide completeness conflict still requires official clarification and this alone cannot establish a positive finding'});
  if(rule.check==='pccg-cohort'&&f.nbPccgCohortVerified==='yes')prompts.push({key:'nb-pccg-official-cohort',label:'Actual written ImmigrationNB confirmation identifies my eligible registered programme and completion cohort under the limited extension; I am not granting myself permission'});
  if(rule.check==='business-mode')prompts.push(f.nbBusinessType==='purchase'?{key:'nb-business-purchase-retention',label:'The actual eligible purchase meets the three-year prior-owner, citizen/PR seller, profitability, retained staff, receivership, valuation and goodwill conditions'}:{key:'nb-business-new-job',label:'The planned job is a qualifying full-time NB citizen/PR job for an unrelated person, with the required wages and conditions'});
  if(rule.check==='business-points'&&Number(f.investment)===500000)prompts.push({key:'nb-business-exact500k-safe-total',label:'The actual published worksheet awards support at least65 points without the omitted exact-CAD500000 investment award; no favourable invented score is used'});
  return prompts;
 }
 if(rule.kind==='ns'){
  const prompts:{key:string;label:string}[]=[];
  if(f.nsEoiStage==='processing'&&(f.status==='maintained'||f.statusExpiry&&f.statusExpiry<asOf))prompts.push({key:'ns-existing-status-evidence',label:'The actual existing NSNP record establishes valid status at original EOI and continuing eligibility/work authorization at assessment; an AIP file or restoration request is not substituted'});
  if(f.misrepresentationRefusal==='yes')prompts.push({key:'ns-old-misrepresentation-evidence',label:'The actual dated immigration finding and current provincial decision establish that the applicable five-year and separate integrity conditions are satisfied'});
  if(rule.check==='physician'&&f.nsPhysicianQualification==='licensing')prompts.push({key:'ns-physician-licensing',label:'Actual CPSNS and medical-education documents establish all requirements for Nova Scotia physician licensure and privileges; a generic job title is insufficient'});
  if(rule.check==='ee-physician'&&f.nsPhysicianQualification==='canadian-medical-training')prompts.push({key:'ns-physician-canadian-training',label:'Actual qualifying Canadian medical training and the accepted NSH/IWK opportunity establish this precise physician education alternative'});
  if(rule.check==='graduate-language'&&f.nsGraduateLanguageBasis==='native')prompts.push({key:'ns-graduate-native-language',label:'Actual first-language evidence establishes English or French as my first language; this specific Graduate alternative does not waive AIP or federal tests'});
  if(rule.check==='graduate-language'&&f.nsGraduateLanguageBasis==='documents')prompts.push({key:'ns-graduate-documentary-language',label:'Specific teaching/main-communication transcripts or employment references establish CLB/NCLC5 ability; nationality or a Canadian diploma alone is insufficient'});
  if(rule.check==='business-policy'&&f.nsBusinessHome==='yes'&&f.nsBusinessHomeApproval==='yes')prompts.push({key:'ns-business-home-approval',label:'The actual provincial decision permits this specific exceptional home-based business and its economic benefit; no automatic licence-based waiver is assumed'});
  if(rule.check==='funds'&&f.nsFundsReductionApproved==='yes')prompts.push({key:'ns-funds-reduction-evidence',label:'The actual Nova Scotia decision accepts the specific reduced settlement resources, with current bank and qualifying family-income evidence; an offer alone does not establish it'});
  return prompts;
 }
 if(rule.kind==='pei'){
  const prompts:{key:string;label:string}[]=[];
  if(f.status==='maintained'&&['skilled','critical','graduate','ee-permit','exclusions'].includes(rule.check))prompts.push({key:['exclusions'].includes(rule.check)?'pe-maintained-status':'pe-maintained-work',label:'Actual timely filing, underlying permit and continuing status/work conditions establish the maintained-status claim; an expired document or restoration request alone is insufficient'});
  if(rule.check==='ee-permit'&&(f.pePermitType??f.permitType)==='other')prompts.push({key:'pe-ee-other-permit',label:'The actual permit basis is documented and is neither an outside-PEI-study PGWP nor a spousal permit linked to outside-PEI studies; Other is not being used to hide the extra work/permit conditions'});
  if(rule.check==='telework'&&f.peTelework==='yes')prompts.push({key:'pe-telework-policy',label:'The actual PEI residence, physical two-year employer premises, workforce proportion, employee history or Innovation PEI exception, labour need, notification and discretionary provincial permission satisfy AppendixF'});
  if(rule.check==='business-language-study')prompts.push({key:'pe-business-language-degree',label:'Actual recognized bachelor-or-higher records establish at least three full-time years taught in English/French, plus any requested test; a generic confirmation does not override missing or contradictory education'});
  if(rule.check==='business-ownership'&&f.peBusinessOwnershipException==='yes')prompts.push({key:'pe-business-approved-equity-exception',label:'The actual written PEI decision approves this precise new-business ownership exception for significant economic benefit'});
  return prompts;
 }
 if(rule.kind==='quebec'&&(rule.check==='business-french'||rule.check==='peq-french')){
  const prefix=rule.spouse?'qcSpouseFrench':'qcFrench',basis=f[prefix+'Submission'];
  if(rule.check==='business-french'&&basis==='school')return [{key:prefix+'-school-diploma',label:'I have the actual accepted French baccalaureate, Belgian CESS or French-canton Swiss maturité and submit it as the school-only business French alternative'}];
  if(basis==='test')return [{key:prefix+'-test-evidence',label:rule.check==='peq-french'&&rule.spouse&&f[prefix+'Test']?.startsWith('TCF')?'I verified actual Quebec oral level4 against the official correspondence table. I am not relying solely on the PEQ webpage’s disputed TCF spoken-production3/20 threshold; ambiguous records need clarification or other unambiguous accepted evidence.':rule.check==='business-french'?'I verified the actual official approved-provider report and centre, dates and required Quebec component mappings. Any multiple business reports need component-specific review; PSTQ latest-result precedence does not apply.':'I verified the actual PEQ approved-provider report and centre, date and every required Quebec component. A generic language confirmation does not override missing or contradictory actual evidence.'}];
  if(rule.check==='peq-french'&&['study','peq-study','peq-programme'].includes(basis??''))return [{key:prefix+'-peq-study',label:'The actual complete transcripts and required institutional language attestations establish the selected PEQ French-study alternative and its full-time duration or applicable75% course/credit calculation'}];
  if(rule.check==='peq-french'&&basis==='order')return [{key:prefix+'-professional-order',label:'I verified the actual eligible regular Quebec professional-order permit or OQLF regular-permit exam record and its current validity or applicable two-year period; a temporary permit is not this alternative'}];
  return [];
 }
 if(rule.kind==='quebec'&&rule.check==='french'&&rule.allowOrder&&f[(rule.spouse?'qcSpouseFrench':'qcFrench')+'Submission']==='order')return [{key:(rule.spouse?'qcSpouseFrench':'qcFrench')+'-professional-order',label:'I verified the actual regular Quebec professional-order permit, order linguistic-requirement attestation or OQLF order-exam success record; temporary permits and AMF authorization do not establish this French alternative'}];
 if(rule.kind==='quebec'&&rule.check==='french'){
  const prefix=rule.spouse?'qcSpouseFrench':'qcFrench',basis=f[prefix+'Submission'];
  if(basis==='school')return [{key:prefix+'-school-diploma',label:'I have the actual accepted French baccalaureate, Belgian CESS or French-canton Swiss maturité diploma; this is my sole submitted French evidence'}];
  if(basis==='test'||basis==='both')return [{key:prefix+'-test-evidence',label:'I checked the most recent submitted approved-provider standardized result, all required Quebec component mappings and its application-date validity; this test controls even if a school diploma is also submitted'}];
  return [];
 }
 if(rule.kind==='profile'){
  if(rule.check==='sk-eo-work'&&f.location==='canada'&&f.permitType==='other')return [{key:'sk-eo-actual-permit-extra',label:'My actual permit basis is documented and does not require the PGWP/SOWP extra six months, or I have an actual specific SINP exception. I am not using Other to hide a PGWP/SOWP or to waive missing supporting-employer experience'}];
  if(rule.check==='sk-epa-clock')return [{key:'sk-epa-within-both-clocks',label:'I checked actual EPA approval and candidate-identification dates, validation within 10 days, submission within BOTH 60-day interpretations and the actual unexpired OASIS portal deadline; no automatic extension is assumed'}];
  if(rule.check==='sk-agri-occupation'&&['75101','94140','94141','94143','94204','95106'].includes(f.offerNoc??''))return [{key:'sk-agri-common-naics11',label:'Actual supporting-employer activity and registration evidence establish NAICS 11, common to both Agriculture source lists; I am not relying only on an expanded manufacturing/wholesale/storage sector'}];
  if(rule.check==='sk-tech-licensing'){
   if(f.offerNoc==='21112')return [{key:'sk-tech-sia-licence',label:'I have the actual required SIA licence; I am not treating articling-only approval as an undisputed substitute'}];
   if(['21310','21311','21320','21322','21330','21331','21332','21231','21211'].includes(f.offerNoc??''))return [{key:'sk-tech-apegs-evidence',label:'I have the actual applicable APEGS Engineer-in-Training approval or assigned-confirmatory-examinations letter required by the published licensing alternatives'}];
  }
  if(rule.check==='sk-tech-status'&&f.status==='maintained'&&f.permitType!=='lmia'&&f.permitType!=='pgwp')return [{key:'sk-tech-maintained-permit-basis',label:'The actual underlying maintained permit basis is eligible and is neither a PGWP nor study-only continuation; I have the original permit and lawful continuing authorization records'}];
  if(rule.check==='sk-demand-status'&&f.status==='maintained')return [{key:'sk-demand-maintained-status',label:'I have actual continuing lawful maintained status with the relevant application/permit evidence; no expired document alone is treated as valid status'}];
  if(rule.check==='sk-ece-qualification'&&f.assessmentNoc==='42202')return [{key:'sk-ece-common-qualification',label:'I have actual ECE Level II/III qualification OR the exact official preapproval and assessment-sheet alternative; I am not relying on Level I-only wording'}];
  if(rule.check==='sk-oid-language'&&f.skNativeLanguageBasis==='citizen')return [{key:'sk-native-citizen',label:'I am an actual native English/French speaker and citizen of that language-speaking country, claim zero language points and have the actual citizenship/native-language and corrected points evidence'}];
  if(['sk-oid-education','sk-ee-education'].includes(rule.check)&&answers?.educationHistory?.some(e=>e.level==='1'))return [{key:'sk-demand-highschool-trade-evidence',label:'If relying on high-school trade training: this is actual completed trade/job training with the required Saskatchewan licensure evidence, not ordinary secondary school alone'}];
  if(rule.check==='sk-ee-work')return [{key:'sk-ee-professional-branch',label:'If relying on professional work: actual occupation and qualification evidence establishes the provincial professional one-year-in-ten branch; federal trade groups are not substituted'},{key:'sk-ee-trade-branch',label:'If relying on trade work: actual occupation and qualification evidence establishes the provincial tradesperson two-years-in-five branch, or the distinct qualifying Canadian alternative'}];
  if(rule.check==='sk-oid-work'&&answers?.workHistory?.some(w=>w.selfEmployed==='yes'&&noc2021Teer(w.noc)!=='0'))return [{key:'sk-talent-self-employment-certification',label:'Every counted non-managerial self-employment occupation actually requires Saskatchewan licensing, with regulatory evidence and business, tax, income and independent client/payment records'}];
  if(['sk-health-education','sk-health-ee-education'].includes(rule.check)){
   const special=['33101','33102','33103','33109',...(rule.check==='sk-health-education'?['44101']:[])].includes(f.offerNoc??'');
   return [{key:'sk-health-standard-education',label:'My actual completed related degree or two-year diploma, transcript, applicable designated foreign ECA and required Saskatchewan licensing eligibility are supported by documents'},...(special?[{key:'sk-health-special-education',label:'For this exact eligible exception NOC, I have an unrelated completed two-year postsecondary credential OR a related completed one-year credential plus two actual matching occupation years within five years, with applicable ECA and licensing evidence'}]:[])];
  }
  if(['sk-health-work','sk-health-ee-work','sk-tech-work'].includes(rule.check)){
   const health=rule.check!=='sk-tech-work',key=health?(rule.check==='sk-health-ee-work'?'sk-health-ee-year':'sk-health-full-year'):'sk-tech-full-year';
   return [{key,label:'I have actual references and required government corroboration for the full paid related occupation year within five years, including the applicable extra year for a Health one-year education alternative'},...(answers?.workHistory?.some(w=>w.selfEmployed==='yes'&&noc2021Teer(w.noc)!=='0')?[{key:'sk-talent-self-employment-certification',label:'For every counted non-managerial self-employment period, the occupation actually requires Saskatchewan licensing and I have the regulatory evidence plus required business, tax, income and independent client/payment records'}]:[])];
  }
  if(['sk-agri-year','sk-agri-local'].includes(rule.check)&&answers?.workHistory?.some(w=>w.selfEmployed==='yes'&&noc2021Teer(w.noc)!=='0'))return [{key:'sk-agri-self-employment-certification',label:'For every counted non-managerial self-employment period, the occupation requires certification by a Saskatchewan regulatory body and I have that actual certification plus the required business, tax, income and independent client/payment records'}];
  if(rule.check==='sk-agri-native'&&f.skNativeLanguageBasis==='citizen')return [{key:'sk-native-citizen',label:'I am an actual native English/French speaker and citizen of that language-speaking country, claim zero language points, and verified that no TEER 4/5 designated-trade mandatory test is being waived; ordinary TEER 4/5 farm work is not automatically a designated trade'}];
  if(rule.check==='ab-tourism-status'&&f.permitType==='other')return [{key:'ab-tourism-wildfire-permit',label:'My actual valid work permit was issued under the specific IRCC temporary special measures for people directly affected by wildfires; I checked the permit and applicable IRCC measures, rather than claiming any other open permit is eligible'}];
  if(rule.check==='ab-rural-work'){
   const prompts=[];
   if(f.permitType==='pgwp'&&answers?.educationHistory?.some(e=>e.province==='AB'&&e.completed==='yes'&&Number(e.level)>=2&&Number(e.months)>=24))prompts.push({key:'ab-rural-community-graduate',label:'Only if relying on the Rural Renewal graduate exemption: the actual completed two-year post-secondary credential was from an IRCC DLI in this endorsing designated community and I hold a PGWP'});
   for(const w of answers?.workHistory??[])if(f.permitType==='pgwp'&&w.province==='AB'&&w.student==='yes')prompts.push({key:'ab-rural-paid-coop-'+w.id,label:'This actual paid full-time Alberta work term was part of my programme at an Alberta post-secondary institution and satisfies the Rural Renewal PGWP co-op exception'});
   return prompts;
  }
  if(rule.check==='ns-skilled-work')return (answers?.workHistory??[]).filter(w=>w.noc&&w.noc!==f.offerNoc).map(w=>({key:'ns-skilled-related-work-'+w.id,label:'The actual duties for '+(w.employer||'employer not yet supplied')+' (NOC '+w.noc+', '+(w.start||'start date missing')+' to '+(w.end||'present')+')'+' are related to the offered job, with specific employer/reference evidence; the different NOC alone does not establish this'}));
  if(rule.check==='ns-skilled-language'){
   if(!['0','1','2','3'].includes(f.offerTeer??''))return [];
   if(f.nsSkilledLanguageBasis==='native')return [{key:'ns-skilled-native-language',label:'My actual first language is English or French and the declaration/evidence establishes it; this is not based on nationality alone'}];
   if(f.nsSkilledLanguageBasis==='documents')return [{key:'ns-skilled-documentary-language',label:'Specific transcripts/main-language instruction or communication documents and/or employment history/references establish CLB/NCLC 5 ability in every required skill; a Canadian diploma alone is insufficient'}];
  }
  if(rule.check==='aip-funds'&&f.location==='canada'&&f.currentlyWorking==='yes'&&f.authorizedWork==='yes')return [{key:'aip-current-work-authorization',label:'My current Canadian employment and actual continuing legal authorization are documented, including the precise work-permit or lawful permit-exempt basis'}];
  if(rule.check==='aip-ns-integrity')return [{key:'ns-aip-integrity-evidence',label:'I checked truthful disclosure of all paid/unpaid assistance, lawful work, no paid-for-job arrangement and any actual provincial decision or sanction'}];
  if(rule.check==='aip-ns-workplace'){
   const prompts=[];
   if(f.offerNoc!=='73300'&&f.offerSector!=='trucking'&&f.nsWorkArrangement==='home')prompts.push({key:'ns-aip-home-evidence',label:'The on-site policy, two-year payroll/PD7A, NS employer/staff IDs, commercial-use zoning, job/schedule and nonresidential-access evidence and any actual additional requests are satisfied'});
   if(f.offerNoc!=='73300'&&f.offerSector!=='trucking'&&f.nsWorkArrangement==='service-home')prompts.push({key:'ns-aip-service-home-evidence',label:'The service-home policy, two-year payroll/PD7A, NS IDs, commercial-use zoning, off-site labour need/workplaces and any applicable outside-NS workday or additional-request evidence are satisfied'});
   if(f.nsWorkArrangement==='telework'){
    prompts.push({key:'ns-aip-telework-evidence',label:'Payroll, two-year premises/lease, integrity records, NS labour need and telework rationale establish every applicable telework policy condition'});
    if(['yes','confirmed'].includes(f.nsNsbiSupport??''))prompts.push({key:'ns-aip-nsbi-support-evidence',label:'The employer has the pre-existing relationship and written confirmation of support from Invest Nova Scotia (formerly NSBI)'});
   }
   if(f.offerNoc==='73300'&&f.nsTruckingOutside==='yes'){
    if(f.nsTruckingPreferred==='yes')prompts.push({key:'ns-aip-trucking-preferred-evidence',label:'Current preferred listing and section 2 evidence, NS driver qualifications, and offer/route/residence/change-reporting conditions are documented'});
    if(f.nsTruckingPreferred==='no')prompts.push({key:'ns-aip-trucking-nonpreferred-evidence',label:'Every section 3 nonpreferred-employer condition, NS driver qualifications, and offer/route/residence/change-reporting conditions are documented'});
   }
   return prompts;
  }
  if(rule.check==='aip-ns-status'&&f.location==='canada'){
   if(f.status==='study')return [{key:'ns-aip-dli-enrolment',label:'I have current DLI enrolment evidence with my valid study permit'}];
   if(f.status==='maintained'&&(f.nsAipEoiStage??(f.nsNpStageEntered==='yes'?undefined:f.nsEoiStage))==='processing')return [{key:'ns-aip-maintained-processing',label:'I have evidence of valid status at intake, lawful maintained status during processing and continuing work authorization where required'}];
  }
  if(rule.check==='aip-nl-mobility'&&f.nlPreviousProvince==='yes'&&f.nlMobilityExemption==='approved')return [{key:'nl-aip-mobility-exemption',label:'I have OIM’s formal approval of the prior-province policy exception and its supporting decision'}];
  if(rule.check==='aip-nl-switch'&&f.nlExistingApproval==='yes'&&f.nlSwitchPermission==='approved')return [{key:'nl-aip-switch-exemption',label:'OIM approved the switch, the previous approval is cancelled, and I am following the fresh EOI/ITA process'}];
 }
 if(rule.kind==='manual'){
  if(rule.key.endsWith('-federal-physician-work-exception')&&!answers?.workHistory?.some(w=>['31100','31101','31102'].includes(w.noc)))return [];
  if(rule.key.endsWith('-federal-physician-offer-exception')&&!['31100','31101','31102'].includes(f.offerNoc??''))return [];
  return [{key:rule.key,label:rule.label||'After reviewing this condition and its source'}];
 }
 if(rule.kind==='all'||rule.kind==='any')return rule.rules.flatMap(r=>manualPrompts(r,asOf,answers));
 if(rule.kind==='effective')return manualPrompts(asOf<rule.on?rule.before:rule.onOrAfter,asOf,answers);
 return [];
}
