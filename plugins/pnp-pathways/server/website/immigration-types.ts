export type Intake = 'Open' | 'Invitation only' | 'Paused' | 'Closed' | 'Superseded' | 'Verification pending';
export type Category = 'Worker' | 'Graduate' | 'Business';
export type Finding = 'met' | 'unmet' | 'unknown';
export type Source = {id:string;url:string;title:string;retrievedAt:string;modifiedAt?:string;usable:boolean;method:string;issue?:string;scope?:string;contentComplete?:boolean;role?:'Official source'|'Discovery only'};
export type Evidence = {sourceId:string;locator:string};
export type WorkRule={kind:'work';years:number|null;months:number;hours?:number;hoursWindowMonths?:number;weeklyHoursCap?:number;province?:string;sameOfferEmployer?:boolean;match?:'any'|'offer'|'primary'|'employer'|'federal';canadianOnly?:boolean;nocValues?:string[];fullTimeOnly?:boolean;consecutive?:boolean;endsAtAssessment?:boolean;minTeer?:number;maxTeer?:number;allowStudent?:boolean;excludeCanadianStudentOnly?:boolean;allowSelfEmployment?:boolean;federalAcademicCompensation?:boolean;aip?:boolean};
export type EducationRule={kind:'education';level:number;province?:string;months?:number;yearsSince?:number;fullTime?:boolean;eca?:boolean;ecaSystem?:'AIP'|'Express Entry'};
export type Rule =
 | {kind:'territory';check:import('./territory-rules.ts').TerritoryCheck;scope?:string}
 | {kind:'nl';check:import('./newfoundland-rules.ts').NlCheck;scope?:string}
 | {kind:'ns';check:import('./nova-scotia-rules.ts').NsCheck;scope?:string}
 | {kind:'pei';check:import('./pei-rules.ts').PeiCheck;scope?:string}
 | {kind:'nb';check:import('./new-brunswick-rules.ts').NbCheck;scope?:string}
 | WorkRule | EducationRule
 | {kind:'quebec';check:'work'|'education'|'french'|'occupation'|'regulatory-document'|'business-education'|'business-french'|'peq-work'|'peq-reception'|'peq-education'|'peq-french';stream?:1|2|3|4;oral?:number;written?:number;spouse?:boolean;allowOrder?:boolean;programme?:'worker'|'graduate'}
 | {kind:'profile';check:'ab-foreign-degree-window'|'ab-foreign-family-size'|'on-legal'|'on-qualification'|'on-graduate'|'on-high-work'|'on-high-language'|'on-low-work'|'on-high-education'|'on-physician'|'aip-offer'|'aip-graduate'|'aip-education'|'aip-funds'|'aip-province'|'aip-nb-applicant'|'aip-nb-status-history'|'aip-ns-status'|'aip-ns-workplace'|'aip-ns-integrity'|'aip-nl-status'|'aip-nl-mobility'|'aip-nl-switch'|'mb-swm-employment'|'mb-exclusions'|'mb-worker-funds'|'mb-income-reduction'|'mb-ies-education'|'mb-ies-residence'|'mb-cep-employment'|'mb-ies-funds'|'mb-ies-liquid'|'mb-fip-experience'|'mb-language'|'mb-ep-experience'|'mb-ep-ownership'|'mb-ep-investment'|'mb-business-policy'|'mb-isep-study-status'|'mb-isep-resources'|'mb-business-deadline'|'ab-aos-pgwp'|'ab-aos-ordinary'|'ab-aos-status'|'ab-aos-education'|'ee-work-authorized'|'ee-funds-table'|'residence'|'occupation'|'yt-student-duration'|'ab-rural-status'|'ab-rural-occupation'|'ab-rural-work'|'ab-rural-education'|'ab-rural-funds'|'ns-skilled-status'|'ns-skilled-work'|'ns-skilled-language'|'ab-tourism-status'|'ab-tourism-work'|'ab-tourism-education'|'ab-primary-offer-match'|'ab-conditional-working-status'|'bc-base-ownership'|'bc-regional-ownership'|'bc-business-experience'|'sk-agri-status'|'sk-agri-native'|'sk-agri-year'|'sk-agri-local'|'sk-existing-status'|'sk-existing-work'|'sk-student-status'|'sk-student-graduation'|'sk-student-work'|'sk-health-education'|'sk-health-ee-education'|'sk-tech-education'|'sk-tech-ee-education'|'sk-health-work'|'sk-health-ee-work'|'sk-tech-work'|'sk-talent-status'|'sk-tech-status'|'sk-health-language'|'sk-tech-language'|'sk-oid-education'|'sk-ee-education'|'sk-oid-work'|'sk-ee-work'|'sk-demand-status'|'sk-oid-language'|'sk-experience-language'|'sk-epa-clock'|'sk-health-occupation'|'sk-agri-occupation'|'sk-tech-licensing'|'sk-ece-qualification'|'sk-eo-work'|'sk-demand-family-count';province?:string;months?:number;occupationField?:'offerNoc'|'assessmentNoc'}
 | {kind:'number';field:string;min?:number;max?:number;worksheetMaximum?:number}
 | {kind:'familyFunds';field:string;dependantsField:string;base:number;perDependant:number}
 | {kind:'familyTableFunds';field:string;spouseField:string;minorField:string;adultChildField:string;oneAdult:number[];twoAdults:number[];extraMinorOne:number;extraMinorTwo:number;extraAdult:number;validFrom:string;validUntil:string}
 | {kind:'choice';field:string;values:string[]}
 | {kind:'codeSet';field:string;values:string[];prefixes?:string[];excludedPrefixes?:string[];exclude?:boolean}
 | {kind:'date';field:string;mode:'future'|'withinYears';years?:number;inclusive?:boolean}
 | {kind:'all'|'any';rules:Rule[]}
 | {kind:'manual';key:string;label?:string}
 | {kind:'effective';on:string;before:Rule;onOrAfter:Rule}
 | {kind:'language';language:'english'|'french';minimum:number;skills?:string[];validYears?:number;validityDate?:'test'|'issued';acceptedTests?:string[]}
 | {kind:'unknown';reason:string};
