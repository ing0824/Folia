// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.4 • 2026-12-30
/* Folia 1.3 • modified 2026-12-30 • see CHANGES */
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import React from 'react';
import notice from '../../../../NOTICE?raw';
import license from '../../../../LICENSE?raw';
export default function About(){
  return <article className="bg-surface p-8 rounded-xl space-y-5">
    <h1 className="text-2xl font-bold">Folia Local · 1.8.0</h1>
    <p>Modified 2026-12-31 by the Folia project. Independent of the upstream developers and Overleaf.</p>
    <p>Based on TexOwl by Ripon Chandra Malo and Matily<br/>https://github.com/MatilyLabs/TexOwl</p>
    <p>Copyright (C) 2026 Ripon Chandra Malo and Matily. AGPL-3.0-only with additional terms. No warranty. See NOTICE, CHANGES and THIRD_PARTY.md in the source. TeX runs locally. Optional writing assistance uses separately installed clients. Account checks and sending can contact the chosen provider. See docs/AI.md for file access and privacy.</p>
    <p>Default library: ~/Documents/Folia Local. A custom workspace has separate Library and State folders.</p>
    <details><summary>Copyright and additional terms</summary><pre className="whitespace-pre-wrap text-xs">{notice}</pre></details>
    <details><summary>GNU Affero General Public License v3</summary><pre className="whitespace-pre-wrap text-xs">{license}</pre></details>
  </article>
}