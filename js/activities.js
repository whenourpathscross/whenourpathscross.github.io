/* ============================================================
   THE ACTIVITIES SHOWN IN CROSSPATHS. This is the file to edit.

   To add a real activity: copy one { ... } block below, paste it
   before the closing ];, and change the words between the quotes.
   To remove one: delete its whole { ... } block.

   id          any short unique word, never reused   "pottery-jan"
   name        the title people see                  "Pottery for beginners"
   about       one or two sentences
   category    volunteering | workshops | culture | sports | events | everyday
   sustainable true or false
   price       normal price per person in dollars. 0 = free
   benefit     culturepass | activesg | "" (none)
   priceAfter  estimated price after that benefit. Same as price if there is none
   area        Central | North | North-East | East | West
   when        weekday | weekend | any
   source      a name from SOURCES below
   link        the official booking page. "" = use the source's homepage
   sample      true = shows a "Sample" label. Change to false once it is real
   ============================================================ */
window.ACTIVITIES = [
  {
    id: "a",
    name: "Activity A",
    about: "Placeholder for a performance or exhibition. The real description goes here.",
    category: "culture",
    sustainable: false,
    price: 30,
    benefit: "culturepass",
    priceAfter: 0,
    area: "Central",
    when: "weekend",
    source: "SG Culture Pass",
    link: "",
    sample: true,
  },
  {
    id: "b",
    name: "Activity B",
    about: "Placeholder for a heritage tour or workshop. The real description goes here.",
    category: "culture",
    sustainable: false,
    price: 45,
    benefit: "culturepass",
    priceAfter: 5,
    area: "East",
    when: "any",
    source: "SG Culture Pass",
    link: "",
    sample: true,
  },
  {
    id: "c",
    name: "Activity C",
    about: "Placeholder for booking a court, pool or gym together. The real description goes here.",
    category: "sports",
    sustainable: false,
    price: 8,
    benefit: "activesg",
    priceAfter: 0,
    area: "West",
    when: "any",
    source: "ActiveSG",
    link: "",
    sample: true,
  },
  {
    id: "d",
    name: "Activity D",
    about: "Placeholder for a beach clean-up. The real description goes here.",
    category: "volunteering",
    sustainable: true,
    price: 0,
    benefit: "",
    priceAfter: 0,
    area: "East",
    when: "weekend",
    source: "volunteer.gov.sg",
    link: "",
    sample: true,
  },
  {
    id: "e",
    name: "Activity E",
    about: "Placeholder for a community outreach session. The real description goes here.",
    category: "volunteering",
    sustainable: false,
    price: 0,
    benefit: "",
    priceAfter: 0,
    area: "North",
    when: "weekday",
    source: "Giving.sg",
    link: "",
    sample: true,
  },
  {
    id: "f",
    name: "Activity F",
    about: "Placeholder for a creative workshop. The real description goes here.",
    category: "workshops",
    sustainable: false,
    price: 18,
    benefit: "",
    priceAfter: 18,
    area: "North-East",
    when: "weekend",
    source: "onePA",
    link: "",
    sample: true,
  },
  {
    id: "g",
    name: "Activity G",
    about: "Placeholder for an upcycling workshop or repair café. The real description goes here.",
    category: "workshops",
    sustainable: true,
    price: 10,
    benefit: "",
    priceAfter: 10,
    area: "Central",
    when: "weekend",
    source: "Local groups",
    link: "",
    sample: true,
  },
  {
    id: "h",
    name: "Activity H",
    about: "Placeholder for a hobby meetup. The real description goes here.",
    category: "workshops",
    sustainable: false,
    price: 5,
    benefit: "",
    priceAfter: 5,
    area: "Central",
    when: "weekday",
    source: "Meetup",
    link: "",
    sample: true,
  },
  {
    id: "i",
    name: "Activity I",
    about: "Placeholder for a community event or festival. The real description goes here.",
    category: "events",
    sustainable: false,
    price: 0,
    benefit: "",
    priceAfter: 0,
    area: "West",
    when: "weekend",
    source: "Eventbrite",
    link: "",
    sample: true,
  },
  {
    id: "j",
    name: "Activity J",
    about: "Placeholder for a community gardening session. The real description goes here.",
    category: "everyday",
    sustainable: true,
    price: 0,
    benefit: "",
    priceAfter: 0,
    area: "North-East",
    when: "any",
    source: "Local groups",
    link: "",
    sample: true,
  },
  {
    id: "k",
    name: "Activity K",
    about: "Placeholder for something casual, such as a picnic or a walk. The real description goes here.",
    category: "everyday",
    sustainable: false,
    price: 0,
    benefit: "",
    priceAfter: 0,
    area: "North",
    when: "any",
    source: "Local groups",
    link: "",
    sample: true,
  },
];

/* The groups used by the filter buttons. */
window.CATEGORIES = {
  volunteering: { label: "Volunteering", icon: "hand-heart", colour: "pink-bg" },
  workshops: { label: "Hobbies", icon: "palette", colour: "yellow-bg" },
  culture: { label: "Arts & heritage", icon: "landmark", colour: "lavender-bg" },
  sports: { label: "Sports", icon: "dumbbell", colour: "blue-bg" },
  events: { label: "Events", icon: "party-popper", colour: "yellow-bg" },
  everyday: { label: "Everyday", icon: "coffee", colour: "pink-bg" },
};

/* Benefits people may already have. "who" is shown as a reminder, CrossPaths never checks it. */
window.BENEFITS = {
  culturepass: { name: "SG Culture Pass", who: "For Singapore Citizens aged 18 and above. Check your credits and the event on the official site.", link: "https://sgculturepass.gov.sg" },
  activesg: { name: "ActiveSG credits", who: "For ActiveSG members with credits left. Check your balance on the official site.", link: "https://www.activesgcircle.gov.sg" },
};

/* Where real activities could come from. None of these are connected yet. */
window.SOURCES = {
  "SG Culture Pass": { what: "Performances, exhibitions, heritage and workshops", link: "https://sgculturepass.gov.sg" },
  ActiveSG: { what: "Sports facilities and programmes", link: "https://www.activesgcircle.gov.sg" },
  onePA: { what: "Courses, interest groups and community events", link: "https://www.onepa.gov.sg" },
  "Giving.sg": { what: "Volunteering with charities", link: "https://www.giving.sg" },
  "volunteer.gov.sg": { what: "Volunteering with public agencies", link: "https://www.volunteer.gov.sg" },
  Meetup: { what: "Hobby meetups", link: "https://www.meetup.com" },
  Eventbrite: { what: "Local events", link: "https://www.eventbrite.sg" },
  "Local groups": { what: "Repair cafés, gardens and sustainable businesses", link: "" },
};
