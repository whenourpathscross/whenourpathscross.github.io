# CrossPaths

Different paths. New shared experiences.

CrossPaths helps friends find meaningful, affordable things to do and get together, so staying in touch happens naturally. It is a phone-view web app in plain HTML, CSS and JavaScript. It runs free on GitHub Pages with no build step, at https://whenourpathscross.github.io.

## Adding real activities
Open **`js/activities.js`**. The instructions are at the top. Copy a block, change the words between the quotes, set `sample: false`, then commit.

## Pages
| Address | What it does |
|---|---|
| `/` | Home: picks, Culture Pass, free and affordable, coming up, quick invitations |
| `/discover` | CrossQuest: every activity, with filters for price, benefits, area, day and type |
| `/plans` | CrossPaths: make a plan, share the link, see votes, confirm. `#free` is optional free time |
| `/memories` | Friendship Passport: scrapbook, letters and time capsules, bucket list |
| `/join/#code` | What a guest sees in their browser. No app or account needed |
| `/friends`, `/notifications` | Opened from the profile and the bell |

## What is real and what is simulated
- **Real:** accounts, plans, guest links, votes, the recommendation, confirmed plans, add to calendar, free time, memories, letters, time capsules, bucket list.
- **Sample:** every activity, price and benefit amount. Each one has a "Sample" label.
- **Proposed only:** the activity sources (SG Culture Pass, ActiveSG, onePA and others) and calendar sync. Nothing is connected to them, and the app says so.

## Backend (Supabase project `Connections`, Tokyo)
- **`plans`, `plan_options`, `plan_replies`**: the browser can't touch these tables. It goes through the functions in `supabase/plans.sql`, which check who is asking. A guest is recognised by a secret id kept in their browser. Budgets are only ever returned as a count per option.
- **`profiles`, `friendships`, `slots`, `moments`, `letters`, `corners`**: protected by Row Level Security. `corners` holds private things such as the bucket list.
- **`messages`, `invites`**: left over from the old chat and catch-up features. The app no longer uses them; the data is kept.
- Supabase's security advisor lists the plan functions as callable without signing in. That is intended: it is how guest links work.
- The key in `js/app.js` is the *publishable* key, which is meant to be public. Never commit the secret / service_role key.

## Known limits
- Free Supabase projects pause after a week with little activity. Open the dashboard before a demo.
- New answers show up within about 20 seconds, not instantly.
- "What you like" is kept on one device.
- Photos are stored in the database as text (up to ~2 MB each).
- Password-reset emails aren't switched on.

## Files
- `js/activities.js`: the activities, categories, benefits and sources
- `js/logic.js`: how picks are ranked and how the best arrangement is chosen. Test: `node tests/logic.test.js`
- `js/app.js`: every page, pop-up and action
- `js/supabase.js`, `js/icons.js`: the Supabase library (v2.119.1) and the Lucide icons
- `css/styles.css`: the original styles. `css/polish.css`: the design on top, loaded second. `css/phone.css`: the mobile design pass, loaded last
- `supabase/plans.sql`: the plans part of the database (already applied, kept for reference)
