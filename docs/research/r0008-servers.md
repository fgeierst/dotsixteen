# r0008 feat(editor): language servers and types for better suggestions

- **Status:** Steps 1 and 3 are built, step 2 is not
- **Date:** 2026-12-24
- **Decisions:** [d0023](../decisions/d0023-name-table.md), [d0025](../decisions/d0025-ts7.md), [d0027](../decisions/d0027-types.md)

What would language servers add to the editor, what do they cost, and how do Monaco and Zed use them?

## Recommendation

**Ship the language servers' data before their code.** A 9 kB table of names and values, taken from Microsoft's HTML and CSS services, is enough for the 17 cases we tested. The services themselves cost 274 kB and add no further names in those cases.

1. **Built:** the table, a scan for custom properties, and better JS members, all in `packages/dot/src/editor/complete.ts`. It finds 17 of 17 expected suggestions, against 8 before.
2. **If descriptions, hover or error checking are wanted:** run the HTML and CSS services in their own worker, loaded on first focus.
3. **Built:** types in JS, with a small engine of our own instead of TypeScript. It is a 63 kB download, so it is on for everyone. See [Types in JS](#types-in-js).

Keep the list of words in the dot in every case. It completes classes and ids across HTML, CSS and JS, which none of the servers did in this setup.

All sizes are gzipped unless it says otherwise.

## Where suggestions came from before step 1

| Where the caret is | Source of the names | What was missing |
|:--|:--|:--|
| HTML tag or attribute name | Two hand-written lists | Attributes were not matched to the tag |
| HTML attribute value | Words in the dot | Known values, such as `type="checkbox"` |
| CSS property | `CSS.supports` over the browser's own style object | Descriptions |
| CSS value, selector, at-rule | Words in the dot | Values such as `flex`, pseudo-classes, `@media` |
| JS global or keyword | `window` and a keyword list | Local scope |
| JS member after a dot | The real object if it is a global, else the members of 16 common types | The type of a variable |

## Options

All of them run in the browser, so dots keep working without a server.

| Option | Package | What it adds | What it does not |
|:--|:--|:--|:--|
| Data table | Made at build time from the two services below | Attributes per tag, attribute values, CSS values, pseudo-classes, at-rules | Descriptions, errors |
| HTML and CSS services | [vscode-html-languageservice](https://www.npmjs.com/package/vscode-html-languageservice), [vscode-css-languageservice](https://www.npmjs.com/package/vscode-css-languageservice) | The same names, plus descriptions, hover, CSS errors, rename | JavaScript |
| TypeScript 6 | [typescript@6](https://www.npmjs.com/package/typescript), plain JavaScript | Real types, signatures, documentation | Names from the other two editors |
| TypeScript 7 | [typescript-wasip1-wasm](https://www.npmjs.com/package/@typescript/typescript-wasip1-wasm), Go compiled to WebAssembly | The same, on the version that is being developed further | A stable interface: the package calls itself experimental |

Is the expected name among the first eight suggestions?

| Typed | Expected | Before | With step 1 | Language servers alone |
|:--|:--|:-:|:-:|:-:|
| `<input type="ch` | `checkbox` | no | yes | yes |
| `<form method="di` | `dialog` | no | yes | yes |
| `<button popo` | `popovertarget` | yes | yes | yes |
| `<img load` | `loading` | yes | yes | yes |
| `display: fl` | `flex` | no | yes | yes |
| `a:ho` | `:hover` | no | yes | yes |
| `@med` | `@media` | no | yes | yes |
| `var(--ac` | `--accent` | no | yes | yes |
| `border-rad` | `border-radius` | yes | yes | yes |
| `.ca` | `card`, a class in the HTML | yes | yes | no |
| `audio.createOsc` | `createOscillator` | no | yes | yes |
| `entries[0].isInt` | `isIntersecting` | no | yes | yes |
| `ctx.clearR` | `clearRect` | yes | yes | yes |
| `ball.ra` | `radius`, from an object literal | yes | yes | yes |
| `event.pointerT` | `pointerType` | no | yes | yes |
| `el.getCont` | `getContext`, `el` found by id | yes | yes | no |
| `querySelector("#st` | `stage`, an id in the HTML | yes | yes | no |
| **Of 17** | | **8** | **17** | **14** |

By language, of 4 in HTML, 6 in CSS and 7 in JS: 2, 2 and 4 before the table, 4, 6 and 7 with it, and 4, 5 and 5 with the servers.

The cases are few, chosen by hand, and guided the work on step 1, so read them as examples, not as a score. TypeScript 6 and 7 were right in the same JS cases.

## Performance

Download and startup decide this, not typing speed.

| | HTML and CSS services | TypeScript 6 | TypeScript 7 (WebAssembly) |
|:--|--:|--:|--:|
| Download | 274 kB | 1,113 kB | 13,630 kB |
| First suggestion, nothing cached | 0.28 s | 1.2 s | 10.3 s |
| First suggestion, from cache | 0.06 s | 0.37 s | 1.0 s |
| Later suggestions, 10 KB file | 4 ms CSS, 1 ms HTML | 10 ms | 19 ms |
| The same, CPU slowed down 4x | 19 ms CSS, 2 ms HTML | 32 ms | 67 ms |
| 50 KB file, CPU slowed down 4x | 66 ms CSS, 8 ms HTML | 75 ms | 137 ms |
| Very first call, CPU slowed down 4x | 46 ms CSS, 19 ms HTML | 907 ms | 3,165 ms |
| Extra memory | 39 MB | 99 MB | 158 MB |

- **TypeScript needs a worker.** Its first call would freeze typing for almost a second on a slow computer.
- **The data table needs no worker.** Collecting its names takes 6 to 7 ms, once per word, with the CPU slowed down 4x.
- **Startup can stay as it is.** All of this loads after the first focus, as Emmet does.
- **Type files need trimming.** Removing comments takes TypeScript's library from 3.0 to 1.0 MB unpacked, at the price of the documentation in them.

### Hiding the startup of TypeScript

The waiting can be hidden, the download and the memory cannot.

- **Never wait for it.** Names already in memory show at once; TypeScript's are added when they arrive.
- **Warm it up.** Start the worker when the JS editor gets the focus, and send it a tiny request. With the CPU slowed down 4x and a 10 KB file, that takes the first real suggestion from about 1,000 to 190 ms (median of 5). The warm-up itself takes about 840 ms, in the worker.

For TypeScript 7 a warm-up does not make up for the download.

### How it was measured

`bench/language-servers` has the prototype; run it with `npm run build`, then `cd bench/language-servers && npm install && npm run bench`. Compressing the WebAssembly takes two minutes, once. The warm-up was a one-off test with the same prototype, and is not in it.

Chromium, workers outside the app. First suggestions use a simulated 9 Mbit/s, 60 ms connection, Brotli at its highest level, and a CPU at full speed (medians of 5, or 3 for TypeScript 7).
Latency was taken on the main thread, because the CPU slowdown does not reach workers (median of 12). Memory is the growth of the page's process, worker included (median of 3).

## Types in JS

TypeScript 7 was in the app for a day, as a setting with a 14 MB download and about 160 MB of memory. So we looked for the same suggestions at a radically lower price.

**What we chose:** suggestions need one answer, "what does the thing before this dot have?", and no error checking. That takes about 700 lines (`packages/dot/src/types`) and a table of the browser's types, which the build makes from TypeScript's own files (`packages/dot/build/types.ts`).

| Option | Download | Memory | Knows, of 132 | Wrong, of 168 | Per suggestion |
|:--|--:|--:|--:|--:|--:|
| **Our own engine** | **63 kB** | **17 MB** | **132** | **1** | **0.6 ms** |
| [Tern](https://www.npmjs.com/package/tern) 0.24.3 | 77 kB | about 9 MB | 73 | 20 | |
| TypeScript 6, cut down | 230 kB | 38 MB | 128 | 5 | 1.2 ms |
| TypeScript 6 | 1,113 kB | 99 MB | | | 10 ms |
| TypeScript 7, cut down, WebAssembly | 2.1 MB and its types | 87 MB | 132 | 5 | 5 ms |
| [@tsrs/wasm](https://www.npmjs.com/package/@tsrs/wasm) 7.1.0, a port to Rust | 3.0 MB | 45 to 54 MB | 132 | 5 | 91 ms |
| TypeScript 7, WebAssembly | 13.6 MB | 158 MB | reference | reference | 19 ms |

- **Knows:** in five small programs that were only scored against while the engine was written, TypeScript 7 knows the type before 132 of 168 dots. In 122 of them our list is the same. Of the 36 it does not know, ours finds 25, for example because it looks at how a function is called.
- **On three programs written after the engine:** it knows 130 of 130, 129 with the same list, and is wrong at 2 of 142 dots.
- **The two that are cut down** are our own experiments, which we stopped early: only what completion needs, with fewer of the browser's types. The numbers are what they had reached, not what is possible. Both were already larger than our own engine.
- **The startup stays the same:** 82 rounds of `bench/perf.mjs` found no difference.
- **In the app** the engine adds only 2.5 MB of memory, after a garbage collection: the worker and the parser are there anyway.
- Memory was measured in different ways: our own, TypeScript 6 and TypeScript 7 as growth of the page's process, the cut-down TypeScript 7 as its WebAssembly memory alone, Tern and tsrs as memory in use.

`node bench/types/run.mjs` repeats the comparison with TypeScript 7. The other rows were one-off tests.

### How it works

1. At the dot, `complete.ts` sends the JS and the HTML to `worker.ts`. The answer is usually there before the first letter is typed.
2. acorn parses the JS. The worker has it anyway, for the loop guard. Half-written code is patched first (`recover.ts`).
3. The engine works back from the dot, and infers only what this one question needs. The HTML tells it what `getElementById` returns.
4. If the type has names that fit, only those are listed. If not, the list is what it was without types: words of the dot, and members of common types.

It loads when the JS editor is first focused. If it does not load, the list stays as it was.

### What it does not know

- What comes from outside: `JSON.parse()`, `response.json()`, and imports. TypeScript does not know the first two either.
- Parameters of functions that are never called in the dot.
- It takes an element of unknown kind, and `event.target`, for an `HTMLElement`. TypeScript would ask for a check first.
- It never reports errors, and has no descriptions.

### What else we looked at

- **Asking the running result.** DevTools completes from live objects. A page cannot look into another one like that, but the result could answer through `postMessage`. That would cover JSON and libraries from a CDN, and could be added later.
- **TypeScript on a server.** It would not fit into the limits of a Cloudflare Worker, and dots would no longer work without a server.
- **A Rust port of TypeScript** is the one to watch: if it becomes much smaller, it can replace the engine without changing the editor.

## Other editors

Monaco and Zed run the same HTML and CSS engines, and both keep them off the thread that handles typing. Monaco uses web workers and Zed separate processes, so Monaco's layout is the one that fits a browser.

```mermaid
flowchart TB
  subgraph dot [dotsixteen]
    d1["Textarea, complete.ts<br>makes the suggestions itself"] <-->|postMessage| d2["worker.ts<br>packs links, guards loops, finds types"]
  end
  subgraph monaco [Monaco: a web worker each]
    m1["Editor, main thread"] <-->|postMessage| m2["css.worker<br>stops after 2 idle minutes"]
    m1 <--> m3["html.worker<br>stops after 2 idle minutes"]
    m1 <--> m4["ts.worker<br>TypeScript 5.9.3, stays alive"]
  end
  subgraph zed [Zed: a Node process each]
    z1["Editor, native app"] <-->|"LSP over stdin, stdout"| z2["vscode-css-language-server"]
    z1 <--> z3["vscode-html-language-server<br>from an extension"]
    z1 <--> z4["vtsls<br>TypeScript 6 or older"]
  end
```

| Editor | Finding | Source |
|:--|:--|:--|
| Monaco | CSS, HTML and JSON workers stop after two idle minutes; the TypeScript worker is never stopped for being idle | [workerManager.ts](https://github.com/microsoft/monaco-editor/blob/0418f2436ebd5e7af507e42d78d060091d3d8b80/src/languages/features/css/workerManager.ts#L11) |
| Monaco | Still bundles TypeScript 5.9.3; its TypeScript worker is 1.5 MB | [typescriptServicesMetadata.ts](https://github.com/microsoft/monaco-editor/blob/0418f2436ebd5e7af507e42d78d060091d3d8b80/src/languages/features/typescript/lib/typescriptServicesMetadata.ts#L5) |
| Monaco | Errors are checked 500 ms after the last change; suggestions have no such delay in the adapter | [languageFeatures.ts](https://github.com/microsoft/monaco-editor/blob/0418f2436ebd5e7af507e42d78d060091d3d8b80/src/languages/features/typescript/languageFeatures.ts#L211) |
| Monaco | Also ships an LSP client that can talk to a worker, an iframe or a WebSocket | [monaco-lsp-client](https://github.com/microsoft/monaco-editor/blob/0418f2436ebd5e7af507e42d78d060091d3d8b80/monaco-lsp-client/src/index.ts#L3) |
| Zed | Does not ask again while the word only gets longer and the last answer was complete | [completions.rs](https://github.com/zed-industries/zed/blob/61d40031a8a0ff4e5ed3cdecdcdc406c4a4336c5/crates/editor/src/completions.rs#L368) |
| Zed | Falls back to words in the document when the server fails or times out | [default.json](https://github.com/zed-industries/zed/blob/61d40031a8a0ff4e5ed3cdecdcdc406c4a4336c5/assets/settings/default.json#L2444) |
| Zed | Loads descriptions only for the rows in view, plus four before and after | [code_context_menus.rs](https://github.com/zed-industries/zed/blob/61d40031a8a0ff4e5ed3cdecdcdc406c4a4336c5/crates/editor/src/code_context_menus.rs#L68) |
| Zed | Its default JavaScript server cannot use TypeScript 7, and may take up to 8 GB | [vtsls.rs](https://github.com/zed-industries/zed/blob/61d40031a8a0ff4e5ed3cdecdcdc406c4a4336c5/crates/languages/src/vtsls.rs#L62) |
| CodeMirror 6 | Uses no server by default: CSS properties come from the browser's style object, JS members from live objects, as here | [lang-css](https://www.npmjs.com/package/@codemirror/lang-css), [lang-javascript](https://www.npmjs.com/package/@codemirror/lang-javascript) |
| CodeMirror 6 | Offers a separate LSP client | [lsp-client](https://www.npmjs.com/package/@codemirror/lsp-client) |

We do not need the LSP protocol itself. It lets any editor talk to any server; we have one editor and three known languages, so direct calls like Monaco's are smaller and simpler.

## Design

The list never waits for a worker. Names already in memory appear in the same frame, and a worker's answer takes their place when it arrives. Dashed is not built:

```mermaid
flowchart LR
  subgraph main [Main thread]
    area["Textarea: a letter is typed"] --> complete["complete.ts<br>lists the fast names in the same frame"]
    browser["Browser<br>properties, JS objects"] --> complete
    table["Data table, step 1<br>attributes, values"] --> complete
    words["The dot<br>classes, ids, other words"] --> complete
  end
  complete <-.-> services["Step 2: HTML and CSS services<br>own worker, on first focus"]
  complete <--> types["Step 3: packages/dot/src/types in worker.ts<br>what the thing before the dot has"]
  style services stroke-dasharray: 5 4
```

**Step 1: better names, no server (built).** The build makes the table (`packages/dot/build/plugins.ts`), and the browser drops the CSS names it does not know. Custom properties are collected with their `--`.

**Step 2: HTML and CSS services**

1. Add a second worker beside `worker.ts`, not inside it, so that a slow parse never delays the loop guard.
2. Send the text with a number, and ignore answers to older text.
3. Ask once per word and filter locally after that, as Zed does.
4. Fetch the description of the selected row only.
5. Show CSS errors after a pause of 500 ms, as Monaco does.

**Step 3: types in JS (built).** See [above](#types-in-js).

For step 2, add the new chunk's name to the pattern in `bench/perf.mjs` that lists what loads later. Otherwise `npm run perf` counts it as startup size.

## Risks and open questions

- **We maintain the engine ourselves.** New syntax comes with acorn and new browser APIs with TypeScript's files, but a new way to infer a type is ours to write.
- **The build still needs TypeScript 6**, to read those files: version 7 has no parser that other programs can call. If the files change so that `packages/dot/build/types.ts` no longer understands them, `test/types.test.mjs` fails.
- **The quality test is small**, and we wrote its programs ourselves.
- **Step 2 was not measured inside the app**, and nothing on a real phone.
- **Screen readers need a decision.** Descriptions and signatures are more to read out while typing.
- **Open:** is the aim better names, or teaching and error checking? The first needs only step 1; the second is the reason to do step 2.

## Sources

Source code read: [Monaco](https://github.com/microsoft/monaco-editor/tree/0418f2436ebd5e7af507e42d78d060091d3d8b80) and [Zed](https://github.com/zed-industries/zed/tree/61d40031a8a0ff4e5ed3cdecdcdc406c4a4336c5), both as of December 2026.
Packages measured: vscode-html-languageservice 5.6.2, vscode-css-languageservice 6.3.10, typescript 6.0.3 and 7.1.2, typescript-wasip1-wasm 7.1.2, monaco-editor 0.58.0.
Microsoft's release posts for TypeScript 7 could not be opened; what is said about version 7 comes from its published packages.
