// run with: node tests/logic.test.js
const assert = require("node:assert/strict");
const { rankActivities, votesFor, recommend } = require("../js/logic.js");

const act = (id, category, priceAfter, area = "East") => ({ id, category, priceAfter, area, when: "any" });
const list = [act("a", "culture", 50), act("b", "sports", 0), act("c", "culture", 5), act("d", "culture", 5), act("e", "events", 0)];
const ids = (prefs, past) => rankActivities(list, prefs, past).map((x) => x.id).join("");
assert.equal(ids({}), "abcde"); // nothing chosen: the order in the file
assert.equal(ids({ interests: ["culture"], budget: "10" }), "cdbea"); // over budget goes last
assert.equal(ids({ interests: ["culture"], explore: true }), "acbde"); // third pick is something new
assert.equal(ids({ budget: "0" }), "beacd");
assert.equal(ids({}, ["events"])[0], "e"); // past memories count

const now = new Date("2030-01-01T00:00:00Z");
const opt = (id, kind, more) => ({ id, kind, over: 0, near: 0, cost: null, ...more });
const plan = {
  options: [
    opt("pricey", "activity", { cost: 40, over: 1 }),
    opt("cheap", "activity", { cost: 5 }),
    opt("past", "time", { starts_at: "2029-12-31T00:00:00Z" }),
    opt("late", "time", { starts_at: "2030-01-03T00:00:00Z" }),
    opt("early", "time", { starts_at: "2030-01-02T00:00:00Z" }),
  ],
  replies: [
    { answer: "going", votes: ["pricey", "cheap", "past", "late", "early"] },
    { answer: "maybe", votes: ["pricey", "past", "late", "early"] },
    { answer: "no", votes: ["cheap"] },
  ],
};
assert.equal(votesFor(plan, plan.options[1]), 1); // "can't make it" votes don't count
const r = recommend(plan, now);
assert.equal(r.activity.id, "cheap"); // fewer votes, but nobody is priced out
assert.equal(r.time.id, "early"); // a tie goes to the earlier time, and past times are skipped
assert.equal(r.place, null);

// two equally liked places: the one in the activity's area wins, but a clear favourite still beats it
const spots = (votes) => ({ options: [opt("run", "activity", { area: "North" }), opt("city", "place", { area: "Central" }), opt("yishun", "place", { area: "North" })], replies: votes.map((v) => ({ answer: "going", votes: ["run", ...v] })) });
assert.equal(recommend(spots([["city", "yishun"]]), now).place.id, "yishun");
assert.equal(recommend(spots([["city"], ["city"], ["city", "yishun"]]), now).place.id, "city");

// issue 1: equal votes, and everyone has the pass that makes the $30 one free
const deal = (over, pays) => ({ options: [opt("show", "activity", { cost: 30, over, pays }), opt("craft", "activity", { cost: 18, pays: 18 })], replies: [1, 2, 3].map(() => ({ answer: "going", votes: ["show", "craft"] })) });
assert.equal(recommend(deal(0, 0), now).activity.id, "show");
assert.equal(recommend(deal(1, 30), now).activity.id, "craft"); // nobody has it: the full price counts
console.log("logic: all checks passed");
