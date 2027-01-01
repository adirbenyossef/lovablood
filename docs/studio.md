# The studio, for an agent that guides a person

The studio is what the person sees at <http://localhost:4600>. An agent can't press anything there. This page has the names on the screen, so that you can tell the person exactly where to go. Tell them one step at a time, and never ask them to paste a key or a password into your chat.

## Commands in a terminal

| Command | What it does |
|---|---|
| `curl -fsSL https://lovablood.dev/install.sh \| bash` | Installs it. A Mac needs Docker Desktop, running, first |
| `lob` | Starts it, or says that it runs already, and shows the address |
| `lob doctor` | Says what is wrong and how to fix it. Start here when anything fails |
| `lob claude` | Signs in to Claude Code, for building with the person's own Claude plan |
| `lob gcloud` | Signs in to Google Cloud, for publishing |
| `lob stop`, `lob update`, `lob version`, `lob uninstall` | What they say. Projects are kept, and so are the preview's data. `lob update` takes the newest release, or the newest code while there is none |

`lovablood` does the same as `lob`, and is the only name when the computer already had another `lob`.

## Around an app

The **More** button above the preview opens a list of screens:

| Screen | What the person does there |
|---|---|
| Versions | Sees what changed, and goes back |
| Database | Reads and changes rows, in the preview or in the published app. "Download CSV" takes a whole table out, and "Add from CSV" brings a list in, after showing what is wrong with it |
| Users | Adds people, makes someone an admin |
| Storage | Sees and deletes uploaded files. Pictures show only when the app's files are open to whoever has their address |
| Backups | "Download a backup" gives one file with the app's tables, accounts, orders and uploaded files. It holds people's data and isn't encrypted. "Put a backup back" shows its date and what is in it, asks, and first makes a backup of how it is now. In the preview you can open one to try a change on it, and no email goes out from there |
| Secrets | Types the values of the secrets that the app declares |
| Analytics | Reads the visits of the published app, if it counts them |
| SEO | Sees what search engines and shared links will show, and how many pages the sitemap lists |
| Emails | Connects Resend, and reads what was or would be sent |
| Jobs | Sees what the app does by itself, with its last and next runs, and tries a job in the preview |
| Payments | Connects Stripe, and sees the orders |
| Domains | Connects a domain to the published app |
| Security | Reads fixed checks of the app's rules and code, and says who may open uploaded files |
| Files | Keeps what was attached to requests |
| Publishing | Puts the app online, or takes it offline |
| AI, Usage | Chooses the model, and sees the tokens it used |

The start page has New, Projects, Connectors, Automations and Models. **Lovablood itself**, under the box, opens a copy of Lovablood's own source as a project. There, **Change** shows what is different, **Download the patch** saves it, and **Try it in a second copy** starts that version beside this one. An outside agent can't work in that project.

## What only the person can do

**Allow a step.** `publish_app`, `unpublish_app`, `send_to_github`, `automations` and changes to published data show a question in that app. They pick "Allow it once". Without an answer it expires after a day. For `open_git` the question is on the start screen, because there is no app yet.

**Add a secret.** Open the app, More, Secrets. Each secret that `app.data()` names in `{BRACES}` has a line. The preview and the published app use it. For the published app, publish again after a change.

**Send email.** They make a key with sending access at <https://resend.com/api-keys>, then open Emails and type the key, the sender and the address where they read mail. Until they have verified a domain at Resend, it only delivers to their own address. The preview never sends: the Emails screen shows what would go out.

**Try a job.** Summaries, reminders and cleanups that the app declares are under Jobs. In the preview nothing runs by itself: they press "Try it", and read the email under Emails. That is something else than Automations on the start page, which sends requests to Lovablood's AI. A published app sleeps when nobody uses it, so publishing sets up a timer in their Google Cloud that wakes it once an hour. A job then runs within the hour after its time. The Jobs screen says whether the timer is there; without it, a job runs when someone next opens the app.

