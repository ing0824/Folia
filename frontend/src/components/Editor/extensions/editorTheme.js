// Modified by the Folia project, 2026-12-31. See CHANGES.
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import { EditorView } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { texMath, texOption } from './latexLanguage.js';

/**
 * CodeMirror themes matched to the app's design tokens.
 * Chrome  = "Mercury Dusk": soft charcoal, periwinkle accent.
 * Syntax  = "Dusk Contrast": coral structure, purple commands, green
 *           environments, orange keys, blue math.
 * CodeMirror needs literal colors, so keep these in sync with src/index.css.
 */

// Token colors shared by the chrome themes below.
const DUSK = {
  dark: {
    text: '#E6EDF3', keyword: '#FF7B72', command: '#D2A8FF', env: '#7EE787', heading: '#FFFFFF',
    key: '#FFA657', math: '#79C0FF', number: '#79C0FF', option: '#A5D6FF', comment: '#8B949E',
    bracket: '#8B949E', string: '#A5D6FF', attr: '#D2A8FF',
  },
  light: {
    text: '#1F2328', keyword: '#143eab', command: '#005cc5', env: '#116329', heading: '#1F2328',
    key: '#953800', math: '#a3296d', number: '#a3296d', option: '#0A3069', comment: '#657c59',
    bracket: '#657c59', string: '#0A3069', attr: '#005cc5',
  },
};

function syntaxFor(c) {
  return HighlightStyle.define([
    { tag: tags.keyword, color: c.keyword },
    { tag: [tags.macroName, tags.tagName], color: c.command },
    { tag: tags.typeName, color: c.env },
    { tag: tags.heading, color: c.heading, fontWeight: '600' },
    { tag: tags.labelName, color: c.key },
    { tag: texMath, color: c.math },
    { tag: [tags.number, tags.atom], color: c.number },
    { tag: texOption, color: c.option },
    { tag: tags.comment, color: c.comment, fontStyle: 'italic' },
    { tag: [tags.bracket, tags.operator], color: c.bracket },
    { tag: [tags.string, tags.attributeValue], color: c.string },
    { tag: tags.attributeName, color: c.attr },
  ]);
}

// ---------- Mercury Dusk, night (default) ----------

const duskNightChrome = EditorView.theme({
  '&': { backgroundColor: '#18181F', color: DUSK.dark.text },
  '.cm-content': { caretColor: '#8E9BFF' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#8E9BFF', borderLeftWidth: '2px' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
    { backgroundColor: 'rgba(91, 108, 240, 0.32)' },
  '.cm-activeLine': { backgroundColor: '#20202A' },
  '.cm-gutters': {
    backgroundColor: '#18181F',
    color: '#4A4A58',
    border: 'none',
    borderRight: '1px solid #222229',
  },
  '.cm-activeLineGutter': { backgroundColor: '#20202A', color: '#ECECF1' },
  '.cm-matchingBracket': { backgroundColor: 'rgba(142, 155, 255, 0.18)', outline: '1px solid rgba(142, 155, 255, 0.45)' },
  '.cm-tooltip': {
    backgroundColor: '#1F1F27',
    color: '#ECECF1',
    border: '1px solid #26262F',
    borderRadius: '10px',
    overflow: 'hidden',
  },
  '.cm-tooltip-autocomplete ul li[aria-selected]': {
    backgroundColor: '#5B6CF0',
    color: '#FFFFFF',
  },
  '.cm-panels': { backgroundColor: '#15151B', color: '#ECECF1' },
  '.cm-searchMatch': { backgroundColor: 'rgba(91, 108, 240, 0.25)' },
  '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: 'rgba(91, 108, 240, 0.50)' },
  '.cm-lintRange-error': {
    textDecoration: 'underline wavy #FF7B72 1.5px',
    textUnderlineOffset: '3px',
  },
  '.cm-panel.cm-panel-lint': { borderTop: '1px solid #26262F' },
  '.cm-diagnostic-error': { borderLeftColor: '#FF7B72' },
}, { dark: true });

export const duskNight = [duskNightChrome, syntaxHighlighting(syntaxFor(DUSK.dark))];

// ---------- Mercury Dusk, light ----------

const duskLightChrome = EditorView.theme({
  '&': { backgroundColor: '#FFFFFF', color: DUSK.light.text },
  '.cm-content': { caretColor: '#4F5FE3' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#4F5FE3', borderLeftWidth: '2px' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
    { backgroundColor: 'rgba(79, 95, 227, 0.20)' },
  '.cm-activeLine': { backgroundColor: '#F4F4F8' },
  '.cm-gutters': {
    backgroundColor: '#FFFFFF',
    color: '#B4B4C0',
    border: 'none',
    borderRight: '1px solid #EEEEF2',
  },
  '.cm-activeLineGutter': { backgroundColor: '#F4F4F8', color: '#17171E' },
  '.cm-matchingBracket': { backgroundColor: 'rgba(79, 95, 227, 0.12)', outline: '1px solid rgba(79, 95, 227, 0.40)' },
  '.cm-tooltip': {
    backgroundColor: '#FFFFFF',
    color: '#17171E',
    border: '1px solid #E3E3EA',
    borderRadius: '10px',
    overflow: 'hidden',
  },
  '.cm-tooltip-autocomplete ul li[aria-selected]': {
    backgroundColor: '#4F5FE3',
    color: '#FFFFFF',
  },
  '.cm-panels': { backgroundColor: '#F1F1F5', color: '#17171E' },
  '.cm-searchMatch': { backgroundColor: 'rgba(79, 95, 227, 0.14)' },
  '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: 'rgba(79, 95, 227, 0.32)' },
  '.cm-lintRange-error': {
    textDecoration: 'underline wavy #143eab 1.5px',
    textUnderlineOffset: '3px',
  },
  '.cm-panel.cm-panel-lint': { borderTop: '1px solid #E3E3EA' },
  '.cm-diagnostic-error': { borderLeftColor: '#143eab' },
}, { dark: false });

export const duskLight = [duskLightChrome, syntaxHighlighting(syntaxFor(DUSK.light))];
