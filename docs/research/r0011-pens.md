# r0011 test(preview): 106 pens from CodePen in the app

- **Status:** Done
- **Date:** 2026-12-25
- **Decisions:** [d0032](../decisions/d0032-modules.md)

Does the app run what people write elsewhere? 106 pens of our own were pasted in, and compared by eye with the pen opened as a file, before and after a click.

| Finding | Then |
|:--|:--|
| 11 pens failed because of `import`, `export` or `await` at the top level | Fixed, see [d0032](../decisions/d0032-modules.md) |
| A stylesheet linked in the HTML overrides the CSS. On CodePen it comes first | A [known issue](../KNOWN-ISSUES.md): moving it would change the order that is written there |
| Pens with several files of their own | Not supported |