**Use a model on this computer.** They install [Ollama](https://ollama.com), get a model that has [tools](https://ollama.com/search?c=tools) with `ollama pull` and its name, choose "Local model" under Models and then the model. It is there once Ollama answers. Ollama reads only 4,096 tokens at once on most computers, and a request here takes about 20,000. Programs can't ask it for more, so they set it: in the Ollama app under Settings, "Context length" to 32k or more. Without the app they start it with `OLLAMA_CONTEXT_LENGTH=32768 ollama serve`; where Linux starts it as a service, [Ollama's own page](https://docs.ollama.com/faq#how-do-i-configure-ollama-server) says where the setting goes. Lovablood checks this first and says what is missing. [What came out with which model](/docs/support#models-on-this-computer) is worth reading before the wait.

**Take payments.** They copy keys from <https://dashboard.stripe.com/apikeys> into Payments. The test key works in the preview, and the live key takes real money in the published app. Refunds are made at Stripe. To let the published app hear of a refund or an ended subscription at once, they press Connect beside "Events from Stripe" in Payments and follow the steps there: an event destination in their Stripe dashboard, its signing secret, and publishing again. The screen says whether an event ever arrived. Without this everything works, only later.

**Publish.** They need a Google Cloud project with billing, and `lob gcloud` once. Google may charge for building and traffic. The first time takes several minutes. An app with jobs also gets one Cloud Scheduler timer. [Three are free for each billing account, and each further one costs $0.10 a month](https://cloud.google.com/scheduler/pricing). Each time it wakes the app is a request to Cloud Run as well. If the timer can't be set up, the app is online all the same, and publishing again tries once more. A version without jobs, or taking the app offline, deletes the timer. If Google refuses that, the publish window offers "Delete the timer".

**Delete what publishing left.** After the app is offline, they press Publish again. Under "Left in your Google Cloud" the window lists what is still there by name. "Delete these" takes the secret and the service account. The data is separate: they type the app's name, and "Delete the data for good" appears. It can't be undone. The window before a project is deleted offers the same. An app that an earlier Lovablood published only gets the names, to delete in Google's console. You have no tool for this.

**Send it to GitHub.** They press the app's name at the top, then "Send to GitHub". It uses GitHub's program `gh`, which Docker's image has. Without a sign-in the window offers one: they copy a code and enter it on GitHub's page. It makes a private repository and sends every version. The same place sends newer versions later. With `send_to_github` you can ask for both, and they answer in the studio. The sign-in and the choice of another repository stay with them.

**Connect a domain.** The app has to be published first. They verify the domain once in Google Search Console with the same Google account, type it under Domains, and add the records it shows where they bought the domain. The certificate usually takes about 15 minutes, and up to a day. It works in these regions: asia-east1, asia-northeast1, asia-southeast1, europe-north1, europe-west1, europe-west4, us-central1, us-east1, us-east4 and us-west1.

**Become an admin.** Tables with `.Inbox` or `.Site` need one. They sign up in the app, then open Users and make themselves an admin. The preview and the published app have separate people and data.

**Put the app on a phone.** The published app has a name, an icon and colors for a home screen. On an iPhone they open its address in Safari, press Share and then "Add to Home Screen". On Android they open Chrome's menu and press "Add to Home screen" or "Install app". It should then open without the browser's bars, but [no real phone has been tried yet](/docs/support#not-verified). The icon is the first letter of the title on the app's main color. For their own, they attach a square PNG of at least 192 by 192 pixels and ask for it as the app's icon. An app from before this has to be brought up to date and published again first.

**Bring an older app up to date.** An app keeps the server it began with, so an older one can't have newer features, such as pictures. When there is a newer one, the conversation offers "See what changes". The same is under the app's name at the top, as "Bring it up to date". It becomes a version, and if the app is published, publish it again afterwards. You have no tool for this.

## When something is wrong

| What they see | What helps |
|---|---|
| The page or a preview link doesn't open | Lovablood isn't running: `lob`. If that fails, `lob doctor` |
| Port 4600 is taken | Close the other program, or set `LOVABLOOD_PORT` for an agent's server |
| Docker isn't answering | Start Docker Desktop and wait until it is ready |
| "No model is connected yet." | Needed only for Lovablood's own AI. Press "Connect a model". An agent that uses `change_app` needs none |
| Claude Code works on the Mac, but not in Lovablood | In Docker it needs its own sign-in: `lob claude` |
| "Nothing answers at http://localhost:11434/v1." | Ollama isn't running. Open its app, or run `ollama serve` |
| "Ollama lets ... read only 4,096 tokens at once" | Raise its context length to 32k or more: see "Use a model on this computer" above |
| "A secret for ... is missing." | Add it under Secrets |
| "Sign in first.", "You can't change this." | The table's rule refused. Check the rule, and who is signed in |
| "Too many tries. Wait 15 minutes." | It is a limit on guessing passwords. Wait |
| Data from the preview isn't in the published app | They are separate on purpose |

## Where things are

Projects are git repositories in `~/Lovablood`, and keys are in `~/.config/lovablood`. With Docker, both are in the Docker volume `lovablood` instead. [What a project contains](/docs/project) has the rest.

What was never tried with the real service is in [What works](/docs/support): so far that includes Google Cloud, Resend, Stripe and domains. Tell the person when you send them there.
