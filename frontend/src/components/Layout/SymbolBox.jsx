// Modified by the Folia project, 2026-12-31. See CHANGES.
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import React from 'react';
const pairs = 'α alpha β beta γ gamma δ delta ε epsilon ζ zeta η eta θ theta λ lambda π pi ρ rho μ mu ν nu φ phi σ sigma ω omega Γ Gamma Δ Delta Σ Sigma Ω Omega ∑ sum ∏ prod ∫ int ∞ infty ∂ partial ∇ nabla ∀ forall ∃ exists ∈ in ∉ notin ⊂ subset ∩ cap ∪ cup × times ± pm ≤ leq ≥ geq ≈ approx ≠ neq → to ⇒ Rightarrow ↔ leftrightarrow ⊗ otimes ⋅ cdot ℓ ell ∝ propto ∼ sim ∅ emptyset'.split(' ');
export default function Symbols({close,insert}){
  return <div className="fixed inset-0 bg-black/20 flex items-center justify-center z-[100]" onMouseDown={e=>{if(e.target===e.currentTarget)close()}} onKeyDown={e=>{if(e.key==='Escape')close()}}>
    <section role="dialog" aria-label="Symbols" className="w-[420px] rounded-lg shadow-lg p-5 bg-surface text-ink"><button className="float-right" autoFocus onClick={close}>Close</button><h2 className="text-lg font-semibold">Symbols</h2><p className="text-xs text-muted mt-1 mb-4">Insert a LaTeX command in math mode.</p>
      <div className="grid grid-cols-8">{pairs.map((v,i)=>i%2?null:<button key={v} className="text-xl p-2 hover:bg-sel" title={'\\'+pairs[i+1]} onClick={()=>{insert('\\'+pairs[i+1]+' ');close()}}>{v}</button>)}</div>
    </section>
  </div>
}