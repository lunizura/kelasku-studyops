# KelasKu StudyOps

**Find out that your week does not fit before it breaks.**

Planners show students what is due. They rarely say whether there is enough time to do it. KelasKu StudyOps adds up the study time left between classes, shifts and sleep, compares it with the work due, and gives a direct answer: "You are 2h 30m short before Fri 15 Jan, 10:00."

Then it shows what can still be done about it:

- **Cut** the work that costs the fewest grade points.
- **Ask** for the one extension that would fix the week, with a draft message in English or Indonesian.
- **Study longer**, with the smallest daily increase that works.

*Kelasku* means "my class" in Indonesian. Built for Cosmo Hacks 2026, theme: Tech for Student Life.

## Run it

You need Node.js 20 or later. There is nothing to install.

```sh
npm start      # then open http://localhost:4173
npm test
```

Choose **Load a sample week** to see an invented student's week. Its clock is frozen at Monday 11 January 2027, 16:00, so the numbers are the same every time.

## What it does

| Feature | Detail |
|---|---|
| Forecast | Checks every deadline and shows the tightest one, with the time to spare or the shortfall |
| Three kinds of fix | Cut, extend or study longer, each worked out from the current plan |
| Seven-day plan | Study blocks with breaks that avoid fixed commitments; exports to `.ics` |
| Paste to capture | Reads syllabus lines and class-chat messages in English and Indonesian, and lists every assumption and unused line for review |
| Learns your pace | If your essays usually take longer than you guess, future essays are planned that way |
| Private | Saved in the browser. The page's security policy blocks network connections |

## How the plan is worked out

1. **Study time.** Each day's study window, minus fixed commitments, is split into focus blocks with breaks, up to a daily limit.
2. **Does it fit?** For each deadline, the app compares all work due by then with all study time before then. Because any task can be started now, the week fits exactly when no deadline is short.
3. **What to cut.** Tasks receive time in order of grade points per minute, each as far as later deadlines allow. For nested deadlines like these, this greedy order gives the lowest possible loss under the model. A test compares it with brute force on 300 small generated weeks.
4. **When to do it.** The chosen minutes are placed earliest deadline first.
5. **Your pace.** The app takes the geometric mean of actual time over guessed time for each type of task, pulled toward 1 until there is enough history.

In the sample week, working in deadline order puts about 7.8 grade points at risk. The suggested cut puts about 4.2 at risk.

## Limits

- Grade points are assumed to be earned evenly across a task's work. Real marking is not that regular, so the figure is a guide.
- Weights are percentages of each course's grade. Courses with different credit values are treated alike.
- Every task is assumed to be ready to start now, and study windows cannot run past midnight.
- Commitments repeat weekly. One-off events and holidays are not supported yet.
- Capture uses rules, not a language model, so unusual wording may be missed. Dates like 3/4 are read day-first and flagged.
- It has not been tested with students yet, so there is no evidence of its effect on grades or stress.

## Code

| File | Role |
|---|---|
| `src/planner.js` | Feasibility, triage, fixes and scheduling |
| `src/capacity.js` | Study time from settings and commitments |
| `src/calibration.js` | Learning from finished work |
| `src/capture.js` | Reading deadlines from text |
| `src/store.js` | Saving, and checking backups |
| `src/exporters.js` | Calendar file and extension message |
| `src/time.js` | Time-zone-free date handling |
| `src/app.js` | Interface |
| `server.js` | Local static server |

It is plain JavaScript, HTML and CSS with no dependencies.

## AI disclosure

The concept, code, tests and documents were developed with Claude, an AI assistant by Anthropic, working in Claude Code under the entrant's direction. The app itself contains no AI model and makes no AI calls.

## License

MIT. See [LICENSE](LICENSE).
