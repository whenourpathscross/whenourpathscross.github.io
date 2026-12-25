/* CrossPaths: every page, pop-up and action.
   Activities live in activities.js, the ranking and recommendation in logic.js,
   accounts and shared data in Supabase (see supabase/plans.sql for plans). */
(function () {
  "use strict";

  const ROOT = document.body.dataset.root || "./";
  const PAGE = document.body.dataset.page || "home";
  const IMG = {
    garden: ROOT + "assets/friendship-garden.jpg",
  };

  /* ---------- tiny helpers ---------- */
  const esc = (v) =>
    String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = (name, cls = "") =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-${name}${cls ? " " + cls : ""}" aria-hidden="true">${window.ICONS[name] || ""}</svg>`;
  const uid = () => "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => (crypto.getRandomValues(new Uint8Array(1))[0] & 15).toString(16));
  const href = (to) => (to === "/" ? ROOT : ROOT + to.replace(/^\//, "") + "/");
  // plans happen in Singapore, so times are read and shown in Singapore time on every device
  const dateFmt = (d, how) => new Date(d).toLocaleDateString([], { ...how, timeZone: "Asia/Singapore" });
  const timeFmt = (d) => new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Singapore" });
  const ymd = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" });
  const localInput = (d) => `${ymd(d)}T${timeFmt(d)}`; // for date-time boxes
  const fromInput = (v) => new Date(`${v.length > 10 ? v : v + "T00:00"}+08:00`);
  const abroad = () => (new Date().getTimezoneOffset() === -480 ? "" : '<p class="quiet-note">Times are in Singapore time.</p>');

  /* shadcn/ui Button classes (cva + a small tailwind-merge) */
  const BTN_BASE =
    "btn inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0";
  const BTN_VARIANT = {
    default: "bg-primary text-primary-foreground shadow hover:bg-primary/90",
    destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
    outline: "border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground",
    secondary: "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",
    ghost: "hover:bg-accent hover:text-accent-foreground",
    link: "text-primary underline-offset-4 hover:underline",
  };
  const BTN_SIZE = { default: "h-9 px-4 py-2", sm: "h-8 rounded-md px-3 text-xs", lg: "h-10 rounded-md px-8", icon: "h-9 w-9" };
  const GROUPS = [/^h-/, /^w-/, /^px-/, /^py-/, /^justify-/, /^whitespace-/, /^text-(xs|sm|base|lg|xl|2xl|7xl)$/];
  function cn(...parts) {
    const list = parts.filter(Boolean).join(" ").split(/\s+/).filter(Boolean);
    const out = [];
    list.forEach((c) => {
      const g = GROUPS.findIndex((r) => r.test(c));
      if (g > -1) for (let i = out.length - 1; i >= 0; i--) if (GROUPS[g].test(out[i])) out.splice(i, 1);
      out.push(c);
    });
    return out.join(" ");
  }
  function btn({ variant = "default", size = "default", cls = "", attrs = "", html = "", to = null, type = "button" }) {
    const c = cn(BTN_BASE, BTN_VARIANT[variant], BTN_SIZE[size], cls);
    if (to !== null) return `<a href="${href(to)}" class="${c}" ${attrs}>${html}</a>`;
    return `<button type="${type}" class="${c}" ${attrs}>${html}</button>`;
  }
  const avatar = (name = "You", colour = "pink") => `<span class="avatar ${colour}">${esc(String(name || "You").slice(0, 1).toUpperCase())}</span>`;

  /* ---------- Supabase backend ----------
     Accounts live in Supabase Auth. Each account's corner (profile, settings,
     letters, moments, free time…) is one row in the `corners` table, and Row
     Level Security only lets a signed-in user read or write their own row.
     The key below is the *publishable* key: it is meant to be public.
     Never put the secret / service_role key in this file. */
  const SUPABASE_URL = "https://xmiojspdlglkfmakoodv.supabase.co";
  const SUPABASE_KEY = "sb_publishable_yoU5G1MBBP2nMpoEl4NwSQ_N9iychyz";
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  /* A copy of your corner is cached in this browser so pages open instantly.
     `dirty` means the latest change hasn't reached Supabase yet (for example
     you clicked to another page mid-save); it gets sent on the next page load. */
  const CACHE_KEY = "wopc-cache-v2";
  const MAX_CORNER_CHARS = 4500000; // the database refuses corners over ~5 MB
  function readCache() {
    try {
      return JSON.parse(localStorage.getItem(CACHE_KEY)) || null;
    } catch (e) {
      return null;
    }
  }
  function writeCache(dirty) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ uid: db.user?.id, dirty, data: db }));
    } catch (e) {
      /* cache full: fine, Supabase still has the real copy */
    }
  }
  function clearCache() {
    try {
      localStorage.removeItem(CACHE_KEY);
    } catch (e) {}
  }

  const cached = readCache();
  let db = cached?.data?.user ? cached.data : {};
  let version = 0;
  let pushing = Promise.resolve();

  function save() {
    if (!db.user) return true;
    if (JSON.stringify(db).length > MAX_CORNER_CHARS) {
      toast("Your account is full. Try removing some bucket list items.");
      return false;
    }
    version++;
    writeCache(true);
    const uid = db.user.id;
    pushing = pushing.then(() => pushCorner(uid)).catch(() => {
      writeCache(true);
      toast("Couldn’t reach your account just now. Your change is kept here and will sync next time.");
    });
    return true;
  }

  async function pushCorner(uid) {
    if (!db.user || db.user.id !== uid) return;
    const sent = version;
    const { error } = await sb.from("corners").upsert({ user_id: uid, data: db, updated_at: new Date().toISOString() });
    if (error) {
      writeCache(true);
      toast("Couldn’t reach your account just now. Your change is kept here and will sync next time.");
      return;
    }
    if (version === sent) writeCache(false);
  }

  const makeUser = (authUser, name) => ({
    id: authUser.id,
    email: authUser.email,
    name,
    username: (name.toLowerCase().replace(/[^a-z0-9_]/g, "") || "friend").slice(0, 30).padEnd(3, "_"),
  });

  /* fetch this account's corner, or make a fresh one on first sign-in */
  async function loadCorner(authUser) {
    const { data, error } = await sb.from("corners").select("data").eq("user_id", authUser.id).maybeSingle();
    if (error) throw error;
    if (data?.data?.user) {
      db = data.data;
      writeCache(false);
      return;
    }
    const name = String(authUser.user_metadata?.name || authUser.email.split("@")[0]).trim() || "Friend";
    db = seedFor(makeUser(authUser, name));
    save();
  }

  /* ---------- shared data: profiles, friendships, moments ----------
     These live in their own Supabase tables so other people can see them.
     Inside the app, your own id is written as "me" so the page code stays simple. */
  const nothingYet = () => ({ ready: false, friendships: [], profiles: {}, moments: [], slots: [], letters: [], plans: [] });
  let social = nothingYet();
  const myId = () => db.user?.id;
  const toMe = (id) => (id === myId() ? "me" : id);
  const fromMe = (id) => (id === "me" ? myId() : id);
  const otherOf = (f) => (f.requester_id === "me" ? f.recipient_id : f.requester_id);
  const SAFE_IMG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

  /* make sure your public profile exists and matches your corner; usernames must be unique */
  async function syncProfile() {
    if (!db.user) return;
    const p = db.profile;
    let username = p.username;
    for (let i = 0; i < 5; i++) {
      const { error } = await sb.from("profiles").upsert({ id: myId(), username, display_name: (p.display_name || "Friend").slice(0, 60), bio: (p.bio || "").slice(0, 250), share_availability: db.settings?.share_availability !== false });
      if (!error) break;
      if (error.code !== "23505" || i === 4) throw error;
      username = `${p.username.slice(0, 25)}_${Math.floor(1000 + Math.random() * 9000)}`;
    }
    if (username !== p.username) {
      p.username = username;
      db.user.username = username;
      save();
    }
  }

  async function loadSocial() {
    if (!db.user) return;
    const withImages = PAGE === "memories";
    const since = new Date(Date.now() - 864e5).toISOString(); // free time from yesterday on
    const [fr, mo, sl, le, pl] = await Promise.all([
      sb.from("friendships").select("id, requester_id, recipient_id, status, created_at"),
      sb
        .from("moments")
        .select(withImages ? "id, user_id, caption, place, category, image, created_at" : "id, user_id, category, created_at")
        .order("created_at", { ascending: false })
        .limit(40),
      sb.from("slots").select("id, user_id, starts_at, ends_at, location, visible").gte("ends_at", since).order("starts_at"),
      sb.from("letters").select("id, sender_id, recipient_id, title, body, stationery, open_when, delivered_at, opened_at, saved, created_at").order("created_at", { ascending: false }).limit(200),
      sb.rpc("my_plans"),
    ]);
    for (const r of [fr, mo, sl, le, pl]) if (r.error) throw r.error;
    const ids = new Set();
    fr.data.forEach((f) => ids.add(f.requester_id).add(f.recipient_id));
    mo.data.forEach((m) => ids.add(m.user_id));
    sl.data.forEach((x) => ids.add(x.user_id));
    le.data.forEach((x) => ids.add(x.sender_id).add(x.recipient_id));
    (db.blocks || []).forEach((id) => ids.add(id)); // so the blocked list can show names
    ids.delete(myId());
    const profiles = {};
    if (ids.size) {
      const pr = await sb.from("profiles").select("id, username, display_name, bio").in("id", [...ids]);
      if (pr.error) throw pr.error;
      pr.data.forEach((p) => (profiles[p.id] = p));
    }
    social = {
      ready: true,
      profiles,
      friendships: fr.data.map((f) => ({ ...f, requester_id: toMe(f.requester_id), recipient_id: toMe(f.recipient_id) })),
      moments: mo.data.map((m) => ({ ...m, user_id: toMe(m.user_id), image: m.image && SAFE_IMG.test(m.image) ? m.image : null })),
      slots: sl.data.map((x) => ({ ...x, user_id: toMe(x.user_id) })),
      letters: le.data.map(pair),
      plans: pl.data,
    };
  }
  const pair = (x) => ({ ...x, sender_id: toMe(x.sender_id), recipient_id: toMe(x.recipient_id) });

  /* live updates: when something you can see changes, reload and redraw */
  let live = null;
  let liveTimer = null;
  function startLive() {
    if (live || !db.user) return;
    live = sb.channel("my-corner");
    for (const table of ["letters", "friendships", "slots"])
      live.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        clearTimeout(liveTimer);
        liveTimer = setTimeout(async () => {
          try {
            await loadSocial();
            render();
            if (dlg?.action === "read-letter") renderDialog();
          } catch (e) {}
        }, 250);
      });
    live.subscribe();
  }
  function stopLive() {
    if (live) sb.removeChannel(live);
    live = null;
  }
  /* answers to plans arrive by asking again every 20 seconds: guests have no account, so there is nothing to subscribe to */
  // shortcut: polling, move to Realtime broadcast if plans ever need instant updates
  setInterval(async () => {
    if (document.visibilityState !== "visible" || dlg || document.querySelector("#app :is(input, select):focus")) return;
    try {
      if (PAGE === "join" && ui.join.plan && !document.querySelector(".reply-form")) {
        const next = await rpc("get_plan", { p_token: ui.join.plan.token, p_key: guestDetails().key });
        if (JSON.stringify(next) !== JSON.stringify(ui.join.plan)) {
          ui.join.plan = next;
          render();
        }
      } else if (PAGE === "plans" && db.user && social.ready && !document.querySelector(".reply-form")) {
        const next = await rpc("my_plans");
        if (JSON.stringify(next) !== JSON.stringify(social.plans)) {
          social.plans = next;
          render();
        }
      }
    } catch (e) {} // offline for a moment: the next round tries again
  }, 20000);

  /* run a Supabase change, then reload friends/moments and redraw */
  async function socialChange(run, okMsg, undo) {
    try {
      const { error } = await run();
      if (error) throw error;
      await loadSocial();
      render();
      if (dlg) renderDialog();
      if (okMsg) toast(okMsg, undo);
    } catch (err) {
      toast(err?.message || "Couldn’t do that just now. Please try again.");
    }
  }

  /* after sign-in or on page load: corner, then profile, then friends and moments */
  async function loadEverything(authUser) {
    await loadCorner(authUser);
    try {
      await syncProfile();
      await loadSocial();
      startLive();
    } catch (e) {
      toast("Couldn’t load your friends and plans just now. Try refreshing.");
    }
  }

  /* a brand-new corner: real friends and moments now live in Supabase, so no sample people */
  function seedFor(user) {
    return {
      user,
      profile: { id: "me", display_name: user.name, username: user.username, bio: "" },
      settings: { share_availability: true },
      since: Date.now(),
      friendships: [],
      blocks: [],
      bucket: [],
      notifications: [
        { id: "welcome", body: `Welcome! Your username is @${user.username}. Share it so friends can find you ♡`, created_at: new Date().toISOString(), read_at: null },
      ],
    };
  }


  /* mirrors the shape the original provider gave every page */
  function getData() {
    if (!db.user) return null;
    const blocked = new Set(db.blocks || []);
    const friendships = social.friendships.filter((f) => !blocked.has(f.requester_id) && !blocked.has(f.recipient_id));
    const friendIds = new Set(friendships.filter((f) => f.status === "accepted").map(otherOf));
    const friends = [...friendIds].map((id) => social.profiles[id]).filter(Boolean);
    const fset = new Set(friends.map((f) => f.id));
    return {
      profile: db.profile,
      friends,
      allProfiles: Object.values(social.profiles),
      friendships,
      blocked: [...blocked].map((id) => ({ id, name: social.profiles[id]?.display_name || "Someone" })),
      slots: social.slots.filter((x) => x.user_id === "me" || fset.has(x.user_id)),
      letters: social.letters.filter((l) => l.sender_id === "me" || !blocked.has(l.sender_id)),
      moments: social.moments.filter((m) => m.user_id === "me" || fset.has(m.user_id)),
      plans: social.plans,
      notifications: notificationsFor(friendships, blocked),
    };
  }

  /* notifications aren't stored: they're worked out from friend requests, letters and plans */
  function notificationsFor(friendships, blocked) {
    const name = (id) => social.profiles[id]?.display_name || "A friend";
    const read = new Set(db.readNotifs || []);
    const list = [
      ...friendships.filter((f) => f.status === "pending" && f.recipient_id === "me").map((f) => ({ id: `fr-${f.id}`, body: `${name(f.requester_id)} would love to be friends ♡`, created_at: f.created_at, to: "friends" })),
      ...social.letters.filter((l) => l.recipient_id === "me" && !l.opened_at && !blocked.has(l.sender_id)).map((l) => ({ id: `lt-${l.id}`, body: `A little letter from ${name(l.sender_id)} is waiting 💌`, created_at: l.delivered_at, to: "memories", hash: "letters" })),
      ...social.plans.filter((p) => p.is_owner && p.status !== "cancelled").flatMap((p) =>
        p.replies.filter((r) => !r.host).map((r) => ({ id: `rp-${r.id}-${r.answer}`, body: `${r.name} ${{ going: "is in for", maybe: "might join", no: "can’t make" }[r.answer]} ${p.title}`, created_at: r.updated_at, to: "plans", hash: p.id }))
      ),
      ...social.plans.filter((p) => !p.is_owner && p.status !== "open").map((p) => ({ id: `pl-${p.id}-${p.status}`, body: `${p.title} is ${p.status}`, created_at: p.created_at, to: "plans", hash: p.id })),
      ...(db.notifications || []).filter((n) => !["n1", "n2", "n3"].includes(n.id)), // n1–n3 were old sample ones
    ];
    return list.map((n) => ({ ...n, read_at: n.read_at || (read.has(n.id) ? true : null) })).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  /* overlap of your free time with friends' free time (home "paths might cross") */
  function overlaps(mine, theirs) {
    const out = [];
    mine.forEach((a) => {
      theirs.forEach((b) => {
        const s = Math.max(+new Date(a.starts_at), +new Date(b.starts_at));
        const e = Math.min(+new Date(a.ends_at), +new Date(b.ends_at));
        if (e - s >= 10 * 6e4 && e > Date.now())
          out.push({ user_id: b.user_id, start: s, end: e, minutes: Math.round((e - s) / 6e4), location: b.location || a.location });
      });
    });
    return out.sort((x, y) => x.start - y.start);
  }

  /* ---------- shell ---------- */
  const NAV = [
    { to: "/", page: "home", label: "Home", icon: "house" },
    { to: "/discover", page: "discover", label: "Discover", icon: "compass" },
    { to: "/plans", page: "plans", label: "Plans", icon: "calendar-check" },
    { to: "/memories", page: "memories", label: "Memories", icon: "book-heart" },
  ];

  const brand = () =>
    `<div class="brand"><svg class="brand-mark" viewBox="0 0 44 48" fill="none" aria-hidden="true"><path d="M8 43C8 24 32 28 32 8M36 43C36 24 12 28 12 8" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="4 4"></path><path d="M22 18C10 9 15 1 22 7C29 1 34 9 22 18Z" fill="currentColor"></path></svg><div class="brand-name">CrossPaths</div></div>`;

  function navLink(n, data) {
    const waiting = data && n.page === "memories" && data.letters.some((l) => !l.opened_at && l.recipient_id === "me");
    return `<a href="${href(n.to)}" class="nav-link ${PAGE === n.page ? "active" : ""}"${PAGE === n.page ? ' aria-current="page"' : ""}>${icon(n.icon)}<span>${n.label}</span>${waiting ? '<i class="bell-dot" role="img" aria-label="Letter waiting"></i>' : ""}</a>`;
  }

  function shell(content, data) {
    const helpLink = `<footer class="page-foot"><a class="more-link" href="${href("/help")}">Help</a></footer>`;
    // guests opening an invitation get a plain page: no tabs, no sign-in
    if (PAGE === "join")
      return `<div class="app-shell is-guest"><header class="topbar">${brand()}<span class="guest-tag">Invitation</span></header><main class="page-content" id="main-content" tabindex="-1">${content}${helpLink}</main></div>`;
    const news = data?.notifications.some((n) => !n.read_at);
    const asked = data?.friendships.some((f) => f.status === "pending" && f.recipient_id === "me");
    return `<div class="app-shell">
  <header class="topbar">
    <a href="${href("/")}" class="no-underline text-foreground" aria-label="CrossPaths home">${brand()}</a>
    <div class="topbar-actions">
      ${db.user ? btn({ variant: "ghost", size: "icon", cls: "bell", to: "/friends", attrs: `title="My friends" aria-label="My friends${asked ? " (new request)" : ""}"${PAGE === "friends" ? ' aria-current="page"' : ""}`, html: icon("users") + (asked ? '<span class="bell-dot"></span>' : "") }) : ""}
      ${btn({ variant: "ghost", size: "icon", cls: "bell", to: "/notifications", attrs: `title="Notifications" aria-label="Notifications${news ? " (new)" : ""}"`, html: icon("bell") + (news ? '<span class="bell-dot"></span>' : "") })}
      ${db.user
        ? btn({ variant: "ghost", size: "icon", attrs: 'data-open="profile" aria-label="Your profile"', html: avatar(data?.profile?.display_name) })
        : btn({ variant: "ghost", size: "sm", attrs: 'data-open="auth"', html: `Sign in ${icon("chevron-right")}` })}
    </div>
  </header>
  <main class="page-content" id="main-content" tabindex="-1">${content}${PAGE === "help" ? "" : helpLink}</main>
  <nav class="bottom-nav" aria-label="Main navigation">${NAV.map((n) => navLink(n, data)).join("")}</nav>
</div>`;
  }

  const pageHeader = ({ title, subtitle, action }) =>
    `<div class="greeting"><div><h1 class="page-title">${esc(title).replace(/ ♡$/, "&nbsp;♡")}</h1><p class="page-subtitle">${subtitle}</p></div>${action ?? ""}</div>`;
  const emptyState = ({ title, text, action = "" }) =>
    `<div class="empty-state"><span class="empty-mark">${icon("heart")}</span><h2>${title}</h2><p>${text}</p>${action ? `<div class="empty-action">${action}</div>` : ""}</div>`;
  const section = (title, hint, body, link = "") =>
    `<section class="block"><div class="section-header"><div><h2>${title}</h2>${hint ? `<p class="section-hint">${hint}</p>` : ""}</div>${link}</div>${body}</section>`;
  const tabs = (act, current, items) =>
    `<div class="tabs">${items.map(([id, label]) => `<button type="button" class="tab${id === current ? " selected" : ""}" data-act="${act}" data-id="${id}" aria-pressed="${id === current}">${label}</button>`).join("")}</div>`;
  const signInFirst = (title, text) => emptyState({ title, text, action: btn({ attrs: 'data-open="auth"', html: "Sign in or sign up" }) });

  /* ---------- activities ---------- */
  const ACTIVITIES = window.ACTIVITIES;
  const CATEGORIES = window.CATEGORIES;
  const BENEFITS = window.BENEFITS;
  const SOURCES = window.SOURCES;
  const AREAS = ["Central", "North", "North-East", "East", "West"];
  const { rankActivities, votesFor, recommend } = window.LOGIC;
  const activityById = (id) => ACTIVITIES.find((a) => a.id === id);
  const money = (n) => (Number(n) === 0 ? "Free" : `$${Number.isInteger(Number(n)) ? Number(n) : Number(n).toFixed(2)}`);
  const whenLabel = { weekday: "Weekdays", weekend: "Weekends", any: "Any day" };

  /* what you like, kept in this browser so it works before you have an account */
  // shortcut: preferences stay on one device, move them into the `corners` row if people ask to sync them
  const PREFS_KEY = "crosspaths-prefs";
  let prefs = { interests: [], budget: "", area: "", when: "", explore: true };
  try {
    prefs = { ...prefs, ...JSON.parse(localStorage.getItem(PREFS_KEY)) };
  } catch (e) {}
  const pastCategories = () => [...new Set([...social.moments.filter((m) => m.user_id === "me").map((m) => m.category), ...(db.bucket || []).map((b) => activityById(b.activityId)?.category)].filter(Boolean))];
  const myPicks = () => rankActivities(ACTIVITIES, prefs, pastCategories());

  const costLine = (a) =>
    a.benefit && a.priceAfter < a.price
      ? `<s>${money(a.price)}</s> <strong>${a.priceAfter === 0 ? "$0" : money(a.priceAfter)} est.</strong> with ${esc(BENEFITS[a.benefit].name)}`
      : `<strong>${money(a.price)}</strong>`;
  const activityArt = (a) => `<span class="act-art ${CATEGORIES[a.category].colour}">${icon(CATEGORIES[a.category].icon)}</span>`;
  const activityCard = (a) =>
    `<button type="button" class="act-card" data-open="activity" data-target="${esc(a.id)}">${activityArt(a)}<span class="act-body"><strong>${esc(a.name)}</strong><span class="act-meta">${esc(CATEGORIES[a.category].label)} · ${esc(a.area)}</span><span class="act-cost">${costLine(a)}</span></span>${a.sample || a.sustainable ? `<span class="act-tags">${a.sample ? '<span class="tag">Sample</span>' : ""}${a.sustainable ? `<span class="tag tag-green">${icon("leaf")}Sustainable</span>` : ""}</span>` : ""}</button>`;
  const cardRow = (list) => `<div class="card-row">${list.map(activityCard).join("")}</div>`;

  /* ---------- pages ---------- */
  const EVERYDAY = [
    { title: "Having lunch", icon: "coffee" },
    { title: "Studying", icon: "book-open" },
    { title: "Exercising", icon: "dumbbell" },
    { title: "Running errands", icon: "shopping-bag" },
  ];

  function homePage(data) {
    const first = data?.profile?.display_name?.split(" ")[0];
    const picks = myPicks();
    // each activity shows once: rows lower down skip what's already on the page
    const shown = new Set();
    const row = (list, n) => {
      const fresh = list.filter((a) => !shown.has(a.id)).slice(0, n);
      fresh.forEach((a) => shown.add(a.id));
      return fresh.length ? cardRow(fresh) : "";
    };
    const culture = row(picks.filter((a) => a.benefit === "culturepass"), 5);
    const top = row(picks, 4);
    const cheap = row(picks.filter((a) => a.priceAfter <= 10), 5);
    const good = row(ACTIVITIES.filter((a) => a.sustainable || a.category === "volunteering"), 5);
    const more = (query, label) => `<a class="more-link" href="${href("/discover")}${query}" aria-label="See all: ${label}">See all${icon("chevron-right")}</a>`;
    const upcoming = (data?.plans || []).filter((p) => p.status !== "cancelled" && !isOver(p));
    const next = upcoming.find(isOn) || upcoming[0];
    // with something planned, that comes first. Otherwise, the way in to finding something
    const lead = next
      ? `<h1 class="page-title hello">Hello, ${esc(first)}&nbsp;♡</h1>${nextUp(next)}`
      : `<section class="hero"><img src="${IMG.garden}" alt="" width="1536" height="768"><div class="hero-copy"><h1>${first ? `Hello, ${esc(first)}&nbsp;♡` : "Different paths. New shared experiences."}</h1><p>${first ? "What would you like to do next?" : "Find something good to do, then bring your friends along."}</p>${btn({ to: "/discover", html: `${icon("compass")}Find something to do` })}</div></section>`;
    const others = upcoming.filter((p) => p !== next).slice(0, 2);
    return `${lead}
${others.length ? section("Also coming up", "", `<div class="list-stack">${others.map(planRow).join("")}</div>`, `<a class="more-link" href="${href("/plans")}">All plans${icon("chevron-right")}</a>`) : ""}
${section(
      "I’m already…",
      "Doing something anyway? Let a friend join in.",
      `<div class="everyday">${EVERYDAY.map((e) => `<button type="button" class="everyday-btn" data-open="plan" data-kind="casual" data-target="${e.title}">${icon(e.icon)}${e.title}</button>`).join("")}</div>`
    )}
${top ? section("Picked for you", prefs.interests.length || prefs.budget !== "" || prefs.area || prefs.when ? "Based on what you like." : "Tell us what you like to improve these.", top, `<button type="button" class="more-link" data-open="prefs">${icon("sliders-horizontal")}Tune</button>`) : ""}
${culture ? section("Use your Culture Pass", "Your credits may cover these.", culture, more("?benefit=culturepass", "Culture Pass")) : ""}
${cheap ? section("Free and affordable", "$10 or less, after any benefits.", cheap, more("?budget=10", "free and affordable")) : ""}
${good ? section("Do some good together", "Volunteering and sustainable things.", good, more("?category=volunteering", "volunteering")) : ""}`;
  }

  function nextUp(p) {
    const t = finalOf(p, "time");
    const place = finalOf(p, "place");
    const answers = p.replies.filter((r) => !r.host).length;
    const line = t ? [timeLabel(t), place?.label].filter(Boolean).map(esc).join(" · ") : p.is_owner ? (answers ? `${answers} ${answers === 1 ? "friend has" : "friends have"} answered. Ready when you are.` : "Nobody has answered yet.") : `Waiting for ${esc(p.host)} to confirm.`;
    return `<a class="next-up${t ? " is-confirmed" : ""}" href="${href("/plans")}#${p.id}"><span class="kicker">${t ? "Next up" : "In progress"}</span><h2>${esc(p.title)}</h2><p>${line}</p><span class="${cn(BTN_BASE, BTN_VARIANT.default, BTN_SIZE.default)}">${t ? "See the details" : p.is_owner && answers ? "See what suits everyone" : "See the plan"}</span></a>`;
  }

  const NO_FILTERS = { category: "", budget: "", benefit: "", area: "", when: "" };
  const filters = { ...NO_FILTERS, ...Object.fromEntries([...new URLSearchParams(location.search)].filter(([k]) => k in NO_FILTERS)) };
  // the address remembers the filters, so going back shows the same list
  function keepFilters() {
    const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== ""));
    history.replaceState(history.state, "", location.pathname + (q.size ? "?" + q : ""));
    render();
  }
  const FILTERS = {
    budget: ["You pay", [["", "Any price"], ["0", "Free"], ["10", "Up to $10"], ["20", "Up to $20"], ["50", "Up to $50"]]],
    benefit: ["Benefits", [["", "All"], ["any", "Any benefit"], ...Object.entries(BENEFITS).map(([id, b]) => [id, b.name])]],
    area: ["Where", [["", "Anywhere"], ...AREAS.map((a) => [a, a])]],
    when: ["When", [["", "Any day"], ["weekday", "Weekdays"], ["weekend", "Weekends"]]],
  };
  const filterLabel = (k) => (FILTERS[k][1].find(([v]) => v === filters[k]) || [])[1] || filters[k];
  const passes = (a) =>
    (!filters.category || (filters.category === "sustainable" ? a.sustainable : a.category === filters.category)) &&
    (filters.budget === "" || a.priceAfter <= Number(filters.budget)) &&
    (!filters.benefit || (filters.benefit === "any" ? !!a.benefit : a.benefit === filters.benefit)) &&
    (!filters.area || a.area === filters.area) &&
    (!filters.when || a.when === "any" || a.when === filters.when);

  function discoverPage() {
    const list = myPicks().filter(passes);
    const chip = (id, label, ic) => `<button type="button" class="chip${filters.category === id ? " selected" : ""}" data-act="category" data-id="${id}" aria-pressed="${filters.category === id}">${ic ? icon(ic) : ""}${esc(label)}</button>`;
    const on = Object.entries(FILTERS).filter(([k]) => filters[k] !== "");
    return `${pageHeader({ title: "Discover", subtitle: "Look around freely. No account needed." })}
<div class="chips" role="group" aria-label="Filters and types"><button type="button" class="chip" data-open="filters">${icon("sliders-horizontal")}Filters${on.length ? `<span class="count" aria-label="${on.length} on">${on.length}</span>` : ""}</button>${chip("", "All")}${Object.entries(CATEGORIES).map(([id, c]) => chip(id, c.label, c.icon)).join("")}${chip("sustainable", "Sustainable", "leaf")}</div>
${on.length ? `<div class="on-row">${on.map(([k]) => { const label = filterLabel(k); return `<button type="button" class="chip is-on" data-act="filter-off" data-id="${k}" aria-label="Remove filter: ${esc(label)}">${esc(label)}${icon("x")}</button>`; }).join("")}</div>` : ""}
<div class="result-bar"><p role="status">${list.length} ${list.length === 1 ? "activity" : "activities"}</p>${on.length || filters.category ? '<button type="button" class="more-link" data-act="clear-filters">Clear all</button>' : `<button type="button" class="more-link" data-open="prefs">${icon("sparkles")}Tune my picks</button>`}</div>
${list.length ? `<div class="act-list">${list.map(activityCard).join("")}</div>` : emptyState({ title: "Nothing fits all of that", text: "Try a wider price range or another area.", action: btn({ attrs: 'data-act="clear-filters"', html: "Clear filters" }) })}
<details class="note-card"><summary>Where activities will come from</summary><p>These are proposed sources. None of them is connected to CrossPaths yet, and the activities above are samples.</p><ul>${Object.entries(SOURCES)
      .map(([name, s]) => `<li>${s.link ? `<a href="${esc(s.link)}" target="_blank" rel="noopener">${esc(name)}</a>` : `<strong>${esc(name)}</strong>`}<span>${esc(s.what)}</span></li>`)
      .join("")}</ul></details>`;
  }

  /* ---------- plans ---------- */
  const dayFmt = (d) => dateFmt(d, { weekday: "short", day: "numeric", month: "short" });
  const timeLabel = (o) => `${dayFmt(o.starts_at)}, ${timeFmt(o.starts_at)} – ${timeFmt(o.ends_at)}`;
  const optionLabel = (o) => (o.kind === "time" ? timeLabel(o) : o.label);
  // "join what I'm doing" is happening from the start: there's nothing to vote on or confirm
  const isOn = (p) => p.status === "confirmed" || (p.kind === "casual" && p.status === "open");
  const finalOf = (p, kind) => p.options.find((o) => o.kind === kind && (p.final.includes(o.id) || (p.kind === "casual" && !o.suggested_by)));
  const isOver = (p) => p.options.filter((o) => o.kind === "time" && (p.status !== "confirmed" || p.final.includes(o.id))).every((o) => new Date(o.ends_at) < Date.now());
  const inviteLink = (p) => new URL(href("/join") + "#" + p.token, location.href).href;
  const coming = (p) => p.replies.filter((r) => r.answer !== "no").length;
  function friendsIn(p) {
    const n = (answer) => p.replies.filter((r) => !r.host && r.answer === answer).length;
    const [going, maybe, no] = [n("going"), n("maybe"), n("no")];
    return [going ? `${going} ${going === 1 ? "friend" : "friends"} going` : "", maybe ? `${maybe} maybe` : "", !going && !maybe ? (no ? "No one can make it yet" : "No answers yet") : ""].filter(Boolean).join(", ");
  }
  const ANSWERS = { going: "Going", maybe: "Maybe", no: "Can’t make it" };

  function planRow(p) {
    const t = finalOf(p, "time") || (p.options.filter((o) => o.kind === "time").length === 1 ? p.options.find((o) => o.kind === "time") : null);
    const state = p.status === "confirmed" ? "Confirmed" : isOn(p) ? "It’s on" : p.status === "cancelled" ? "Cancelled" : p.is_owner && p.replies.length > 1 ? "To confirm" : "Open";
    return `<a class="list-row plan-row" href="${href("/plans")}#${p.id}"><div class="list-row-main"><strong>${esc(p.title)}</strong><p>${t ? timeLabel(t) : "Time still being decided"}</p><p>${p.is_owner ? "You’re hosting" : `${esc(p.host)} is hosting`} · ${friendsIn(p)}</p></div><span class="tag${isOn(p) ? " tag-green" : ""}">${state}</span>${icon("chevron-right")}</a>`;
  }

  function costOf(o, casual) {
    const a = o.activity_id && activityById(o.activity_id);
    if (a && a.benefit && Number(o.cost) === a.price) return costLine(a);
    if (o.cost == null && casual) return "";
    return o.cost == null ? "Cost not given" : `<strong>${money(o.cost)}</strong>${Number(o.cost) ? " each" : ""}`;
  }
  const optionMeta = (o, casual) =>
    [o.kind === "activity" ? costOf(o, casual) : "", o.area ? esc(o.area) : "", o.suggested_by ? `Suggested by ${esc(o.suggested_by)}` : ""].filter(Boolean).join(" · ");
  const KINDS = [
    ["activity", "What", "sparkles"],
    ["time", "When", "clock"],
    ["place", "Where", "map-pin"],
  ];

  /* one line per kind, used for the recommendation and for the confirmed plan */
  const arrangement = (picked, why = () => "", casual = false) =>
    KINDS.filter(([k]) => picked[k])
      .map(([k, , ic]) => `<li>${icon(ic)}<div><strong>${esc(optionLabel(picked[k]))}</strong><p>${[optionMeta(picked[k], casual), why(k, picked[k])].filter(Boolean).join(" · ")}</p></div></li>`)
      .join("");

  function resultsBlock(p) {
    const total = coming(p);
    if (isOn(p)) {
      const a = finalOf(p, "activity");
      const link = a && activityById(a.activity_id);
      return `<section class="plan-card is-confirmed"><svg class="cross${ui.celebrate === p.id ? " play" : ""}" viewBox="0 0 44 48" fill="none" aria-hidden="true"><path class="path" d="M8 43C8 24 32 28 32 8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"></path><path class="path" d="M36 43C36 24 12 28 12 8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"></path><path class="heart" d="M22 18C10 9 15 1 22 7C29 1 34 9 22 18Z" fill="currentColor"></path></svg><h2>It’s happening</h2><p class="next-step">Put it in your calendar and you’re set.</p><ul class="arrangement">${arrangement(Object.fromEntries(KINDS.map(([k]) => [k, finalOf(p, k)])), undefined, p.kind === "casual")}</ul>
<div class="btn-stack">${btn({ attrs: `data-act="calendar" data-id="${p.id}"`, html: `${icon("calendar-plus")}Add to my calendar` })}<a class="${cn(BTN_BASE, BTN_VARIANT.outline, BTN_SIZE.default)}" href="${esc(googleCalendar(p))}" target="_blank" rel="noopener">Open in Google Calendar</a>${link && officialLink(link) ? `<a class="more-link" href="${esc(officialLink(link))}" target="_blank" rel="noopener">Official site${icon("external-link")}</a>` : ""}</div></section>`;
    }
    const best = recommend(p, Date.now());
    const why = (k, o) => {
      const v = votesFor(p, o);
      const bits = [`${v} of ${total} ${k === "time" ? "can make it" : "like it"}`];
      if (o.over) bits.push("over budget for some");
      if (o.near) bits.push(`near ${o.near} of you`);
      if (k === "place" && o.area && best.activity?.area && o.area !== best.activity.area) bits.push(`not in the same area as ${esc(best.activity.label)}`);
      return bits.join(" · ");
    };
    const recommended =
      p.replies.length > 1
        ? `<section class="plan-card is-best"><h2>${icon("sparkles")}Suits the group best</h2><ul class="arrangement">${arrangement(best, why)}</ul><p class="small-print">Worked out from everyone’s votes, budgets and areas. Nobody’s budget is shown.</p></section>`
        : `<p class="quiet-note">A recommendation appears here once a friend answers.</p>`;
    const all = KINDS.map(([k, label]) => {
      const list = p.options.filter((o) => o.kind === k);
      if (!list.length) return "";
      return `<h3 class="vote-title">${label}</h3>${list
        .map((o) => {
          const v = votesFor(p, o);
          return `<div class="vote"><div class="vote-main"><strong>${esc(optionLabel(o))}</strong><p>${optionMeta(o)}</p></div><span>${v} of ${total}</span><i style="width:${total ? Math.round((v / total) * 100) : 0}%"></i></div>`;
        })
        .join("")}`;
    }).join("");
    return `${recommended}<details class="note-card" open><summary>All the votes</summary><p>Out of ${total}: the host${p.replies.some((r) => !r.host && r.answer !== "no") ? `, ${friendsIn(p)}` : ""}.</p>${all}</details>`;
  }

  const repliesBlock = (p) =>
    `<section class="block"><h2 class="sub-heading">Who’s answered</h2><div class="people">${p.replies
      .map((r) => `<div class="person">${avatar(r.name, r.answer === "no" ? "pink" : r.answer === "maybe" ? "sky" : "mint")}<span><strong>${esc(r.name)}${r.me ? " (you)" : ""}</strong><small>${r.host ? "Host" : ANSWERS[r.answer]}</small></span></div>`)
      .join("")}</div></section>`;

  function replyForm(p) {
    const me = p.replies.find((r) => r.me);
    const last = guestDetails();
    const checked = (v) => (v ? " checked" : "");
    const ask = p.status === "open" && p.kind === "group";
    const deals = [...new Set(p.options.map((o) => o.benefit).filter((b) => BENEFITS[b]))];
    return `<form class="modal-form reply-form" data-form="reply" data-id="${p.token}">
${field("Your name", `name="name" required maxlength="60" autocomplete="given-name" value="${esc(me?.name || db.profile?.display_name || last.name || "")}"`)}
<fieldset class="answers"><legend>Are you in?</legend>${Object.entries(ANSWERS).map(([v, t]) => `<label class="pill"><input type="radio" name="answer" value="${v}" required${checked(me?.answer === v)}><span>${t}</span></label>`).join("")}</fieldset>
${ask
      ? `<div class="when-in">${KINDS.map(([k, label]) => {
          const list = p.options.filter((o) => o.kind === k);
          return list.length
            ? `<fieldset class="ticks"><legend>${{ activity: "Which would you enjoy?", time: "When are you free?", place: "Where works for you?" }[k]} <small>Tick all that work</small></legend>${list.map((o) => `<label class="tick-row"><input type="checkbox" name="votes" value="${o.id}"${checked(me?.votes.includes(o.id))}><span><strong>${esc(optionLabel(o))}</strong><small>${optionMeta(o)}</small></span></label>`).join("")}</fieldset>`
            : "";
        }).join("")}
<div class="form-row"><label class="form-field"><span>Comfortable spending</span><select name="budget">${[["", "Not saying"], ["0", "Free only"], ["10", "Up to $10"], ["20", "Up to $20"], ["50", "Up to $50"]].map(([v, t]) => `<option value="${v}"${p.mine?.budget != null && String(Number(p.mine.budget)) === v ? " selected" : ""}>${t}</option>`).join("")}</select></label>
<label class="form-field"><span>Coming from</span><select name="area"><option value="">Not saying</option>${AREAS.map((a) => `<option${p.mine?.area === a ? " selected" : ""}>${a}</option>`).join("")}</select></label></div>
${deals.length ? `<fieldset class="answers wrap"><legend>Do you have ${deals.length > 1 ? "any of these" : "this"}? <small>It can lower your price</small></legend>${deals.map((b) => `<label class="pill"><input type="checkbox" name="benefits" value="${esc(b)}"${checked(p.mine?.benefits?.includes(b))}><span>${esc(BENEFITS[b].name)}</span></label>`).join("")}</fieldset>` : ""}
<p class="small-print">These are optional. They only help pick something fair, and are never shown next to your name.</p></div>`
      : ""}
<p role="alert" class="form-error" hidden></p>
<div class="sheet-foot">${btn({ type: "submit", cls: "h-11", html: me ? "Update my answer" : "Send my answer" })}</div>
</form>`;
  }

  const suggestForm = (p) =>
    p.status === "open" && p.kind === "group"
      ? `<details class="note-card"><summary>Suggest something else</summary><form class="modal-form" data-form="suggest" data-id="${p.token}">
<label class="form-field"><span>I’d like to suggest</span><select name="kind" data-suggest><option value="time">Another time</option><option value="activity">Another activity</option><option value="place">Another place</option></select></label>
<div data-for="time">${field("When", 'name="start" type="datetime-local"')}${durationField}</div>
<div data-for="label" hidden>${field("Your idea", 'name="label" maxlength="120"')}</div>
<p role="alert" class="form-error" hidden></p>${btn({ type: "submit", variant: "secondary", cls: "h-11", html: "Add my suggestion" })}</form></details>`
      : "";
  const durationField = `<label class="form-field"><span>For about</span><select name="hours"><option value="1">1 hour</option><option value="2" selected>2 hours</option><option value="3">3 hours</option><option value="5">Half a day</option></select></label>`;

  const planTitle = (p, by) => `<div class="plan-head"><h1 class="page-title">${esc(p.title)}</h1><p class="page-subtitle">${by}</p>${p.note ? `<p class="plan-note">${esc(p.note)}</p>` : ""}${abroad()}</div>`;

  /* what a friend sees, in the app or in their browser */
  function friendView(p) {
    const me = p.replies.find((r) => r.me);
    const head = planTitle(p, p.kind === "casual" ? `${esc(p.host)} is doing this anyway. Come along if you like.` : `${p.status === "confirmed" ? `${esc(p.host)}’s plan is confirmed.` : `${esc(p.host)} would like to do this with you.`}`);
    if (p.status === "cancelled") return `${head}${emptyState({ title: "This one was called off", text: `${esc(p.host)} cancelled the plan. No answer needed.` })}`;
    const asking = !me || ui.editReply;
    return `${head}${!asking ? `<div class="answered" role="status">${icon("check")}<span>You said <strong>${ANSWERS[me.answer].toLowerCase()}</strong></span><button type="button" class="more-link" data-act="edit-reply">Change</button></div>` : ""}
${!asking || isOn(p) ? resultsBlock(p) : ""}
${asking ? replyForm(p) : suggestForm(p)}
${repliesBlock(p)}`;
  }

  /* where a plan has got to */
  function steps(p) {
    const answers = p.replies.filter((r) => !r.host).length;
    const at = p.status === "confirmed" ? 3 : answers ? 2 : 1;
    return `<ol class="steps">${["Invite", "Answers", "Confirmed"].map((label, i) => `<li class="${i + 1 < at || at === 3 ? "done" : i + 1 === at ? "now" : ""}"${i + 1 === at ? ' aria-current="step"' : ""}><i>${i + 1 < at || at === 3 ? icon("check") : i + 1}</i>${label}</li>`).join("")}</ol>`;
  }

  function hostView(p) {
    const open = p.status === "open";
    const answers = p.replies.filter((r) => !r.host).length;
    const invite = (main) => btn({ variant: main ? "default" : "outline", cls: main ? "" : "square", attrs: `data-open="share" data-target="${p.id}" aria-label="Invite friends"`, html: `${icon("share-2")}${main ? "Invite friends" : ""}` });
    const casual = p.kind === "casual";
    const confirm = (main) => btn({ variant: main ? "default" : "outline", attrs: `data-open="confirm" data-target="${p.id}"`, html: `${icon("check")}Confirm the plan` });
    return `${planTitle(p, "You’re hosting")}
${open ? `<section class="status-card"><h2>${answers ? (casual ? friendsIn(p) : `${answers} ${answers === 1 ? "friend has" : "friends have"} answered`) : casual ? "Send the link so friends can join" : "Send the link to get answers"}</h2><p>${!answers ? "Friends can answer in their browser, without the app." : casual ? "Nothing to confirm. It’s on either way." : `${friendsIn(p)}. Confirm now, or wait for more people.`}</p>${casual ? "" : steps(p)}</section>` : ""}
${p.status === "cancelled" ? emptyState({ title: "Cancelled", text: "Anyone who opens the link will see that it’s off." }) : answers || isOn(p) ? resultsBlock(p) : ""}
${p.status === "confirmed" || answers ? repliesBlock(p) : ""}
${open ? `<div class="action-bar">${answers && !casual ? invite(false) + confirm(true) : invite(true)}</div>` : ""}
<div class="plan-foot">${p.status === "confirmed" ? btn({ variant: "outline", size: "sm", attrs: `data-open="share" data-target="${p.id}"`, html: "Share link" }) : ""}${open && !answers && !casual ? btn({ variant: "ghost", size: "sm", attrs: `data-open="confirm" data-target="${p.id}"`, html: "Confirm anyway" }) : ""}${open ? "" : btn({ variant: "ghost", size: "sm", attrs: `data-act="plan-open" data-id="${p.id}"`, html: "Reopen" })}${p.status !== "cancelled" ? btn({ variant: "ghost", size: "sm", attrs: `data-act="plan-cancelled" data-id="${p.id}"`, html: "Cancel plan" }) : ""}${btn({ variant: "ghost", size: "sm", attrs: `data-act="plan-remove" data-id="${p.id}"`, html: `${icon("trash-2")}Delete` })}</div>`;
  }

  function plansPage(data) {
    const back = `<a class="more-link back" href="#">${icon("chevron-left")}All plans</a>`;
    const id = location.hash.slice(1);
    if (data && id && id !== "free") {
      const p = data.plans.find((x) => x.id === id);
      if (p) return back + (p.is_owner ? hostView(p) : friendView(p)) + (isOn(p) && isOver(p) ? `<div class="btn-stack">${btn({ variant: "secondary", attrs: `data-open="moment" data-target="${p.id}"`, html: `${icon("camera")}Save the memory` })}</div>` : "");
      return back + (social.ready ? emptyState({ title: "That plan isn’t here", text: "It may have been deleted by its host." }) : loading);
    }
    const free = id === "free";
    const head = pageHeader({
      title: "Plans",
      subtitle: "Share a link. Friends answer in their browser, without the app.",
      action: free ? "" : btn({ attrs: 'data-open="plan"', html: `${icon("plus")}Make a plan` }),
    }) + `<div class="tabs"><a class="tab${free ? "" : " selected"}" href="#">My plans</a><a class="tab${free ? " selected" : ""}" href="#free">Free time</a></div>`;
    if (free) return head + freeTime(data);
    if (!data) return head + signInFirst("Plans live here", "You need an account to make a plan. The friends you invite don’t.");
    if (!social.ready) return head + loading;
    const live = data.plans.filter((p) => p.status !== "cancelled" && !isOver(p));
    const done = data.plans.filter((p) => !live.includes(p));
    return `${head}${live.length ? `<div class="list-stack">${live.map(planRow).join("")}</div>` : emptyState({ title: "Nothing planned yet", text: "Pick an activity, or invite someone to what you’re already doing.", action: btn({ to: "/discover", html: `${icon("compass")}Find something to do` }) })}
${done.length ? `<h2 class="sub-heading">Past and cancelled</h2><div class="list-stack">${done.map(planRow).join("")}</div>` : ""}`;
  }
  const loading = '<div class="skeleton" role="status" aria-label="Loading"><i></i><i></i><i></i></div>';

  /* someone opened an invitation link */
  function joinPage() {
    const j = ui.join;
    if (j.error) return emptyState({ title: "Couldn’t open the invitation", text: esc(j.error), action: btn({ attrs: 'data-act="join-retry"', html: "Try again" }) });
    if (!j.loaded) return loading;
    if (!j.plan) return emptyState({ title: "This invitation isn’t here", text: "The link may be incomplete, or the host deleted the plan. Ask them to send it again." });
    const answered = j.plan.replies.some((r) => r.me) && !ui.editReply;
    // only offered once they have used it
    return `${friendView(j.plan)}${answered ? `<aside class="try-app"><h2>Want to plan the next one?</h2><p>CrossPaths helps you find affordable things to do and get your friends together. It’s optional, and your answer is already saved.</p>${btn({ variant: "secondary", to: "/discover", html: "Look around" })}</aside>` : ""}`;
  }

  /* ---------- free time ---------- */
  function freeTime(data) {
    const t = new Date();
    const days = Array.from({ length: 7 }, (_, n) => new Date(+fromInput(ymd(t)) + (ui.weekOffset * 7 + n) * 864e5));
    const day = days.find((d) => ymd(d) === ui.day) || days[0];
    const allMine = data ? data.slots.filter((s) => s.user_id === "me") : [];
    const allTheirs = data ? data.slots.filter((s) => s.user_id !== "me" && new Date(s.ends_at) > Date.now()) : [];
    const on = (list, d) => list.filter((s) => ymd(s.starts_at) === ymd(d)).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
    const theirs = on(allTheirs, day);
    const mine = on(allMine, day);
    const weekLabel = ui.weekOffset === 0 ? "This week" : ui.weekOffset === 1 ? "Next week" : `${dateFmt(days[0], { day: "numeric", month: "short" })} – ${dateFmt(days[6], { day: "numeric", month: "short" })}`;
    const friendName = (id) => data?.friends.find((f) => f.id === id)?.display_name || "A friend";
    const row = (s, name, end) => `<div class="list-row"><div class="list-row-main"><strong>${name}${timeFmt(s.starts_at)} – ${timeFmt(s.ends_at)}</strong><p>${esc(s.location || "Anywhere")}${s.user_id === "me" && !s.visible ? " · Only you can see this" : ""}</p></div>${end}</div>`;
    return `<p class="quiet-note">Optional. Add times you’re free and CrossPaths suggests them when you make a plan.</p>
<div class="week-nav">${btn({ size: "icon", variant: "ghost", attrs: `data-act="week" data-id="-1" aria-label="Previous week"${ui.weekOffset === 0 ? " disabled" : ""}`, html: icon("chevron-left") })}<strong>${weekLabel}</strong>${btn({ size: "icon", variant: "ghost", attrs: 'data-act="week" data-id="1" aria-label="Next week"', html: icon("chevron-right") })}</div>
<div class="week-strip">${days.map((d) => `<button type="button" class="week-day${d === day ? " selected" : ""}${ymd(d) === ymd(t) ? " is-today" : ""}" data-act="pick-day" data-id="${ymd(d)}" aria-pressed="${d === day}">${dateFmt(d, { weekday: "short" })}<strong>${Number(ymd(d).slice(8))}</strong><span class="day-dots">${on(allMine, d).length ? '<i class="dot-me" role="img" aria-label="You’re free"></i>' : ""}${on(allTheirs, d).length ? '<i class="dot-friend" role="img" aria-label="A friend is free"></i>' : ""}</span></button>`).join("")}</div>
<p class="quiet-note day-legend"><i class="dot-me"></i> You’re free <i class="dot-friend"></i> A friend is free</p>
<h2 class="sub-heading">${dateFmt(day, { weekday: "long", day: "numeric", month: "short" })}</h2>
<div class="list-stack">${mine.map((s) => row(s, "You · ", btn({ size: "icon", variant: "ghost", attrs: `data-act="slot-delete" data-id="${s.id}" aria-label="Remove free time"`, html: icon("trash-2") }))).join("")}${theirs.map((s) => row(s, `${esc(friendName(s.user_id))} · `, btn({ size: "sm", variant: "outline", attrs: `data-open="plan" data-start="${localInput(s.starts_at)}"`, html: "Plan" }))).join("")}</div>
${mine.length || theirs.length ? "" : '<p class="quiet-note">No free time added for this day.</p>'}
<div class="btn-stack">${btn({ variant: "secondary", attrs: `data-open="availability" data-start="${ymd(day)}"`, html: `${icon("plus")}Add free time` })}</div>
${data ? friendsNote(data, "free time") : ""}
<div class="note-card is-flat"><strong>Calendar sync <span class="tag">Proposed</span></strong><p>Reading your free time from Google, Outlook or Apple Calendar isn’t built yet. Confirmed plans can already be added to any of them.</p></div>`;
  }

  /* ---------- memories: the Friendship Passport ---------- */
  const ui = { fresh: new Set(), mailTab: "Inbox", weekOffset: 0, day: "", editReply: false, join: { loaded: false, plan: null, error: "" } };

  function memoriesPage(data) {
    const tab = ["letters", "bucket"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "scrapbook";
    const head = pageHeader({ title: "Memories", subtitle: "Your Friendship Passport: memories, not metrics. Nothing here is scored." });
    const nav = `<div class="tabs">${[["scrapbook", "Scrapbook"], ["letters", "Letters"], ["bucket", "Bucket list"]].map(([id, label]) => `<a class="tab${tab === id ? " selected" : ""}" href="#${id}">${label}</a>`).join("")}</div>`;
    if (!data) return head + nav + signInFirst("Keep what you did together", "Photos, letters, time capsules and things you still want to do. All optional.");
    if (!social.ready) return head + nav + loading;
    return head + nav + { scrapbook, letters: lettersTab, bucket: bucketTab }[tab](data);
  }

  /* letters, shared memories and shared free time all need friends, so say where to find them */
  const friendsNote = (data, what) =>
    `<p class="quiet-note friends-note">${data.friends.length ? `You can share ${what} with friends you’ve added.` : `Sharing ${what} needs a friend on CrossPaths.`} <a class="more-link" href="${href("/friends")}">${data.friends.length ? "My friends" : "Find a friend"}${icon("chevron-right")}</a></p>`;

  function scrapbook(data) {
    const cats = pastCategories();
    const ideas = cats.length ? ACTIVITIES.filter((a) => cats.includes(a.category)).slice(0, 5) : [];
    const add = btn({ attrs: 'data-open="moment"', html: `${icon("camera")}Add a memory` });
    return `${data.moments.length
      ? `<div class="btn-stack">${add}</div><div class="photo-grid">${data.moments
          .map((t) => {
            const by = t.user_id === "me" ? "You" : data.friends.find((f) => f.id === t.user_id)?.display_name || "A friend";
            return `<article class="polaroid">${t.image ? `<img src="${esc(t.image)}" width="500" height="500" loading="lazy" alt="Photo from ${esc(by)}">` : `<div class="moment-colour mint-bg">${icon(CATEGORIES[t.category]?.icon || "heart")}</div>`}<p class="polaroid-caption">${esc(t.caption)}</p>${t.place ? `<p class="polaroid-place">${icon("map-pin")}${esc(t.place)}</p>` : ""}<div class="polaroid-meta"><span>${esc(by)} · ${dateFmt(t.created_at, { day: "numeric", month: "short", year: "numeric" })}</span>${t.user_id === "me" ? `<button type="button" class="tiny-btn" data-act="moment-delete" data-id="${t.id}" aria-label="Delete this memory">${icon("trash-2")}</button>` : ""}</div></article>`;
          })
          .join("")}</div>`
      : emptyState({ title: "Your first page is blank", text: "After you’ve done something together, keep a photo or a line about it here.", action: add })}
${friendsNote(data, "memories")}
${ideas.length ? section("More like what you’ve enjoyed", "", cardRow(ideas)) : ""}`;
  }

  function lettersTab(data) {
    const box = ui.mailTab;
    const list = data.letters.filter((l) => (box === "Sent" ? l.sender_id === "me" : l.recipient_id === "me" && (box !== "Saved" || l.saved)));
    const isCapsule = (l) => new Date(l.delivered_at) - new Date(l.created_at) > 6e4;
    const state = (l) => {
      const due = dateFmt(l.delivered_at, { day: "numeric", month: "short", year: "numeric" });
      if (new Date(l.delivered_at) > Date.now()) return `Opens ${due}`;
      return l.opened_at ? "Opened" : "Sealed";
    };
    return `<div class="btn-pair">${btn({ attrs: 'data-open="letter"', html: `${icon("mail")}Write a letter` })}${btn({ variant: "secondary", attrs: 'data-open="capsule"', html: `${icon("hourglass")}Time capsule` })}</div>
${tabs("mail-tab", box, [["Inbox", "Inbox"], ["Sent", "Sent"], ["Saved", "Saved"]])}
${list.length
      ? `<div class="letter-grid">${list
          .map((l) =>
            btn({
              variant: "ghost",
              cls: `letter-card h-auto flex-col whitespace-normal stationery-${paper(l.stationery)}`,
              attrs: `data-act="letter-open" data-id="${l.id}"`,
              html: `<div class="envelope">${icon(isCapsule(l) ? "hourglass" : "heart")}</div><strong class="letter-title">${esc(l.title)}</strong><p>${state(l)}</p>${l.open_when ? `<p>Open when ${esc(l.open_when)}</p>` : ""}`,
            })
          )
          .join("")}</div>`
      : emptyState({ title: box === "Saved" ? "Nothing saved yet" : box === "Sent" ? "Nothing sent yet" : "No letters yet", text: "A letter arrives straight away. A time capsule stays hidden until the day you choose." })}
${friendsNote(data, "letters")}`;
  }

  function bucketTab() {
    const list = db.bucket || [];
    return `<form class="add-line" data-form="bucket"><input name="text" maxlength="120" required placeholder="Something to do one day" aria-label="Add to your bucket list">${btn({ type: "submit", html: `${icon("plus")}Add` })}</form>
${list.length
      ? `<div class="list-stack">${list
          .map((b) => `<div class="list-row bucket${b.done ? " is-done" : ""}"><label class="bucket-main"><input type="checkbox" data-act="bucket-done" data-id="${esc(b.id)}"${b.done ? " checked" : ""}><span>${esc(b.text)}</span></label>${b.done ? "" : btn({ size: "sm", variant: "outline", attrs: `data-open="plan" data-target="${esc(b.activityId || b.text)}"`, html: "Plan it" })}${btn({ size: "icon", variant: "ghost", attrs: `data-act="bucket-remove" data-id="${esc(b.id)}" aria-label="Remove ${esc(b.text)}"`, html: icon("trash-2") })}</div>`)
          .join("")}</div>`
      : emptyState({ title: "One day we should…", text: "Save activities from Discover, or write your own. Turn any of them into a plan.", action: btn({ to: "/discover", html: `${icon("compass")}Look for ideas` }) })}`;
  }

  function friendsPage(data) {
    const header = pageHeader({
      title: "My friends",
      subtitle: db.user ? `Your username is @${esc(db.profile.username)}. Friends here can share memories, letters and free time.` : "Friends here can share memories, letters and free time.",
      action: btn({ attrs: 'data-open="friends"', html: `${icon("user-plus")}Add a friend` }),
    });
    if (!db.user)
      return header + signInFirst("Sign in to see your friends", "You don’t need friends here to make a plan. A link is enough.");
    if (!social.ready) return header + loading;
    const other = (f) => (f.requester_id === "me" ? f.recipient_id : f.requester_id);
    const nameOf = (id) => data.allProfiles.find((p) => p.id === id)?.display_name;
    const pending = data.friendships.filter((f) => f.status === "pending");
    return `${header}${pending.length ? `<h2 class="sub-heading">Friend requests</h2>` : ""}<div class="list-stack mb-8">${pending
      .map(
        (t) => `<div class="list-row">${avatar(nameOf(other(t)))}<div class="list-row-main"><strong>${esc(nameOf(other(t)))}</strong><p>${t.requester_id === "me" ? "Your invitation is on its way" : "Sent you a friendship invitation"}</p></div>${
          t.recipient_id === "me"
            ? btn({ size: "sm", attrs: `data-act="friend-accept" data-id="${t.id}"`, html: `${icon("check")}Accept` }) +
              btn({ size: "sm", variant: "ghost", attrs: `data-act="friend-decline" data-id="${t.id}"`, html: "Decline" })
            : btn({ size: "sm", variant: "ghost", attrs: `data-act="friend-cancel" data-id="${t.id}"`, html: "Cancel" })
        }</div>`
      )
      .join("")}</div>
${data.friends.length
      ? `<div class="list-stack">${data.friends
          .map(
            (t) => `<div class="list-row">${avatar(t.display_name)}<div class="list-row-main"><strong>${esc(t.display_name)}</strong><p>@${esc(t.username)} · ${esc(t.bio || "A favourite person ♡")}</p></div>
${btn({ variant: "outline", size: "sm", attrs: `data-open="letter" data-target="${t.id}" aria-label="Write a letter to ${esc(t.display_name)}"`, html: `${icon("mail")}Letter` })}
<details class="friend-more"><summary aria-label="More for ${esc(t.display_name)}">More</summary><div>${btn({ variant: "outline", size: "sm", attrs: `data-act="friend-remove" data-id="${t.id}"`, html: `${icon("trash-2")}Remove friend` })}${btn({ variant: "outline", size: "sm", attrs: `data-act="friend-block" data-id="${t.id}"`, html: `${icon("shield-ban")}Block` })}</div></details></div>`
          )
          .join("")}</div>`
      : emptyState({ title: "Your circle starts here", text: "Share your username with someone you love, or find them with theirs.", action: btn({ attrs: 'data-open="friends"', html: `${icon("user-plus")}Find a friend` }) })}
${data.blocked.length ? `<h2 class="sub-heading">Blocked</h2><p class="quiet-note">They can’t share anything with you, and you won’t see them in search.</p><div class="list-stack">${data.blocked.map((b) => `<div class="list-row"><div class="list-row-main"><strong>${esc(b.name)}</strong></div>${btn({ variant: "outline", size: "sm", attrs: `data-act="friend-unblock" data-id="${esc(b.id)}" aria-label="Unblock ${esc(b.name)}"`, html: "Unblock" })}</div>`).join("")}</div>` : ""}`;
  }

  function notificationsPage(data) {
    const header = pageHeader({ title: "Notifications", subtitle: "Answers to your plans, letters and friend requests." });
    if (db.user && !social.ready) return header + loading;
    if (!data?.notifications.length) return header + emptyState({ title: "All quiet", text: "Nothing to catch up on." });
    return `${header}<div class="list-stack">${data.notifications
      .map((t) => {
        const inside = `<div class="list-row-main"><strong>${esc(t.body)}</strong><p>${dayFmt(t.created_at)}, ${timeFmt(t.created_at)}</p></div>${!t.read_at || ui.fresh.has(t.id) ? '<span class="tag">New</span>' : ""}`;
        return t.to ? `<a class="list-row plan-row" href="${href("/" + t.to)}${t.hash ? "#" + esc(t.hash) : ""}">${inside}${icon("chevron-right")}</a>` : `<div class="list-row plan-row">${inside}</div>`;
      })
      .join("")}</div>`;
  }

  /* opening the list, or the plan a notification is about, clears the dot. "New" stays until you leave */
  function markSeen(data) {
    if (!data || !social.ready) return;
    const plan = PAGE === "plans" && location.hash.slice(1);
    const seen = data.notifications.filter((n) => !n.read_at && (PAGE === "notifications" || (plan && n.hash === plan)));
    if (!seen.length) return;
    seen.forEach((n) => {
      ui.fresh.add(n.id);
      const own = (db.notifications || []).find((x) => x.id === n.id);
      if (own) own.read_at = new Date().toISOString();
    });
    db.readNotifs = [...(db.readNotifs || []), ...seen.map((n) => n.id)].slice(-300);
    save();
    setTimeout(render);
  }

  // an email address or link people can use to reach your group. "" = the help page leaves that line out
  const CONTACT = "";
  function helpPage() {
    const qa = [
      ["How do I plan something with friends?", "Open an activity in Discover and choose “Plan this with friends”, or go to Plans and choose “Make a plan”. Offer a few times and places, then send the link on WhatsApp or Telegram."],
      ["Do my friends need the app?", "No. They open the link in their browser, answer and vote. Only the person making the plan needs an account."],
      ["How does it work out what suits the group?", "It looks at the votes first, then whether something is over anyone’s budget, how close it is, and the price. If you say you have a benefit such as SG Culture Pass, your lower price is used for you. Nobody’s budget is shown to anyone. The host makes the final choice."],
      ["What does “Join what I’m doing” mean?", "It’s for things you’re doing anyway, like lunch or studying. There’s no voting. Friends just say whether they’re coming."],
      ["Can I change my answer?", "Yes. Open the same link on the same phone and choose “Change”."],
      ["What’s the difference between a letter and a time capsule?", "A letter arrives straight away. A time capsule stays hidden from your friend until the day you choose. Both need your friend to have an account."],
      ["Who can see my memories?", "Only you and the friends you tick when you add one."],
      ["Are the activities real?", "Not yet. Anything labelled “Sample” is made up, including its price. Check the official site before going anywhere."],
      ["Can I undo a block?", "Yes. Open My friends. Everyone you’ve blocked is listed at the bottom, with an Unblock button."],
    ];
    return `${pageHeader({ title: "Help", subtitle: "Short answers to common questions." })}${qa.map(([q, a]) => `<details class="note-card"><summary>${q}</summary><p>${a}</p></details>`).join("")}${CONTACT ? `<p class="quiet-note friends-note">Still stuck? <a class="more-link" href="${esc(CONTACT.includes("@") ? "mailto:" + CONTACT : CONTACT)}">Contact us</a></p>` : ""}`;
  }

  const PAGES = { help: helpPage, home: homePage, discover: discoverPage, plans: plansPage, memories: memoriesPage, friends: friendsPage, notifications: notificationsPage, join: joinPage };

  /* ---------- pop-ups that work without an account ---------- */
  const officialLink = (a) => a.link || SOURCES[a.source]?.link || "";
  const OPEN_DIALOGS = {
    activity(d) {
      const a = activityById(d.target);
      if (!a) return null;
      const b = BENEFITS[a.benefit];
      const saved = (db.bucket || []).some((x) => x.activityId === a.id);
      const link = officialLink(a);
      return {
        title: a.name,
        desc: `${CATEGORIES[a.category].label} · ${a.area} · ${whenLabel[a.when]}`,
        inner: `<div class="act-detail"><div class="act-banner ${CATEGORIES[a.category].colour}">${icon(CATEGORIES[a.category].icon)}</div>
