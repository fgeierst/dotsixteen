# r0035 test(app): use the platform’s shortcuts in Chromium

- **Status:** Done
- **Date:** 2026-12-28

The login and search tests timed out on both the working tree and a clean build of `b26ef14`. The test helper pressed Ctrl+K, but `commands.ts` deliberately uses Command+K on a Mac: Ctrl+K deletes text there. Many tests open the command menu through that helper. Use Playwright’s `ControlOrMeta` for the app shortcuts.

In Chromium on macOS, neither Ctrl+End nor Command+End moved the caret to the end of a test textarea; Command+Down did. Keep Ctrl+End on the other platforms. The same Chromium build did not commit a native select option with the arrow keys in headless mode, but typing the first letter selected it. The theme tests use `d` for Dark so they still exercise the keyboard.
