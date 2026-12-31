// Modified by the Folia project, 2026-12-31. See CHANGES.
import path from 'node:path';
import fs from 'node:fs';
export const marker='.folia-materials-v1';
export function managedAI(root){
 try{
  const folder=path.join(root,'AI');
  if(!fs.lstatSync(folder).isDirectory())return false;
  const st=fs.lstatSync(path.join(folder,marker));
  return st.isFile()&&st.nlink===1&&st.size===0;
 }catch{return false}
}
export const isAIPath=(root,p)=>/^ai(?:[\\/]|$)/i.test(p)&&managedAI(root);