export type Criterion = {id:string;group:'Applicant'|'Employer'|'Business'|'Selection'|'Documents'|'Federal';phase?:'Application'|'Nomination'|'After nomination'|'Endorsement'|'After endorsement';label:string;description:string;evidence:Evidence[];rule:Rule;validationReview?:{reviewedAt:string;scope:string;evidence:Evidence[]}};
export type SourcedText = {text:string;evidence:Evidence[]};
export type Program = {
 id:string;name:string;province:string;system:'PNP'|'Quebec'|'AIP';category:Category;categories:Category[];
 intake:Intake;intakeNote:string;intakeEvidence:Evidence[];express:boolean;expressOption?:boolean;
 offer:string;language:string;summary:string;source:string;sourceIds:string[];
 verification:'Source checked'|'Partial research'|'Source unavailable';checkedAt:string;verifiedAt?:string;effectiveDate?:string;endedAt?:string;
 criteria:Criterion[];steps:SourcedText[];fees:SourcedText[];documents:SourcedText[];exceptions:SourcedText[];gaps:string[];
 screeningReady:boolean;history?:string;replacementIds?:string[];
 researchComplete?:boolean;researchReview?:{programId:string;reviewedAt:string;scope:string;areas:{topic:string;status:string;evidence:Evidence[];note:string}[];decisions:string[]};
};
export type WorkPeriod = {federalAcademicCompensation?:string;ytRelated?:string;ytFullTime?:string;ytCoop?:string;ytSelfEmploymentProof?:string;nsNonArmsLength?:string;nsRelated?:string;nsPhysicallyInProvince?:string;nsPgwpDependent?:string;nsPgwpStudyProvince?:string;peLmia?:string;peRelated?:string;nbInternship?:string;nbSiSelfEmploymentSector?:string;nbSiSelfEmploymentProof?:string;onSamePosition?:string;onLawfulResidence?:string;id:string;start:string;end:string;province:string;noc:string;duties:string;hours:string;employer:string;paid:string;authorized:string;nocConfirmed?:string;teer?:string;student?:string;selfEmployed?:string;validPermit?:string;temporaryResidentStatus?:string;qcCompulsoryInternship?:string;qcInternshipEvidence?:string;qcExcludedSector?:string;qcSchedule?:string};
export type EducationPeriod = {nlInstitutionType?:string;nlAcademicYears?:string;nlInPerson?:string;nlCredentialType?:string;nsAcademicYears?:string;nsInstructionHours?:string;nsCredentialType?:string;nsWeeks?:string;nsProvincePercent?:string;nsStudyRelated?:string;nsEligibleDli?:string;nsInstitutionType?:string;nsInPerson?:string;nsStudyResidence?:string;pePubliclyFunded?:string;peCredentialType?:string;onCredentialType?:string;id:string;province:string;institution:string;credential:string;start:string;end:string;completed:string;level?:string;months?:string;fullTime?:string;recognized?:string;qcCredentialType?:string;qcProgramHours?:string;qcCredits?:string;qcFullTimeYears?:string;qcDirectProfession?:string;qcPeqCredentialType?:string;qcPeqQuebecStudyMonths?:string};
export type LanguageResult = {test:string;date:string;issuedDate?:string;listening:string;reading:string;writing:string;speaking:string;rawListening?:string;rawReading?:string;rawWriting?:string;rawSpeaking?:string;scaleConfirmed?:boolean};
export type AssessmentAnswers = {
 categories?:Category[];destinations?:string[];facts?:Record<string,string>;workHistory?:WorkPeriod[];educationHistory?:EducationPeriod[];
 english?:LanguageResult;french?:LanguageResult;confirmations?:Record<string,Finding>;submitted?:boolean;
};
export type CriterionFinding = {id:string;label:string;description:string;group:Criterion['group'];phase?:Criterion['phase'];finding:Finding;reason:string;evidence:Evidence[];manualKey?:string};
export type ScreeningResult = {programId:string;status:'Potential pathway'|'More information needed'|'Requirements not met'|'Not currently available';intake:Intake;findings:CriterionFinding[];missing:string[];version:string;assessmentDate:string};
