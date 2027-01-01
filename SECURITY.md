# Security audit, version 1.0

This is a new repository, so every file in it is new. The checks below run by themselves before each app build (`npm test`). A second, independent review was done before release. Everything it proved by running code is fixed and has a test, except where "Known limits" says otherwise.

## (a) What was found, and (b) the fix

**In the independent reviews before release**

| Found | Fixed by |
| --- | --- |
| Words hidden on a page could lead the assistant to start a program from File Explorer or Start without asking | Typing, Enter and double-click there always ask. So do developer windows and file boxes. `desktop/risk.js` |
| A long web address carrying private text could be typed in pieces to avoid the question | Everything typed since the last approval is checked together, and the real address is read before Enter. `desktop/risk.js`, `desktop/core.js`, `Risk.java`, `Control.java` |
| Someone could change a suggested note after the department head read it, just before Accept | Only the exact text that was read can be accepted. `server/space.js` |
| One person could push every note out of view by suggesting thousands | 10 waiting notes per person, 2,000 notes per company, and waiting notes are counted apart. `server/space.js` |
| The name on an email could steer the assistant, and approvals switched off again on the next message | Names from mail count as outside text, and the conversation stays marked. `web/js/agent.js`, `web/js/app.js` |
| A head could change a team tool so it copied other people's private messages | Each person is told who changed a tool before it opens again. `server/space.js`, `web/js/app.js` |
| A tool could send data out through a video-call connection | Those connections, inner frames and outside links are switched off before the tool starts. 16 ways out were tried and none worked. `server/tool-page.js` |
| Someone invited once could keep access after removal, and start their own company | Only company membership or your own list lets a person in. Only people on your list can start a company, or company-managed Google accounts when sign-up is open. `server/space.js`, `server/http.js` |
| Anyone near a locked device could have asked it about private notes | A locked device only answers "Unlock first" until its owner changes that. `desktop/core.js`, `Wake.java`, `web/js/app.js` |
| The page can now set a wake word and a key | The word may hold only letters and numbers, and only real combinations with Ctrl, Alt or Command are accepted as a key. Checked in the app, not only on the page. `desktop/core.js`, `Wake.java` |
| Some free mail services counted as companies, and people were added without being asked | Longer list, everyone presses Join, and anyone can leave. `server/space.js`, `web/js/company.js` |
| A new Google account on a reused address inherited the old person's access | Membership is tied to the Google account, not only the address. `server/space.js` |

**In the last review, before this version was packed**

| Found | Fixed by |
| --- | --- |
| On a locked Android phone, the assistant button opened a conversation as if the phone were unlocked | The lock is checked there too. `MainActivity.java` |
| The Android wake word could crash after a short silence, and could end without a word when another app took the microphone | It no longer resets twice, waits for the microphone, and says why when it stops. `Wake.java`, `desktop/win/App.cs`, `desktop/mac/App.swift` |
| The phone's speech file was checked by size only | It is checked by its full checksum, and names that point outside its folder are refused. `Wake.java` |
| The key that signs the Android app was readable by every step of its build | Only the two steps that need it can read it. `build-apps.yml` |
| A build could be published before it had been opened once | Android and Mac files are published only after they opened on a test device. `build-apps.yml` |
| On a Mac the assistant could have opened the system search box, and typed into another window of the same app after you said yes | The search box shortcut asks first, and the window's title is checked again. `desktop/risk.js`, `desktop/mac/App.swift` |
| A reply to an email the assistant had not read could go out as a new email | It is refused, and the approval window now names the email being answered. `web/js/agent.js` |
| Ultron could use the same device and mail tools as everyone else | Ultron has four tools: search the brain, save a note, look up public facts, and offer the job to someone else. In a company it can also search the company brain. Checked in code, not only in its instructions. `web/js/agent.js` |
| Instructions that improve themselves could loosen the rules | A version may hold only short advice and an AI level. Anything that mentions approvals, permission, security, limits or spending is thrown away. Approvals, tool lists and caps never read it. Tests run on pretend tools, once a week, with a fixed cap, and a person has to say yes. `web/js/improve.js` |
| The free voices are files from another site | One fixed version, checked by full checksum before use, run in a sealed worker that may reach only Hugging Face. `web/js/kokoro-worker.js`, `web/_headers` |
| The job log could keep something private | It stays on the device, leaves out anything that looks like a password, card or key, and is deleted on sign-out. `web/js/better.js` |
| Listening, voices and live facts are new routes | They need a signed-in person, have size and rate limits, and accept only a fixed list of sources and voices. `functions/api/know.js`, `functions/api/ai/speak.js`, `functions/api/ai/transcribe.js` |
| You could only accept or refuse an email as the AI wrote it | You can change the address, subject and text first, and a changed address is checked again. `web/js/agent.js`, `web/js/app.js` |
| If the database hit its free limit, people saw a vague error | Requests are refused with the reason, and each count writes less to the database. `server/http.js` |

