# Fixes from the design review (25 December 2026)
Numbers match the design review. Left alone on purpose: 2 (password reset), 3 (real activities), 16 (activity cards) and 22 (always the phone view).

**Plans**
- 1: "Suits the group best" uses the price each person would really pay. The answer form asks, optionally, if they have a benefit such as SG Culture Pass.
- 9: the button on an activity now says "Plan this with friends". "Invite friends" only ever means sharing the link.
- 13: "Join what I'm doing" plans say "It's on". There's nothing to confirm, and the calendar button is there straight away.
- 14: counts say who is really coming, such as "1 friend going, 1 maybe".
- 20: no "Cost not given" on plans like studying, and confirmed plans say they're confirmed.

**Friends and lists**
- 10: Remove and Block have words, tucked under "More".
- 11: blocked people are listed at the bottom of My friends, with an Unblock button.
- 12: removing a bucket list item or free time can be undone for 8 seconds.
- 15: My friends has its own icon in the header, and pages that need friends link to it.

**Accessibility**
- 4, 5: Tab stays inside pop-ups, focus goes back to the button you came from, and choosing a filter keeps your place.
- 6, 7: darker example text, clear box outlines, and an obvious ring around the box you're in.
- 8: headings no longer skip a level.

**Look**
- 17: Filters opens with just price. The rest fold away and show what's chosen.
- 18: the page is called Memories, like the menu.
- 19, 21, 25: round paper swatches, better spaced dropdown arrows, and no single words left on their own line.
- 23: a help page, linked at the bottom of every page.
- 24: styles for removed features are gone (the main style file is 28% smaller).

---

# Mobile design pass (23 December 2026)
New file `css/phone.css`, loaded last, plus changes in `js/app.js`.
- **Text:** 4 sizes (28, 20, 16, 14) instead of 13, and 2 weights instead of 6. Grey text is darker.
- **Taps:** buttons, tabs and links are at least 44px. Calendar days are narrower on very small phones, because seven have to fit.
- **Pop-ups** slide up from the bottom, with the main button always in reach. Messages appear at the top so they never cover it.
- **Home** opens with your next plan if you have one. Each activity shows once.
- **Discover** shows activities first. Filters moved into their own sheet, and the ones you've picked show as tags you can tap off.
- **Making a plan:** tap a usual time instead of typing it.
- **Plan page:** says where the plan has got to and what to do next, in three steps.
- **Confirming** gets a small animation of the two paths crossing.

---

# After trying it as a phone user (23 December 2026)
- Back closes a pop-up instead of leaving the page.
- Discover's filters are kept in the address, so the list and the filters always agree.
- Times are always in Singapore time, with a note for anyone whose device is set elsewhere.
- The suggested activity and meeting place are chosen together, and it says so when they're in different areas.
- The sign-in box explains why it appeared and shows "I'm new here" next to "I have an account".
- Seeing a notification, or opening its plan, clears the dot.
- No more "Official site" button when there isn't one.
- Shorter plan form: activity and times first, everything else under "Meeting place and more".

---

# CrossPaths revision (23 December 2026)

The app moved from keeping friendships going to finding things to do together. Same colours, fonts and logo mark, new name.

## New
- **Four tabs:** Home, Discover, Plans, Memories. Phone view at every screen size.
- **Discover:** browse without an account. Filter by price, benefits, area, day, type and sustainability. Costs show the normal price, the benefit and what you'd pay.
- **Plans:** offer activities, times and places, send one link by WhatsApp or Telegram, and friends vote in their browser with no account. CrossPaths suggests what suits the group from votes, budgets and areas. The host confirms, and everyone can add it to a calendar.
- **Join what I'm doing:** one-tap invitations to lunch, studying, exercising or errands.
- **Friendship Passport:** scrapbook with places, letters, time capsules and a bucket list in one tab.
- Times use the 24-hour clock.

