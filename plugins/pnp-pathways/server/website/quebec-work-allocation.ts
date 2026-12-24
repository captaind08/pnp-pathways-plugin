// Continuous allocations are months, already prorated for the actual weekly
// capacity of each occupation/location/internship category in each segment.
// The feasible origin and nonnegative bounds permit ordinary primal simplex.
export function allocateQuebecWork(segments:{duration:number;qp:number;fp:number;qi:number;fi:number}[]):{qc:number;foreign:number}|null{
 const categories=['qp','fp','qi','fi'] as const;
 const variables=segments.flatMap((s,i)=>categories.filter(k=>s[k]>1e-10).map(k=>({segment:i,kind:k,capacity:s[k]}))),credit=variables.length,n=credit+1;
 const constraints:{a:number[];b:number}[]=[],row=()=>Array(n).fill(0) as number[];
 for(let i=0;i<segments.length;i++){const a=row();variables.forEach((v,j)=>{if(v.segment===i)a[j]=1;});constraints.push({a,b:segments[i].duration});}
 variables.forEach((v,j)=>{const a=row();a[j]=1;constraints.push({a,b:v.capacity});});
 const internship=row(),foreign=row(),qcCredit=row();qcCredit[credit]=1;
 variables.forEach((v,j)=>{if(v.kind[1]==='i')internship[j]=1;if(v.kind[0]==='f')foreign[j]=1;else qcCredit[j]=-1;});
 constraints.push({a:internship,b:3},{a:foreign,b:12},{a:qcCredit,b:0});const limit=row();limit[credit]=1;constraints.push({a:limit,b:12});
 const m=constraints.length,width=n+m+1,basis=constraints.map((_,i)=>n+i);
 const tableau=constraints.map(({a,b},i)=>{const r=Array(width).fill(0) as number[];a.forEach((v,j)=>r[j]=v);r[n+i]=1;r[width-1]=b;return r;});
 const objective=Array(width).fill(0) as number[];variables.forEach((_,j)=>objective[j]=-1);
 // A QC credit is capped at the required twelve months. Each unit of lost QC
 // capacity can free at most one total month, so weight two first establishes
 // the Quebec minimum, then maximizes total qualifying duration at that minimum.
 objective[credit]=-2;tableau.push(objective);const eps=1e-9;
 for(let iteration=0;iteration<50000;iteration++){
  const entering=objective.findIndex((v,j)=>j<width-1&&v<-eps);
  if(entering===-1){const solution=Array(n).fill(0) as number[];basis.forEach((v,i)=>{if(v<n)solution[v]=tableau[i][width-1];});let qc=0,foreign=0;variables.forEach((v,j)=>{if(v.kind[0]==='q')qc+=solution[j];else foreign+=solution[j];});return {qc,foreign};}
  let leaving=-1,ratio=Infinity;
  for(let i=0;i<m;i++)if(tableau[i][entering]>eps){const candidate=tableau[i][width-1]/tableau[i][entering];if(candidate<ratio-eps||Math.abs(candidate-ratio)<=eps&&(leaving===-1||basis[i]<basis[leaving])){ratio=candidate;leaving=i;}}
  if(leaving===-1)return null;
  const pivot=tableau[leaving][entering];for(let j=0;j<width;j++)tableau[leaving][j]/=pivot;
  for(let i=0;i<=m;i++)if(i!==leaving){const scale=tableau[i][entering];if(Math.abs(scale)>eps)for(let j=0;j<width;j++)tableau[i][j]-=scale*tableau[leaving][j];}
  basis[leaving]=entering;
 }
 return null;
}
