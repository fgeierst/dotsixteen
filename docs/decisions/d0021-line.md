# d0021 feat(ui): one thin line of controls, with two knobs

- **Status:** Accepted
- **Date:** 2026-12-24
- **Commits:** 2ab489e, c483840

## Context

The bar had grown full. The brief was to design it as an instrument.

## Decision

One line with a time knob for undo and redo, a small display, and a second knob that comes to the number one clicks in the code. What moves is CSS and loads after the start.

## Alternatives

- A full bar below the code, or a column with one large knob between code and result.
- The code drawn as a waveform: not liked.

## Consequences

- 478 bytes less at the start.
- Knobs need another way for keyboards: arrow keys, Alt ↑ and ↓.
