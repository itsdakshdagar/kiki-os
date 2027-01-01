# Set up KIKI OS

Do the parts in order. Allow about an hour the first time. Everything here has a free option.

## Part 1. Make the website

**Put the code on GitHub**

1. Unzip the download into your Documents folder. You get a folder called `kiki-os`.
2. Install GitHub Desktop from https://desktop.github.com if you do not have it. Open it and sign in. Then open **File**, **Options**, **Git** and choose the email that ends in `users.noreply.github.com`, because the email you choose is public.
3. Choose **File**, **Add local repository**, and pick the `kiki-os` folder. It says the folder is not a repository yet. Press **create a repository**, then **Create repository**.
4. Press **Publish repository**. Name it `kiki-os` and untick **Keep this code private**. It must be public for the download buttons, and the code holds no keys.

Later changes go up the same way: write a short summary, press **Commit**, then **Push origin**.

A red mark under **Actions** is normal for now. The apps cannot be built until part 5.

**Put it online**

1. Open https://dash.cloudflare.com, then **Workers & Pages**, then **Create application**. At the bottom press **Get started** or **Continue to Pages**, then **Import an existing Git repository**. Do not make a Worker: this project needs Pages.
2. Choose the `kiki-os` repository and press **Begin setup**. The project name you type here becomes your address: `my-kiki` gives `https://my-kiki.pages.dev`.
3. Build command: `npm run build`. Build output directory: `dist`. Press **Save and Deploy**.
4. Write down your address. Below it is called YOUR-ADDRESS.

## Part 2. Turn on Google sign-in

You do not need Firebase. Google shows the same sign-in page either way, and this route has one less service to run.

1. Open https://console.cloud.google.com and make a new project called KIKI OS.
2. Search for **Google Drive API** and press Enable. Do the same for **Gmail API** if you want mail.
3. Open **Google Auth Platform** and press Get started. Enter the app name **KIKI OS** and your email, and choose **External**.
4. Open **Branding**. Add the logo (`web/icons/icon-512.png`), your home page `https://YOUR-ADDRESS`, the privacy page `https://YOUR-ADDRESS/privacy/`, the terms `https://YOUR-ADDRESS/terms/` and the authorised domain. Google shows this name and logo after it has checked them. Until then people may see your web address instead.
5. Open **Data Access**, press Add scopes, and add `openid`, `email`, `profile` and `.../auth/drive.file`. For mail, also add `.../auth/gmail.readonly` and `.../auth/gmail.send`.
6. Open **Audience** and press **Publish app**. If you leave it in testing, Google signs everyone out every 7 days.
7. Open **Clients**, press Create client, and choose **Web application**. Under Authorised redirect URIs add exactly:
   `https://YOUR-ADDRESS/api/auth/callback`
8. Keep the page open. You need the Client ID and Client secret next.

Mail is optional and asked for separately. Google shows a warning page before mail access until it has reviewed the app, and allows 100 people until then.

## Part 3. Settings and the company database

1. In Cloudflare open **Storage & databases**, then **D1 SQL database**, press **Create Database**, and create a database called `kiki-os`. It holds companies, departments, shared notes and tools. The tables are made by themselves.
2. Open **Workers & Pages**, your project, then **Settings**, then **Bindings**. Add a D1 binding with the name `DB` and choose that database.
3. Under **Variables and Secrets** add these for Production. Mark the first and third as Secret.

| Name | Value |
| --- | --- |
| `SESSION_SECRET` | A long random text. Make it with the command below |
| `GOOGLE_CLIENT_ID` | From part 2 |
| `GOOGLE_CLIENT_SECRET` | From part 2 |
| `ALLOWED_DOMAINS` | Your company domain, such as `example.com`. People on this list can start a company |
| `ALLOWED_EMAILS` | Any other work addresses, separated by commas. Personal addresses such as Gmail do not need to be here: they can always sign in, for themselves only |
| `PERSONAL_SIGNUP` | Leave it out. `false` stops personal addresses that are not on a list |
| `GITHUB_REPO` | `YOUR-NAME/kiki-os` |
| `CONTACT_EMAIL` | A public address for privacy questions. It is shown on the website |
| `OPEN_SIGNUP` | Leave it out for now. `true` also lets other companies sign in and set themselves up |

Random text, copied to your clipboard:

```powershell
$b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); Set-Clipboard ([Convert]::ToBase64String($b))
```

Never change `SESSION_SECRET` later unless you must. Changing it signs everyone out, and they must add their AI keys again.

4. Open **Deployments** and press **Retry deployment** on the newest one.

