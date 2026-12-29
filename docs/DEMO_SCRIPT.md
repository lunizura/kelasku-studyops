# Demo script (about 2 min 30 s)

The entrant confirmed a length of 2 to 3 minutes, so the *optional* scene is included.

`node demo/record.mjs` records this script from the real app, with the lines below as captions. That version runs 2 min 14 s, so its timings differ slightly from the table. It needs ffmpeg, and Playwright installed outside the app: `npm install --prefix ../cosmo-demo-tools playwright`. The steps below are for recording by hand.

**Setup:** run `npm start`, open http://localhost:4173 in a clean browser window about 1280 px wide, and go to **My week > Delete everything** if anything is saved. The sample week's clock is frozen, so the numbers below should appear exactly. Rehearse once and check them.

| Time | On screen | Say |
|---|---|---|
| 0:00 | Empty start screen: "Does your week actually fit?" | "Every student has a list of deadlines. What the list doesn't tell you is whether there are enough hours to meet them. You usually find that out the night before." |
| 0:12 | Click **Load a sample week** | "This is an invented student with four courses, a café job and a midterm on Friday. It's Monday, four in the afternoon." |
| 0:22 | Headline: "You are 2h 30m short before Fri 15 Jan, 10:00." | "KelasKu StudyOps takes the free time between classes and shifts and compares it with the work. There are 18 hours 40 of work due by Friday morning, and 16 hours 10 to do it in. It's only Monday, so there is still time to act." |
| 0:42 | **Ways to make it fit**, first card | "There are three kinds of fix. First, cut the work that costs least. Working in deadline order would put about 7.8 grade points at risk. This plan risks about 4.2, by doing half an hour of one problem set and protecting the midterm." |
| 1:00 | Second card, click **Draft request**, switch the language to Bahasa Indonesia, close | "Or ask for more time. It finds the single extensions that would fix the week and drafts the message in English or Indonesian. It never invents an excuse. That line is left for the student." |
| 1:18 | Click **Use this plan**. Headline changes to "Everything fits, with 0m to spare." Scroll through the seven days | "Accept the cut, and now it fits, with nothing to spare. Every block goes around classes and shifts, and the plan exports as a standard calendar file." |
| 1:35 | **Add work > Use example text**, scroll the results | "New work usually arrives as a syllabus or a chat message. Paste it in, English or Indonesian. It shows what it found, what it assumed, and which lines it didn't use." |
| 1:52 | Click **Add** on "STAT210: Tugas", then **Forecast**. Headline: short by 2h 30m again | "One message from the class chat, and the week is short again. You know straight away." |
| 2:05 | *Optional:* **Tasks**, point to "Essay on migration" | "It also learns your pace. The guess for this essay was four hours. The last three essays ran over, so it plans five hours ten." |
| 2:18 | Forecast, footer visible | "It runs in the browser with no account, and nothing leaves the device. KelasKu StudyOps: find out your week doesn't fit while you can still change it." |

## If something goes wrong

- **Different numbers:** the sample was changed. Load it again from **My week**.
- **Port in use:** run `PORT=4174 npm start`.

## Before recording

- Hide bookmarks, notifications and other tabs, which can show personal details.
- Zoom the browser to 110–125% so text is readable in the video.