<p style="margin-top:16px">${esc(a.about)}</p>
<div class="big-price"><span>You’d pay about</span><strong>${a.priceAfter === 0 && b ? "$0" : money(a.priceAfter)}</strong></div>
${b ? `<p class="cost-how">$${a.price} normally, −$${a.price - a.priceAfter} with ${esc(b.name)}. ${esc(b.who)}</p>` : ""}
${a.sample ? `<p class="small-print">Sample listing. The details${b ? ", price and benefit" : " and price"} are made up.</p>` : ""}
${link ? `<a class="more-link" href="${esc(link)}" target="_blank" rel="noopener">${esc(a.source)} official site${icon("external-link")}</a>` : ""}</div>
<div class="sheet-foot">${btn({ variant: "outline", cls: "square", attrs: `data-act="bucket-save" data-id="${esc(a.id)}" aria-label="${saved ? "On your bucket list" : "Save to bucket list"}" title="${saved ? "On your bucket list" : "Save to bucket list"}"${saved ? " disabled" : ""}`, html: icon(saved ? "check" : "bookmark") })}${btn({ attrs: `data-open="plan" data-target="${esc(a.id)}"`, html: `${icon("calendar-plus")}Plan this with friends` })}</div>`,
      };
    },
    filters() {
      return {
        title: "Filters",
        desc: "The list updates as you tap.",
        inner: `<form class="modal-form" data-form="filters">${Object.entries(FILTERS)
          .map(([name, [label, options]], i) => {
            const pills = `<fieldset class="answers wrap"><legend${i ? ' class="sr-only"' : ""}>${label}</legend>${options.map(([v, t]) => `<label class="pill"><input type="radio" name="${name}" value="${v}" autocomplete="off"${filters[name] === v ? " checked" : ""}><span>${esc(t)}</span></label>`).join("")}</fieldset>`;
            return i ? `<details class="note-card filter-group"${filters[name] !== "" ? " open" : ""}><summary>${label}<span data-now="${name}">${esc(filterLabel(name))}</span></summary>${pills}</details>` : pills;
          })
          .join("")}<div class="sheet-foot">${btn({ type: "submit", html: showCount() })}</div></form>`,
      };
    },
    prefs() {
      const pick = (name, label, options) => `<label class="form-field"><span>${label}</span><select name="${name}">${options.map(([v, t]) => `<option value="${v}"${prefs[name] === v ? " selected" : ""}>${t}</option>`).join("")}</select></label>`;
      return {
        title: "What do you like?",
        desc: "All optional, and kept on this device.",
        inner: `<form class="modal-form" data-form="prefs"><fieldset class="answers wrap"><legend>I enjoy</legend>${Object.entries(CATEGORIES).map(([id, c]) => `<label class="pill"><input type="checkbox" name="interests" value="${id}"${prefs.interests.includes(id) ? " checked" : ""}><span>${esc(c.label)}</span></label>`).join("")}</fieldset>