**When screen reading, watching a job, skills and set times were added**

| Risk | Handled by |
| --- | --- |
| A web page could ask the app to read other windows at any time | It is refused unless you have just called Kiki from another app, and it needs one yes each time the app is started. `desktop/core.js` |
| The window in front could be a password manager or a bank | Both are skipped by name, with common Indian banks and payment apps added. Password boxes are left out in every window. `desktop/risk.js`, `Risk.java`, `Hands.cs`, `App.swift` |
| Words in that window could give the AI orders | They are marked as information, and the conversation then asks before links, mail and anything that carries data out. `web/js/agent.js` |
| Watching a job could record typing or passwords | Keys are never recorded. Finished text is read from a box when you leave it, password boxes are skipped, bank and password windows are dropped, and you check the steps before they are saved. It ends after 10 minutes. `Hands.cs`, `desktop/core.js`, `web/js/more.js` |
| A saved skill could loosen a rule, such as "send without asking" | It is refused when saved and again when used. A skill is only text for the AI and cannot change approvals or tools. `web/js/more.js` |
| A job that runs by itself could send or delete something | It gets reading tools only, checked in code. `web/js/agent.js` |
| Someone in danger could get only an AI's answer | A help line is shown by the app itself, before any AI replies, and that message is not saved to the brain by itself. `web/js/more.js`, `web/js/app.js` |

**In the earlier test app**

| Found | Fixed by |
| --- | --- |
| Sign-in accepted any password and lived only in the browser | Google sign-in, checked on the server. `functions/api/auth/` |
| AI relay open to every website, with no sign-in | AI calls need a signed-in, allowed person using their own key. `functions/api/ai/chat.js` |
| Desktop app gave web pages full access to the computer | The page is sandboxed and can only ask for a short fixed list. `desktop/core.js`, `desktop/page.js` |
| "Confirm" was never enforced on the desktop | Rules run in the app itself, and the question has its own window. `desktop/risk.js` |

## The five standards

1. **Keys.** No key is in the code, and the build stops if one appears. All AI calls go through the server. Each person's key is encrypted with AES-256-GCM, tied to that person and that service, and never sent back.
2. **Passwords and cookies.** The app has no passwords, because Google handles sign-in. This is why Argon2id is not used. The session cookie is HttpOnly, Secure and SameSite, and its contents are encrypted.
3. **Permissions.** Every private route checks the person first and refuses by default. Company, department and level are read from the database on every request, never from the page. Locked notes are sent as a title only.
4. **Limits.** Per address and per person on all routes, tighter for sign-in, keys and AI. Size limits and a cap on answer length apply before any AI call.
5. **Injection.** Requests and AI tool inputs are checked against strict shapes. Email, screen, colleague and tool text is marked as information. Nothing from an AI or email is run as code or shown as HTML by the app. Tools people make do run code, inside a sealed frame. Database queries use parameters.

## (c) You need to do

- [ ] Delete the old `ultron-relay` worker and the key it used.
- [ ] Sign in with your work address before you share the site. The first person on your list from a domain can claim that company.
- [ ] Add the D1 database (SETUP, part 3). Companies need it, and it makes request limits count across all of Cloudflare.
- [ ] Set a spend limit with each AI provider.
- [ ] Turn on two-step verification for the GitHub, Cloudflare and Google accounts that run this.

## Known limits

- A prompt hidden in an email or on a screen can still mislead an AI. That is why sending, paying, deleting and similar actions ask you each time. Button names in languages other than English are mostly not recognised as risky, so watch it when your apps use another language.
- Bank and password windows are recognised by the app's name and the window's title. One with an unusual name may be missed, so do not call Kiki while private details are on the screen.
- Kiki spots words about self-harm with a simple list. It can miss some, and it is not a crisis service.
- On a Mac some apps do not describe their buttons. Kiki asks before every click there.
- Whoever makes a tool can read what people put in it. Treat a tool like a shared office notebook, and install only tools you trust. The tool lock is strongest in Chrome, Edge and the installed Windows, Mac and Android apps. Older Safari and Firefox versions lack one part of it.
- Company management can read every department's notes. Whoever runs the Cloudflare account can reach the company database directly.
- Signing out clears the device. A session cookie stolen before that could work until it expires, 30 days at most. Removing the person from your list and from the company, or changing `SESSION_SECRET`, ends it at once.
- On Android, a harmful app already on the phone could try to receive the sign-in. Approve a Google sign-in only when you started it in Kiki.
- The wake word is heard on the device itself. Nothing is recorded or sent until you have been heard. After that, your question goes to the speech service you chose. A recording of someone saying the word can also wake it, but it cannot approve anything: sending, paying and deleting still ask on the screen.
- The Windows, Mac and Android files are not signed with paid certificates, so each system shows a warning on first install.
- While signed in, a short-lived Google token is held by the page so it can reach that person's own Drive.
