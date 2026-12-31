// Modified by the Folia project, 2026-12-31. See CHANGES.
export const alphabet=(glyphs,command)=>[...glyphs].map((symbol,i)=>symbol+' '+command+'{'+String.fromCharCode(65+i)+'}').join(' ')
export const groups={
 'Calligraphic · 花体':alphabet('𝒜ℬ𝒞𝒟ℰℱ𝒢ℋℐ𝒥𝒦ℒℳ𝒩𝒪𝒫𝒬ℛ𝒮𝒯𝒰𝒱𝒲𝒳𝒴𝒵','mathcal'),
 'Blackboard bold · 空心':alphabet('𝔸𝔹ℂ𝔻𝔼𝔽𝔾ℍ𝕀𝕁𝕂𝕃𝕄ℕ𝕆ℙℚℝ𝕊𝕋𝕌𝕍𝕎𝕏𝕐ℤ','mathbb'),
 'Greek · lower':'α alpha β beta γ gamma δ delta ε epsilon ϵ varepsilon ζ zeta η eta θ theta ϑ vartheta ι iota κ kappa λ lambda μ mu ν nu ξ xi ο :o π pi ϖ varpi ρ rho ϱ varrho σ sigma ς varsigma τ tau υ upsilon φ phi ϕ varphi χ chi ψ psi ω omega',
 'Greek · upper':'Α :A Β :B Γ Gamma Δ Delta Ε :E Ζ :Z Η :H Θ Theta Ι :I Κ :K Λ Lambda Μ :M Ν :N Ξ Xi Ο :O Π Pi Ρ :P Σ Sigma Τ :T Υ Upsilon Φ Phi Χ :X Ψ Psi Ω Omega',
 'Operators':'± pm ∓ mp × times ÷ div ⋅ cdot ∘ circ ⊕ oplus ⊗ otimes ∗ ast ∑ sum ∏ prod ∫ int ∮ oint √ sqrt{} ∂ partial ∇ nabla ∞ infty ∠ angle',
 'Relations':'= := ≠ neq ≤ leq ≥ geq ≈ approx ≡ equiv ≃ simeq ∼ sim ∝ propto ≪ ll ≫ gg ⊥ perp ∥ parallel ∣ mid',
 'Sets & logic':'∈ in ∉ notin ∋ ni ∅ emptyset ⊂ subset ⊆ subseteq ⊃ supset ⊇ supseteq ∩ cap ∪ cup ∖ setminus ∀ forall ∃ exists ¬ neg ∧ wedge ∨ vee ⊢ vdash ⊨ models',
 'Arrows':'← leftarrow → rightarrow ↔ leftrightarrow ↦ mapsto ⇐ Leftarrow ⇒ Rightarrow ⇔ Leftrightarrow ↑ uparrow ↓ downarrow ↕ updownarrow ↗ nearrow ↘ searrow ⟶ longrightarrow ⟷ longleftrightarrow'
}
export const mathChoices=[
 ['inline','Inline','x + y'],['display','Display','a² + b² = c²'],['fraction','Fraction','½'],['root','Root','√x'],
 ['sup','Power','xⁿ'],['sub','Subscript','xᵢ'],['sum','Sum','∑ xᵢ'],['integral','Integral','∫ f(x) dx'],
 ['matrix','Matrix','(a  b / c  d)'],['limits','Limit','lim x → 0']
]
export function mathContext(prefix){
 const clean=prefix.replace(/(?<!\\)%[^\n]*/g,'').replace(/\\begin\{(verbatim\*?|lstlisting|minted)\}[\s\S]*?\\end\{\1\}/g,'')
 const stack=[]
 for(const m of clean.matchAll(/\\\\|\\\$|\\[()[\]]|\\(?:begin|end)\{(?:math|displaymath|equation|eqnarray|align|aligned|gather|multline|array|matrix|pmatrix|cases|flalign|alignat|split)\*?\}|\$\$?/g)){
  const t=m[0]
  if(t==='\\\\'||t==='\\$')continue
  if(t.startsWith('$')){const k=t.trim();if(stack.at(-1)===k)stack.pop();else stack.push(k)}
  else if(t==='\\)'||t==='\\]'||t.startsWith('\\end'))stack.pop()
  else stack.push(t)
 }
 return stack.length>0
}
export function equation(type,selection,inside,command=''){
 let s=selection.trim()
 if(/^\$\$[\s\S]+\$\$$/.test(s))s=s.slice(2,-2)
 else if(/^\$[^$]+\$$/.test(s))s=s.slice(1,-1)
 else if((s.startsWith('\\(')&&s.endsWith('\\)'))||(s.startsWith('\\[')&&s.endsWith('\\]')))s=s.slice(2,-2)
 if(/(?<!\\)\$|\\[(\[]|\\begin\{(?:equation|align|gather|math|displaymath)/.test(s))throw Error('Choose a single math expression without mixed delimiters.')
 const x=s||'x'
 const content={
   inline:x,display:x,fraction:'\\frac{'+x+'}{y}',root:'\\sqrt{'+x+'}',sup:'{'+x+'}^{n}',sub:'{'+x+'}_{i}',
   sum:'\\sum_{i=1}^{n} '+(s||'x_i'),integral:'\\int_{a}^{b} '+(s||'f(x)')+'\\,dx',
   matrix:'\\left(\\begin{array}{cc} '+(s||'a')+' & b \\\\ c & d \\end{array}\\right)',
   limits:'\\lim_{x\\to 0} '+(s||'f(x)'),symbol:command
 }[type]
 if(!content)throw Error('Choose a structure.')
 if(inside)return content+(/\\[A-Za-z]+$/.test(content)?'{}':'')
 return type==='display'?'\\[\n  '+content+'\n\\]':'\\('+content+'\\)'
}
export function list(type,text){
 if(!['enumerate','description','itemize'].includes(type))throw Error('Select a list.')
 const entries=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
 if(!entries.length)entries.push('First item','Second item')
 return ['\\begin{'+type+'}',...entries.map((s,i)=>'  \\item'+(type==='description'?'[Term '+(i+1)+']':'')+' '+s),'\\end{'+type+'}'].join('\n')
}
export function graphic(path,width,caption,figure){
 if(!path||path.startsWith('/')||path.includes(':')||path.split('/').some(part=>!part||part==='.'||part==='..')||!/\.(png|jpe?g|pdf)$/i.test(path)||/[{}%#$^~\\\r\n]/.test(path))throw Error('Choose a PNG, JPEG or PDF with a TeX-safe filename.')
 if(!Number.isFinite(width)||width<10||width>100)throw Error('Choose a width between 10% and 100%.')
 const line='\\includegraphics[width='+Number((width/100).toFixed(2))+'\\linewidth]{'+path+'}'
 if(!figure)return line
 const safe=caption.replace(/[\\{}$%#&_~^]/g,c=>({'\\':'\\textbackslash{}','^':'\\textasciicircum{}','~':'\\textasciitilde{}'}[c]||'\\'+c))
 return ['\\begin{figure}[htbp]','  \\centering','  '+line,...(safe?['  \\caption{'+safe+'}']:[]),'\\end{figure}'].join('\n')
}

// Folia 1.6: a selected numerator leaves the denominator directly editable.
export function placeholderAfterFraction(insert,selected,offset){
 if(!selected.trim()||!/^(\s*\\\()?\\frac\{/.test(insert))return null
 const end=insert.lastIndexOf('}{y}')
 if(end<0||!['','\\)'].includes(insert.slice(end+4)))return null
 return {anchor:offset+end+2,head:offset+end+3}
}
