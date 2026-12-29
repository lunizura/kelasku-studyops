# Submission packet

Nothing here has been registered, uploaded or submitted.

## Do these first

- [x] Run `npm test`. 33 of 33 passed on 29 December 2026 (Node.js 24.22.1). Run it again after any change.
- [x] Go through [DEMO_SCRIPT.md](DEMO_SCRIPT.md) in a real browser, at phone width and in dark mode. Done with a script in headless Chromium on 29 December 2026, at 1280 px and 375 px, light and dark: the numbers matched, nothing scrolled sideways, and there were no console errors or outside requests.
- [ ] Open it once by hand in your own browser. No person has clicked through it yet, and only Chromium was checked.
- [ ] Read the official Devpost rules. The page could not be opened while this was prepared. The facts below came from the entrant.

| Rule | Status |
|---|---|
| Theme: Tech for Student Life | From the entrant |
| College+ division, solo entry | From the entrant |
| AI tools allowed | From the entrant. Check whether disclosure needs a set format |
| Deadline: 19 January 2027 | From the entrant. **Check the time and time zone** |
| Judging criteria and weights | Unknown |
| Video length | 2 to 3 minutes. From the entrant. The recorded video is 2 min 14 s |
| Video hosting | Unknown |
| Public repository or live demo needed | Unknown |
| Earliest date work may begin | Unknown. This project was started on 29 December 2026 |
| Workshop attendance | Unknown. No attendance is claimed. Fill in only what you actually attended |

## Devpost text

**Project name:** KelasKu StudyOps

**Tagline:** Find out that your week doesn't fit while you can still change it.

**Built with:** JavaScript, HTML, CSS, Node.js

### Inspiration

> Replace this line with your own reason for building it. It should be true and in your words.

Student planners are good at listing deadlines. They leave the harder question to the student: is there enough time for all of this? By the time the answer is obvious, it is often too late to ask for an extension or choose what to drop.

### What it does

KelasKu StudyOps compares the work due before each deadline with the study time left between classes, jobs and other commitments. If the week fits, it shows how much time there is to spare. If it doesn't, it says how short the week is and offers three kinds of fix:

- cut the work that puts the fewest grade points at risk
- ask for an extension that would solve the problem, with a draft message in English or Indonesian
- raise the daily study limit by the smallest amount that works

It also reads deadlines from pasted syllabus text and class-chat messages in both languages, learns how long a student's work really takes, and exports the plan to a calendar.

### How we built it

It is plain JavaScript with no dependencies. The planner is a set of pure functions: one builds the available study time, one checks every deadline, one decides what to cut, and one places the work. Text capture uses rules, so every result can be traced to a line of text. Data stays in the browser, and the page's security policy blocks network connections.

I built it with Claude, an AI assistant by Anthropic, in Claude Code. The app itself uses no AI.

### Challenges

- **Deciding what to cut.** Working in deadline order can spend hours on a small assignment and leave too few for a midterm. Ranking work by grade points per minute, within what each deadline allows, gives the lowest loss under the app's assumptions. In the sample week, that is about 4.2 points at risk instead of 7.8.
- **Reading two languages.** In Indonesian, "jam 10" is ten o'clock and "2 jam" is two hours. "Minggu" can mean Sunday or week. In a chat export, "besok" (tomorrow) has to count from the day the message was sent.
- **Not overstating.** Grade points are an estimate, so the app says so. The extension message never makes up a reason.

### Accomplishments

> Add your own after running the project. All 33 tests passed on 29 December 2026, so you can mention them once you have run them yourself.

### What we learned

> Write this yourself.

### What's next

- Try it with real students and find out whether the warnings come early enough to use
- One-off events, exam periods and course credits
- An Indonesian interface

## Judge questions

**How is this different from a calendar or to-do app?** Those record what is due. This checks whether it can be done, and compares the options when it can't.

**Why no AI in the app?** A plan has to be checkable. The same input always gives the same plan, it works offline, and private class chats stay on the device.

**Is the cutting method really the best one?** Under its assumptions, yes: marks earned evenly across the work, and every task ready to start. The test suite compares it with brute force on small cases. Real marking is less regular.

**Does it encourage students to skip work?** It suggests cuts only when the work doesn't fit in the time available. It also offers an extension or longer days where those would work, and the student decides.

**Has it helped anyone yet?** It hasn't been tested with students, so there is no evidence to claim.

## Assets to make

These files are on this computer only, in `demo/out/`. They have not been committed or uploaded.

- [x] Demo video: `kelasku-demo.mp4`, 1920 × 1080, 2 min 14 s, with captions on screen and **no sound**
- [ ] Optional: record a voice-over. The captions are the words to say, and `kelasku-demo.srt` has the timings. If you upload the video as it is, leave the `.srt` out, or the captions will show twice
- [x] Screenshot 1 (`screenshots/1-short-and-fixes.png`): sample week, headline and the three fix cards
- [x] Screenshot 2 (`screenshots/2-seven-day-plan.png`): the seven-day plan after **Use this plan**
- [x] Screenshot 3 (`screenshots/3-add-work.png`): **Add work** with the example text results
- [ ] Put your name in `LICENSE`, if you want it public