5. Optional, but it makes Kiki hear much better: in the same **Bindings** page add a **Workers AI** binding with the name `AI`. Speech is then written down by Whisper. Cloudflare gives 10,000 free units a day, about 3 and a half hours of talking, shared by everyone on your site. Without it, each person's own Gemini key does this.

## Part 4. Set up your company

1. Do part 5 first, and install the app on your computer (part 6). Sign-in happens in the installed app, not in a normal browser tab. Google opens, and then you are taken back to the app. On Google's page, tick the Google Drive box: your brain and conversations are kept there, so they are the same on every device where you use that account. **Before you share the address with anyone**, open the app and sign in with your work Google account. The first person on your list from a company domain is asked **Are you the management?** Whoever says yes runs the company in Kiki, so make sure that is you.
2. Choose your departments.
3. Open **Company, People** and add each person's email, department and level. The first time they sign in they press **Join**.
4. Open **Company, Brain** and add your notes. Each note belongs to one department or to the whole company.

| Level | Can do |
| --- | --- |
| Management | Everything, in every department |
| Head | Approve notes and requests, and make tools, for their own department |
| Executive, Associate | Read their department's notes, suggest notes, ask to see others, use tools |

Gmail, Outlook and other personal addresses get Kiki for themselves: every assistant, the brain, history, Play around and their own tools. There is no Company tab, no departments and no Work. If a company adds a personal address, its company parts appear after that person presses Join.

## Part 5. Build the Windows, Mac and Android apps

GitHub builds all three for you.

1. In your repository open **Settings**, then **Secrets and variables**, then **Actions**, then the **Variables** tab. Press New repository variable. Name: `SITE_URL`. Value: `https://YOUR-ADDRESS`.
2. Open **Actions**, then **Build apps**, then **Run workflow**. Later it also runs by itself when the app code changes.
3. When it finishes, the files are under **Releases** and the website's download buttons work.
4. The same run opens the result on Windows, a Mac, a simulated Android phone, a simulated iPhone and seven browsers. An app is published only if it opened. The photos are at the bottom of the run's page, under **Artifacts**. Look at them before you share the site.

