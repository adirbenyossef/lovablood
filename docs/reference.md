# Every function an app can call

This page is written by `scripts/reference.mjs` from the source in `vein/`, for Blood 0.0.30. [How to write an app](https://github.com/adirbenyossef/lovablood/blob/main/prompts/guide.md) explains how the parts fit together.

In the signatures, `Msg` is the app's own enum, and `move msg: Msg` means that you pass a message such as `.Add`. `send` is a small function that makes a message from text: `{ move s => .Typed(s) }`. `body` is what goes inside an element: `{ mut v => ... }`.

## Drawing: `v` in `draw`

`v.describe(about: str)`

Says in one or two sentences what this page is, for search results and shared links.

`v.share_picture(url: str)`

The picture that a shared link to this page shows.

`v.aria(name: str, value: str)`

Tells assistive technology more about the next element, in an attribute whose name begins with `aria-`:
`v.aria("expanded", "true")` before the button that opened something, `v.aria("label", "Main")` before
a `nav`. Use it where the words on the screen don't say it.

`v.feel(how: str)`

How the next element answers a pointer, which CSS can't know. The host sets variables on it and the app's
style moves it. `"lean"`: `--x` and `--y` go from -1 to 1 while a mouse is on it or close by. `"drag"`: it can be
dragged inside its container, with its way in `--x` and `--y` and its swing in `--tilt`. Both only decorate:
`lean` and the swing are off for people who asked for less motion, and no message is sent.

`v.tip(text: str)`

Explains the next element in a few words, in the bubble that `tips` draws: `v.tip("Put the app online")` before a
button. Screen readers say it after the name. A button that only shows an icon needs none: its name is used.

`v.disabled(on: bool)`

Switches the next element off while `on` is true: `v.disabled(m.saving)` before a button or a field. It
then sends nothing, with the mouse or the keyboard, and gets its place back when it is on again. Before
a `form`, Enter in it sends nothing, and its fields and buttons stay on. Before a `v.el("fieldset", ...)`,
every button and field in it is off. It does nothing to a link: leave the link out. Style `:disabled`.

`v.el(tag: str, key: str, class: str, body: (mut View<Msg>) -> ())`

A container: `v.el("section", "hero", "hero wide") { mut v => ... }`.

`v.press(key: str, class: str, label: str, move msg: Msg, body: (mut View<Msg>) -> ())`

A container that sends `msg` when clicked, reachable by keyboard.

`v.text(tag: str, key: str, class: str, s: str)`

An element holding only text: `v.text("h1", "title", "big", "Hello")`.

`v.button(key: str, class: str, label: str, move msg: Msg)`

A button that sends `msg`.

`v.hold(key: str, class: str, label: str, move msg: Msg)`

A button that sends `msg` only after it was held down for 0.9 seconds, for what can't be undone. Letting go
earlier does nothing. Enter and Space can be held too, and a screen reader's press has to come twice. While
it is held it has the attribute `data-holding`, so that the style can fill it.

`v.toggle(key: str, class: str, label: str, on: bool, move msg: Msg)`

A button that shows an on or off state to assistive technology too.

`v.link(key: str, class: str, href: str, label: str)`

A link. An address such as `/recipes` opens a page of the app; another site opens in a new tab.

`v.image(key: str, class: str, src: str, alt: str)`

A picture. `alt` says what it shows, for people who can't see it; `""` when it only decorates.

`v.field(key: str, class: str, kind: str, label: str, value: str, send: (move str) -> Msg)`

A one-line field. `send` makes a message from the new text.
`kind` is an HTML input type such as `text`, `number`, `email`, `date` or `password`.

`v.area(key: str, class: str, label: str, value: str, send: (move str) -> Msg)`

A field for several lines of text.

`v.select(key: str, class: str, label: str, value: str, options: Vec<(str, str)>, send: (move str) -> Msg)`

A menu of `(value, label)` pairs.

`v.files(key: str, class: str, label: str, url: str, accept: str, send: (move str) -> Msg)`

Lets people choose files, or paste or drop them into the form around it. The host sends each file
to `url` as a POST with `?name=`, and `send` gets an `Upload` as JSON when it starts and when it ends.
`accept` is an HTML list of kinds such as `image/*`; empty means any file. `label` is shown; a class can hide its `span`.

`v.voice(key: str, class: str, label: str, send: (move str) -> Msg)`

A button that turns speech into text with the browser's own recognition, which may use an online
service. `send` gets a `Speech` as JSON. Browsers that can't do it get `no-voice` on the page's root.

`v.form(key: str, class: str, move msg: Msg, body: (mut View<Msg>) -> ())`

Groups fields so that Enter sends `msg`. In a text area, Enter sends and Shift+Enter adds a line.

`v.dialog(key: str, class: str, title: str, move close: Msg, body: (mut View<Msg>) -> ())`

A window over the page, such as a question before something is deleted. Draw it while it is open. It
takes the keyboard's focus and keeps it, Escape sends `close`, and the focus goes back afterwards.
`title` is its spoken name: show it too. Style `class`, and a container around it that covers the page.

`v.popup(key: str, class: str, label: str, move close: Msg, body: (mut View<Msg>) -> ())`

A small menu beside the button that opened it, with the same keys as `dialog`. Put
`v.aria("expanded", "true")` or `"false"` before that button.

`v.divider(key: str, class: str, label: str, size: u64, send: (move str) -> Msg)`

A line to drag, which sizes the element drawn just before it. The host sets `--divide-KEY` on the page to a
size such as `412px`, and the style of both says what that means and how far it goes: `grid-template-columns:
clamp(240px, var(--divide-list, 30%), 70%) 1fr`. The arrow keys, Home and End move it too. `send` gets the
new width in pixels once it is let go, and `0` after a double click, which brings back the style's own size.
Give that as `size` the next time. It has `data-dragging` while it is dragged and `data-gliding` while the keys
or a double click move it, for a transition, and `--divide-KEY-rest` is the width of what comes after it.

`v.tips(key: str, class: str)`

The bubble that names what someone points at or reaches with Tab: every button and link that shows no words, and
whatever has a `tip`. Draw it once, last on the page. The first one waits a moment and the next ones come at once.
The host fills and places it, and its style has `position: fixed`. It is there while it has `data-shown`, and has
`data-gliding` on its way from one to the next. `--tip-side: right` on an element, or `top`, asks for another side.

`v.status(key: str, class: str, s: str)`

Words that screen readers say when they change, such as "Saved". Draw it always, also with an empty
text, because what appears together with its words often stays unsaid.

`v.frame(key: str, class: str, src: str, title: str, send: (move str) -> Msg)`

A sandboxed frame without access to this page. Text it posts arrives through `send`.

`v.trusted(markup: str)`

Writes `markup` as it is. Only for constants in your own code, such as an inline SVG.

## Doing things: `cmds` in `start` and `on`

A command returns at once. Its answer comes later, with the message you gave as `then`. When that message arrives, `cmds.reply` holds the answer.

```blood
struct vein.Reply { status: u64 = 0, body: str = "" }
```

What came back for a command. `status` is an HTTP status, or 0 when there was no answer.

`cmds.reply.ok() -> bool`

Whether it worked: a status from 200 to 299.

`cmds.fetch(method: str, url: str, body: str, move then: Msg)`

Sends an HTTP request to a public API that allows requests from other sites, or to the app's own server. `then` arrives with the answer in `cmds.reply`.

`cmds.after(ms: u64, move msg: Msg)`

Sends `msg` after `ms` milliseconds.

`cmds.save(name: str, value: str)`

Saves `value` under `name` in this browser only. A preview keeps it until a reload. What more than
one browser needs belongs in a table: see `insert`.

`cmds.load(name: str, move then: Msg)`

Reads what `save` stored under `name`. `then` arrives with it in `cmds.reply.body`, which is
empty when nothing was saved yet.

`cmds.zone(move then: Msg)`

Asks in which time zone this browser is. `then` arrives with a name such as `America/New_York` in
`cmds.reply.body`.

`cmds.now(move then: Msg)`

Asks what time it is where the visitor is. `then` arrives with a `vein.Moment` as JSON in
`cmds.reply.body`. It is the time of that answer and doesn't move on: ask again when it matters.

`cmds.random(low: u64, high: u64, move then: Msg)`

Asks for a random whole number from `low` to `high`, both included and each equally likely, from the
browser's secure source. `then` arrives with it as text in `cmds.reply.body`.

`cmds.post(key: str, text: str)`

Posts `text` to the frame drawn with `key`.

`cmds.open(url: str)`

Opens `url`: a download, or another page.

`cmds.pages(list: Vec<(str, str)>, move moved: Msg)`

Gives the app several pages, each with an address: `[("/", "Home"), ("/recipes/*", "Recipe")]`.
Call it once, in `start`. `moved` arrives at once and whenever the page changes, with the address
in `cmds.reply.body`. The status is 404 when no page has that address.

`cmds.go(path: str)`

Opens another of the app's pages. A `v.link` to its address does the same.

`cmds.to_clipboard(text: str)`

Puts `text` on the clipboard.

`cmds.to_clipboard_then(text: str, move then: Msg)`

Puts `text` on the clipboard and says how it went: `then` arrives with status 200, or 0 when the browser refused.

`cmds.scroll_end(key: str)`

Scrolls the element drawn with `key` to its end.

`cmds.focus(key: str)`

Moves the keyboard's focus to the element drawn with `key`: a field that needs an answer, or the heading
of what just opened. Only do this after the person did something.

`cmds.focus_if_lost(key: str)`

The same, but only when the element that had the focus went away with this message, such as the button
that was pressed. Elsewhere the person is left alone.

`cmds.list(table: str, move then: Msg)`

The rows of `table` that this person may read, newest first, 1000 at most, as a JSON list. Each
row has its own fields and `id`, `owner` and `at`, which is when it was made, in milliseconds.
The status is 401 for someone who has to sign in, and 402 for someone who has to pay first.

`cmds.list_where(table: str, field: str, value: str, move then: Msg)`

Like `list`, for the rows whose `field` is `value`.

`cmds.watch(table: str, move then: Msg)`

Sends `then` soon after someone changed what this person may read of `table`, whoever it was, and after they signed in
or out. Call it once for each table, in `start`. The message carries no rows: list them again when it arrives. It has
the table's name in `cmds.reply.body`. It comes after about 3 seconds, or up to 30 when nothing has happened on the page
for some minutes, and not while the page is hidden, but then as soon as it is shown again.

`cmds.insert(table: str, row: str, move then: Msg)`

Adds a row from a JSON object. The answer is the row with its `id`.

`cmds.update(table: str, id: str, row: str, move then: Msg)`

Replaces all fields of row `id`. The answer is the new row.

`cmds.delete(table: str, id: str, move then: Msg)`

Deletes row `id`.

`cmds.me(move then: Msg)`

Who is signed in, as a `vein.User`. The status is 401 when nobody is.

`cmds.sign_up(email: str, password: str, move then: Msg)`

Makes an account and signs in. The answer is a `vein.User`, or a sentence that says what is wrong.

`cmds.sign_in(email: str, password: str, move then: Msg)`

Signs in. It answers as `sign_up` does.

`cmds.sign_out(move then: Msg)`

Signs out in this browser.

`cmds.change_password(now: str, next: str, move then: Msg)`

Changes the password of the signed-in person from `now` to `next`, 8 characters or more.

`cmds.call(service: str, path: str, body: str, move then: Msg)`

Asks a service declared in `app.data()`: a GET of `path` when `body` is empty, else a POST.

`cmds.forgot_password(email: str, move then: Msg)`

Emails a code to someone who forgot their password. It answers 200 whether or not there is such an account.

`cmds.reset_password(email: str, code: str, next: str, move then: Msg)`

Sets a new password with the code from that email and signs in. The answer is a `vein.User`.

`cmds.confirm_email(code: str, move then: Msg)`

Confirms the signed-in person's address with the code they got by email. The answer is a `vein.User`.

`cmds.new_code(move then: Msg)`

Emails the signed-in person another code, which replaces the one before.

`cmds.buy(price: str, quantity: u64, note: str, back: str, move then: Msg)`

Opens Stripe's checkout for `quantity` of a price declared in `app.data()`. `note` is kept with the
order, such as the id of a booking. After paying, the browser comes back to the page `back`.
`then` arrives only to say why it did not open, or just before the browser leaves.

`cmds.orders(move then: Msg)`

What the signed-in person bought, newest first, as a JSON list of `vein.Order`.

## A row's text in an address

`vein.to_part(text: str) -> str`

`text` as one part of an address, such as a recipe's name below `/recipes/`: `v.link("open", "", "/recipes/${vein.to_part(r.slug)}", r.name)`.
Everything but ASCII letters, digits and `-._~` is encoded, so a question mark in it starts nothing new.
The app's server opens no address with an encoded slash, so keep slashes out of a text that names a page.

`vein.from_part(part: str) -> str`

The text that `to_part` encoded, from a page's address: `vein.from_part(m.page["/recipes/".len()..m.page.len()])`.

## What the app declares: `app.data()`

```blood
enum vein.Rule { Private, Team, Posts, Wall, Inbox, Site }
```

Who may use a table. An admin is a person marked as one in Lovablood's Users panel.

| Rule | Read | Insert | Update and delete |
|---|---|---|---|
| `Private` | your own rows | signed in | your own rows |
| `Team` | signed in | signed in | signed in |
| `Posts` | everyone | signed in | your own rows, and admins |
| `Wall` | everyone | everyone | admins |
| `Inbox` | admins | everyone | admins |
| `Site` | everyone | admins | admins |

```blood
enum vein.Accounts { Off, Open, Closed }
```

`Open`: anyone can sign up. `Closed`: people are added in Lovablood. `Off`: nobody signs in.

```blood
enum vein.Who { Nobody, Members, Admins, Everyone }
```

```blood
enum vein.Files { Open, Rows }
```

Who may open an uploaded file. `Open`: whoever has its address, which can't be guessed but can be passed on.
`Rows`: whoever may read a row that holds the file's `url` or `id`, by that table's `rule` and `paid`. Nobody can
open one that no row holds, and only the person who uploaded a file can put it in a row.

```blood
struct vein.Table { name: str, rule: Rule, paid: Vec<str> = [], check: CheckedBy = .Nobody, sees: Vec<str> = [] }
```

`paid` names prices. Then only someone who paid for one of them, and still has it, may use the
table, as far as `rule` lets them. Admins needn't pay.

`check: .By(function)` lets a function of the app refuse a row that is about to be added or changed: a
`fn(vein.Check) -> Option<str>`, whose answer is the reason. `sees` names the other tables that it looks at.

```blood
struct vein.Service { name: str, url: str, headers: Vec<str> = [], who: Who = .Members }
```

Another company's HTTP API that the server calls for the app, with secrets the browser never sees.
`url` ends with `/`. `{NAME}` in `url` or a header stands for the secret of that name.

```blood
enum vein.To { Owner, Member }
```

Who gets an email: the person who runs the app, or the signed-in person who added the row.

```blood
struct vein.Email { name: str, table: str, to: To = .Owner, subject: str, text: str }
```

An email that the server sends for each new row of `table`. `{field}` stands for the row's field.

```blood
enum vein.Every { Once, Month, Year }
```

```blood
struct vein.Price { name: str, label: str, cents: u64, every: Every = .Once, currency: str = "usd" }
```

Something to pay for. `cents` is in the smallest unit of `currency`, for one of it.

```blood
enum vein.Does { Summary, Reminder, Cleanup }
```

`Summary` emails the owner the rows that were added to `table` since the last one, or nothing when there
are none. `Reminder` emails the person who added a row, once, when the time in its `field` has come.
`Cleanup` deletes the rows that were added more than `days` days ago.

```blood
enum vein.Often { Hour, Day, Week }
```

```blood
struct vein.Job { name: str, does: Does, table: str, every: Often = .Day, at: str = "", day: str = "", zone: str = "", subject: str = "", text: str = "", field: str = "", days: u64 = 0 }
```

Something the app's server does by itself, on time. `at` is a time on the clock such as `08:00`, and `day` a
weekday such as `monday`, for a job of every week. Both are in `zone`, a time zone's name such as `Europe/Oslo`.
`subject` and `text` are the email's words, where `{field}` stands for the row's field. In a summary `text` is
repeated for each row, and `{count}` in `subject` is how many there are. A reminder's `field` holds what a
field of kind `date` or `datetime-local` gives.

```blood
struct vein.RowPages { path: str, table: str, field: str = "id" }
```

The pages that the rows of `table` fill. `path` is a page's address as in `cmds.pages`, such as `/recipes/*`.
The text of a row's `field`, encoded by `vein.to_part`, stands in place of the star: its `id`, or a field such as `slug`.
Everyone must be able to read the table.

```blood
struct vein.Data {
    accounts: Accounts = .Off
    tables: Vec<Table> = []
    uploads: Who = .Nobody
    /// Who may open what was uploaded. Without it every file is `Open`.
    files: Files = .Open
    services: Vec<Service> = []
    /// Whether the published app counts its visits, for Lovablood's Analytics screen.
    visits: bool = false
    /// Asks search engines to leave the app out. It is not a lock: anyone with the address gets in.
    hidden: bool = false
    emails: Vec<Email> = []
    /// Whether people who forgot their password can get a code by email.
    resets: bool = false
    /// Whether people who sign up show with a code by email that the address is theirs. Until then they
    /// can look, but not add, change, upload, buy or use a service. Nobody who had an account before is asked.
    confirms: bool = false
    prices: Vec<Price> = []
    /// What the server does by itself: summaries, reminders and cleanups.
    jobs: Vec<Job> = []
    /// Which tables fill the pages below an address with a star, so that the sitemap lists a page for each row.
    row_pages: Vec<RowPages> = []
}
```

## A check of the app's own: `check` in a table

```blood
enum vein.CheckedBy { Nobody, By(fn(Check) -> Option<str>), TheApp }
```

Who decides whether a row of a table may be saved. An app writes `.By(function)`. `.TheApp` is the same as
Lovablood and other readers of the declaration see it: there is a check, and only the app has the function.

```blood
struct vein.Row { id: str = "", owner: str = "", at: u64 = 0, priv fields: std.json.Value = .Null }
```

A row as a check sees it. Whoever wrote the row chose what is in its fields, so a field can be missing or
hold anything. `id`, `owner` and `at` come from the server.

```blood
struct vein.Check { table: str, row: Row, old: Option<Row> = .None, who: User = User {}, now: u64 = 0, priv shelves: Vec<Shelf> = [] }
```

What a check gets to decide with: the new `row`, who asks, and the rows of its own table and of those in `sees`.
`old` is the row as it was before a change, and `.None` for a new one. `now` is the time of the request, in
milliseconds since 1970 like a row's `at`. `who.id` is empty when nobody is signed in.

`c.row.text(field: str) -> str`

The text of a field. A number or `true` comes as it is written, and a missing field as `""`.

`c.row.number(field: str) -> Option<f64>`

The number in a field, also when it was saved as the text of an input. `.None` when it isn't a number.

`c.row.whole(field: str) -> Option<u64>`

The whole number from 0 on in a field, also when it was saved as text. `.None` for anything else, such as -1 or 2.5.

`c.row.json() -> str`

The whole row as JSON, for `std.json.decode` into a struct of the app.

`c.text(field: str) -> str`

The text of a field of the new row, as `row.text` gives it.

`c.number(field: str) -> Option<f64>`

The number in a field of the new row, or `.None` when it isn't a number.

`c.whole(field: str) -> Option<u64>`

The whole number from 0 on in a field of the new row, or `.None` for anything else.

`c.rows(table: str, field: str, value: str) -> Vec<Row>`

The other rows of `table` whose `field` is `value`, oldest first. A row that is being changed isn't among them.
Asking for a table that `sees` doesn't name stops the check, which refuses the row.

`c.all(table: str) -> Vec<Row>`

All other rows of `table`, oldest first.

`vein.Check.new(table: str, row: str) -> Check`

For a test: the question about a new row of `table`, written as JSON such as `std.json.encode(Signup { .. })`.

`c.having(table: str, rows: str) -> Check`

For a test: `rows` are the rows that `table` has already, as a JSON list.

`c.changing(old: str) -> Check`

For a test: the row takes the place of `old`, which is JSON too.

`c.from(who: User) -> Check`

For a test: who asks.

`c.at(now: u64) -> Check`

For a test: the time of the request, in milliseconds since 1970.

`data().refuses(move c: Check) -> Option<str>`

Asks the check of `c.table`, with only the tables that it may see: `data().refuses(c)` in a test. The answer
is the reason to refuse the row, or `.None`. A table without a check refuses nothing.

## What comes back as JSON

Decode these from `cmds.reply.body`, or from the text that `send` got: `std.json.decode<vein.User>(cmds.reply.body)`.

```blood
struct vein.Upload { id: u64, name: str, status: u64 = 0, body: str = "", done: bool = false }
```

One file on its way to the server. It arrives once with status 0 and no body when it starts, and
once more with the server's answer.

```blood
struct vein.Speech { on: bool = false, text: str = "", problem: str = "" }
```

Whether the microphone is on, and what was just said, if anything.

```blood
struct vein.Moment {
    date: str = ""
    year: u64 = 0
    month: u64 = 0
    day: u64 = 0
    weekday: str = ""
    hour: u64 = 0
    minute: u64 = 0
    ms: u64 = 0
    zone: str = ""
}
```

A moment on the clock of the visitor's own device, in the time zone it is set to. `date` is written
as a field of kind `date` gives it, `2026-12-27`. `month` is 1 to 12, `hour` 0 to 23, and `weekday`
a word such as `monday`. `ms` counts milliseconds since 1970, like a row's `at`. `zone` is the time
zone's name, such as `Europe/Oslo`.

```blood
struct vein.User { id: str = "", email: str = "", admin: bool = false, unconfirmed: bool = false }
```

Someone who signed in, as `cmds.me`, `cmds.sign_in` and `cmds.sign_up` answer. `unconfirmed` means that
the app has `confirms` and still waits for the code it emailed them.

```blood
struct vein.File { id: str = "", name: str = "", kind: str = "", size: u64 = 0, url: str = "" }
```

An uploaded file, as the server answers `v.files` with the url `_files`. `url` works in `v.image` and `v.link`.

```blood
struct vein.Order { id: str = "", price: str = "", label: str = "", quantity: u64 = 1, cents: u64 = 0, currency: str = "", every: str = "", note: str = "", state: str = "", at: u64 = 0, email: str = "", trial: bool = false, refunded: u64 = 0, blind: bool = false }
```

What someone bought. `state` is `paid`, `waiting` while a bank is slow, `refunded` when all the
money went back, or `ended` for a subscription that is over or unpaid. An unpaid one is `paid` again
after a late payment. `cents` is the total. `trial` marks a test payment, with no real money. Only
the owner's own screen gets `email`, `refunded`, which is how much went back, and `blind`, when the
Stripe key may not look for refunds.
