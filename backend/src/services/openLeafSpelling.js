// Modified by the Folia project, 2026-12-31. See CHANGES.
/* Folia local edition · modified 2026-12-30 */
// Folia 2026-12-30. Reads the local macOS English dictionary on first use only.
import fs from 'node:fs';
let english;
function words() {
  if (!english) {
    const text = fs.readFileSync('/usr/share/dict/words', 'utf8');
    english = new Set(text.toLowerCase().split(/\r?\n/));
    for(const term of 'latex tex bibtex pdf dataset datasets preprint algorithmic typesetting online metadata hyperparameter hyperparameters'.split(' ')) english.add(term);
  }
  return english;
}
export function unknownEnglishWords(list) {
  const dictionary = words();
  return [...new Set(list)].filter(w=>{
    if(!/^[a-z]{4,48}$/.test(w)) return false;
    const candidates = [w];
    if(w.endsWith('s')) candidates.push(w.slice(0,-1));
    if(w.endsWith('es')) candidates.push(w.slice(0,-2));
    if(w.endsWith('ies') || w.endsWith('ied')) candidates.push(w.slice(0,-3)+'y');
    for(const suffix of ['ed','ing','ly']){
      if(w.endsWith(suffix)){
        const stem=w.slice(0,-suffix.length);
        candidates.push(stem,stem+'e');
        if(stem.at(-1)===stem.at(-2))candidates.push(stem.slice(0,-1));
      }
    }
    return !candidates.some(v=>dictionary.has(v));
  });
}