## Removed
- Chats, CrossPlay, Our Little World, the separate Mailbox, Moments and Availability pages, and one-to-one catch-up invites. Old chats and invites stay in the database.
- The Google sign-in button and the in-app notifications switch, because neither did anything.

## Fixed
- On phones, every third photo in the scrapbook was hidden.

---

# Design pass: what changed

Files touched: `js/app.js`, new `css/polish.css`, every page's `index.html` and `404.html` (one extra stylesheet line), `README.md`.

## Requested
- Sign-in pop-up: removed "New here?" and the link now says "Sign up".
- Empty pages (Mailbox, Moments, Chats, My availability, Friends, Home): the big heart sits in a soft circle, and the button is a lavender pill with a normal-sized icon. The old icon was oversized because a rule meant for the heart also hit the button icon.

## Motion and feel
- Pop-ups grow out of the button you clicked (240ms), close faster (140ms), and no longer replay their entrance every time they redraw.
- Wrong password: the pop-up gives a short shake.
- Submit buttons show a spinner while waiting for Supabase.
- Toasts slide in and fade out instead of vanishing. At most 3 show at once.
- Buttons press in slightly. Quick-action cards lift on hover.
- Page entrance and list stagger only run on first load, not after every click.
- "Reduce motion" in system settings turns movement off.

## Layout
- One strong purple button per view: the page's main button stays solid, and empty-state buttons are soft.
- "Upcoming catch-ups" on My availability now says when nothing is planned.
- Hearts at the end of titles no longer wrap onto their own line.

## Phone
- Page title on top, main button full-width underneath, not squeezed side by side.
- Hero text is readable over the garden picture.
- Mailbox and garden cards stack one per row.
- Pop-ups float with rounded corners, and the X no longer overlaps the title.
- Every button is at least 44px tall for thumbs.
- "Sample corner" badge hidden on narrow phones so the header isn't cramped.

## Sign-in card spacing (round 2)
Every gap now comes from one scale, 8 · 13 · 21 · 34 (Fibonacci numbers, each about 1.618× the last), and related things sit closer than unrelated ones:
- 8: label ↔ its box, title ↔ subtitle
- 13: "Come on in" ↔ Sign up / Forgot password
- 21: Google ↔ divider ↔ Email ↔ Password
- 34: card edges, header ↔ form, Password ↔ "Come on in"
- Title 24px ≈ subtitle 15px × 1.618. Every box and button is 44px tall.
This applies to every pop-up, not only sign-in. On phones the card edge steps down one size, to 21.

## Friend search
- The username box has a fixed purple "@" in front, so you only type the name. If someone types or pastes an "@" anyway, it's dropped, so it never shows "@@".

## Full backend (round 3)
- Chats, letters, catch-up invites and free time are now real and reach the other person. Before, they were saved only on the sender's account.
- Chats, letters, invites, friend requests and free time update live without a refresh.
- "Deliver later" letters now really arrive at the chosen time.
- Notifications come from what actually happened: friend requests, letters waiting, invites, and replies to your invites. The bell shows a dot when something is new.
- Overlapping free time with a friend shows up on the home page as a match.

## Chat notifications and shared free time (round 4)
- Unread chats work like the mailbox: a dot next to Chats, an unread count beside the friend, and "X sent you 2 messages" on the bell. Opening the chat clears them.
- My availability now shows your friends' free time, with a "Suggest a catch-up" button that pre-fills the friend and time. The week strip marks days when you (purple) or a friend (green) are free.

## Movable calendar and read ticks (round 5)
- My availability has ← → arrows to move between weeks, and you can click any day. The lists below show that day: your free time, friends' free time, and "Add free time" opens on that date. Purple and green dots still show which days have something.
- Your chat messages show a clock while sending, ✓ once sent, and a purple ✓✓ once your friend has read them.

## Chat time position (round 6)
- The time (and your ✓/✓✓) now sits at the end of the message, like Telegram and WhatsApp: on the same line for short messages, bottom-right of the last line for long ones.
