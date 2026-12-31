// The one thing for sale: a private trip site for a group (lib/trip-orders.js). Its price and how long it stays up come from
// here. Set `priceSet` to true once Edward has settled `cents` and `months`: nobody can be charged while it's false, whatever is
// set in Vercel. The amounts are placeholders until then.
export const PLAN = { name: "Private trip site", cents: 9900, months: 12, priceSet: false };
export const LOOKS = {
  pick: "You choose for me", mountains: "Mountain ridges, like this site", creek: "Stone barns and spring creeks", lakes: "Lakes, pines and loons", downs: "Green English hills",
};
export const money = (c) => "$" + (c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0 });
