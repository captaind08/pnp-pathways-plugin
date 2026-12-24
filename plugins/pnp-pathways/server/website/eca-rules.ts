import type {AssessmentAnswers,Finding} from './immigration-types.ts';
type Result={finding:Finding;reason:string};
const result=(finding:Finding,reason:string):Result=>({finding,reason});
const ordinary=['CES','ICAS','WES','IQAS','ICES'];
// These are different official rules: AIP uses the offered occupation, while
// Express Entry uses the primary occupation and its stated licensing exceptions.
export function evaluateEcaProvider(answers:AssessmentAnswers,system:'AIP'|'Express Entry'):Result{
 const f=answers.facts??{},provider=f.ecaProvider,noc=system==='AIP'?f.offerNoc:f.federalPrimaryNoc;
 if(!provider)return result('unknown','Identify the designated organization that issued the immigration ECA.');
 if(!/^\d{5}$/.test(noc??''))return result('unknown','Identify the actual offered AIP occupation or federal primary occupation before checking the professional ECA rule.');
 let required:string|undefined;
 if(['31100','31101','31102'].includes(noc!))required='MCC';
 if(system==='AIP'&&noc==='21200')required='CACB';
 if(system==='AIP'&&noc==='31120')required='PEBC';
 if(system==='Express Entry'&&['21200','31120'].includes(noc!)){
  const special=noc==='21200'?'CACB':'PEBC';
  if(provider===special)return result('met','The reported professional ECA issuer meets this occupation-specific provider condition.');
  if(noc==='21200'&&ordinary.includes(provider)&&/^\d{4}-\d{2}-\d{2}$/.test(f.ecaDate??'')&&f.ecaDate<'2024-10-31')return result('met','Express Entry expressly accepts an otherwise valid architect ECA from another designated organization issued before October 31, 2024.');
  if(f.ecaLicenceRequired==='yes')required=special;
  else if(f.ecaLicenceRequired!=='no')return result('unknown','Check whether the intended architect/pharmacist work requires a licence; Express Entry makes that distinction.');
 }
 if(required)return provider===required?result('met','The reported ECA issuer is the designated professional body required for this occupation.'):result('unmet',`This ${system} occupation requires an immigration ECA from ${required}; the reported provider does not meet that rule.`);
 if(ordinary.includes(provider))return result('met','The reported immigration ECA provider is a designated general assessment organization.');
 if(['CACB','MCC','PEBC'].includes(provider))return result('unknown','Verify that this professional-body assessment is applicable to the credential and occupation; it is not assumed interchangeable with a general ECA.');
 return result('unmet','The reported issuer is not one of the designated immigration ECA organizations documented for this condition.');
}
