// Modified by the Folia project, 2026-12-31. See CHANGES.
// Only body cells, no implicit header or caption.
export function validGrid(rows,cols){
 return [rows,cols].every(x=>Number.isInteger(x)&&x>0&&x<=32);
}
export function makeTable(rows,cols){
 if(!validGrid(rows,cols))throw Error('Choose a whole number from 1 to 32.')
 const body=Array.from({length:rows},(_,r)=>'    '+Array.from({length:cols},(_,c)=>'R'+(r+1)+'C'+(c+1)).join(' & ')+' \\\\')
 const lines=['\\begin{table}[htbp]','  \\centering','  \\begin{tabular}{'+'l'.repeat(cols)+'}',...body,'  \\end{tabular}','\\end{table}']
 return lines.join('\n')
}
