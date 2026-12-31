// Modified by the Folia project, 2026-12-31. See CHANGES.
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import path from 'path';


/** File types that come from TeX packages (a missing .png is the user's). */
const PACKAGE_FILE = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,80}\.(sty|cls|clo|cfg|def|fd|ldf|bbx|cbx|lbx|dbx|bst|tex|tfm|pfb|otf|ttf|map|enc|lua|mkii|mkiv)$/;
export const PACKAGE_NAME = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,79}$/;

/**
 * Pull the files a compile could not find out of a TeX log.
 * @returns {{file: string, line: number|null}[]} unique, in log order
 */
export function findMissingFiles(logText = '') {
  const found = new Map();
  const add = (file, line = null) => {
    const name = path.basename(String(file).trim());
    if (PACKAGE_FILE.test(name) && !found.has(name)) found.set(name, { file: name, line });
  };
  const lines = logText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const lineNo = (() => {
      const fle = l.match(/^(?:\.[\\/])?[^:\n]+?\.\w+:(\d+):/);
      return fle ? parseInt(fle[1], 10) : null;
    })();
    let m;
    // LaTeX Error: File `chemfig.sty' not found.
    if ((m = l.match(/LaTeX Error: File [`']([^'`]+)' not found/))) add(m[1], lineNo);
    // ! I can't find file `foo.tex'.   (\input of a package file)
    else if ((m = l.match(/I can't find file [`']([^'`]+)'/))) add(m[1], lineNo);
    // ! Font T1/cmr/m/n/10=ecrm1000 at 10.0pt not loadable: Metric (TFM) file not found.
    else if ((m = l.match(/Font \\?[^=\s]+=([A-Za-z0-9._-]+)(?: at [\d.]+pt)? not loadable: Metric \(TFM\) file not found/))) add(`${m[1]}.tfm`, lineNo);
    // Package biblatex Error: Style 'ieee' not found.   (bibliography style)
    else if ((m = l.match(/Package biblatex Error: (?:Bibliography |Citation )?[Ss]tyle '([^']+)' not found/))) add(`${m[1]}.bbx`, lineNo);
    // fontspec: The font "Foo" cannot be found.  -> not mappable to a file, skip
  }
  return [...found.values()];
}

