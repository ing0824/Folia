// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia changes 2026-12-31. Local, short-lived job state.
export const jobs=new Map();
export const pendingCompile=id=>[...jobs.values()].some(j=>j.id===id&&!j.result)