${pick("budget", "I’d rather pay", [["", "Any price"], ["0", "Nothing"], ["10", "Up to $10"], ["20", "Up to $20"], ["50", "Up to $50"]])}
<div class="form-row">${pick("area", "Near", [["", "Anywhere"], ...AREAS.map((a) => [a, a])])}${pick("when", "Usually free on", [["", "Any day"], ["weekday", "Weekdays"], ["weekend", "Weekends"]])}</div>
<label class="check-line"><input type="checkbox" name="explore"${prefs.explore ? " checked" : ""}>Show me something new now and then</label>
<div class="sheet-foot">${btn({ type: "submit", cls: "h-11", html: "Save" })}</div></form>`,
      };
    },
    share(d) {
      const p = social.plans.find((x) => x.id === d.target);
      if (!p) return null;
      const url = inviteLink(p);
      const text = `${p.kind === "casual" ? `I’m doing this anyway, want to join? ${p.title}` : `Want to do this together? ${p.title}`}\nYou can answer in your browser, no app or account needed:`;
      const line = cn(BTN_BASE, BTN_VARIANT.outline, BTN_SIZE.default);
      return {
        title: d.fresh ? "Your plan is ready" : "Invite friends",
        desc: d.fresh ? (p.kind === "casual" ? "Send the link so friends can join you." : "Send the link, see the votes, then confirm.") : "Anyone with this link can see the plan and answer.",
        inner: `${d.fresh && p.kind !== "casual" ? steps(p) : ""}<div class="btn-stack"><a class="${cn(BTN_BASE, BTN_VARIANT.default, BTN_SIZE.default)}" href="https://wa.me/?text=${encodeURIComponent(text + "\n" + url)}" target="_blank" rel="noopener">Send on WhatsApp</a><a class="${line}" href="https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}" target="_blank" rel="noopener">Send on Telegram</a>${btn({ variant: "outline", attrs: `data-act="copy-link" data-id="${p.id}"`, html: `${icon("copy")}Copy link` })}${navigator.share ? btn({ variant: "outline", attrs: `data-act="native-share" data-id="${p.id}"`, html: `${icon("share-2")}More ways to share` }) : ""}</div><p class="link-box">${esc(url)}</p>${PAGE !== "plans" || location.hash.slice(1) !== p.id ? `<a class="more-link" href="${href("/plans")}#${p.id}">See the plan${icon("chevron-right")}</a>` : ""}`,
      };
    },
  };

  const showCount = () => {
    const n = ACTIVITIES.filter(passes).length;
    return n ? `Show ${n} ${n === 1 ? "activity" : "activities"}` : "Nothing fits. Try fewer filters";
  };

  /* times most people mean, so there's less to type */
  function usualTimes(casual) {
    const today = +fromInput(ymd(Date.now()));
    const at = (day, h) => today + day * 864e5 + h * 36e5;
    const weekday = new Date(today + 8 * 36e5).getUTCDay(); // Singapore's day of the week, 0 = Sunday
    const next = (d, h) => at(((d - weekday + 7) % 7), h) > Date.now() + 36e5 ? at((d - weekday + 7) % 7, h) : at(((d - weekday + 7) % 7) + 7, h);
    const list = casual ? [Math.ceil((Date.now() + 30 * 6e4) / 18e5) * 18e5, at(1, 12), at(1, 18)] : [next(5, 19), next(6, 14), next(0, 11)];
    return [...new Set(list)].sort((a, b) => a - b).map((t) => ({ at: localInput(t), label: `${ymd(t) === ymd(Date.now()) ? "Today" : ymd(t) === ymd(Date.now() + 864e5) ? "Tomorrow" : dateFmt(t, { weekday: "short", day: "numeric", month: "short" })} ${timeFmt(t)}` }));
  }

  /* times when you and a friend are both free, offered when making a plan */
  function sharedTimes(data) {
    const seen = new Set();
    return overlaps(data.slots.filter((s) => s.user_id === "me"), data.slots.filter((s) => s.user_id !== "me"))
      .filter((o) => o.start > Date.now() && !seen.has(o.start) && seen.add(o.start))
      .slice(0, 3)
      .map((o) => ({ at: localInput(o.start), label: `${dayFmt(o.start)}, ${timeFmt(o.start)}`, who: data.friends.find((f) => f.id === o.user_id)?.display_name || "a friend" }));
  }

  function planForm(d, data) {
    const a = activityById(d.target);
    const casual = d.kind === "casual";
    const title = a ? a.name : d.target;
    const min = localInput(Date.now());
    const areaSelect = (name, v) => `<label class="form-field"><span>Area</span><select name="${name}"><option value="">Any</option>${AREAS.map((x) => `<option${x === v ? " selected" : ""}>${x}</option>`).join("")}</select></label>`;
    const start = d.start && d.start.length > 10 ? d.start : "";
    const addRow = (k, label) => (d.rows[k] < 3 ? `<button type="button" class="more-link" data-act="plan-row" data-id="${k}">${icon("plus")}${label}</button>` : "");
    const rows = (k, make) => Array.from({ length: d.rows[k] }, (_, i) => make(i)).join("");
    const times = sharedTimes(data);
    const quick = (t, text) => `<button type="button" class="chip" data-act="plan-time" data-id="${t.at}" aria-pressed="false">${text}</button>`;
    const chips = `<div class="chips wrap" role="group" aria-label="Quick times">${times.map((t) => quick(t, `${icon("sparkles")}${t.label}, with ${esc(t.who)}`)).join("")}${usualTimes(casual).filter((t) => !times.some((x) => x.at === t.at)).map((t) => quick(t, t.label)).join("")}</div>`;
    const activityRow = (i) => `<div class="form-row wide-first"><label class="form-field"><span>${i ? "Or" : casual ? "What are you doing?" : "What would you like to do?"}</span><input name="act${i}" list="act-names" maxlength="120" ${i ? "" : "required "}autocomplete="off" value="${i ? "" : esc(title)}"></label><label class="form-field"><span>Cost ($)</span><input name="cost${i}" type="number" inputmode="decimal" min="0" max="9999" step="0.01" value="${!i && a ? a.price : ""}"></label></div>`;
    const more = (label, inner) => `<details class="note-card more-fields" data-more${d.more ? " open" : ""}><summary>${label}</summary><div class="modal-form">${inner}</div></details>`;
    const note = field("A note", 'name="note" maxlength="500"');
    return `<div class="answers"><label class="pill"><input type="radio" name="planKind" value="group" data-plan-kind${casual ? "" : " checked"}><span>Let friends vote</span></label><label class="pill"><input type="radio" name="planKind" value="casual" data-plan-kind${casual ? " checked" : ""}><span>Join what I’m doing</span></label></div>
