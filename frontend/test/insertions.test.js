// Modified by the Folia project, 2026-12-31. See CHANGES.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groups, equation, placeholderAfterFraction, graphic, list } from '../src/components/Editor/insertTemplates.js'
import { makeTable, validGrid } from '../src/components/Editor/tableSize.js'

test('selected numerator leaves only the denominator selected', () => {
  for (const inMath of [true,false]) {
    const snippet = equation('fraction','a+b',inMath)
    const pos = placeholderAfterFraction(snippet,'a+b',7)
    assert.equal(snippet.slice(pos.anchor-7,pos.head-7),'y')
    assert.equal(snippet, inMath ? '\\frac{a+b}{y}' : '\\(\\frac{a+b}{y}\\)')
  }
})
test('grid size means body rows, then columns', () => {
  for(const [rows,cols] of [[2,3],[3,2]]) {
    const cells = makeTable(rows,cols).split('\n').filter(line=>line.includes('R'))
    assert.equal(cells.length,rows)
    for(const line of cells) assert.equal(line.split(' & ').length,cols)
  }
  assert.equal(validGrid(0,3),false)
  assert.throws(()=>makeTable(1,33))
})
test('calligraphic and blackboard characters all map to ASCII LaTeX commands', () => {
  for (const name of ['mathcal','mathbb']) {
    const glyphs=Object.values(groups).find(g=>g.includes(name)).split(' ').filter((_,i)=>i%2===1)
    assert.equal(glyphs.length,26)
    glyphs.forEach((glyph,i)=>assert(glyph.endsWith(name+'{'+String.fromCharCode(65+i)+'}')))
  }
})
test('multiline lists and safe figure captions', () => {
  assert.equal(list('itemize','first\nsecond').match(/\\item/g).length,2)
  const text=graphic('figures/tide plot.png',50,'Wind & tide',true)
  assert.match(text,/Wind \\& tide/)
  assert.match(text,/tide plot\.png/)
  assert.throws(()=>graphic('../escape.png',50,'',false))
})
