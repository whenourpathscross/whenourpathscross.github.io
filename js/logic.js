/* The two decisions CrossPaths makes for people: which activities to show first,
   and which arrangement suits a group. No page code here, so it can be tested:
   node tests/logic.test.js */
(function (root) {
  "use strict";

  /* Best matches first. With "open to new things" on, the third pick is always outside your usual interests. */
  function rankActivities(list, prefs, past) {
    const likes = new Set(prefs.interests || []);
    const score = (a) =>
      (likes.has(a.category) ? 3 : 0) +
      ((past || []).includes(a.category) ? 1 : 0) +
      (prefs.area && a.area === prefs.area ? 1 : 0) +
      (prefs.when && (a.when === "any" || a.when === prefs.when) ? 1 : 0) -
      (prefs.budget !== "" && prefs.budget != null && a.priceAfter > Number(prefs.budget) ? 5 : 0);
    const ranked = [...list].sort((a, b) => score(b) - score(a));
    if (!prefs.explore || !likes.size) return ranked;
    const fresh = ranked.find((a) => !likes.has(a.category));
    if (!fresh) return ranked;
    const rest = ranked.filter((a) => a !== fresh);
    rest.splice(2, 0, fresh);
    return rest;
  }

  const votesFor = (plan, option) => plan.replies.filter((r) => r.answer !== "no" && r.votes.includes(option.id)).length;

  /* The arrangement that suits most people. Going over someone's budget costs more than a vote gains,
     and the activity and meeting place are chosen together so they end up in the same area when possible. */
  function recommend(plan, now) {
    const score = (o) => (o ? votesFor(plan, o) - 2 * o.over + 0.5 * o.near : 0);
    const cost = (o) => Number(o?.pays ?? o?.cost ?? Infinity); // what the friends coming would really pay
    const of = (kind) => plan.options.filter((o) => o.kind === kind);
    const orNone = (list) => (list.length ? list : [null]);
    const apart = (a, p) => (a?.area && p?.area && a.area !== p.area ? 1 : 0);
    const pairs = orNone(of("activity")).flatMap((activity) => orNone(of("place")).map((place) => ({ activity, place, score: score(activity) + score(place) - apart(activity, place) })));
    const best = pairs.sort((x, y) => y.score - x.score || (cost(x.activity) === cost(y.activity) ? 0 : cost(x.activity) - cost(y.activity)))[0];
    const time = of("time")
      .filter((o) => new Date(o.starts_at) > now)
      .sort((a, b) => score(b) - score(a) || new Date(a.starts_at) - new Date(b.starts_at))[0];
    return { activity: best.activity, time: time || null, place: best.place };
  }

  const api = { rankActivities, votesFor, recommend };
  if (typeof module !== "undefined") module.exports = api;
  else root.LOGIC = api;
})(this);