${casual
      ? `${activityRow(0)}
<div class="field-group"><span class="group-label">When</span>${chips}${field("Or pick a time", `name="time0" type="datetime-local" required min="${min}" value="${esc(start)}"`)}</div>
<div class="form-row wide-first">${field("Where (optional)", 'name="place0" maxlength="120"')}${areaSelect("area0", a?.area)}</div>
${more("How long, or add a note", durationField + note)}`
      : `<div class="field-group">${rows("act", activityRow)}${addRow("act", "Add another activity")}</div>
<div class="field-group"><span class="group-label">When could it be? Tap a few</span>${chips}${rows("time", (i) => field(i ? "Or" : "Or pick your own", `name="time${i}" type="datetime-local" min="${min}" ${i ? "" : "required "}value="${i ? "" : esc(start)}"`))}${addRow("time", "Add another time")}</div>
${more("Meeting place and more", `<div class="field-group">${rows("place", (i) => `<div class="form-row wide-first">${field(i ? "Or" : "Meeting place", `name="place${i}" maxlength="120"`)}${areaSelect(`area${i}`, i ? "" : a?.area)}</div>`)}${addRow("place", "Add another place")}</div>${durationField}${field("Name for the plan", 'name="title" maxlength="120" placeholder="Uses the activity if left empty"')}${note}`)}`}
<datalist id="act-names">${ACTIVITIES.map((x) => `<option value="${esc(x.name)}"></option>`).join("")}</datalist>`;
  }

  function planOptions(o, hours, count) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const label = o(`act${i}`).trim();
      if (label) {
        const a = ACTIVITIES.find((x) => x.name === label);
        out.push({ kind: "activity", label, cost: o(`cost${i}`) === "" ? null : Number(o(`cost${i}`)), benefit: a?.benefit || null, cost_after: a?.benefit ? a.priceAfter : null, area: a?.area || null, activity_id: a?.id || null });
      }
      if (o(`time${i}`)) {
        const s = fromInput(o(`time${i}`));
        if (!(s > Date.now())) throw Error("Choose times that are still to come.");
        out.push({ kind: "time", starts_at: s.toISOString(), ends_at: new Date(+s + hours * 36e5).toISOString() });
      }
      if (o(`place${i}`).trim()) out.push({ kind: "place", label: o(`place${i}`).trim(), area: o(`area${i}`) || null });
    }
    return out;
  }

  /* ---------- add to calendar ---------- */
  function eventOf(p) {
    const [a, t, w] = ["activity", "time", "place"].map((k) => finalOf(p, k));
    const stamp = (d) => new Date(d).toISOString().replace(/[-:]|\.\d{3}/g, "");
    return { title: p.title, start: stamp(t.starts_at), end: stamp(t.ends_at), where: [w?.label, w?.area].filter(Boolean).join(", "), about: [a && a.label !== p.title ? a.label : "", p.note, inviteLink(p)].filter(Boolean).join("\n") };
  }
  function googleCalendar(p) {
    const e = eventOf(p);
    return "https://calendar.google.com/calendar/render?" + new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${e.start}/${e.end}`, location: e.where, details: e.about });
  }
  function calendarFile(p) {
    const e = eventOf(p);
    const t = (s) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CrossPaths//EN", "BEGIN:VEVENT", `UID:${p.id}@crosspaths`, `DTSTAMP:${e.start}`, `DTSTART:${e.start}`, `DTEND:${e.end}`, `SUMMARY:${t(e.title)}`, `LOCATION:${t(e.where)}`, `DESCRIPTION:${t(e.about)}`, "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
  }

  /* ---------- answering a plan ---------- */
  const GUEST_KEY = "crosspaths-guest";
  let guest = null; // a secret id for this browser, so a guest can change their own answer later
  function guestDetails() {
    if (guest) return guest;
    try {
      guest = JSON.parse(localStorage.getItem(GUEST_KEY));
    } catch (e) {}
    guest = guest?.key ? guest : { key: uid(), name: "" };
    return guest;
  }
  function rememberGuest(name) {
    guestDetails().name = name;
    try {
      localStorage.setItem(GUEST_KEY, JSON.stringify(guest));
    } catch (e) {}
  }
  function putPlan(p) {
    if (PAGE === "join") ui.join.plan = p;
    else social.plans = social.plans.map((x) => (x.id === p.id ? p : x));
  }
  const planByToken = (t) => (PAGE === "join" ? ui.join.plan : social.plans.find((p) => p.token === t));
  async function rpc(name, args) {
    const { data, error } = await sb.rpc(name, args);
    if (error) throw Error(/fetch|network/i.test(error.message) ? "Couldn’t reach the server. Check your internet and try again." : error.code === "P0001" ? error.message : "That didn’t work. Please check what you entered and try again.");
    return data;
  }
  async function loadJoin() {
    try {
      const token = location.hash.slice(1);
      ui.join = { loaded: true, error: "", plan: token ? await rpc("get_plan", { p_token: token, p_key: guestDetails().key }) : null };
    } catch (e) {
      ui.join = { loaded: true, error: e.message, plan: null };
    }
    render();
  }
  function formError(form, message) {
    const box = form.querySelector(".form-error");
    box.textContent = message;
    box.hidden = !message;
    if (message) box.scrollIntoView({ block: "center" });
  }

  async function submitReply(form) {
    const fd = new FormData(form);
    const p = planByToken(form.dataset.id);
    const answer = fd.get("answer");
    const name = String(fd.get("name")).trim();
    const asked = !!form.querySelector(".when-in");
    const me = p.replies.find((r) => r.me);
    // nothing to tick on a casual or settled plan: keep earlier votes, or agree to what's on offer
    const votes = asked ? fd.getAll("votes") : me?.votes.length ? me.votes : (p.status === "confirmed" ? p.final : p.options.map((o) => o.id));
    formError(form, "");
    if (!name) return formError(form, "Add your name so your friends know who answered.");
    const times = p.options.filter((o) => o.kind === "time");
    if (asked && answer !== "no" && !times.some((o) => votes.includes(o.id)) && !window.confirm("You haven’t ticked a time. Send it anyway? You can suggest another time next.")) return;
    try {
      const args = { p_token: p.token, p_key: guestDetails().key, p_name: name, p_answer: answer, p_votes: votes, p_budget: asked ? (fd.get("budget") === "" ? null : Number(fd.get("budget"))) : p.mine?.budget ?? null, p_area: asked ? fd.get("area") || null : p.mine?.area ?? null, p_benefits: asked ? fd.getAll("benefits") : p.mine?.benefits ?? [] };
      const next = await rpc("answer_plan", args);
      rememberGuest(name);
      putPlan(next);
      ui.editReply = false;
      render();
      window.scrollTo({ top: 0 });
      toast("Your answer is in ♡");
    } catch (err) {
      formError(form, err.message);
    }
  }

  async function submitSuggestion(form) {
    const fd = new FormData(form);
    const p = planByToken(form.dataset.id);
    const me = p.replies.find((r) => r.me);
    const kind = fd.get("kind");
    formError(form, "");
    try {
      const args = { p_token: p.token, p_key: guestDetails().key, p_name: me.name, p_kind: kind };
      if (kind === "time") {
        const s = fromInput(String(fd.get("start")));
        if (!(s > Date.now())) throw Error("Choose a time that’s still to come.");
        Object.assign(args, { p_starts: s.toISOString(), p_ends: new Date(+s + Number(fd.get("hours")) * 36e5).toISOString() });
      } else {
        args.p_label = String(fd.get("label")).trim();
        if (!args.p_label) throw Error("Write your idea first.");
      }
      const withIdea = await rpc("suggest_option", args);
      const added = withIdea.options.find((o) => !p.options.some((x) => x.id === o.id));
      putPlan(withIdea);
      // whoever suggests it is in favour of it
      if (added && me.answer !== "no") putPlan(await rpc("answer_plan", { p_token: p.token, p_key: args.p_key, p_name: me.name, p_answer: me.answer, p_votes: [...me.votes, added.id], p_budget: p.mine?.budget ?? null, p_area: p.mine?.area ?? null, p_benefits: p.mine?.benefits ?? [] }));
      render();
      toast("Suggestion added. Everyone can vote on it now.");
    } catch (err) {
      formError(form, err.message);
    }
  }

  async function settle(id, status, final = []) {
    const next = await rpc("settle_plan", { p_plan: id, p_status: status, p_final: final });
    if (next) putPlan(next);
    else {
      social.plans = social.plans.filter((p) => p.id !== id);
      if (location.hash.slice(1) === id) location.hash = "";
    }
    render();
  }

  /* ---------- dialogs ---------- */
  const TITLES = {
    auth: ["Welcome to CrossPaths", "Make plans and keep memories."],
    availability: ["Add free time", "Friends see it only if you share it."],
    letter: ["Write a letter", "It arrives in their Memories straight away."],
    capsule: ["Seal a time capsule", "It stays hidden from them until the day you choose."],
    moment: ["Add a memory", "Something you’d like to look back on."],
    friends: ["Find a friend", "Search by username."],
    profile: ["Your profile", "Your name is shown on invitations you send."],
    plan: ["Make a plan", "You’ll get a link to send to your friends."],
    confirm: ["Confirm the plan", "Your friends will see this on the same link."],
  };
  // shown instead when someone was in the middle of something
  const WHY_ACCOUNT = {
    plan: ["Make a plan with friends", "You need a free account to make a plan. The friends you invite don’t."],
    bucket: ["Save this for later", "You need a free account to keep a bucket list."],
    availability: ["Add your free time", "You need a free account so CrossPaths can remember it."],
  };
  const field = (label, attrs) => `<label class="form-field"><span>${label}</span><input ${attrs}></label>`;
  const STATIONERY = ["pink", "lavender", "cream", "blue", "mint", "night"];
  const paper = (s) => (STATIONERY.includes(s) ? s : "pink");

  let dlg = null; // {action, target, mode, error, status, stationery, results}

  function authForm(d) {
    const mode = d.mode || "login";
    const side = (id, label) => `<button type="button" class="tab${mode === id ? " selected" : ""}" data-act="auth-mode" data-id="${id}" aria-pressed="${mode === id}">${label}</button>`;
    return `<form class="modal-form" data-form="auth">
${mode === "forgot" ? "" : `<div class="tabs">${side("signup", "I’m new here")}${side("login", "I have an account")}</div>`}
${mode === "signup" ? field("Your name", 'name="name" required maxlength="60" placeholder="What should your friends call you?"') : ""}
${field("Email address", `name="email" type="email" required autocomplete="email" placeholder="you@example.com" value="${esc(d.email || "")}"`)}
${mode !== "forgot" ? field("Password", `name="password" type="password" required minlength="8" autocomplete="${mode === "signup" ? "new-password" : "current-password"}" ${mode === "signup" ? 'placeholder="At least 8 characters"' : ""}`) : ""}
${d.error ? `<p role="alert" class="form-error">${esc(d.error)}</p>` : ""}
${d.status ? `<p role="status" class="rounded-lg bg-mint p-4 text-sm leading-relaxed">${esc(d.status)}</p>` : ""}
${mode === "signup" ? "" : `<div class="auth-help">${mode === "login" ? btn({ variant: "ghost", size: "sm", attrs: 'data-act="auth-mode" data-id="forgot"', html: "Forgot password?" }) : btn({ variant: "link", size: "sm", attrs: 'data-act="auth-mode" data-id="login"', html: "Back to sign in" })}</div>`}
<div class="sheet-foot">${btn({ type: "submit", cls: "h-11", html: `${mode === "signup" ? "Create my account" : mode === "forgot" ? "Send reset link" : "Sign in"}` })}</div>
</form>`;
  }

  function mainForm(d, data) {
    const friends = data.friends;
    const f = data.profile;
    const a = d.action;
    const friendSelect = `<label class="form-field"><span>For</span><select name="friend" required><option value="">Choose a friend</option>${friends
      .map((e) => `<option value="${e.id}"${d.target === e.id ? " selected" : ""}>${esc(e.display_name)}</option>`)
      .join("")}</select>${!friends.length ? '<small class="font-normal text-muted-foreground">Letters need a friend on CrossPaths.</small>' : ""}</label>`;
    const findOne = friends.length ? "" : `<a class="more-link" href="${href("/friends")}">Find a friend${icon("chevron-right")}</a>`;
    const tomorrow = ymd(Date.now() + 864e5);
    let body = "";
    if (a === "plan") body = planForm(d, data);
    if (a === "confirm") {
      const p = data.plans.find((x) => x.id === d.target);
      const best = p && recommend(p, Date.now());
      body = !p ? "" : KINDS.map(([k, label]) => {
        const list = p.options.filter((o) => o.kind === k && (k !== "time" || new Date(o.starts_at) > Date.now()));
        if (k === "time" && !list.length) return '<p class="form-error">All the times have passed. Suggest a new one through your invitation link first.</p>';
        return list.length ? `<label class="form-field"><span>${label}</span><select name="${k}">${list.map((o) => `<option value="${o.id}"${best[k]?.id === o.id ? " selected" : ""}>${esc(optionLabel(o))} (${votesFor(p, o)} of ${coming(p)})</option>`).join("")}</select></label>` : "";
      }).join("") + '<p class="text-xs text-muted-foreground">Already set to what suits the group best.</p>';
    }
    if (a === "availability")
      body = `${field("Day", `name="date" type="date" required min="${ymd(Date.now())}" value="${d.start || tomorrow}"`)}
<div class="form-row">${field("From", 'name="start" type="time" required value="15:00"')}${field("Until", 'name="end" type="time" required value="16:00"')}</div>
${field("Around… (optional)", 'name="location" maxlength="120" placeholder="Campus, a café, your neighbourhood"')}
<label class="flex items-center gap-2 text-xs"><input name="visible" type="checkbox" checked>Share this time with accepted friends</label>
<p class="text-xs text-muted-foreground">Singapore time · just this once</p>`;
    if (a === "letter" || a === "capsule")
      body = `${friendSelect}${findOne}
${field("A little title", 'name="title" maxlength="120" placeholder="Just thinking of you"')}
<label class="form-field"><span>Your stationery</span><div class="swatches">${STATIONERY.map((e) => btn({ variant: "ghost", cls: `swatch ${e === "pink" ? "pink-bg" : "stationery-" + e} ${d.stationery === e ? "selected" : ""}`, attrs: `title="${e}" aria-label="${e} stationery" data-act="stationery" data-id="${e}"`, html: "" })).join("")}</div></label>
<label class="form-field"><span>From the heart</span><textarea name="body" required maxlength="10000" placeholder="Dear you, …" data-preview="letter"></textarea></label>
${a === "capsule" ? field("Open it on", `name="delivery" type="date" required min="${tomorrow}"`) : `<label class="form-field"><span>Open when… (optional)</span><select name="open_when"><option value="">Whenever you like ♡</option><option>you miss me</option><option>you need a little motivation</option><option>you’re feeling sad</option><option>it’s your birthday</option></select></label>`}
<div class="letter-paper stationery-${d.stationery}" id="letter-preview" hidden></div>`;
    if (a === "moment") {
      const p = data.plans.find((x) => x.id === d.target); // coming from a finished plan
      const did = p && finalOf(p, "activity");
      const cat = did && activityById(did.activity_id)?.category;
      body = `${field("Photo (optional)", 'name="photo" type="file" accept="image/jpeg,image/png,image/webp"')}
<label class="form-field"><span>What happened?</span><textarea name="caption" required maxlength="2000" placeholder="We finally tried it, and…">${p ? esc(p.title) : ""}</textarea></label>
${field("Where were you? (optional)", `name="place" maxlength="120" value="${esc((p && finalOf(p, "place")?.label) || "")}"`)}
<label class="form-field"><span>What kind of thing was it?</span><select name="category"><option value="">Just because</option>${Object.entries(CATEGORIES).map(([id, c]) => `<option value="${id}"${id === cat ? " selected" : ""}>${c.label}</option>`).join("")}</select></label>
<fieldset><legend class="mb-2 text-xs font-semibold">Share with</legend>${
        friends.length
          ? friends.map((e) => `<label class="mb-2 flex items-center gap-2 text-sm"><input name="audience" value="${e.id}" type="checkbox" checked>${esc(e.display_name)}</label>`).join("") + '<p class="text-xs text-muted-foreground">Untick anyone you’d rather keep this from.</p>'
          : '<p class="text-xs text-muted-foreground">Just you for now. Add friends to share your memories.</p>'
      }</fieldset>`;
    }
    if (a === "friends")
      body = `<label class="form-field"><span>Their username</span><span class="input-prefix"><span class="input-prefix-mark" aria-hidden="true">@</span><input name="username" placeholder="your_friend" required autocapitalize="none" autocomplete="off" spellcheck="false" aria-label="Their username, without the @"></span></label>
${btn({ type: "submit", html: `${icon("search")}Find a friend` })}
${(d.results || [])
  .map((r) => {
    const linked = data.friendships.some((e) => e.requester_id === r.id || e.recipient_id === r.id);
    return `<div class="list-row"><div class="list-row-main"><strong>${esc(r.display_name)}</strong><p>@${esc(r.username)}</p></div>${btn({ size: "sm", attrs: `data-act="friend-add" data-id="${r.id}"${linked ? " disabled" : ""}`, html: `${icon("plus")}Add` })}</div>`;
  })
  .join("")}`;
    if (a === "profile")
      body = `${field("Your name", `name="name" value="${esc(f.display_name)}" required maxlength="60"`)}
${field("Username", `name="username" value="${esc(f.username)}" required maxlength="30"`)}
<label class="form-field"><span>A little about you</span><textarea name="bio" maxlength="250">${esc(f.bio)}</textarea></label>
<label class="flex items-center gap-2 text-xs"><input type="checkbox" name="sharing"${db.settings.share_availability ? " checked" : ""}>Let friends see my free time</label>
${btn({ variant: "outline", to: "/friends", html: `${icon("users")}My friends` })}
${btn({ variant: "outline", attrs: 'data-act="sign-out"', html: "Sign out" })}`;
    const submitLabel = { letter: "Send the letter", capsule: "Seal the capsule", moment: "Save memory", plan: "Create and get the link", confirm: "Confirm the plan" }[a] || "Save";
    return `<form class="modal-form" data-form="main">${body}${d.error ? `<p role="alert" class="form-error">${esc(d.error)}</p>` : ""}${a !== "friends" ? `<div class="sheet-foot">${btn({ type: "submit", cls: "h-11", html: submitLabel })}</div>` : ""}</form>`;
  }

  function dialogFrame(title, description, inner, cls = "max-h-[90dvh] overflow-y-auto ") {
    return `<div class="dlg-overlay fixed inset-0 z-50${dlgEntering ? " dlg-enter" : ""}" data-state="open" data-act="close"></div>
<div role="dialog" aria-modal="true" aria-labelledby="dlg-title" data-state="open" tabindex="-1" class="${cn(
      `dlg-panel fixed left-[50%] top-[50%] z-50 grid w-full translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 sm:rounded-lg${dlgEntering ? " dlg-enter" : ""}`,
      cls
    )}">
  <div class="flex flex-col text-left"><h2 id="dlg-title" class="${cn("text-lg font-semibold leading-none tracking-tight", title.cls || "")}">${esc(title.text).replace(/ ♡$/, "&nbsp;♡")}</h2><p class="text-sm text-muted-foreground">${esc(description)}</p></div>
  ${inner}
  <button type="button" data-act="close" class="dlg-close absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background cursor-pointer transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none">${icon("x", "h-4 w-4")}<span class="sr-only">Close</span></button>
</div>`;
  }

  let dlgEntering = false;
  let returnTo = null; // the button that opened the pop-up, so focus can go back to it
  let lastTrigger = null; // centre of the button that opened the dialog
  let closeTimer = null;
  const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const isTick = (el) => el.type === "checkbox" || el.type === "radio";

  function renderDialog() {
    const host = document.getElementById("dialog-root");
    if (dlg && closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
      host.classList.remove("is-closing");
      host.innerHTML = "";
    }
    dlgEntering = !!dlg && !host.firstElementChild;
    document.getElementById("app").inert = !!dlg; // nothing behind a pop-up can be reached, by keyboard or screen reader
    // a pop-up gets its own step in the history, so Back closes it instead of leaving the page
    if (dlgEntering && !history.state?.popup) history.pushState({ popup: true }, "");
    if (!dlg) {
      host.innerHTML = "";
      host.dataset.key = "";
      document.body.classList.remove("modal-open");
      return;
    }
    const data = getData();
    let html;
    if (dlg.action === "read-letter") {
      const g = data?.letters.find((l) => l.id === dlg.target);
      if (!g) return closeDialog();
      html = dialogFrame(
        { text: g.title },
        g.recipient_id === "me" ? "A letter for you." : "A letter you sent.",
        `<div class="letter-paper stationery-${paper(g.stationery)}">${esc(g.body)}</div>${g.recipient_id === "me" ? btn({ variant: "outline", attrs: `data-act="letter-save" data-id="${g.id}"`, html: `${icon("heart")}${g.saved ? "Remove from saved" : "Save this letter"}` }) : ""}`,
        ""
      );
    } else if (OPEN_DIALOGS[dlg.action]) {
      const o = OPEN_DIALOGS[dlg.action](dlg);
      if (!o) return closeDialog();
      html = dialogFrame({ text: o.title, cls: "font-display text-2xl" }, o.desc, o.inner);
    } else {
      const showAuth = dlg.action === "auth" || !db.user;
      const [title, desc] = showAuth ? WHY_ACCOUNT[dlg.why || dlg.action] || TITLES.auth : TITLES[dlg.action];
      html = dialogFrame({ text: title, cls: "font-display text-2xl" }, desc, showAuth ? authForm(dlg) : mainForm(dlg, data));
    }
    const held = placeOf(document.activeElement, "#dialog-root");
    // keep whatever was typed when the dialog redraws (errors, search results)
    const kept = {};
    host.querySelectorAll("input[name],select[name],textarea[name]").forEach((el) => {
      if (el.type === "file") return;
      kept[el.name + (isTick(el) ? ":" + el.value : "")] = isTick(el) ? el.checked : el.value;
    });
    const sameForm = host.dataset.key === dlg.action + (dlg.mode || "");
    host.dataset.key = dlg.action + (dlg.mode || "");
    host.innerHTML = html;
    if (sameForm)
      host.querySelectorAll("input[name],select[name],textarea[name]").forEach((el) => {
        const k = el.name + (isTick(el) ? ":" + el.value : "");
        if (!(k in kept)) return;
        if (isTick(el)) el.checked = kept[k];
        else el.value = kept[k];
      });
    host.querySelectorAll('input[name^="act"]').forEach((el) => hideKnownCost(el));
    showPickedTimes();
    document.body.classList.add("modal-open");
    const panel = host.querySelector(".dlg-panel");
    if (dlgEntering && panel && lastTrigger) {
      const r = panel.getBoundingClientRect();
      panel.style.transformOrigin = `${Math.round(lastTrigger.x - r.left)}px ${Math.round(lastTrigger.y - r.top)}px`;
    }
    lastTrigger = null;
    // a redraw keeps your place. A new sheet takes focus itself, not its first box, so the keyboard doesn't jump up and hide it
    if (sameForm && !dlgEntering && held && focusPlace(held)) return;
    (sameForm && !dlgEntering && host.querySelector("input:not([type=hidden]),select,textarea") || panel)?.focus({ preventScroll: true });
  }

  // has anyone signed in on this device before? decides which side of the sign-in form shows first
  const KNOWN_KEY = "crosspaths-known";
  function knownHere(yes) {
    try {
      if (yes) localStorage.setItem(KNOWN_KEY, "1");
      return !!localStorage.getItem(KNOWN_KEY);
    } catch (e) {
      return false;
    }
  }
  function showPickedTimes() {
    const picked = [...document.querySelectorAll('#dialog-root input[name^="time"]')].map((el) => el.value);
    document.querySelectorAll('#dialog-root [data-act="plan-time"]').forEach((c) => {
      c.classList.toggle("selected", picked.includes(c.dataset.id));
      c.setAttribute("aria-pressed", picked.includes(c.dataset.id));
    });
  }

  /* our own activities already have a price, so only ask for one when it's something else */
  function hideKnownCost(input, typing) {
    const a = ACTIVITIES.find((x) => x.name === input.value.trim());
    const cost = input.form["cost" + input.name.slice(3)];
    const box = cost.closest(".form-field");
    if (a) cost.value = a.price;
    else if (typing && box.hidden) cost.value = "";
    box.hidden = !!a;
  }

  function openDialog(action, target = "", start = "", kind = "group") {
    dlg = { action, target, start, kind, rows: { act: 1, time: 2, place: 1 }, mode: action === "auth" || knownHere() ? "login" : "signup", error: "", status: "", stationery: "pink", results: [] };
    renderDialog();
  }
  function closeDialog() {
    if (dlg && history.state?.popup) history.back();
    dlg = null;
    document.getElementById("app").inert = false;
    if (returnTo && !focusPlace(returnTo)) focusPage();
    returnTo = null;
    const host = document.getElementById("dialog-root");
    if (!host.firstElementChild || reduceMotion()) return renderDialog();
    document.body.classList.remove("modal-open");
    host.classList.add("is-closing");
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      closeTimer = null;
      host.classList.remove("is-closing");
      if (!dlg) renderDialog();
    }, 140);
  }

  /* a short shake when something in the dialog is wrong (e.g. wrong password) */
  function nudgeDialog() {
    const panel = document.querySelector("#dialog-root .dlg-panel");
    if (!panel || reduceMotion()) return;
    panel.classList.remove("dlg-shake");
    void panel.offsetWidth;
    panel.classList.add("dlg-shake");
  }

  /* ---------- toasts (stand-in for sonner) ---------- */
  function toast(msg, undo) {
    let host = document.querySelector(".toaster");
    if (!host) {
      host = document.createElement("section");
      host.className = "toaster group";
      host.setAttribute("aria-live", "polite");
      document.body.appendChild(host);
    }
    const t = document.createElement("div");
    t.className = "toast";
    t.setAttribute("role", "status");
    t.textContent = msg;
    if (undo) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "more-link";
      b.textContent = "Undo";
      b.onclick = () => {
        t.remove();
        undo();
      };
      t.append(b);
    }
    host.appendChild(t);
    while (host.children.length > 3) host.firstElementChild.remove();
    setTimeout(() => {
      t.classList.add("leaving");
      setTimeout(() => t.remove(), reduceMotion() ? 0 : 160);
    }, undo ? 8000 : 4000);
  }

  /* ---------- keyboard focus ----------
     Redrawing replaces every button, so remember which one had focus by what it does, then find it again. */
  function placeOf(el, root = "#app") {
    if (!el || !el.closest?.(root) || el.id === "main-content") return null;
    const marks = ["data-act", "data-open", "data-target", "data-kind", "data-start", "data-id", "name", "href", ...(isTick(el) ? ["value"] : [])];
    const find = `${root} ${el.tagName.toLowerCase()}` + marks.filter((m) => el.hasAttribute(m)).map((m) => `[${m}="${CSS.escape(el.getAttribute(m))}"]`).join("");
    return { find, nth: [...document.querySelectorAll(find)].indexOf(el), caret: el.tagName === "INPUT" ? el.selectionStart : null };
  }
  function focusPlace(place) {
    const all = document.querySelectorAll(place.find);
    const el = all[place.nth] || all[0];
    if (!el || el.disabled) return false;
    el.focus({ preventScroll: true });
    if (place.caret != null) el.setSelectionRange(place.caret, place.caret);
    return document.activeElement === el;
  }
  // when that button is gone, carry on from the page's content and not from the very top
  const focusPage = () => (document.querySelector('#app [data-open="filters"]') || document.getElementById("main-content"))?.focus({ preventScroll: true });

  /* ---------- actions ---------- */
  function render() {
    const data = getData();
    const page = PAGES[PAGE] || homePage;
    // keep half-typed answers when something else redraws the page
    const typed = [...document.querySelectorAll("#app form :is(input, select)")].map((el) => [el.form.dataset.form, el.name, el.value, isTick(el), el.checked]);
    const before = PAGE + location.hash;
    const place = placeOf(document.activeElement);
    const same = lastDrawn === before;
    const strips = [...document.querySelectorAll("#app :is(.chips, .card-row)")].map((x) => x.scrollLeft);
    const folds = [...document.querySelectorAll("#app details")].map((x) => x.open);
    document.getElementById("app").innerHTML = shell(page(data), data);
    if (same) {
      document.querySelectorAll("#app :is(.chips, .card-row)").forEach((x, i) => strips[i] && (x.scrollLeft = strips[i]));
      const now = document.querySelectorAll("#app details");
      if (now.length === folds.length) now.forEach((x, i) => (x.open = folds[i]));
    }
    if (typed.length && same && !ui.freshForms)
      document.querySelectorAll("#app form :is(input, select)").forEach((el) => {
        const was = typed.find(([f, n, v, tick]) => f === el.form.dataset.form && n === el.name && tick === isTick(el) && (!tick || v === el.value));
        if (was && was[3]) el.checked = was[4];
        else if (was) el.value = was[2];
      });
    if (place && !focusPlace(place)) focusPage();
    lastDrawn = before;
    ui.freshForms = false;
    markSeen(data);
  }
  let lastDrawn = "";
  const refresh = () => {
    save();
    render();
  };

  function resizeImage(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onerror = reject;
      r.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const max = 800;
          const s = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = Math.round(img.width * s);
          c.height = Math.round(img.height * s);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL("image/jpeg", 0.82));
        };
        img.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }

  async function submitMain(form) {
    const fd = new FormData(form);
    const o = (k) => String(fd.get(k) ?? "");
    const a = dlg.action;
    try {
      if (a === "friends") {
        const q = o("username").toLowerCase().trim().replace(/^@+/, "");
        if (q.length < 3) throw Error("Enter at least 3 letters of a username.");
        const pattern = q.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
        const { data: found, error } = await sb.from("profiles").select("id, username, display_name, bio").ilike("username", pattern).neq("id", myId()).limit(10);
        if (error) throw error;
        found.forEach((p) => (social.profiles[p.id] = social.profiles[p.id] || p));
        dlg.results = found.filter((p) => !(db.blocks || []).includes(p.id));
        dlg.error = dlg.results.length ? "" : "No one with that username yet. Ask your friend for theirs (it’s on their Friends page).";
        return renderDialog();
      }
      if (a === "availability") {
        const s = fromInput(`${o("date")}T${o("start")}`);
        const e = fromInput(`${o("date")}T${o("end")}`);
        if (e <= s || s.getTime() <= Date.now()) throw Error("Choose an upcoming period with an end after its start.");
        const { error } = await sb.from("slots").insert({ starts_at: s.toISOString(), ends_at: e.toISOString(), location: o("location").slice(0, 120), visible: fd.get("visible") === "on" });
        if (error) throw error;
        await loadSocial();
      }
      if (a === "plan") {
        const casual = dlg.kind === "casual";
        const options = planOptions(o, Number(o("hours")), casual ? 1 : 3);
        const plan = await rpc("create_plan", { p_title: (o("title").trim() || options.filter((x) => x.kind === "activity").map((x) => x.label).join(" or ")).slice(0, 120), p_note: o("note"), p_kind: dlg.kind, p_options: options });
        social.plans = [plan, ...social.plans];
        dlg = { action: "share", target: plan.id, fresh: true };
        render();
        return renderDialog();
      }
      if (a === "confirm") {
        ui.celebrate = dlg.target; // plays once, on the redraw that shows it's confirmed
        await settle(dlg.target, "confirmed", KINDS.map(([k]) => o(k)).filter(Boolean));
        closeDialog();
        setTimeout(() => (ui.celebrate = null), 1500);
        window.scrollTo({ top: 0 });
        return toast("Everyone with the link can see it now ♡");
      }
      if (a === "letter" || a === "capsule") {
        if (!o("friend")) throw Error("Choose a friend first.");
        const { error } = await sb.from("letters").insert({
          recipient_id: o("friend"),
          title: (o("title") || (a === "capsule" ? "A time capsule" : "A little letter")).slice(0, 120),
          body: o("body"),
          stationery: paper(dlg.stationery),
          open_when: o("open_when").slice(0, 120) || null,
          delivered_at: o("delivery") ? fromInput(o("delivery")).toISOString() : new Date().toISOString(),
        });
        if (error) throw error;
        await loadSocial();
      }
      if (a === "moment") {
        const file = fd.get("photo");
        let image = null;
        if (file instanceof File && file.size) {
          if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 10 * 1024 * 1024) throw Error("Choose a JPG, PNG or WebP photo up to 10 MB.");
          image = await resizeImage(file);
        }
        const audience = fd.getAll("audience").map(String);
        const { error } = await sb.from("moments").insert({ caption: o("caption"), mood: "happy" /* column from the first version, no longer shown */, place: o("place").trim() || null, category: o("category") || null, image, audience });
        if (error) throw error;
        await loadSocial();
        closeDialog();
        render();
        return toast(audience.length ? `Shared with ${audience.length === 1 ? "1 friend" : audience.length + " friends"} ♡` : "Kept, just for you ♡");
      }
      if (a === "profile") {
        const u = o("username").toLowerCase().trim();
        if (!/^[a-z0-9_]{3,30}$/.test(u)) throw Error("Use 3–30 lowercase letters, numbers or underscores for your username.");
        const { error } = await sb.from("profiles").upsert({ id: myId(), username: u, display_name: o("name").slice(0, 60) || "Friend", bio: o("bio").slice(0, 250), share_availability: fd.get("sharing") === "on" });
        if (error) throw error.code === "23505" ? Error("That username is taken. Try another one.") : error;
        Object.assign(db.profile, { display_name: o("name"), username: u, bio: o("bio") });
        db.user.name = o("name");
        db.user.username = u;
        db.settings = { ...db.settings, share_availability: fd.get("sharing") === "on" };
      }
      if (!save()) return;
      closeDialog();
      render();
      toast({ letter: "Your letter is on its way ♡", capsule: "Sealed until the day you chose ♡", availability: "Free time added" }[a] || "Saved");
    } catch (err) {
      dlg.error = err?.message || "Couldn’t save that. Please try again.";
      renderDialog();
    }
  }

  const AUTH_ERRORS = {
    invalid_credentials: "That email and password don’t match. Try again?",
    user_already_exists: "There’s already an account with that email. Try signing in instead.",
    email_exists: "There’s already an account with that email. Try signing in instead.",
    weak_password: "That password is too easy to guess. Try a longer one.",
    over_request_rate_limit: "Too many tries just now. Wait a minute and try again.",
    signup_disabled: "New sign-ups are switched off at the moment.",
  };
  const authErrorText = (err) =>
    AUTH_ERRORS[err?.code] || (/fetch|network/i.test(err?.message || "") ? "Couldn’t reach the server. Check your internet and try again." : err?.message || "Something went wrong. Please try again.");

  async function submitAuth(form) {
    if (!dlg) return;
    const fd = new FormData(form);
    const email = String(fd.get("email") || "").trim().toLowerCase();
    const password = String(fd.get("password") || "");
    const mode = dlg.mode || "login";
    dlg.email = email;
    dlg.error = "";
    dlg.status = "";
    if (mode === "forgot") {
      dlg.status = "Password reset emails aren’t switched on for this project yet. Ask the CrossPaths team to reset it for you.";
      return renderDialog();
    }
    const submit = form.querySelector('[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      let authUser;
      if (mode === "signup") {
        const name = String(fd.get("name") || "").trim() || "Friend";
        const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name } } });
        if (error) throw error;
        if (!data.session) {
          if (!dlg) return;
          dlg.status = "Almost there! Check your inbox to confirm your email, then sign in ♡";
          dlg.mode = "login";
          return renderDialog();
        }
        authUser = data.user;
      } else {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        authUser = data.user;
      }
      await loadEverything(authUser);
      // carry on with whatever they were doing when we asked them to sign in
      knownHere(true);
      const next = dlg.next;
      if (dlg.action === "auth") closeDialog();
      else renderDialog();
      next?.();
      render();
      if (!dlg) toast(mode === "signup" ? "Welcome to CrossPaths ♡" : "Welcome back ♡"); // it would cover the form's button
    } catch (err) {
      if (!dlg) return;
      dlg.error = authErrorText(err);
      renderDialog();
      nudgeDialog();
    }
  }

  async function signOut() {
    await pushing; // let the last save finish first
    try {
      await sb.auth.signOut({ scope: "local" });
    } catch (e) {}
    db = {};
    stopLive();
    social = nothingYet();
    clearCache();
    closeDialog();
    render();
  }

  /* on each page load: show the cached corner straight away, then check with Supabase */
  async function boot() {
    document.body.classList.add("first-paint");
    setTimeout(() => document.body.classList.remove("first-paint"), 700);
    render();
    const { data } = await sb.auth.getSession();
    if (PAGE === "join") return loadJoin();
    const authUser = data?.session?.user;
    if (!authUser) {
      if (db.user) {
        db = {};
        clearCache();
        render();
      }
      return;
    }
    knownHere(true);
    const c = readCache();
    const sameUser = c?.uid === authUser.id && c.data?.user;
    if (!sameUser) db = {};
    try {
      if (sameUser && c.dirty) save(); // a change from the last page didn't finish sending
      else await loadCorner(authUser);
    } catch (e) {
      if (!db.user) toast("Couldn’t load your account just now. Try refreshing.");
    }
    if (db.user) {
      try {
        await syncProfile();
        await loadSocial();
        startLive();
      } catch (e) {
        toast("Couldn’t load your friends and plans just now. Try refreshing.");
      }
    }
    render();
  }

  function act(name, id, el) {
    const fs = social.friendships;
    const nameOf = (who) => social.profiles[who]?.display_name || "this person";
    switch (name) {
      case "close":
        return closeDialog();
      case "auth-mode":
        dlg.mode = id;
        dlg.error = "";
        dlg.status = "";
        return renderDialog();
      case "stationery":
        dlg.stationery = id;
        document.querySelectorAll(".swatch").forEach((s) => s.classList.toggle("selected", s.dataset.id === id));
        const p = document.getElementById("letter-preview");
        if (p) p.className = `letter-paper stationery-${id}`;
        return;
      case "sign-out":
        return signOut();
      case "friend-accept":
        return socialChange(() => sb.from("friendships").update({ status: "accepted" }).eq("id", id), "You’re friends now ♡");
      case "friend-decline":
        return socialChange(() => sb.from("friendships").update({ status: "declined" }).eq("id", id));
      case "friend-cancel":
        return socialChange(() => sb.from("friendships").delete().eq("id", id), "Request cancelled");
      case "friend-remove": {
        if (!window.confirm(`Remove ${nameOf(id)} from your friends? You can add them again later.`)) return;
        const f = fs.find((x) => otherOf(x) === id);
        return f && socialChange(() => sb.from("friendships").delete().eq("id", f.id), "Friend removed");
      }
      case "friend-block": {
        if (!window.confirm(`Block ${nameOf(id)}? They’ll be removed from your friends and hidden from your search. You can unblock them at the bottom of this page.`)) return;
        db.blocks = [...(db.blocks || []), id];
        save();
        const f = fs.find((x) => otherOf(x) === id);
        return f ? socialChange(() => sb.from("friendships").delete().eq("id", f.id), "Blocked") : render();
      }
      case "friend-unblock": {
        const name = nameOf(id);
        db.blocks = (db.blocks || []).filter((x) => x !== id);
        refresh();
        return toast(`${name} is unblocked. You can add them as a friend again.`);
      }
      case "friend-add": {
        const existing = fs.find((f) => otherOf(f) === id);
        if (existing?.status === "pending" && existing.recipient_id === "me")
          return socialChange(() => sb.from("friendships").update({ status: "accepted" }).eq("id", existing.id), "You’re friends now ♡");
        return socialChange(async () => {
          if (existing?.status === "declined") {
            const del = await sb.from("friendships").delete().eq("id", existing.id);
            if (del.error) return del;
          }
          return sb.from("friendships").insert({ recipient_id: fromMe(id) });
        }, "Friend request sent ♡");
      }
      case "slot-delete": {
        const s = social.slots.find((x) => x.id === id);
        return socialChange(() => sb.from("slots").delete().eq("id", id), "Free time removed", () => socialChange(() => sb.from("slots").insert({ starts_at: s.starts_at, ends_at: s.ends_at, location: s.location, visible: s.visible }), "Free time is back"));
      }
      case "category":
        filters.category = id;
        return keepFilters();
      case "filter-off":
        filters[id] = "";
        return keepFilters();
      case "clear-filters":
        Object.assign(filters, NO_FILTERS);
        return keepFilters();
      case "plan-row":
        dlg.rows[id]++;
        return renderDialog();
      case "plan-time": {
        const boxes = () => [...document.querySelectorAll('#dialog-root input[name^="time"]')];
        const already = boxes().find((el) => el.value === id);
        if (already) already.value = ""; // tapping again takes it back
        else {
          if (!boxes().some((el) => !el.value) && dlg.rows.time < 3 && dlg.kind === "group") {
            dlg.rows.time++;
            renderDialog();
          }
          (boxes().find((el) => !el.value) || boxes()[0]).value = id;
        }
        return showPickedTimes();
      }
      case "plan-cancelled":
        return window.confirm("Cancel this plan? Everyone with the link will see that it’s off.") && settle(id, "cancelled").catch((e) => toast(e.message));
      case "plan-remove":
        return window.confirm("Delete this plan and everyone’s answers? This can’t be undone.") && settle(id, "remove").catch((e) => toast(e.message));
      case "plan-open":
        return settle(id, "open").catch((e) => toast(e.message));
      case "edit-reply":
        ui.editReply = true;
        ui.freshForms = true;
        return render();
      case "join-retry":
        ui.join = { loaded: false, plan: null, error: "" };
        render();
        return loadJoin();
      case "copy-link": {
        const url = inviteLink(social.plans.find((p) => p.id === id));
        return navigator.clipboard.writeText(url).then(() => toast("Link copied"), () => toast("Couldn’t copy. Press and hold the link below instead."));
      }
      case "native-share": {
        const p = social.plans.find((x) => x.id === id);
        return navigator.share({ title: p.title, text: `${p.title}. Answer in your browser, no app needed.`, url: inviteLink(p) }).catch(() => {}); // closing the share sheet isn't an error
      }
      case "calendar": {
        const p = PAGE === "join" ? ui.join.plan : social.plans.find((x) => x.id === id);
        const url = URL.createObjectURL(new Blob([calendarFile(p)], { type: "text/calendar" }));
        Object.assign(document.createElement("a"), { href: url, download: "crosspaths.ics" }).click();
        return setTimeout(() => URL.revokeObjectURL(url), 10000);
      }
      case "bucket-save": {
        if (!db.user) {
          openDialog("auth");
          Object.assign(dlg, { why: "bucket", mode: knownHere() ? "login" : "signup", next: () => act("bucket-save", id) });
          return renderDialog();
        }
        if (!(db.bucket || []).some((b) => b.activityId === id)) db.bucket = [...(db.bucket || []), { id: uid(), text: activityById(id).name, activityId: id }];
        if (!save()) return;
        renderDialog();
        return toast("On your bucket list");
      }
      case "bucket-done": {
        const b = db.bucket.find((x) => x.id === id);
        b.done = !b.done;
        return refresh();
      }
      case "bucket-remove": {
        const at = db.bucket.findIndex((x) => x.id === id);
        const [gone] = db.bucket.splice(at, 1);
        refresh();
        return toast("Removed from your bucket list", () => {
          db.bucket.splice(at, 0, gone);
          refresh();
        });
      }
      case "week":
        ui.weekOffset = Math.max(0, ui.weekOffset + Number(id));
        ui.day = ""; // first day of the new week (today on this week)
        return render();
      case "pick-day":
        ui.day = id;
        return render();
      case "mail-tab":
        ui.mailTab = id;
        return render();
      case "letter-open": {
        const t = social.letters.find((l) => l.id === id);
        if (!t) return;
        if (t.open_when && !t.opened_at && !window.confirm(`This letter is for when ${t.open_when}. Open it now?`)) return;
        if (!t.opened_at && t.recipient_id === "me") {
          t.opened_at = new Date().toISOString(); // show it as opened straight away, then tell Supabase
          render();
          sb.from("letters").update({ opened_at: t.opened_at }).eq("id", id).then(({ error }) => error && toast("Couldn’t mark that letter as opened."));
        }
        dlg = { action: "read-letter", target: id };
        return renderDialog();
      }
      case "letter-save": {
        const t = social.letters.find((l) => l.id === id);
        if (!t) return;
        t.saved = !t.saved;
        render();
        renderDialog();
        return sb.from("letters").update({ saved: t.saved }).eq("id", id).then(({ error }) => {
          if (!error) return;
          t.saved = !t.saved;
          render();
          renderDialog();
          toast("Couldn’t save that letter just now.");
        });
      }
      case "moment-delete":
        if (!window.confirm("Delete this memory for everyone?")) return;
        return socialChange(() => sb.from("moments").delete().eq("id", id), "Memory deleted");
    }
  }

  /* ---------- events ---------- */
  document.addEventListener("click", (e) => {
    // a link inside a pop-up takes the pop-up's place in the history
    const link = e.target.closest("#dialog-root a[href]");
    if (link && !link.target) {
      e.preventDefault();
      dlg = null;
      renderDialog();
      return location.replace(link.href);
    }
    if (!dlg) returnTo = placeOf(e.target.closest("[data-open], [data-act]"));
    const opener = e.target.closest("[data-open]");
    if (opener) {
      e.preventDefault();
      const r = opener.getBoundingClientRect();
      lastTrigger = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      return openDialog(opener.dataset.open, opener.dataset.target || "", opener.dataset.start || "", opener.dataset.kind);
    }
    const a = e.target.closest("[data-act]");
    if (a && !a.disabled) {
      if (a.tagName === "BUTTON" || a.dataset.act === "close") e.preventDefault();
      act(a.dataset.act, a.dataset.id, a);
    }
  });

  function busy(form, work) {
    const b = form.querySelector('[type="submit"]');
    if (!b || !work || typeof work.then !== "function") return work;
    b.dataset.loading = "";
    b.setAttribute("aria-busy", "true");
    b.disabled = true;
    work.finally(() => {
      if (!b.isConnected) return;
      delete b.dataset.loading;
      b.removeAttribute("aria-busy");
      b.disabled = false;
    });
    return work;
  }

  document.addEventListener("submit", (e) => {
    const form = e.target;
    e.preventDefault();
    if (form.dataset.form === "auth") return busy(form, submitAuth(form));
    if (form.dataset.form === "main") return busy(form, submitMain(form));
    if (form.dataset.form === "reply") return busy(form, submitReply(form));
    if (form.dataset.form === "suggest") return busy(form, submitSuggestion(form));
    if (form.dataset.form === "bucket") {
      db.bucket = [...(db.bucket || []), { id: uid(), text: form.text.value.trim() }].filter((b) => b.text);
      ui.freshForms = true;
      return refresh();
    }
    if (form.dataset.form === "filters") return closeDialog();
    if (form.dataset.form === "prefs") {
      const fd = new FormData(form);
      prefs = { interests: fd.getAll("interests"), budget: fd.get("budget"), area: fd.get("area"), when: fd.get("when"), explore: fd.has("explore") };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
      } catch (e) {} // private browsing: still works until the page closes
      closeDialog();
      render();
      return toast("Your picks are updated");
    }
  });

  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el.form?.dataset.form === "filters") {
      filters[el.name] = el.value;
      keepFilters();
      document.querySelector("#dialog-root .sheet-foot .btn").textContent = showCount();
      const now = document.querySelector(`#dialog-root [data-now="${el.name}"]`);
      if (now) now.textContent = filterLabel(el.name);
      return;
    }
    if (/^time\d$/.test(el.name)) showPickedTimes();
    if (el.matches("[data-plan-kind]")) {
      dlg.kind = el.value;
      return renderDialog();
    }
    if (el.matches("[data-suggest]")) {
      const time = el.value === "time";
      el.form.querySelector('[data-for="time"]').hidden = !time;
      el.form.querySelector('[data-for="label"]').hidden = time;
    }
    // "can't make it" needs nothing else
    if (el.name === "answer") {
      const rest = el.form.querySelector(".when-in");
      if (rest) rest.hidden = el.value === "no";
    }
  });

  document.addEventListener("input", (e) => {
    // the @ is already shown in front of the box, so drop any @ the person types or pastes
    if (e.target.matches(".input-prefix input") && e.target.value.includes("@")) {
      const at = e.target.selectionStart;
      const before = e.target.value.length;
      e.target.value = e.target.value.replace(/@/g, "");
      const pos = Math.max(0, at - (before - e.target.value.length));
      e.target.setSelectionRange(pos, pos);
    }
    if (/^act\d$/.test(e.target.name)) hideKnownCost(e.target, true);
    if (e.target.dataset.preview === "letter") {
      const p = document.getElementById("letter-preview");
      p.textContent = e.target.value;
      p.hidden = !e.target.value;
    }
  });

  // remember whether the extra plan fields are open when the pop-up redraws
  document.addEventListener("toggle", (e) => dlg && e.target.matches?.("[data-more]") && (dlg.more = e.target.open), true);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && dlg) closeDialog();
  });

  window.addEventListener("popstate", () => {
    if (dlg && !history.state?.popup) closeDialog();
    if (PAGE === "discover") keepFilters(); // the step under the pop-up has the old address
  });
  if (history.state?.popup) history.replaceState(null, ""); // page reloaded while a pop-up was open

  window.addEventListener("hashchange", () => {
    ui.editReply = false;
    if (PAGE !== "join") return render(), window.scrollTo(0, 0);
    ui.join = { loaded: false, plan: null, error: "" };
    loadJoin();
  });

  boot();
})();
