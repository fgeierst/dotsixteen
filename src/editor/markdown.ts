/**
 * The Markdown that is worth a color, in the format of the other grammars. Not MicroLighter's own: that takes
 * everything between two `---` for front matter. Bounded, so that hostile text stays fast.
 */
export default {
  scopeName: 'md',
  patterns: [
    { begin: '<!--', end: '-->', name: 'comment' },
    { begin: '^ *(```+|~~~+).*$', end: '^ *\\1 *$', name: 'string' },
    { match: '^ {0,3}#{1,6} .*', name: 'entity.name.tag' },
    { match: '^ *>.*', name: 'comment' },
    { match: '^[ \\t]*([-+*]|\\d{1,9}[.)])(?= )', name: 'keyword' },
    { match: '(`{1,9}).{1,200}?\\1', name: 'string' },
    { match: '!?\\[[^\\]\\n]{0,200}\\]\\([^)\\n]{0,200}\\)', name: 'variable' },
  ],
}
