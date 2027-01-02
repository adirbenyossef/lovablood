# What's new

What each release of Lovablood brings, for people who use it. `lob version` says which one you have, and `lob update` gets the newest.

What was tested, and what nobody has tried yet, is in [What works](docs/support.md).

## 0.1.0, not released yet

Until this is released, the installer and `lob update` take the newest code.

**Make an app**

- Describe an app and get one that works. Every change passes the compiler, the app's own tests and a build before you see it. If it can't, you keep the last version that worked.
- After an app works, plain rules read its code and its look for what careless work leaves behind: text that is hard to read, controls that do nothing, copied code, purple gradients. What they find goes back to the model, twice at most, and you keep the working version in the meantime. If you want one of these, say so and it stays.
- Start with a few words and press the wand in the box. The model you chose turns them into a full request, for you to read and change before anything is built. In a project it is in the + and does the same for a change. While it writes, the box shows where the text will be. Your own words stay one press away.
- Choose the model from its name in the box, or on the page Models. Both show only what you have connected, with the models that each provider lists now, a search over all of them, and how hard the model thinks where it can be set.
- Ten small moves to try and to ask for, such as holding a button to delete, as a finished app on the first page.
- Use Claude Code with your own sign-in, an API key, or a model on your own computer.
- A model in Ollama is checked before it starts. If it is missing, can't use tools or can read too little at once, Lovablood says what to change.
- Attach pictures, PDFs and text files, up to 100 at a time. A picture can become part of the app.
- Write on while it works. Enter lets a request wait for its turn, and "Send now", or Cmd+Enter, gives it to the model at once without stopping the work. What waits can be edited, removed or sent earlier, and after a stop or a failure it stays until you send it.
- Ask a question while it works, stop it, or send a failed request again.
- Start from a finished example, which needs no AI, or from a file, a git address or Lovablood itself. All of them are in a tray under the box.
- Drag the line between the conversation and the app to give either one more room. It says when the app is as wide as a tablet or a phone, and a double click brings the usual width back.
- Every button that only shows an icon says what it does when you point at it. The first one waits a moment, the next ones come at once.
- The conversation slides away and back when you hide or show it, and its button stays where it is.
- Preview, Code and More cross over smoothly, and a press beside Share or Publish closes it.
- A reload brings you straight back into the project you had open. At home, your projects are there at once, without the examples flashing by.
- Ink moves slowly behind the first page, in the light and the dark look. It stands still if your computer asks for less motion.
- Your projects are always one click away, in a rail on the left. Point at it and it opens, with the conversation moving aside, or keep it open with the button. The dots beside a project rename, duplicate, download or delete it, without opening it first.
- Point at something in the preview with Veintap, drag over several things, or comment on one after the other. The AI gets the file, line and function that drew them, and what goes along stays in sight until you send or remove it. Change a text, or the colors, size and spacing of one element, in place without AI. Or work in the Code view, which can search inside files.

**What an app can have**

- Several pages, accounts, tables with rules for who sees what, uploads, secrets, and emails through Resend.
- Payments and subscriptions through Stripe, refunds, and tables only for people who paid. Stripe can tell the app at once about a refund or an ended subscription.
- Windows and menus that take the keyboard's focus, close with Escape and give it back.
- Buttons, fields and forms that are switched off until they are ready, or while something is being saved. Enter now sends a form with more than one field. A key that is held down sends it once at most.
- A press on a button counts also when the page hasn't fully loaded yet.
- Rules of its own for a new row, such as "this class is full", checked on the server where nobody can go around them.
- Files that everyone can open, or only the people who may read their row.
- The visitor's date, random choices, an icon for a phone's home screen, and a page in the sitemap for each row.
- Lists that show by themselves what other people change, some seconds later.
- Jobs: a daily summary by email, reminders, and deleting old rows.
- Screens for its data, people, files, visits, search engines and security. Tables go out as CSV and come in from one. A row changed by hand keeps its kinds: a text where the column holds numbers is refused, because the app could then read none of its rows. A text has a field of several lines there and keeps its line breaks. Shift+Enter starts a new line, and on a phone Enter does. There the box for a request also takes several lines, and the arrow sends it. Deleting the only row on the last page of a table shows the page before it, not "Loading..." for good. A double click or a second Enter on Save adds a new row once, not twice.
- A backup of an app's data in one file, which can be put back or opened in the preview.

**Keep it, move it, publish it**

- Every version is kept. Go back to any of them.
- Export a project, share it as a file, open one from a git address, or send it to a private GitHub repository. Opened from its file, it keeps its name, with its accents, capitals and signs. It builds without Lovablood, and once built, `blood run server` or the Run button of an editor starts it.
- Publish to your own Google Cloud. A new app is only for you until you choose "Anyone with the address". Connect a domain, take the app offline, and delete what publishing left. This has not been tried on the real Google Cloud yet.
- Duplicate or delete a project, and bring an older one up to date.
- A project takes about 40 MB of disk for the compiler's cache, where it once took 300, and one that rests for a month frees it.
- New apps are made with Blood 0.0.30. An older one keeps working, and moves there when you bring it up to date.

**Around it**

- Use it with the keyboard alone. A screen reader hears when the work starts, ends or fails, and text and fields have more contrast in light and dark. Editing a row of the database takes you to its fields.
- With a screen reader, an element in the preview can be selected with the arrow keys, versions and choices have clear names, and the words of a window are said when they change.
- With the screen reader Orca, the arrow keys also go to the app when you point at something in it or comment on it, and each element is said.
- Connectors to MCP servers, and automations at a time you choose.
- Claude Code, Cursor and other agents can build apps with Lovablood over MCP.
- Codex makes and changes apps without asking before every call, also with `codex exec`.
- They can also copy an app, attach PDFs and text files, and ask you to open a git address or to send an app to GitHub.
- Change Lovablood itself, and try the change in a second copy. The browser tests that fit it run there when you ask, without internet. After an update, your change moves to the new source.
- One line installs it on Linux, and on a Mac with Docker, where a release comes ready-made instead of compiling for minutes. `lob doctor` finds what is wrong.
- Where a container doesn't allow the sandbox that apps are built in, Lovablood says so before the first build, and which Docker options help.
