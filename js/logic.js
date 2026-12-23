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

  /* The option of each kind that suits most people. Going over someone's budget costs more than a vote gains. */
  function recommend(plan, now) {
    const score = (o) => votesFor(plan, o) - 2 * o.over + 0.5 * o.near;
    const pick = (kind, tie) =>
      plan.options
        .filter((o) => o.kind === kind && (kind !== "time" || new Date(o.starts_at) > now))
        .sort((a, b) => score(b) - score(a) || tie(a, b))[0] || null;
    const cost = (o) => (o.cost == null ? Infinity : Number(o.cost));
    return {
      activity: pick("activity", (a, b) => (cost(a) === cost(b) ? 0 : cost(a) - cost(b))),
      time: pick("time", (a, b) => new Date(a.starts_at) - new Date(b.starts_at)),
      place: pick("place", () => 0),
    };
  }

  const api = { rankActivities, votesFor, recommend };
  if (typeof module !== "undefined") module.exports = api;
  else root.LOGIC = api;
})(this);
