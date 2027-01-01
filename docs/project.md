# What a project contains

A Lovablood project is a git repository in `~/Lovablood/<id>`. You can export it, read it, change it and build it without Lovablood.

| Path | What it is | Change it? |
|---|---|---|
| `app/app.blood` | The app: `TITLE`, `data()`, `Msg`, `Model`, `start`, `draw`, `on` | Yes |
| `app/app_tests.blood` | Tests of the app's rules | Yes |
| `app/style.css` | Its style | Yes |
| `app/*.blood`, `*.css`, `*.md` | More files, if the app needs them. Only `style.css` is loaded as a style | Yes |
| `app/pictures/` | Pictures that a person attached or an agent sent, at `pictures/NAME` | Yes: PNG, JPEG, GIF or WebP, named with letters, digits and dashes. `icon.png`, a square PNG of at least 192 by 192 pixels, is the icon on a phone's home screen |
| `vein/` | The view layer, copied into every project | No |
| `web/` | The browser build, and the test that presses every control | No |
| `heart/` | Tables, accounts, files and outside services | No |
| `server/` | The standalone server | No |
| `build.sh`, `Dockerfile` | Build it on a computer or in a container | If you host it yourself |
| `AGENTS.md` | What a coding agent needs to know to work here | If you like |

Lovablood itself writes only in `app/`, except when you bring an older project up to date: that replaces its own files outside `app/` with the current ones. When you edit those by hand, that is up to you. An update keeps your changes unless you take the new file. But someone who opens your exported file in Lovablood gets only what is in `app/`.

## Versions

Each version is one commit that passed the type and ownership check, the tests and the build. Its message says what made it:

    Split a bill with a tip

    Built-with: Lovablood 0.1.0
    Model: Claude Code, over MCP
    Blood: 0.0.30

An update to the current server and view layer also has a line `Starter:`. Lovablood reads it at the next update, to tell your changes from its own.

## Lovablood's own folder

`.lovablood/` is ignored by git and never exported. It holds the conversation (`events.jsonl`), the last build (`out/`), the preview's data (`data/`), attachments (`files/`), which GitHub repository it was sent to (`github.json`), a change that doesn't pass yet (`draft.json`) and the compiler's cache (`db/`), which can be freed at any time while nothing runs. These are not a stable format. Secrets are not in it: they are in `~/.config/lovablood/apps`.

## Build it without Lovablood

    ./build.sh
    cd dist && ./server 8080

Once it is built, `blood run server` in the project's folder starts it too, with data of its own in `data`. It needs Blood 0.0.30, Clang 16 or newer and `wasm-ld`. The project's own `README.md` lists the server's settings.

## Edit it in Fleam

[Fleam](https://github.com/anartz/Fleam-Code-Editor) is a code editor for Blood, made by someone else. It is not part of Lovablood.

1. In Lovablood, press Share and then "Download the project". Unpack the file. If an older Lovablood made the project, bring it up to date in Lovablood first.
2. [Download Fleam](https://github.com/anartz/Fleam-Code-Editor#download), version 1.1.4 or newer. It comes with Blood 0.0.30, which new projects are made for. On Linux, one line from that page installs it.
3. Open the folder in Fleam and run `./build.sh` once in its terminal. It needs Clang 16 or newer and `wasm-ld`: on Ubuntu, `sudo apt install clang lld`. Apple's tools have no `wasm-ld`, so a Mac also needs `brew install llvm lld`.
4. Press F5 and open `http://localhost:8080`.

F8 runs the tests. For a breakpoint, press F9 on a line and start with F6. It stops in the server's code, not in what runs in the browser.

| System | What was tried |
|---|---|
| Linux, 64-bit PC | The build, F5, F8 and a breakpoint, by us on 2027-01-01 with Fleam 1.1.5 on Ubuntu 24.04, in a virtual display. Fleam's author tried it with earlier versions ([issue 81](https://github.com/adirbenyossef/lovablood/issues/81)) |
| Mac with Apple silicon | Nobody has told us that they tried it. Fleam asks for macOS 15 and Apple's tools 16.3 to run programs |
| Intel Mac | Nobody has told us that they tried it. Blood has no official compiler for it. Fleam brings one of its own and calls it experimental. It asks for macOS 13.5 to run programs |
