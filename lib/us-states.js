// The 50 states by their two letters, for the US Cast Map (lib/us-waters.js) and the US Fly Board (lib/board.js).
export const US_STATES = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming" };
// The three the site is about, and so the ones on the Fly Board itself.
export const HOME_STATES = { TN: "Tennessee", NC: "North Carolina", GA: "Georgia" };
export const stateIn = (v) => (Object.hasOwn(HOME_STATES, String(v)) ? String(v) : "");
export const usState = (v) => (Object.hasOwn(US_STATES, String(v)) ? String(v) : "");
// A pin that isn't for the home board: from another state, or from the US board with no state given.
export const isAway = (p) => (p.state ? !stateIn(p.state) : !!p.us);