**One time only, for Android updates:** run this from the `kiki-os` folder, then add the two values it gives you in GitHub, on the **Secrets** tab beside Variables. Without it, each new version must be uninstalled before the next one installs.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\make-android-key.ps1
```

## Part 6. Install it

**Windows:** open `KIKI-OS.exe`. It puts itself in the Start menu. Windows may say it protected your PC, because the app is not signed with a paid certificate. Press More info, then Run anyway.

**Mac:** open `KIKI-OS.dmg` and drag the app to Applications. The first time, macOS blocks it. Open System Settings, Privacy & Security, and press Open Anyway. To let it control your Mac, also allow it under Accessibility and Screen Recording. macOS asks again after each update, because the app is not signed with a paid certificate.

**Android:** open `KIKI-OS.apk` on the phone and allow your browser to install apps. Play Protect may warn you, because the app is not from the Play Store. The wake word downloads 36 MB once, when you switch it on. To let Kiki use other apps on the phone:

1. In Kiki open **Settings, Use this phone, Switch on**.
2. Android opens Accessibility. Choose KIKI OS and turn it on.
3. If Android says the setting is restricted, open the phone's Settings, Apps, KIKI OS, press the three dots, and choose **Allow restricted settings**. Then repeat step 2.

**iPhone and iPad:** open the site in Safari, press Share, then Add to Home Screen, and open Kiki from its icon. Apple does not let any app control other apps, so the cursor and notch work inside Kiki only.

## Wake it by voice or with a key

Open **Settings, Wake** in the app and switch on the wake word.

| Device | "Hey" and its name | Your own key |
| --- | --- | --- |
| Windows, Mac | From any app, and with the screen off while the computer is awake. Keep a laptop plugged in with the lid open. A computer in Sleep mode hears nothing | Any combination you choose. It starts as Ctrl or Command, Shift, Space |
| Android | With the screen off too. Android shows a notice while it listens, and it uses some battery. After a restart, tap the notice once. Some brands close apps to save battery: set KIKI OS to Unrestricted in the phone's battery settings | Hold the power button, once you choose Kiki as the assistant app |
| iPhone | Apple allows no app to do this. Settings, Wake shows how to use Vocal Shortcuts instead | The Action Button or Back Tap |

If the device is locked, Kiki asks you to unlock it first. You can change that under **Answer while locked**.

## Play around and Work

**Play around** is for short orders you repeat, such as "next" while you watch reels. Press **Play around**, then **Start**, open your app and talk. Say "keep going" to repeat by itself, "stop" to pause, and "stop playing" to finish. **Orders** lists everything it knows. Type a phrase of your own once and it learns it. On Android, switch on phone control first. Each kind of device has its own Play chat. An iPhone does not let one app control another, so Play is not offered there.

**Work** is for everything else. When a new request belongs to an earlier conversation, Kiki opens that one and carries on there. **Start a new chat instead** undoes it. To switch this off, open Settings and turn off **Keep each job in one chat**.

## Let it read what is open, or show it a job

- Open an email or a page, call Kiki, and say "summarise this mail". The first time, it asks if it may read the window in front. On Android, switch on phone control in Settings first.
- On Windows, say or type "watch me", do the job once, then press **Done** in the notch. Check the steps and give the job a name. Later say, for example, "Make an invoice for Aarav Foods".
- **Settings, Skills** holds ways of working you want it to follow. **Settings, Set times** holds jobs it does by itself while the app is running, such as "Brief me" at 08:30.
- **Settings, Wake** also has **Two claps**, off until you want it.

## Get the free voices

Open **Settings, Assistant, Voices** and press **Get free voices**. It is a 97 MB download, once on each device. After that the voices work without the internet. If a phone is too slow for them, Kiki uses your Gemini voice or the phone's own voice.

## Let it get better

- Correct it in plain words, such as "No, I meant the other Rohit", or press **Not right** under an answer. It keeps the lesson. All lessons are in **Settings, Learning**, where you can remove any of them.
- Press **Test now** there to try a better version of its instructions on 10 of your past jobs. It uses your AI key, up to 250,000 tokens, and changes nothing until you press **Use v2**. **Go back** undoes it.

## Part 7. Add an AI key

Each person adds their own key in the app under **Settings, AI services**. Never send a key to anyone in a chat.

**Gemini, free tier:** open https://aistudio.google.com/apikey, press Create API key, and copy it. On the free tier Google may use what you send to improve its products, so avoid confidential work.

**Claude:** the Max plan includes 100 US dollars of API credit every month. Pro and Free do not.

1. Open claude.ai, then Settings, Billing, API credits, and claim the credit. You link a Console organisation. You cannot change that choice later, and your plan must be at least 7 days old.
2. Open https://platform.claude.com/settings/keys, press Create Key, and copy it. It is shown once.
3. Set a monthly spend limit in the Console, so use beyond your credit cannot surprise you.

Details: https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers

**NVIDIA Nemotron:** open https://build.nvidia.com/settings/api-keys. The free service is for trying things out, not for daily business use.

## Part 8. Make a tool

Open **Tools**. There are three ways, and none needs coding:

- **Ready to use:** press Add beside Team chat or Task board.
- **Describe it:** say what you need, and your own AI key builds it.
- **From your own Claude:** copy the instructions the app gives you, paste them into Claude with your idea, and bring the finished page back.

A tool runs sealed off: it cannot reach the internet, your mail, your brain or your keys. It keeps its own shared data for the people you choose.

## Part 9. Close the test app's open door

The earlier test app sent AI requests through a relay that anyone on the internet could use.

1. In Cloudflare open Workers & Pages, then `ultron-relay`, and delete it.
2. Delete the AI key it used, and make a new one if you still need it.

## Part 10. Open it to other companies

People with a personal address can already use it. Do this only after you have used it yourself on Windows and on your phone.

1. Read `/privacy/` and `/terms/` on your site. They describe how the app works, but they are not legal advice. Have someone qualified check them.
2. In Google, open **Verification Center** and send the app name and logo for checking.
3. Leave mail out of your launch message. Google lets only 100 people in total allow mail until it has reviewed the app. That review includes a security assessment that is repeated every year.
4. Set `OPEN_SIGNUP` to `true` in Cloudflare and press **Retry deployment**.
5. Watch your free limits in Cloudflare. They are shared by everything in your account, including your other tools: 100,000 requests and 100,000 database writes a day. If they run out, all of those stop until midnight UTC. Cloudflare's paid plan starts at 5 US dollars a month and lifts this.
6. To close the doors again, set `OPEN_SIGNUP` back to `false` and retry the deployment.

## Change the name

Edit `web/js/brand.js` (name, Drive folder), `web/manifest.webmanifest`, `desktop/config.json` and `android/app/src/main/res/values/values.xml`. If the web address changes, update `SITE_URL` in GitHub and the redirect address in Google, then build the apps again. Rename before people start using it, because a new folder name starts a new brain.
