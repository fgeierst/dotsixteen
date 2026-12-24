# Research: language servers for better suggestions

**Status: step 1 is built, and step 3 with TypeScript 7 instead of 6. Step 2 is not.** This records what we found in December 2026: what language servers would add to the editor, what they cost, and how Monaco and Zed use them.

## Recommendation

**Ship the language servers' data before their code.** A 9 kB table of names and values, taken from Microsoft's HTML and CSS services, is enough for the 17 cases we tested. The services themselves cost 274 kB and add no further names in those cases.

1. **Built:** the table, a scan for custom properties, and better JS members, all in `src/editor/complete.ts`. It finds 17 of 17 expected suggestions, against 8 before.
2. **If descriptions, hover or error checking are wanted:** run the HTML and CSS services in their own worker, loaded on first focus.
3. **Built, as an opt-in setting:** TypeScript 7 in WebAssembly. We first advised TypeScript 6, a 1.1 MB download, because version 7 is 13.6 MB and marked experimental. We chose 7 because 6 is a dead end, and because a setting that is off costs the others nothing.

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

`bench/language-servers` has the prototype; [PERFORMANCE.md](PERFORMANCE.md#language-servers-only-their-data) says how to run it. The warm-up was a one-off test with the same prototype, and is not in it.

Chromium, workers outside the app. First suggestions use a simulated 9 Mbit/s, 60 ms connection, Brotli at its highest level, and a CPU at full speed (medians of 5, or 3 for TypeScript 7).
Latency was taken on the main thread, because the CPU slowdown does not reach workers (median of 12). Memory is the growth of the page's process, worker included (median of 3).

## Other editors

Monaco and Zed run the same HTML and CSS engines, and both keep them off the thread that handles typing. Monaco uses web workers and Zed separate processes, so Monaco's layout is the one that fits a browser.

```mermaid
flowchart TB
  subgraph dot [dotfivepen]
    d1["Textarea, complete.ts<br>makes the suggestions itself"] <-->|postMessage| d2["worker.ts<br>packs links, guards loops"]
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

The list never waits for a worker. Names already in memory appear in the same frame, and a worker's answer is merged in when it arrives. Dashed is not built:

```mermaid
flowchart LR
  subgraph main [Main thread]
    area["Textarea: a letter is typed"] --> complete["complete.ts<br>lists the fast names in the same frame"]
    browser["Browser<br>properties, JS objects"] --> complete
    table["Data table, step 1<br>attributes, values"] --> complete
    words["The dot<br>classes, ids, other words"] --> complete
  end
  complete <-.-> services["Step 2: HTML and CSS services<br>own worker, on first focus"]
  complete <--> typescript["Step 3: TypeScript 7<br>own worker, only if the setting is on"]
  style services stroke-dasharray: 5 4
```

**Step 1: better names, no server (built).** The build makes the table (`vite.config.ts`), and the browser drops the CSS names it does not know. Custom properties are collected with their `--`. In JS, `new AudioContext()` leads to that class's members.

**Step 2: HTML and CSS services**

1. Add a second worker beside `worker.ts`, not inside it, so that a slow parse never delays the loop guard.
2. Send the text with a number, and ignore answers to older text.
3. Ask once per word and filter locally after that, as Zed does.
4. Fetch the description of the selected row only.
5. Show CSS errors after a pause of 500 ms, as Monaco does.

**Step 3: TypeScript 7 as a setting (built)**, in `src/editor/typescript.ts` and its worker

1. It loads when it is turned on, and on later visits when the JS editor is first focused. A tiny request warms it up, and it stays alive while the page is open.
2. It is asked once per word. Names from types come first, those that were there at once after them.
3. The build packs the compiler with gzip and the worker unpacks it, because Cloudflare takes files up to 25 MiB and it has 54 MB. Not Brotli: Chromium 159 cannot unpack that in a script.
4. `typescript` and its WebAssembly package have the same fixed version. The build fails if they differ.
5. After an error the compiler is started again, at most three times. The usual suggestions stay.

For step 2, add the new chunk's name to the pattern in `bench/perf.mjs` that lists what loads later. Otherwise CI counts it as startup size.

## Risks and open questions

- **The WebAssembly build of TypeScript 7 is experimental.** An update may change its interface. TypeScript 6 is no way out in the long run: version 7 no longer ships the JavaScript library that browsers can run, only native programs and the experimental WebAssembly build.
- **The quality test is small.** Before step 2, try real dots and more cases.
- **Step 2 was not measured inside the app**, and neither step on a real phone.
- **Screen readers need a decision.** Descriptions and signatures are more to read out while typing.
- **Open:** is the aim better names, or teaching and error checking? The first needs only step 1; the second is the reason to do step 2.

## Sources

Source code read: [Monaco](https://github.com/microsoft/monaco-editor/tree/0418f2436ebd5e7af507e42d78d060091d3d8b80) and [Zed](https://github.com/zed-industries/zed/tree/61d40031a8a0ff4e5ed3cdecdcdc406c4a4336c5), both as of December 2026.
Packages measured: vscode-html-languageservice 5.6.2, vscode-css-languageservice 6.3.10, typescript 6.0.3 and 7.1.2, typescript-wasip1-wasm 7.1.2, monaco-editor 0.58.0.
Microsoft's release posts for TypeScript 7 could not be opened; what is said about version 7 comes from its published packages.
