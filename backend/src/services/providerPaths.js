// Modified by the Folia project, 2026-12-31. See CHANGES.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

// Resolve named clients only. Never search the project, a shell or an arbitrary PATH.
export function findOfficialClient(name, env=process.env, home=os.homedir()) {
  if (!['codex','agy'].includes(name)) return null
  const override=env[name==='codex'?'FOLIA_CODEX_BIN':'FOLIA_AGY_BIN']
  const apps=['/Applications',path.join(home,'Applications')]
  const bundled=name==='codex'
    ? apps.flatMap(dir=>[path.join(dir,'ChatGPT.app','Contents','Resources','codex-cli','bin','codex'),path.join(dir,'Codex.app','Contents','Resources','codex')])
    : []
  const binDirs=['/opt/homebrew/bin','/usr/local/bin',path.join(home,'.local','bin')]
  const options=override ? [override] : [...bundled,...binDirs.map(dir=>path.join(dir,name))]
  for(const candidate of options){
    try{
      if(!path.isAbsolute(candidate))continue
      const file=fs.realpathSync.native(candidate)
      const st=fs.statSync(file)
      if (!st.isFile() || st.mode & 0o022 || ![0, process.getuid()].includes(st.uid)) continue
      fs.accessSync(file,fs.constants.X_OK)
      return file
    }catch{ /* An optional client may be absent. */ }
  }
  return null
}
