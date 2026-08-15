"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import PLACES from "@/data/places.json";
import STAYS from "@/data/stays.json";
import ADDONS from "@/data/addons.json";

/* ============================================================= *
 *  K-IPOH-CHI · IPOH                                            *
 *  An automated trip planner built on real, live-rated places.   *
 *  Warm Craft identity. Single-page preferences. Map-native.     *
 * ============================================================= */

const RM = (n) => "RM" + Math.round(n).toLocaleString();
const IPOH_CENTER = { lat: 4.5975, lng: 101.0901 };

/* ------------------------- real data ------------------------- */
/* Descriptions are the report's own original summaries, not review text. */

const CATS = {
  heritage: { label: "Heritage & temples", tag: "Heritage" },
  nature:   { label: "Nature & caves",     tag: "Nature" },
  food:     { label: "Food & dim sum",     tag: "Food" },
  wellness: { label: "Hot springs & calm", tag: "Wellness" },
  shopping: { label: "Malls & markets",    tag: "Shopping" },
};




const NIGHTLY_TIER = { hostel:65, boutique:200, luxury:1600 };
const TIER_LABEL = { hostel:"Hostel & guesthouse", boutique:"Boutique hotel", luxury:"Luxury retreat" };
const TIER_ORDER = ["hostel","boutique","luxury"];
const bumpTier = (current, to) => (!to || TIER_ORDER.indexOf(to) <= TIER_ORDER.indexOf(current)) ? current : to;

/* the requested user flow, mapped onto steps */
const STEPS = ["access","dates","prefs","draft","package","pricing","payment","invoice","trip","review","refine"];
const STEP_LABEL = {
  access:"Welcome", dates:"Trip dates", prefs:"Preferences", draft:"Itinerary draft", package:"Package",
  pricing:"Pricing", payment:"Payment", invoice:"Invoice & details", trip:"On your trip", review:"Review", refine:"Next time",
};

/* single-page preference model — dates now own trip length, so this owns who/how/what/where-sleep */
const PREF_GROUPS = [
  { id:"group", label:"Who's coming", help:"Shapes rooms and pacing.",
    options:[["solo","Just me"],["couple","The two of us"],["family","Family, with kids"],["friends","A group of friends"]] },
  { id:"pace", label:"Each day's pace", help:"How much to fit in.",
    options:[["gentle","Gentle · 2 stops"],["balanced","Balanced · 3 stops"],["full","Full · 4 stops"]] },
  { id:"interest", label:"What pulls you here", help:"Your main thread — we weave the rest in.",
    options:[["heritage","Heritage & temples"],["nature","Nature & caves"],["food","Food & dim sum"],["wellness","Hot springs & calm"],["shopping","Malls & markets"]] },
  { id:"stayTier", label:"Where you'll sleep", help:"A style — you'll pick the exact place next.",
    options:[["hostel","A friendly hostel"],["boutique","A boutique hotel"],["luxury","A luxury retreat"]] },
];

const GROUP_TRAVELERS = { solo:1, couple:2, family:4, friends:3 };

/* service-level packages, chosen after the itinerary draft.
   Named after kopi strengths — Kopi-C (with milk) is the deliberate middle
   option, the one the whole company is named after. */
const PACKAGES = [
  { id:"self", code:"KOPI-O", name:"Kopi-O", blurb:"Black. No frills. Full flexibility, lightest cost — you're in charge of the wheel.", addOns:[], serviceFee:0, stayBump:null, support:"Standard chat support", badge:null },
  { id:"comfort", code:"KOPI-C", name:"Kopi-C", blurb:"Coffee, plus condensed milk — a private driver and the small extras that smooth a trip.", addOns:["driver","transfer","esim"], serviceFee:120, stayBump:"boutique", support:"Priority chat, faster replies", badge:"Most Ordered" },
  { id:"concierge", code:"KOPI TARIK", name:"Kopi Tarik", blurb:"Pulled tall, made to order — driver, guides, transfers, everything arranged, nothing left to plan.", addOns:["driver","transfer","esim","walk","cave"], serviceFee:380, stayBump:"luxury", support:"A dedicated concierge, day and night", badge:null },
];

/* ------------------------ matching ------------------------ */
const conf = (p) => p.rating * Math.log10((p.reviews || 1) + 10);
function variantBoost(p, v) {
  if (v === "oldtown") return p.area === "oldtown" ? 2.2 : p.area === "outskirts" ? -2.5 : 0;
  if (v === "wider")   return p.area === "outskirts" ? 2.2 : 0;
  return 0;
}
function buildItinerary(profile, variant, nights) {
  const perDay = { gentle:2, balanced:3, full:4 }[variant.pace];
  const days = Number(nights);
  const sc = (p) => conf(p) + variantBoost(p, variant.emphasis) + (p.cat === profile.interest ? 1.4 : 0);
  const pool = PLACES.slice().sort((a, b) => sc(b) - sc(a));
  const foods = pool.filter((p) => p.cat === "food");
  const nonFood = pool.filter((p) => p.cat !== "food");
  const used = new Set();
  let fi = 0, ni = 0;
  const dayArr = [];
  for (let d = 0; d < days; d++) {
    const slots = [];
    while (slots.length < perDay) {
      let pick = null;
      if (slots.length === 1 && perDay >= 2) {
        while (fi < foods.length && used.has(foods[fi].id)) fi++;
        pick = foods[fi];
      } else {
        while (ni < nonFood.length && used.has(nonFood[ni].id)) ni++;
        pick = nonFood[ni];
      }
      if (!pick) pick = pool.find((p) => !used.has(p.id));
      if (!pick) break;
      used.add(pick.id); slots.push(pick.id);
    }
    dayArr.push({ slots });
  }
  return dayArr;
}
const ANGLES = [
  { key:"essential", name:"Essential Ipoh", blurb:"Your answers, read straight." },
  { key:"oldtown", name:"Old Town on Foot", blurb:"Heritage and coffee, walkable, gentler." },
  { key:"wider", name:"Wider Perak", blurb:"Caves, hills and hot springs beyond the city." },
];
const byId = (id) => PLACES.find((p) => p.id === id);
const stayById = (id) => STAYS.find((s) => s.id === id);
const placeIdOf = (link) => { const m = /place_id:([^&]+)/.exec(link || ""); return m ? m[1] : null; };

/* ------------------------ pricing ------------------------ */
function planPrice(plan) {
  const stay = stayById(plan.stayId);
  const nights = plan.nights;
  const stayTotal = nights * stay.nightly;
  let entries = 0;
  plan.days.forEach((d) => d.slots.forEach((id) => { entries += byId(id).entry; }));
  entries *= plan.travelers;
  let addons = 0;
  plan.addOns.forEach((aid) => {
    const a = ADDONS.find((x) => x.id === aid);
    addons += a.per === "person" ? a.price * plan.travelers : a.price;
  });
  const serviceFee = plan.serviceFee || 0;
  return { stay: stayTotal, entries, addons, serviceFee, nights, total: stayTotal + entries + addons + serviceFee };
}
function packagePreview(plan, pkg) {
  const bumped = bumpTier(plan.tier, pkg.stayBump);
  const stay = bumped === plan.tier ? stayById(plan.stayId) : STAYS.filter((s) => s.tier === bumped).sort((a, b) => conf(b) - conf(a))[0];
  const stayTotal = plan.nights * stay.nightly;
  let entries = 0; plan.days.forEach((d) => d.slots.forEach((id) => { entries += byId(id).entry; })); entries *= plan.travelers;
  let addons = 0; pkg.addOns.forEach((aid) => { const a = ADDONS.find((x) => x.id === aid); addons += a.per === "person" ? a.price * plan.travelers : a.price; });
  return stayTotal + entries + addons + pkg.serviceFee;
}

/* ------------------------ dates ------------------------ */
function addDays(iso, n) { const d = new Date(iso); d.setDate(d.getDate() + n); return d; }
function fmtDate(d, opts) { return d ? d.toLocaleDateString("en-MY", opts || { weekday:"short", day:"numeric", month:"short" }) : ""; }
function dateForDay(tripDate, dayIndex) { return tripDate ? addDays(tripDate, dayIndex) : null; }

/* ------------------------ trip bucket list ------------------------ */
const BUCKET_GENERIC = {
  heritage: ["Talk to a local about its history", "Notice one small detail most people walk past", "Learn a new word from a sign or plaque", "Take a photo you won't find on a postcard"],
  nature:   ["Sit still for five minutes and just listen", "Spot three different plants or creatures", "Get your shoes properly dirty", "Find the view the crowds miss"],
  food:     ["Order something you can't read the name of", "Ask what the owner's personal favourite is", "Eat it the way locals do", "Try the condiment on the table, not the one you'd pick"],
  wellness: ["Stay in until your fingers prune", "Have a slow, unhurried drink afterward", "Leave your phone in the bag for twenty minutes", "Say thanks to whoever's looking after the place"],
  shopping: ["Haggle for something small, just for the fun of it", "Find one thing you didn't expect to see", "Ask a stallholder how long they've been trading", "Buy a gift for someone, not yourself"],
};
const BUCKET_BONUS = [
  ["concubine lane", "Spot a piece of street art or a mural"],
  ["kellie's castle", "Find the entrance to the underground tunnel"],
  ["kallumalai", "Watch the resident peacocks for a minute"],
  ["gua tempurung", "Touch a stalactite — carefully"],
  ["birch memorial", "Picture it lit up after dark"],
  ["night market", "Pick the stall with the longest queue"],
  ["kledang", "Name three landmarks from the top"],
  ["sam poh tong", "Find the turtle pond"],
  ["han chin pet soo", "Spot the original opium-smoking exhibit"],
  ["tambun musk melon", "Taste a melon variety you've never had"],
  ["banjaran hotsprings", "Stay in the water till your fingers prune"],
  ["alexander yong", "Get a postcard mailed home from the studio"],
  ["time tunnel", "Sit in the vintage barber's chair"],
  ["heritage trail", "Find a mural not on the official map"],
  ["clock tower", "Picture it lit up after dark"],
];
function bucketListFor(place) {
  const generic = (BUCKET_GENERIC[place.cat] || BUCKET_GENERIC.heritage).slice(0, 4);
  const hit = BUCKET_BONUS.find(([k]) => place.name.toLowerCase().includes(k));
  return hit ? [...generic, hit[1]] : generic;
}
const ckey = (di, si) => di + "-" + si;

/* =============================== styles =============================== */
const CSS = `
.ip{--cream:#FBF2E3;--ink:#241A14;--clay:#C88A3D;--sage:#3E6957;--paper:#F3E6CF;--line:rgba(36,26,20,.15);--soft:rgba(36,26,20,.08);position:relative;background:var(--cream);color:var(--ink);font-family:var(--font-instrument),Arial,sans-serif;min-height:100vh;-webkit-font-smoothing:antialiased;line-height:1.55;isolation:isolate;}
.ip *{box-sizing:border-box;}
.ip-wrap{max-width:760px;margin:0 auto;padding:0 22px;position:relative;z-index:1;}
.ip-disp{font-family:var(--font-bricolage),Georgia,serif;font-weight:500;line-height:1.03;letter-spacing:-.01em;margin:0;}
.ip-serif{font-family:var(--font-bricolage),Georgia,serif;}
.ip-ital{font-family:var(--font-instrument),Arial,sans-serif;font-style:normal;font-weight:400;color:var(--ink);}
.ip-eye{font-family:var(--font-jetbrains),monospace;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:var(--clay);font-weight:500;}
.ip-mono{font-family:var(--font-jetbrains),monospace;}
.ip-mut{color:rgba(36,26,20,.6);}
.ip-rule{height:1px;background:var(--line);border:0;margin:0;}
.ip-rc{height:2px;width:48px;background:var(--clay);border:0;margin:0;}
.ip-btn{font-family:var(--font-instrument),sans-serif;font-size:15px;font-weight:500;background:var(--clay);color:var(--cream);border:1px solid var(--clay);padding:13px 24px;border-radius:5px;cursor:pointer;display:inline-flex;align-items:center;gap:9px;transition:background .16s,transform .12s;}
.ip-btn:hover{background:#9d5527;} .ip-btn:active{transform:translateY(1px);}
.ip-btn:disabled{opacity:.35;cursor:not-allowed;}
.ip-ghost{background:transparent;color:var(--ink);border:1px solid var(--line);}
.ip-ghost:hover{background:rgba(36,26,20,.04);}
.ip-sm{font-size:13.5px;padding:9px 15px;}
.ip-link{background:none;border:0;color:var(--clay);font-family:var(--font-jetbrains),monospace;font-size:11px;letter-spacing:.12em;text-transform:uppercase;cursor:pointer;padding:6px 0;}
.ip-link:hover{text-decoration:underline;}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--clay);outline-offset:2px;}
.ip-panel{background:var(--paper);border:1px solid var(--line);border-radius:8px;}
.ip-chip{display:inline-flex;align-items:center;gap:6px;font-family:var(--font-jetbrains),monospace;font-size:10px;letter-spacing:.1em;text-transform:uppercase;border:1px solid var(--line);border-radius:3px;padding:4px 10px;color:rgba(36,26,20,.65);}
.ip-chip.clay{border-color:var(--clay);color:var(--clay);}
.ip-chip.sage{border-color:var(--sage);color:var(--sage);}
/* map background (decorative, full-bleed, behind everything) */
.ip-mapbg{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;opacity:.55;}
.ip-mapbg svg{width:100%;height:100%;}
/* single-page preference chips */
.ip-pgroup{margin-bottom:28px;}
.ip-pgrid{display:flex;flex-wrap:wrap;gap:9px;margin-top:10px;}
.ip-pchip{font-family:var(--font-instrument),sans-serif;font-size:14.5px;background:var(--paper);border:1px solid var(--line);border-radius:5px;padding:10px 18px;cursor:pointer;color:var(--ink);transition:border-color .14s,background .14s,transform .1s;}
.ip-pchip:hover{border-color:rgba(36,26,20,.4);}
.ip-pchip.sel{background:var(--clay);border-color:var(--clay);color:var(--cream);}
.ip-pchip.sel:active{transform:translateY(1px);}
/* legacy option list (used in sheets) */
.ip-opt{width:100%;text-align:left;background:var(--paper);border:1px solid var(--line);border-radius:6px;padding:16px 18px;cursor:pointer;font-size:16px;color:var(--ink);font-family:var(--font-instrument),sans-serif;display:flex;align-items:center;justify-content:space-between;gap:12px;transition:border-color .14s,box-shadow .14s;}
.ip-opt:hover{border-color:rgba(36,26,20,.4);}
.ip-opt.sel{border-color:var(--clay);box-shadow:inset 0 0 0 1px var(--clay);background:#fff;}
/* top */
.ip-top{position:sticky;top:0;background:rgba(244,237,228,.92);backdrop-filter:blur(6px);z-index:20;border-bottom:1px solid var(--line);}
.ip-brand-link{font-family:var(--font-jetbrains),monospace;font-size:11px;letter-spacing:.24em;text-transform:uppercase;color:var(--ink);text-decoration:none;display:inline-flex;align-items:center;transition:opacity .14s;}
.ip-brand-link:hover{opacity:.65;}
/* slim progress */
.ip-prog{height:2px;background:var(--soft);position:relative;}
.ip-prog-bar{height:2px;background:var(--clay);transition:width .35s ease;}
.ip-prog-lab{display:flex;justify-content:space-between;padding:7px 0 0;}
/* place row */
.ip-place{display:flex;align-items:center;gap:12px;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--soft);padding:14px 4px;cursor:pointer;transition:background .12s;}
.ip-place:hover{background:rgba(36,26,20,.03);}
.ip-place:last-child{border-bottom:0;}
.ip-day{border-left:2px solid var(--clay);padding-left:16px;margin-bottom:10px;}
/* sheet */
.ip-back{position:fixed;inset:0;background:rgba(36,26,20,.42);z-index:40;display:flex;align-items:flex-end;justify-content:center;animation:ipbd .18s ease;}
@keyframes ipbd{from{opacity:0}to{opacity:1}}
.ip-sheet{background:var(--cream);width:100%;max-width:540px;max-height:88vh;overflow:auto;border-radius:16px 16px 0 0;padding:10px 22px 26px;animation:ipup .26s cubic-bezier(.2,.8,.2,1);}
@media(min-width:640px){.ip-back{align-items:center;}.ip-sheet{border-radius:12px;max-height:84vh;}}
@keyframes ipup{from{transform:translateY(26px);opacity:.5}to{transform:none;opacity:1}}
.ip-grip{width:38px;height:4px;border-radius:4px;background:var(--line);margin:8px auto 12px;}
/* accordion */
.ip-acc-h{width:100%;display:flex;justify-content:space-between;align-items:center;padding:16px 2px;background:none;border:0;border-top:1px solid var(--line);cursor:pointer;font-family:var(--font-bricolage),serif;font-size:18px;color:var(--ink);}
/* chat */
.ip-bubble{max-width:82%;padding:11px 15px;border-radius:13px;font-size:14.5px;line-height:1.5;}
.ip-bubble.bot{background:var(--paper);border:1px solid var(--line);border-bottom-left-radius:3px;align-self:flex-start;}
.ip-bubble.me{background:var(--ink);color:var(--cream);border-bottom-right-radius:3px;align-self:flex-end;}
.ip-input{width:100%;font-family:var(--font-instrument),sans-serif;font-size:15px;padding:12px 14px;border:1px solid var(--line);border-radius:6px;background:#fff;color:var(--ink);}
.ip-star{font-size:32px;line-height:1;cursor:pointer;color:var(--line);background:none;border:0;padding:0 4px;}
.ip-star.on{color:var(--clay);}
.ip-fade{animation:ipf .45s ease both;}
@keyframes ipf{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.ip-pulse{width:8px;height:8px;border-radius:50%;background:var(--sage);display:inline-block;animation:ipp 1s ease-in-out infinite;}
@keyframes ipp{0%,100%{opacity:.3}50%{opacity:1}}
.ip-bar{position:sticky;bottom:0;background:var(--cream);border-top:1px solid var(--line);padding:14px 0;display:flex;align-items:center;justify-content:space-between;gap:14px;}
/* map toggle + illustrative map */
.ip-toggle{display:inline-flex;border:1px solid var(--line);border-radius:5px;padding:3px;gap:2px;}
.ip-toggle button{border:0;background:none;font-family:var(--font-jetbrains),monospace;font-size:11px;letter-spacing:.1em;text-transform:uppercase;padding:7px 14px;border-radius:3px;cursor:pointer;color:rgba(36,26,20,.6);}
.ip-toggle button.on{background:var(--clay);color:var(--cream);}
.ip-illus{position:relative;width:100%;aspect-ratio:4/3;background:var(--paper);border:1px solid var(--line);border-radius:10px;overflow:hidden;}
.ip-pin{position:absolute;transform:translate(-50%,-100%);cursor:pointer;display:flex;flex-direction:column;align-items:center;}
.ip-pin-dot{width:22px;height:22px;border-radius:50% 50% 50% 0;background:var(--clay);transform:rotate(-45deg);border:2px solid var(--paper);box-shadow:0 1px 3px rgba(36,26,20,.3);display:flex;align-items:center;justify-content:center;}
.ip-pin-dot span{transform:rotate(45deg);font-family:var(--font-jetbrains),monospace;font-size:9px;color:var(--cream);font-weight:600;}
.ip-pin:hover .ip-pin-dot{background:var(--ink);}
/* floating assistant */
.ip-fab{position:fixed;right:20px;bottom:20px;z-index:30;width:52px;height:52px;border-radius:50%;background:var(--ink);color:var(--cream);border:0;cursor:pointer;box-shadow:0 4px 14px rgba(36,26,20,.28);display:flex;align-items:center;justify-content:center;transition:transform .15s;}
.ip-fab:hover{transform:scale(1.06);}
.ip-fab-panel{position:fixed;right:20px;bottom:82px;z-index:30;width:min(340px,calc(100vw - 40px));background:var(--cream);border:1px solid var(--line);border-radius:12px;box-shadow:0 10px 32px rgba(36,26,20,.22);padding:14px;animation:ipup .2s ease;}
@media(prefers-reduced-motion:reduce){.ip-fade,.ip-sheet,.ip-back,.ip-pulse,.ip-fab-panel{animation:none;}.ip-btn,.ip-fab{transition:none;}}

/* calendar */
.ip-cal{border:1px solid var(--line);border-radius:10px;background:var(--paper);padding:16px;max-width:360px;}
.ip-cal-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;}
.ip-cal-nav{background:none;border:1px solid var(--line);border-radius:5px;width:28px;height:28px;cursor:pointer;color:var(--ink);font-family:var(--font-jetbrains),monospace;}
.ip-cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;}
.ip-cal-dow{font-family:var(--font-jetbrains),monospace;font-size:9.5px;letter-spacing:.06em;text-transform:uppercase;color:rgba(36,26,20,.45);text-align:center;padding-bottom:4px;}
.ip-cal-day{aspect-ratio:1;border:0;background:none;border-radius:6px;font-family:var(--font-instrument),sans-serif;font-size:13.5px;color:var(--ink);cursor:pointer;display:flex;align-items:center;justify-content:center;}
.ip-cal-day:hover:not(:disabled){background:rgba(36,26,20,.06);}
.ip-cal-day:disabled{color:rgba(36,26,20,.25);cursor:not-allowed;}
.ip-cal-day.sel{background:var(--clay);color:var(--cream);}
.ip-cal-day.today{box-shadow:inset 0 0 0 1px var(--clay);}
/* package cards */
.ip-pkg{border:1px solid var(--line);border-radius:6px;padding:20px;cursor:pointer;background:var(--paper);transition:border-color .14s,box-shadow .14s,transform .14s;}
.ip-pkg:hover{border-color:rgba(36,26,20,.35);}
.ip-pkg.sel{border-color:var(--clay);box-shadow:inset 0 0 0 1.5px var(--clay);background:#fff;}
/* the featured tier (Kopi-C) reads as an upgrade at rest, not just on hover/select */
.ip-pkg.feature{background:var(--ink);border-color:var(--ink);color:var(--cream);transform:scale(1.015);}
.ip-pkg.feature:hover{border-color:var(--clay);}
.ip-pkg.feature.sel{border-color:var(--clay);box-shadow:inset 0 0 0 1.5px var(--clay);background:var(--ink);}
.ip-pkg.feature .ip-mut{color:rgba(251,242,227,.62);}
.ip-pkg.feature .ip-chip{border-color:rgba(251,242,227,.3);color:rgba(251,242,227,.8);}
.ip-pkg.feature .ip-chip.clay{border-color:var(--clay);color:var(--clay);}
/* hero + other full-bleed dark surfaces */
.ip-dark{background:var(--ink);color:var(--cream);}
.ip-dark .ip-mut{color:rgba(251,242,227,.62);}
.ip-dark .ip-ital{color:rgba(251,242,227,.9);}
/* checkpoint timeline */
.ip-ckpt{border:1px solid var(--line);border-radius:6px;background:var(--paper);margin-bottom:12px;overflow:hidden;}
/* the stop you're at right now, not just a bullet in a list */
.ip-ckpt.now{background:var(--ink);border-color:var(--ink);color:var(--cream);}
.ip-ckpt.now .ip-mut{color:rgba(251,242,227,.62);}
.ip-ckpt.now .ip-bucket-row{border-bottom-color:rgba(251,242,227,.12);}
.ip-ckpt.now .ip-cb{border-color:rgba(251,242,227,.4);background:transparent;}
.ip-ckpt-h{width:100%;display:flex;align-items:center;gap:12px;padding:14px 16px;background:none;border:0;cursor:pointer;text-align:left;}
.ip-ckpt-num{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-family:var(--font-jetbrains),monospace;font-size:12px;flex-shrink:0;border:1.5px solid var(--line);color:rgba(36,26,20,.5);}
.ip-ckpt-num.done{background:var(--sage);border-color:var(--sage);color:var(--cream);}
.ip-ckpt-num.now{background:var(--clay);border-color:var(--clay);color:var(--cream);}
.ip-bucket-row{display:flex;align-items:flex-start;gap:10px;padding:8px 0;border-bottom:1px solid var(--soft);cursor:pointer;}
.ip-bucket-row:last-child{border-bottom:0;}
.ip-cb{width:18px;height:18px;border-radius:4px;border:1.5px solid var(--line);flex-shrink:0;margin-top:1px;display:flex;align-items:center;justify-content:center;background:#fff;}
.ip-cb.on{background:var(--sage);border-color:var(--sage);}
.ip-bucket-text{font-size:14px;line-height:1.4;}
.ip-bucket-text.done{color:rgba(36,26,20,.45);text-decoration:line-through;}
/* driver card */
.ip-driver{display:flex;gap:14px;align-items:center;padding:14px;background:var(--paper);border:1px solid var(--line);border-radius:10px;}
.ip-driver-av{width:46px;height:46px;border-radius:50%;background:var(--clay);color:var(--cream);display:flex;align-items:center;justify-content:center;font-family:var(--font-bricolage),serif;font-size:18px;flex-shrink:0;}
`;

/* =============================== helpers: map ============================== */
function useGoogleMaps(apiKey) {
  const [status, setStatus] = useState("idle");
  useEffect(() => {
    if (!apiKey) { setStatus("idle"); return; }
    if (window.google && window.google.maps) { setStatus("ready"); return; }
    const existing = document.getElementById("ip-gmaps-script");
    if (existing) { setStatus("loading"); existing.addEventListener("load", () => setStatus("ready")); return; }
    setStatus("loading");
    const script = document.createElement("script");
    script.id = "ip-gmaps-script";
    script.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(apiKey) + "&libraries=places";
    script.async = true;
    script.onload = () => setStatus("ready");
    script.onerror = () => setStatus("error");
    document.head.appendChild(script);
  }, [apiKey]);
  return status;
}

const MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#FBF2E3" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#241A14" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#F3E6CF" }] },
  { featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#F3E6CF" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#e3d9c8" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#c9d4c5" }] },
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: "#efe6d8" }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#c9bda6" }] },
];

function directionsUrl(dayPlaces) {
  const addrs = dayPlaces.map((p) => encodeURIComponent(p.address));
  if (addrs.length === 0) return null;
  const destination = addrs[addrs.length - 1];
  const waypoints = addrs.slice(0, -1).join("|");
  let url = "https://www.google.com/maps/dir/?api=1&destination=" + destination + "&travelmode=driving";
  if (waypoints) url += "&waypoints=" + waypoints;
  return url;
}

function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function pseudo(id, salt) { return (hashStr(id + salt) % 1000) / 1000; }
function illusPos(place) {
  const rx = pseudo(place.id, "x"), ry = pseudo(place.id, "y");
  if (place.area === "oldtown") return { x: 38 + rx * 20, y: 50 + ry * 16 };
  if (place.area === "outskirts") {
    const angle = rx * 2 * Math.PI, radius = 40 + ry * 8;
    return { x: 48 + Math.cos(angle) * radius, y: 50 + Math.sin(angle) * radius * 0.85 };
  }
  return { x: 20 + rx * 58, y: 22 + ry * 62 };
}

/* deterministic demo driver, seeded from the booking reference */
const DRIVER_NAMES = ["Encik Razak", "Puan Siti", "Mr. Tan Wei Ming", "Encik Kumar", "Puan Aishah", "Mr. Lim Chong Wei"];
const DRIVER_CARS = ["Perodua Alza (silver)", "Toyota Innova (white)", "Honda City (grey)", "Proton Persona (black)"];
function driverFor(ref) {
  const h = hashStr(ref);
  return {
    name: DRIVER_NAMES[h % DRIVER_NAMES.length],
    car: DRIVER_CARS[(h >> 3) % DRIVER_CARS.length],
    plate: "P" + String.fromCharCode(65 + (h % 26)) + String.fromCharCode(65 + ((h >> 2) % 26)) + " " + (1000 + (h % 8999)),
    phone: "+60 1" + (2 + (h % 8)) + "-" + String(100 + (h % 899)) + " " + String(1000 + (h % 8999)).slice(0,4),
  };
}

/* =============================== app =============================== */

export default function App() {
  const [step, setStep] = useState("access");
  const [answers, setAnswers] = useState({});
  const [returning, setReturning] = useState(false);
  const [tripDate, setTripDate] = useState(null);
  const [nights, setNights] = useState(2);
  const [plan, setPlan] = useState(null);
  const [pkgId, setPkgId] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [avail, setAvail] = useState({});
  const [form, setForm] = useState({ name:"", email:"" });
  const [booking, setBooking] = useState(null);
  const [notifyDone, setNotifyDone] = useState(false);
  const [visited, setVisited] = useState({});
  const [bucketDone, setBucketDone] = useState({});
  const [chat, setChat] = useState([{ who:"bot", text:"Hi — I'm your Ipoh trip desk. Ask about changing a stop, what to pack, or where to eat. Type \"human\" for a person." }]);
  const [chatIn, setChatIn] = useState("");
  const [survey, setSurvey] = useState({ stars:0, text:"", done:false });
  const [mapKey, setMapKey] = useState("");
  const [assistantOpen, setAssistantOpen] = useState(false);
  const mapStatus = useGoogleMaps(mapKey);

  const profile = useMemo(() => ({ ...answers }), [answers]);
  const price = plan ? planPrice(plan) : null;
  const stepIdx = STEPS.indexOf(step);
  const allAnswered = PREF_GROUPS.every((g) => answers[g.id]);

  useEffect(() => {
    if (step !== "payment" || !plan) return;
    const ids = []; plan.days.forEach((d) => d.slots.forEach((id) => ids.push(id)));
    setAvail(Object.fromEntries(ids.map((id) => [id, "checking"])));
    const t = [];
    ids.forEach((id, i) => t.push(setTimeout(() => {
      setAvail((p) => ({ ...p, [id]: i === 1 && ids.length > 2 ? "limited" : "open" }));
      if (i === 1 && ids.length > 2) t.push(setTimeout(() => setAvail((p) => ({ ...p, [id]:"open" })), 850));
    }, 300 + i * 380)));
    return () => t.forEach(clearTimeout);
  }, [step]); // eslint-disable-line

  useEffect(() => {
    if (step !== "invoice") return;
    setNotifyDone(false);
    const t = setTimeout(() => setNotifyDone(true), 1100);
    return () => clearTimeout(t);
  }, [step]);

  const go = (s) => { setStep(s); setSheet(null); window.scrollTo({ top:0, behavior:"smooth" }); };

  function initDraft() {
    const tier = profile.stayTier;
    const stayId = STAYS.filter((s) => s.tier === tier).sort((a, b) => conf(b) - conf(a))[0].id;
    setPlan({
      days: buildItinerary(profile, { pace: profile.pace, emphasis: "essential" }, nights),
      angle: "essential",
      stayId, tier, nights,
      travelers: GROUP_TRAVELERS[profile.group] || 2,
      addOns: [], serviceFee: 0,
    });
    go("draft");
  }
  function regenerateAngle(angleKey) {
    setPlan((p) => ({ ...p, angle: angleKey, days: buildItinerary(profile, { pace: profile.pace, emphasis: angleKey }, p.days.length) }));
  }
  function choosePackage(pkg) {
    setPlan((p) => {
      const bumped = bumpTier(p.tier, pkg.stayBump);
      const stayId = bumped === p.tier ? p.stayId : STAYS.filter((s) => s.tier === bumped).sort((a, b) => conf(b) - conf(a))[0].id;
      return { ...p, tier: bumped, stayId, addOns: pkg.addOns, serviceFee: pkg.serviceFee };
    });
    setPkgId(pkg.id);
    go("pricing");
  }

  const used = () => { const s = new Set(); plan?.days.forEach((d) => d.slots.forEach((id) => s.add(id))); return s; };
  function replaceSlot(di, si, id) { setPlan((p) => { const days = p.days.map((d) => ({ slots:[...d.slots] })); days[di].slots[si] = id; return { ...p, days }; }); }
  function addToDay(di, id) { setPlan((p) => { const days = p.days.map((d) => ({ slots:[...d.slots] })); days[di].slots.push(id); return { ...p, days }; }); }
  function removeSlot(di, si) { setPlan((p) => { const days = p.days.map((d) => ({ slots:[...d.slots] })); days[di].slots.splice(si, 1); return { ...p, days }; }); }
  function addDay() { setPlan((p) => ({ ...p, days:[...p.days, { slots:[] }], nights: p.nights + 1 })); }
  function removeDay() { setPlan((p) => p.days.length > 1 ? ({ ...p, days: p.days.slice(0, -1), nights: Math.max(1, p.nights - 1) }) : p); }

  function confirm() {
    setBooking({ ref: "IPH-" + Math.floor(1000 + Math.random() * 9000), name: form.name || "Traveller", email: form.email || "you@example.com" });
    go("invoice");
  }
  function sendChat(text) {
    const t = (text ?? chatIn).trim(); if (!t) return;
    setChat((c) => [...c, { who:"me", text:t }, { who:"bot", text: botReply(t) }]); setChatIn("");
  }
  function toggleVisited(di, si) { setVisited((v) => ({ ...v, [ckey(di, si)]: !v[ckey(di, si)] })); }
  function toggleBucket(di, si, idx) { const k = ckey(di, si) + "-" + idx; setBucketDone((b) => ({ ...b, [k]: !b[k] })); }

  function refinedNote() {
    if (!plan) return "";
    const counts = {}; plan.days.forEach((d) => d.slots.forEach((id) => { const c = byId(id).cat; counts[c] = (counts[c] || 0) + 1; }));
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    if (top && top[0] !== profile.interest) return "You leaned into " + CATS[top[0]].label.toLowerCase() + " more than your stated " + CATS[profile.interest].label.toLowerCase() + ". Next time we'll surface that first.";
    return "Your choices matched your profile closely — we'll keep " + CATS[profile.interest].label.toLowerCase() + " front and centre next time.";
  }

  const assistantEligible = ["draft","package","pricing","payment","invoice","trip"].includes(step);

  return (
    <div className="ip">
      <style>{CSS}</style>
      <MapBackground />

      <div className="ip-top">
        <div className="ip-wrap" style={{ display:"flex", alignItems:"center", justifyContent:"space-between", height:58 }}>
          <Link href="/" className="ip-brand-link">
            <span aria-hidden style={{ marginRight:8 }}>←</span>K · IPOH · CHI
          </Link>
          <span className="ip-mono" style={{ fontSize:10.5, letterSpacing:".12em", color:"var(--clay)", textTransform:"uppercase" }}>{STEP_LABEL[step]}</span>
        </div>
        <div className="ip-wrap" style={{ paddingBottom:8 }}>
          <div className="ip-prog"><div className="ip-prog-bar" style={{ width: ((stepIdx + 1) / STEPS.length * 100) + "%" }} /></div>
          <div className="ip-prog-lab">
            <span className="ip-mono ip-mut" style={{ fontSize:10.5, letterSpacing:".12em" }}>{String(stepIdx + 1).padStart(2,"0")} / {STEPS.length}</span>
          </div>
        </div>
      </div>

      <div className="ip-wrap" style={{ paddingTop:40, paddingBottom:40 }}>
        {step === "access" && <Access returning={returning} onNext={() => go(returning ? "draft" : "dates")} />}
        {step === "dates" && <DatesScreen tripDate={tripDate} setTripDate={setTripDate} nights={nights} setNights={setNights} onBack={() => go("access")} onNext={() => go("prefs")} />}
        {step === "prefs" && <Prefs answers={answers} setAnswers={setAnswers} allAnswered={allAnswered} onBack={() => go("dates")} onDone={initDraft} />}
        {step === "draft" && plan && <Draft plan={plan} profile={profile} price={price} tripDate={tripDate} mapKey={mapKey} setMapKey={setMapKey} mapStatus={mapStatus}
          onAngle={regenerateAngle}
          openDetail={(di, si) => setSheet({ type:"detail", di, si, id: plan.days[di].slots[si] })}
          openPicker={(di) => setSheet({ type:"picker", mode:"add", di })}
          openSettings={() => setSheet({ type:"settings" })}
          addDay={addDay} removeDay={removeDay} onBack={() => go("prefs")} onNext={() => go("package")} />}
        {step === "package" && plan && <PackageScreen plan={plan} pkgId={pkgId} onPick={choosePackage} onBack={() => go("draft")} />}
        {step === "pricing" && plan && price && <Pricing plan={plan} price={price} pkgId={pkgId} onEditDraft={() => go("draft")} onEditPackage={() => go("package")} onBack={() => go("package")} onNext={() => go("payment")} />}
        {step === "payment" && plan && <Payment plan={plan} price={price} avail={avail} form={form} setForm={setForm} onBack={() => go("pricing")} onConfirm={confirm} />}
        {step === "invoice" && booking && <Invoice plan={plan} price={price} booking={booking} tripDate={tripDate} notifyDone={notifyDone} onNext={() => go("trip")} />}
        {step === "trip" && plan && <TripJourney plan={plan} tripDate={tripDate} visited={visited} toggleVisited={toggleVisited} bucketDone={bucketDone} toggleBucket={toggleBucket} onFinish={() => go("review")} />}
        {step === "review" && <Review survey={survey} setSurvey={setSurvey} onNext={() => go("refine")} />}
        {step === "refine" && <Refine note={refinedNote()} onAgain={() => { setReturning(true); setPlan(null); setPkgId(null); setBooking(null); setVisited({}); setBucketDone({}); setSurvey({ stars:0, text:"", done:false }); go("access"); }} />}
      </div>

      {sheet && (
        <div className="ip-back" onClick={() => setSheet(null)}>
          <div className="ip-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="ip-grip" />
            {sheet.type === "detail" && (
              <PlaceDetail place={byId(sheet.id)}
                onSwap={() => setSheet({ type:"picker", mode:"swap", di:sheet.di, si:sheet.si })}
                onRemove={() => { removeSlot(sheet.di, sheet.si); setSheet(null); }} />
            )}
            {sheet.type === "picker" && (
              <Picker used={used()} onClose={() => setSheet(null)}
                onPick={(id) => { if (sheet.mode === "swap") replaceSlot(sheet.di, sheet.si, id); else addToDay(sheet.di, id); setSheet(null); }} />
            )}
            {sheet.type === "settings" && plan && (
              <Settings plan={plan} price={price}
                setStay={(id) => setPlan((p) => ({ ...p, stayId:id, tier: stayById(id).tier }))}
                setTravelers={(n) => setPlan((p) => ({ ...p, travelers:n }))}
                setNights={(n) => setPlan((p) => ({ ...p, nights:n }))}
                onClose={() => setSheet(null)} />
            )}
          </div>
        </div>
      )}

      {assistantEligible && (
        <FloatingAssistant open={assistantOpen} setOpen={setAssistantOpen} chat={chat} chatIn={chatIn} setChatIn={setChatIn} sendChat={sendChat} />
      )}

      <footer className="ip-wrap" style={{ padding:"22px 22px 40px", borderTop:"1px solid var(--line)", marginTop:10, display:"flex", justifyContent:"space-between", flexWrap:"wrap", gap:8 }}>
        <span className="ip-mono ip-mut" style={{ fontSize:10.5, letterSpacing:".12em", textTransform:"uppercase" }}>Ipoh · real places, real Google ratings</span>
        <span className="ip-mut" style={{ fontSize:12 }}>Demo — nothing is really booked or charged.</span>
      </footer>
    </div>
  );
}

/* ------------------------------ decorative map background ------------------------------ */
function MapBackground() {
  return (
    <div className="ip-mapbg" aria-hidden="true">
      <svg viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" fill="none">
        <path d="M120 -20 C 90 60, 160 120, 130 200 C 100 280, 175 340, 150 420 C 128 490, 190 560, 165 640 C 145 710, 200 760, 180 830"
          stroke="var(--ink)" strokeOpacity="0.10" strokeWidth="2.4" />
        {[0,1,2,3,4,5,6,7,8,9,10,11].map((i) => (
          <line key={i} x1={0} y1={60 + i * 68} x2={400} y2={40 + i * 68} stroke="var(--ink)" strokeOpacity="0.045" strokeWidth="1" />
        ))}
        {[[60,150],[110,320],[70,520],[130,690]].map(([cx,cy], i) => (
          <g key={i}>
            <circle cx={cx} cy={cy} r="14" stroke="var(--clay)" strokeOpacity="0.16" strokeWidth="1.4" />
            <circle cx={cx} cy={cy} r="24" stroke="var(--clay)" strokeOpacity="0.10" strokeWidth="1.4" />
            <circle cx={cx} cy={cy} r="34" stroke="var(--clay)" strokeOpacity="0.06" strokeWidth="1.4" />
          </g>
        ))}
        {[[300,110],[330,260],[290,440],[320,610],[280,760]].map(([cx,cy], i) => (
          <g key={"r"+i}>
            <circle cx={cx} cy={cy} r="16" stroke="var(--ink)" strokeOpacity="0.09" strokeWidth="1.4" />
            <circle cx={cx} cy={cy} r="27" stroke="var(--ink)" strokeOpacity="0.055" strokeWidth="1.4" />
          </g>
        ))}
        {[[210,180],[240,380],[220,560]].map(([x,y], i) => <circle key={"d"+i} cx={x} cy={y} r="3" fill="var(--clay)" opacity="0.18" />)}
      </svg>
    </div>
  );
}

/* ------------------------------ 1. Access ------------------------------ */
function Access({ returning, onNext }) {
  return (
    <div className="ip-fade" style={{ paddingTop:20 }}>
      <div className="ip-eye" style={{ marginBottom:18 }}>Step 01 · Welcome</div>
      {returning && (
        <div className="ip-panel" style={{ padding:"12px 16px", marginBottom:24, borderColor:"var(--sage)", display:"flex", gap:10, alignItems:"center" }}>
          <span className="ip-pulse" /><span style={{ fontSize:14 }}>Welcome back — your last trip's saved. We'll skip straight to a fresh draft.</span>
        </div>
      )}
      <h2 className="ip-disp" style={{ fontSize:"clamp(30px,6vw,48px)" }}>Let's plan Ipoh.</h2>
      <p className="ip-ital ip-mut" style={{ fontSize:19, marginTop:14, maxWidth:520, lineHeight:1.4 }}>
        Old Town shophouses and cave temples, limestone hills and hot springs, unmissable dim sum. Pick your dates first.
      </p>
      <div style={{ marginTop:36 }}><button className="ip-btn" onClick={onNext}>{returning ? "Start a new trip →" : "Begin →"}</button></div>
    </div>
  );
}

/* ------------------------------ 2. Trip dates ------------------------------ */
function DatesScreen({ tripDate, setTripDate, nights, setNights, onBack, onNext }) {
  const today = useMemo(() => { const d = new Date(); d.setHours(0,0,0,0); return d; }, []);
  const [viewMonth, setViewMonth] = useState(() => { const d = tripDate ? new Date(tripDate) : new Date(); d.setDate(1); d.setHours(0,0,0,0); return d; });
  const dows = ["Mo","Tu","We","Th","Fr","Sa","Su"];
  const cells = useMemo(() => {
    const y = viewMonth.getFullYear(), m = viewMonth.getMonth();
    const first = new Date(y, m, 1);
    const start = (first.getDay() + 6) % 7;
    const days = new Date(y, m + 1, 0).getDate();
    const arr = []; for (let i = 0; i < start; i++) arr.push(null);
    for (let d = 1; d <= days; d++) arr.push(new Date(y, m, d));
    return arr;
  }, [viewMonth]);
  const sameDay = (a, b) => a && b && a.toDateString() === b.toDateString();
  const selected = tripDate ? new Date(tripDate) : null;
  const end = tripDate ? addDays(tripDate, nights) : null;

  return (
    <div className="ip-fade" style={{ paddingTop:8 }}>
      <div className="ip-eye" style={{ marginBottom:14 }}>Step 02 · Trip dates</div>
      <h2 className="ip-disp" style={{ fontSize:"clamp(28px,5.4vw,42px)" }}>When are you going?</h2>
      <p className="ip-ital ip-mut" style={{ fontSize:17, marginTop:10, marginBottom:24 }}>Pick a start date and how many nights.</p>

      <div style={{ display:"flex", gap:28, flexWrap:"wrap", alignItems:"flex-start" }}>
        <div className="ip-cal">
          <div className="ip-cal-head">
            <button className="ip-cal-nav" onClick={() => setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))} aria-label="Previous month">‹</button>
            <span className="ip-serif" style={{ fontSize:16 }}>{viewMonth.toLocaleDateString("en-MY", { month:"long", year:"numeric" })}</span>
            <button className="ip-cal-nav" onClick={() => setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))} aria-label="Next month">›</button>
          </div>
          <div className="ip-cal-grid">
            {dows.map((d) => <div key={d} className="ip-cal-dow">{d}</div>)}
            {cells.map((d, i) => {
              if (!d) return <div key={i} />;
              const past = d < today;
              return (
                <button key={i} className={"ip-cal-day " + (sameDay(d, selected) ? "sel " : "") + (sameDay(d, today) ? "today" : "")}
                  disabled={past} onClick={() => setTripDate(d.toISOString())}>{d.getDate()}</button>
              );
            })}
          </div>
        </div>

        <div style={{ flex:1, minWidth:220 }}>
          <div className="ip-mono ip-mut" style={{ fontSize:10.5, letterSpacing:".14em", textTransform:"uppercase", marginBottom:10 }}>Nights</div>
          <div style={{ display:"flex", alignItems:"center", border:"1px solid var(--line)", borderRadius:6, overflow:"hidden", maxWidth:180, marginBottom:20 }}>
            <button className="ip-btn ip-ghost" style={{ border:0, borderRadius:0, padding:"10px 16px" }} onClick={() => setNights((n) => Math.max(1, n - 1))} disabled={nights <= 1}>−</button>
            <span className="ip-mono" style={{ flex:1, textAlign:"center", fontSize:17 }}>{nights}</span>
            <button className="ip-btn ip-ghost" style={{ border:0, borderRadius:0, padding:"10px 16px" }} onClick={() => setNights((n) => Math.min(7, n + 1))} disabled={nights >= 7}>+</button>
          </div>
          {tripDate ? (
            <p className="ip-serif" style={{ fontSize:19, lineHeight:1.4 }}>{fmtDate(selected, { day:"numeric", month:"short" })} – {fmtDate(end, { day:"numeric", month:"short", year:"numeric" })}<br /><span className="ip-mut ip-ital" style={{ fontSize:15 }}>{nights} {nights === 1 ? "night" : "nights"} in Ipoh</span></p>
          ) : (
            <p className="ip-mut" style={{ fontSize:14.5 }}>Choose a start date on the calendar.</p>
          )}
        </div>
      </div>

      <div style={{ marginTop:36, display:"flex", gap:12 }}>
        <button className="ip-btn ip-ghost" onClick={onBack}>← Back</button>
        <button className="ip-btn" disabled={!tripDate} onClick={onNext}>Continue →</button>
      </div>
    </div>
  );
}

/* ------------------------------ 3. Preferences (single page, click-to-highlight) ------------------------------ */
function Prefs({ answers, setAnswers, allAnswered, onBack, onDone }) {
  const pick = (gid, v) => setAnswers((a) => ({ ...a, [gid]: v }));
  const doneCount = PREF_GROUPS.filter((g) => answers[g.id]).length;
  return (
    <div className="ip-fade" style={{ paddingTop:8 }}>
      <div className="ip-eye" style={{ marginBottom:14 }}>Step 03 · Preferences</div>
      <h2 className="ip-disp" style={{ fontSize:"clamp(28px,5.4vw,42px)" }}>A few quick choices.</h2>
      <p className="ip-ital ip-mut" style={{ fontSize:17, marginTop:10, marginBottom:8 }}>Tap what fits — everything's changeable later.</p>

      {PREF_GROUPS.map((g) => (
        <div className="ip-pgroup" key={g.id}>
          <div style={{ display:"flex", alignItems:"baseline", justifyContent:"space-between", flexWrap:"wrap", gap:6 }}>
            <div className="ip-serif" style={{ fontSize:19 }}>{g.label}</div>
            <div className="ip-mut" style={{ fontSize:12.5 }}>{g.help}</div>
          </div>
          <div className="ip-pgrid" role="group" aria-label={g.label}>
            {g.options.map(([v, l]) => (
              <button key={v} className={"ip-pchip " + (answers[g.id] === v ? "sel" : "")} aria-pressed={answers[g.id] === v} onClick={() => pick(g.id, v)}>{l}</button>
            ))}
          </div>
        </div>
      ))}

      <div className="ip-bar">
        <div className="ip-mono ip-mut" style={{ fontSize:11.5, letterSpacing:".08em" }}>{doneCount} / {PREF_GROUPS.length} answered</div>
        <div style={{ display:"flex", gap:10 }}>
          <button className="ip-btn ip-ghost" onClick={onBack}>← Back</button>
          <button className="ip-btn" disabled={!allAnswered} onClick={onDone}>Draft my itinerary →</button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ 4. Itinerary draft (editable) ------------------------------ */
const dayTheme = (slots) => {
  if (!slots.length) return "Open day";
  const c = byId(slots[0]).cat;
  return { heritage:"Heritage & Old Town", nature:"Caves & green", food:"Food & dim sum", wellness:"Hot springs & calm", shopping:"Malls & markets" }[c];
};
function planSentence(profile, plan) {
  const g = { solo:"a solo trip", couple:"a trip for two", family:"a family trip", friends:"a trip with friends" }[profile.group];
  const pace = { gentle:"gentle", balanced:"balanced", full:"full" }[profile.pace];
  return "A " + pace + " " + plan.nights + "-day " + CATS[profile.interest].label.toLowerCase() + " plan — " + g + ", staying in " + TIER_LABEL[plan.tier].toLowerCase() + ".";
}

function Draft({ plan, profile, price, tripDate, mapKey, setMapKey, mapStatus, onAngle, openDetail, openPicker, openSettings, addDay, removeDay, onBack, onNext }) {
  const stay = stayById(plan.stayId);
  const [view, setViewMode] = useState("list");
  const [mapDay, setMapDay] = useState(0);
  const [keyInput, setKeyInput] = useState("");
  const [keyOpen, setKeyOpen] = useState(false);
  const dayPlaces = plan.days[mapDay] ? plan.days[mapDay].slots.map(byId) : [];

  return (
    <div className="ip-fade">
      <div className="ip-eye" style={{ marginBottom:14 }}>Step 04 · Itinerary draft</div>
      <h2 className="ip-disp" style={{ fontSize:"clamp(26px,4.8vw,38px)" }}>Here's a first draft.</h2>
      <p className="ip-ital" style={{ fontSize:"clamp(17px,2.6vw,20px)", marginTop:12, maxWidth:600, lineHeight:1.4 }}>{planSentence(profile, plan)}</p>

      <div style={{ display:"flex", flexWrap:"wrap", gap:8, marginTop:18, marginBottom:6 }}>
        {ANGLES.map((a) => (
          <button key={a.key} className="ip-chip" style={{ cursor:"pointer", padding:"7px 13px", borderColor: plan.angle === a.key ? "var(--clay)" : "var(--line)", color: plan.angle === a.key ? "var(--clay)" : "rgba(36,26,20,.65)" }} onClick={() => onAngle(a.key)} title={a.blurb}>{a.name}</button>
        ))}
      </div>
      <p className="ip-mut" style={{ fontSize:12.5, marginBottom:10 }}>Try a different angle on the same trip, or fine-tune each stop below.</p>

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", flexWrap:"wrap", gap:10, marginTop:16, marginBottom:14 }}>
        <div className="ip-toggle">
          <button className={view === "list" ? "on" : ""} onClick={() => setViewMode("list")}>List</button>
          <button className={view === "map" ? "on" : ""} onClick={() => setViewMode("map")}>Map</button>
        </div>
        <button className="ip-btn ip-ghost ip-sm" onClick={openSettings}>Trip settings</button>
      </div>
      <p className="ip-mut" style={{ fontSize:13.5, marginBottom:14 }}>Staying at <b>{stay.name}</b> · {plan.travelers} {plan.travelers === 1 ? "traveller" : "travellers"}.</p>

      {view === "list" && (
        <div>
          {plan.days.map((day, di) => (
            <div key={di} style={{ marginBottom:22 }}>
              <div className="ip-day">
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:2, flexWrap:"wrap", gap:4 }}>
                  <span className="ip-mono" style={{ fontSize:11, letterSpacing:".14em", textTransform:"uppercase", color:"var(--clay)" }}>Day {di + 1}{tripDate ? " · " + fmtDate(dateForDay(tripDate, di)) : ""}</span>
                  <span className="ip-mono ip-mut" style={{ fontSize:10.5, letterSpacing:".1em", textTransform:"uppercase" }}>{dayTheme(day.slots)}</span>
                </div>
                {day.slots.length === 0 && <div className="ip-ital ip-mut" style={{ fontSize:14, padding:"10px 4px" }}>Open day — add something below.</div>}
                {day.slots.map((id, si) => {
                  const p = byId(id);
                  return (
                    <button key={si} className="ip-place" onClick={() => openDetail(di, si)}>
                      <div style={{ flex:1 }}>
                        <div className="ip-serif" style={{ fontSize:16.5 }}>{p.name}</div>
                        <div className="ip-mono ip-mut" style={{ fontSize:11, letterSpacing:".06em", marginTop:2 }}>{CATS[p.cat].tag} · {p.entry ? RM(p.entry) : "Free"}</div>
                      </div>
                      <span className="ip-mono" style={{ fontSize:12.5, color:"var(--clay)", whiteSpace:"nowrap" }}>{p.rating}★</span>
                      <Chevron />
                    </button>
                  );
                })}
                {day.slots.length < 5 && <button className="ip-link" style={{ marginTop:8 }} onClick={() => openPicker(di)}>+ Add a place</button>}
              </div>
            </div>
          ))}
          <div style={{ display:"flex", gap:10 }}>
            <button className="ip-btn ip-ghost ip-sm" onClick={addDay}>+ Add a day</button>
            <button className="ip-btn ip-ghost ip-sm" onClick={removeDay} disabled={plan.days.length <= 1}>− Remove a day</button>
          </div>
        </div>
      )}

      {view === "map" && (
        <div>
          {plan.days.length > 1 && (
            <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:14 }}>
              {plan.days.map((d, i) => (
                <button key={i} className="ip-chip" style={{ cursor:"pointer", borderColor: mapDay === i ? "var(--clay)" : "var(--line)", color: mapDay === i ? "var(--clay)" : "rgba(36,26,20,.65)" }} onClick={() => setMapDay(i)}>Day {i + 1}</button>
              ))}
            </div>
          )}
          <button className="ip-link" style={{ marginBottom:10 }} onClick={() => setKeyOpen((o) => !o)}>{keyOpen ? "Hide" : "Use your own Google Maps key for a live map"} {keyOpen ? "▲" : "▼"}</button>
          {keyOpen && (
            <div className="ip-panel" style={{ padding:"12px 14px", marginBottom:14 }}>
              {mapKey ? (
                <div style={{ display:"flex", alignItems:"center", gap:8 }}><Check inline /><span className="ip-mono ip-mut" style={{ fontSize:12.5 }}>Key connected this session · {mapStatus === "ready" ? "live map on" : mapStatus === "error" ? "invalid key" : "loading…"}</span></div>
              ) : (
                <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
                  <input className="ip-input" style={{ flex:1, minWidth:180 }} placeholder="Paste a Google Maps JavaScript API key" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} />
                  <button className="ip-btn ip-sm" onClick={() => setMapKey(keyInput.trim())} disabled={!keyInput.trim()}>Connect</button>
                </div>
              )}
              <p className="ip-mut" style={{ fontSize:12, marginTop:8, marginBottom:0 }}>Kept only for this browser session — never saved. Without a key you still get an illustrative map and a real Google Maps route link below.</p>
            </div>
          )}
          {mapKey && mapStatus === "ready" ? <LiveMap places={dayPlaces} /> : <IllustrativeMap places={dayPlaces} onPin={(p) => openDetail(mapDay, dayPlaces.findIndex((x) => x.id === p.id))} loading={mapKey && mapStatus === "loading"} />}
          <div style={{ display:"flex", flexWrap:"wrap", gap:8, marginTop:14 }}>
            {dayPlaces.map((p, si) => <button key={p.id} className="ip-chip" style={{ cursor:"pointer" }} onClick={() => openDetail(mapDay, si)}>{si + 1} · {p.name}</button>)}
          </div>
          {dayPlaces.length > 0 && <a className="ip-btn ip-ghost ip-sm" style={{ marginTop:14, textDecoration:"none" }} href={directionsUrl(dayPlaces)} target="_blank" rel="noopener noreferrer">Open Day {mapDay + 1} route in Google Maps ↗</a>}
        </div>
      )}

      <div className="ip-bar">
        <div>
          <div className="ip-serif" style={{ fontSize:22, color:"var(--clay)", lineHeight:1 }}>{RM(price.total)}</div>
          <div className="ip-mut" style={{ fontSize:11.5, marginTop:2 }}>stay + entries so far · package comes next</div>
        </div>
        <button className="ip-btn" onClick={onNext}>Choose a package →</button>
      </div>
      <button className="ip-link" style={{ marginTop:8 }} onClick={onBack}>← Back to preferences</button>
    </div>
  );
}

/* live google map (requires a user-supplied key) */
function LiveMap({ places }) {
  const ref = useRef(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    if (!window.google || !window.google.maps || !ref.current) return;
    setErr(null);
    try {
      const map = new window.google.maps.Map(ref.current, { center: IPOH_CENTER, zoom: 13, disableDefaultUI:true, zoomControl:true, styles: MAP_STYLE });
      const svc = new window.google.maps.places.PlacesService(map);
      const bounds = new window.google.maps.LatLngBounds();
      let pending = places.length; let plotted = 0;
      if (pending === 0) return;
      places.forEach((p, i) => {
        const pid = placeIdOf(p.link);
        if (!pid) { pending--; return; }
        svc.getDetails({ placeId: pid, fields:["geometry","name"] }, (res, status) => {
          if (status === "OK" && res.geometry) {
            new window.google.maps.Marker({ position: res.geometry.location, map, label:{ text:String(i + 1), color:"#F3E6CF", fontSize:"12px", fontWeight:"600" }, title: p.name });
            bounds.extend(res.geometry.location); plotted++;
          }
          pending--;
          if (pending === 0) { if (plotted) map.fitBounds(bounds, 56); else setErr("Couldn't place these stops on the map."); }
        });
      });
    } catch (e) { setErr("Map couldn't load — check your API key has Maps JavaScript + Places enabled."); }
  }, [places]);
  return (
    <div>
      {err && <div className="ip-mut" style={{ fontSize:12.5, marginBottom:8 }}>{err}</div>}
      <div ref={ref} style={{ width:"100%", aspectRatio:"4/3", borderRadius:10, overflow:"hidden", border:"1px solid var(--line)" }} />
    </div>
  );
}

/* illustrative fallback map — approximate, clearly not to scale */
function IllustrativeMap({ places, onPin, loading }) {
  return (
    <div>
      <div className="ip-illus">
        <svg viewBox="0 0 100 100" style={{ position:"absolute", inset:0, width:"100%", height:"100%" }} aria-hidden="true">
          <path d="M50 -5 C 40 15, 62 30, 50 50 C 40 68, 60 82, 50 105" stroke="var(--ink)" strokeOpacity="0.14" strokeWidth="1.1" fill="none" />
          <rect x="30" y="38" width="26" height="26" fill="var(--ink)" opacity="0.035" />
        </svg>
        {places.map((p, i) => {
          const pos = illusPos(p);
          return (
            <button key={p.id} className="ip-pin" style={{ left: pos.x + "%", top: pos.y + "%" }} onClick={() => onPin(p)} title={p.name}>
              <span className="ip-pin-dot"><span>{i + 1}</span></span>
            </button>
          );
        })}
        {places.length === 0 && <div className="ip-mut" style={{ position:"absolute", inset:0, display:"flex", alignItems:"center", justifyContent:"center", fontSize:13.5, textAlign:"center", padding:20 }}>Add a place to this day to see it here.</div>}
      </div>
      <p className="ip-mut" style={{ fontSize:11.5, marginTop:8 }}>{loading ? "Connecting your map key…" : "Illustrative layout, not to scale — pins are grouped by area, not exact position."}</p>
    </div>
  );
}

/* ------------------------------ 5. Choose a package ------------------------------ */
function PackageScreen({ plan, pkgId, onPick, onBack }) {
  return (
    <div className="ip-fade">
      <div className="ip-eye" style={{ marginBottom:16 }}>Step 05 · Choose a package</div>
      <h2 className="ip-disp" style={{ fontSize:"clamp(26px,4.6vw,38px)" }}>How hands-on do you want it?</h2>
      <p className="ip-mut" style={{ fontSize:15, marginTop:12, marginBottom:26 }}>Same itinerary, three ways to run it. You can still fine-tune the stay in Trip settings.</p>
      <div style={{ display:"grid", gap:14 }}>
        {PACKAGES.map((pkg) => {
          const total = packagePreview(plan, pkg);
          return (
            <div key={pkg.id} className={"ip-pkg " + (pkg.badge ? "feature " : "") + (pkgId === pkg.id ? "sel" : "")} onClick={() => onPick(pkg)} role="button" tabIndex={0} style={pkg.badge ? { position:"relative" } : undefined}>
              {pkg.badge && <span style={{ position:"absolute", top:-11, right:20, transform:"rotate(-3deg)", background:"var(--clay)", color:"var(--ink)", borderRadius:3, padding:"4px 12px", fontFamily:"var(--font-jetbrains),monospace", fontSize:10.5, letterSpacing:".08em", textTransform:"uppercase", fontWeight:600 }}>{pkg.badge}</span>}
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", gap:10 }}>
                <div>
                  <div className="ip-mono" style={{ fontSize:10.5, letterSpacing:".16em", color:"var(--clay)", marginBottom:2 }}>{pkg.code}</div>
                  <div className="ip-serif" style={{ fontSize:22 }}>{pkg.name}</div>
                </div>
                <div style={{ textAlign:"right" }}><div className="ip-mut" style={{ fontSize:11 }}>total</div><div className="ip-serif" style={{ fontSize:21, color:"var(--clay)", lineHeight:1 }}>{RM(total)}</div></div>
              </div>
              <p className="ip-ital ip-mut" style={{ fontSize:14.5, margin:"6px 0 12px", lineHeight:1.4 }}>{pkg.blurb}</p>
              <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom:10 }}>
                {pkg.addOns.length === 0 ? <span className="ip-chip">No add-ons</span> : pkg.addOns.map((aid) => <span key={aid} className="ip-chip sage">{ADDONS.find((a) => a.id === aid).name}</span>)}
                {pkg.stayBump && <span className="ip-chip clay">Stay upgraded to {TIER_LABEL[pkg.stayBump].toLowerCase()}</span>}
              </div>
              <div className="ip-mono ip-mut" style={{ fontSize:11.5 }}>{pkg.support}</div>
            </div>
          );
        })}
      </div>
      <button className="ip-link" style={{ marginTop:20 }} onClick={onBack}>← Back to draft</button>
    </div>
  );
}

/* ------------------------------ 6. Pricing summary ------------------------------ */
function Pricing({ plan, price, pkgId, onEditDraft, onEditPackage, onBack, onNext }) {
  const pkg = PACKAGES.find((p) => p.id === pkgId);
  const stay = stayById(plan.stayId);
  const rows = [
    ["Stay · " + stay.name + " (" + price.nights + " nights)", price.stay],
    ["Attraction entries · " + plan.travelers + " " + (plan.travelers === 1 ? "traveller" : "travellers"), price.entries],
    ["Add-ons" + (plan.addOns.length ? " · " + plan.addOns.length : ""), price.addons],
    ["Service fee (" + (pkg ? pkg.name : "package") + ")", price.serviceFee],
  ];
  return (
    <div className="ip-fade">
      <div className="ip-eye" style={{ marginBottom:16 }}>Step 06 · Pricing summary</div>
      <h2 className="ip-disp" style={{ fontSize:"clamp(26px,4.6vw,38px)" }}>Here's the full price.</h2>
      <p className="ip-mut" style={{ fontSize:14.5, marginTop:12, marginBottom:24 }}>Nothing hidden — meals are paid as you go, everything else is below.</p>

      <div className="ip-panel" style={{ padding:"18px 20px" }}>
        {rows.map(([label, val]) => (
          <div key={label} style={{ display:"flex", justifyContent:"space-between", padding:"9px 0", borderBottom:"1px solid var(--soft)", fontSize:14.5 }}>
            <span className="ip-mut">{label}</span><span className="ip-mono">{RM(val)}</span>
          </div>
        ))}
        <div style={{ display:"flex", justifyContent:"space-between", padding:"16px 0 4px", alignItems:"baseline" }}>
          <span className="ip-serif" style={{ fontSize:18 }}>Total due</span>
          <span className="ip-serif" style={{ fontSize:28, color:"var(--clay)" }}>{RM(price.total)}</span>
        </div>
      </div>

      <div style={{ display:"flex", gap:16, marginTop:16, flexWrap:"wrap" }}>
        <button className="ip-link" onClick={onEditDraft}>Edit itinerary</button>
        <button className="ip-link" onClick={onEditPackage}>Change package</button>
      </div>

      <div className="ip-bar">
        <button className="ip-btn ip-ghost" onClick={onBack}>← Back</button>
        <button className="ip-btn" onClick={onNext}>Continue to payment →</button>
      </div>
    </div>
  );
}

/* ------------------------------ 7. Payment ------------------------------ */
function Payment({ plan, price, avail, form, setForm, onBack, onConfirm }) {
  const paid = []; plan.days.forEach((d) => d.slots.forEach((id) => { if (byId(id).entry > 0) paid.push(id); }));
  const ids = []; plan.days.forEach((d) => d.slots.forEach((id) => ids.push(id)));
  const allOpen = ids.length > 0 && ids.every((id) => avail[id] === "open");
  return (
    <div className="ip-fade">
      <div className="ip-eye" style={{ marginBottom:16 }}>Step 07 · Payment</div>
      <h2 className="ip-disp" style={{ fontSize:"clamp(26px,4.6vw,38px)" }}>Confirming, then checkout.</h2>
      <p className="ip-mut" style={{ fontSize:14.5, marginTop:12, marginBottom:24 }}>We check the stay and any paid entries against live inventory. Free places just go on your itinerary.</p>

      <div className="ip-panel" style={{ padding:"16px 18px", marginBottom:18 }}>
        <div className="ip-serif" style={{ fontSize:17, marginBottom:10 }}>Availability</div>
        <Line label={stayById(plan.stayId).name + " · " + plan.nights + " nights"} state="open" />
        {paid.length === 0 && <div className="ip-mut" style={{ fontSize:13.5, padding:"6px 0" }}>Everything else on your plan is free entry — nothing to hold.</div>}
        {paid.map((id) => <Line key={id} label={byId(id).name} state={avail[id] || "checking"} />)}
        <div className="ip-mut" style={{ fontSize:12.5, marginTop:8 }}>{allOpen ? "All held for 10 minutes." : "Confirming…"}</div>
      </div>

      <div className="ip-panel" style={{ padding:"16px 18px" }}>
        <div className="ip-serif" style={{ fontSize:17, marginBottom:12 }}>Checkout</div>
        <div style={{ marginBottom:12 }}><span className="ip-mono ip-mut" style={{ fontSize:10.5, letterSpacing:".14em", textTransform:"uppercase", display:"block", marginBottom:6 }}>Lead traveller</span><input className="ip-input" placeholder="Your name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name:e.target.value }))} /></div>
        <div style={{ marginBottom:12 }}><span className="ip-mono ip-mut" style={{ fontSize:10.5, letterSpacing:".14em", textTransform:"uppercase", display:"block", marginBottom:6 }}>Email for documents</span><input className="ip-input" placeholder="you@example.com" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email:e.target.value }))} /></div>
        <div className="ip-input" style={{ display:"flex", justifyContent:"space-between", alignItems:"center", background:"var(--cream)", color:"rgba(36,26,20,.5)", marginBottom:14 }}><span className="ip-mono" style={{ fontSize:13 }}>•••• •••• •••• 0000</span><span className="ip-chip">demo — no charge</span></div>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:14 }}><span className="ip-serif" style={{ fontSize:16 }}>Total due</span><span className="ip-serif" style={{ fontSize:26, color:"var(--clay)" }}>{RM(price.total)}</span></div>
        <button className="ip-btn" style={{ width:"100%", justifyContent:"center" }} disabled={!allOpen} onClick={onConfirm}>{allOpen ? "Pay & confirm (demo) →" : "Waiting on availability…"}</button>
      </div>
      <button className="ip-link" style={{ marginTop:18 }} onClick={onBack}>← Back to pricing</button>
    </div>
  );
}
function Line({ label, state }) {
  return (
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom:"1px solid var(--soft)" }}>
      <span style={{ fontSize:14 }}>{label}</span>
      <span className="ip-mono" style={{ fontSize:12 }}>
        {state === "checking" && <span className="ip-mut">checking…</span>}
        {state === "limited" && <span style={{ color:"#a65f14" }}>2 left — holding</span>}
        {state === "open" && <span style={{ color:"var(--sage)" }}>available ✓</span>}
      </span>
    </div>
  );
}

/* ------------------------------ 8. Invoice + trip details ------------------------------ */
function Invoice({ plan, price, booking, tripDate, notifyDone, onNext }) {
  const [open, setOpen] = useState("itinerary");
  const stay = stayById(plan.stayId);
  const driver = plan.addOns.includes("driver") ? driverFor(booking.ref) : null;
  const download = () => {
    let t = "K-IPOH-CHI · IPOH ITINERARY\n" + booking.ref + "\nLead: " + booking.name + "\nStay: " + stay.name + " (" + plan.nights + " nights)\n\n";
    plan.days.forEach((d, i) => { t += "Day " + (i + 1) + (tripDate ? " · " + fmtDate(dateForDay(tripDate, i)) : "") + "\n"; d.slots.forEach((id) => { const p = byId(id); t += "  · " + p.name + " — " + p.hours + "\n    " + p.link + "\n"; }); t += "\n"; });
    if (driver) t += "Driver: " + driver.name + " · " + driver.car + " · " + driver.plate + " · " + driver.phone + "\n\n";
    t += "Total (demo): " + RM(price.total) + "\n";
    const url = URL.createObjectURL(new Blob([t], { type:"text/plain" }));
    const a = document.createElement("a"); a.href = url; a.download = booking.ref + "-ipoh.txt"; a.click(); URL.revokeObjectURL(url);
  };
  const acc = (key, title, body) => (
    <div>
      <button className="ip-acc-h" onClick={() => setOpen(open === key ? null : key)}>{title}<span className="ip-mono" style={{ fontSize:18, color:"var(--clay)" }}>{open === key ? "–" : "+"}</span></button>
      {open === key && <div className="ip-fade" style={{ padding:"2px 2px 18px" }}>{body}</div>}
    </div>
  );
  return (
    <div className="ip-fade">
      <div className="ip-eye" style={{ marginBottom:16 }}>Step 08 · Invoice &amp; trip details</div>
      <div className="ip-panel ip-dark" style={{ padding:"16px 18px", marginBottom:14, display:"flex", gap:10, alignItems:"center", borderColor:"var(--ink)" }}>
        <Check light /><span style={{ fontSize:14.5 }}>Booking <b className="ip-mono" style={{ color:"var(--clay)" }}>{booking.ref}</b> confirmed. Documents sent to <b>{booking.email}</b>.</span>
      </div>
      <div className="ip-panel" style={{ padding:"12px 16px", marginBottom:22, display:"flex", gap:10, alignItems:"center" }}>
        {notifyDone ? <Check /> : <span className="ip-pulse" />}
        <span className="ip-mut" style={{ fontSize:13.5 }}>{notifyDone ? "Stay, driver and paid attractions all notified ✓" : "Notifying your stay and partners…"}</span>
      </div>
      <h2 className="ip-disp" style={{ fontSize:"clamp(24px,4.4vw,34px)", marginBottom:8 }}>Everything, ready at once.</h2>
      <p className="ip-mut" style={{ fontSize:14, marginBottom:16 }}>Generated the moment payment cleared. Tap to open each.</p>

      {driver && (
        <div style={{ marginBottom:18 }}>
          <div className="ip-mono ip-mut" style={{ fontSize:10.5, letterSpacing:".14em", textTransform:"uppercase", marginBottom:8 }}>Your driver</div>
          <div className="ip-driver">
            <div className="ip-driver-av">{driver.name.split(" ").slice(-1)[0][0]}</div>
            <div style={{ flex:1 }}>
              <div className="ip-serif" style={{ fontSize:16.5 }}>{driver.name}</div>
              <div className="ip-mut" style={{ fontSize:13 }}>{driver.car} · {driver.plate}</div>
              <div className="ip-mono" style={{ fontSize:12.5, marginTop:2, color:"var(--clay)" }}>{driver.phone}</div>
            </div>
            <div style={{ textAlign:"right" }}><div className="ip-mut" style={{ fontSize:11 }}>pickup</div><div className="ip-mono" style={{ fontSize:13 }}>8:30 AM</div></div>
          </div>
        </div>
      )}

      {acc("itinerary", "Itinerary — " + plan.days.length + " days",
        <div>
          {plan.days.map((d, i) => (
            <div key={i} style={{ marginBottom:12 }}>
              <div className="ip-mono" style={{ fontSize:11, letterSpacing:".14em", textTransform:"uppercase", color:"var(--clay)", marginBottom:4 }}>Day {i + 1}{tripDate ? " · " + fmtDate(dateForDay(tripDate, i)) : ""}</div>
              {d.slots.map((id) => { const p = byId(id); return <div key={id} style={{ fontSize:14, padding:"3px 0" }}>{p.name} <span className="ip-mut">· {p.hours}</span></div>; })}
            </div>
          ))}
          <button className="ip-btn ip-ghost ip-sm" style={{ marginTop:6 }} onClick={download}>Download itinerary (.txt)</button>
        </div>
      )}
      {acc("tickets", "Tickets & vouchers",
        <div>
          <div className="ip-panel" style={{ padding:"10px 12px", marginBottom:8, display:"flex", justifyContent:"space-between" }}>
            <div><div style={{ fontSize:14 }}>{stay.name}</div><div className="ip-mut" style={{ fontSize:12 }}>{plan.nights} nights</div></div>
            <div className="ip-mono" style={{ fontSize:12, color:"var(--clay)" }}>{booking.ref}-STAY</div>
          </div>
          {plan.days.flatMap((d) => d.slots).filter((id) => byId(id).entry > 0).map((id, i) => (
            <div key={id} className="ip-panel" style={{ padding:"10px 12px", marginBottom:8, display:"flex", justifyContent:"space-between" }}>
              <div style={{ fontSize:14 }}>{byId(id).name}</div><div className="ip-mono" style={{ fontSize:12, color:"var(--clay)" }}>{booking.ref}-{String(i + 1).padStart(2, "0")}</div>
            </div>
          ))}
          <p className="ip-mut" style={{ fontSize:12.5, marginTop:4 }}>Free-entry places need no ticket — just turn up in opening hours.</p>
        </div>
      )}
      {acc("receipt", "Receipt",
        <div className="ip-panel" style={{ padding:"12px 14px" }}>
          {[["Stay · " + price.nights + " nights", price.stay], ["Attraction entries", price.entries], ["Add-ons", price.addons], ["Service fee", price.serviceFee]].map(([k, v]) => (
            <div key={k} style={{ display:"flex", justifyContent:"space-between", fontSize:13.5, padding:"4px 0" }}><span className="ip-mut">{k}</span><span className="ip-mono">{RM(v)}</span></div>
          ))}
          <hr className="ip-rule" style={{ margin:"10px 0" }} />
          <div style={{ display:"flex", justifyContent:"space-between" }}><span className="ip-serif" style={{ fontSize:15 }}>Paid (demo)</span><span className="ip-mono" style={{ fontSize:15, color:"var(--clay)" }}>{RM(price.total)}</span></div>
        </div>
      )}
      <div style={{ marginTop:32 }}><button className="ip-btn" onClick={onNext}>Start the trip →</button></div>
    </div>
  );
}

/* ------------------------------ shared: chat brain + floating assistant ------------------------------ */
function botReply(text) {
  const t = text.toLowerCase();
  if (/human|agent|person|call|someone/.test(t)) return "Connecting you to a person now — this is the escalation path when the bot can't resolve something. (Imagine a friendly Ipoh local picking up.)";
  if (/change|resched|cancel|move|swap|refund/.test(t)) return "You can change any stop yourself from your itinerary — open it and tap 'swap'. Paid entries and the stay are free to change up to 48 hours before. Want me to open one?";
  if (/weather|pack|wear|bring|rain|hot/.test(t)) return "Ipoh is warm and humid year-round. Light, breathable clothes, good shoes for steps and hillside trails, and a small umbrella for afternoon showers. I can email a checklist.";
  if (/eat|food|dim sum|coffee|hungry|breakfast|lunch/.test(t)) return "For dim sum, arrive before the late-morning rush at one of the busier halls. For coffee, Old Town's mural-lined lanes have some lovely small cafés. Want me to slot one into a free part of your day?";
  if (/temple|cave|castle|nature|hike/.test(t)) return "The cave temples and hillside viewpoints pair well with a morning start before the heat. You can add any of them from the plan's 'add a place' list, or see them on the map view.";
  if (/map|route|direction/.test(t)) return "Open the Map tab on your draft — you'll see each day's stops, and a button to open the real route in Google Maps.";
  if (/driver|car|pickup/.test(t)) return "Your driver's details are on the Invoice & trip details page — name, car, plate and phone, with the pickup time.";
  if (/bucket|checklist|things to do/.test(t)) return "Each stop on the trip page has its own bucket list — little things to do right there, like talking to a local or trying something you can't read the name of.";
  if (/hi|hello|hey|thanks|thank/.test(t)) return "Any time. Ask me about changes, packing, food, the driver, or your bucket list — or say 'human' for a person.";
  return "I can help with changes to your plan, what to pack, food, sights, your driver, and your bucket list. If I can't sort it, say 'human'.";
}
function FloatingAssistant({ open, setOpen, chat, chatIn, setChatIn, sendChat }) {
  const end = useRef(null);
  useEffect(() => { if (open) end.current?.scrollIntoView({ behavior:"smooth" }); }, [chat, open]);
  return (
    <>
      {open && (
        <div className="ip-fab-panel" role="dialog" aria-label="Trip assistant">
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
            <span className="ip-serif" style={{ fontSize:16 }}>Trip assistant</span>
            <button className="ip-link" onClick={() => setOpen(false)}>Close</button>
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:8, maxHeight:220, overflowY:"auto", marginBottom:10 }}>
            {chat.slice(-4).map((m, i) => <div key={i} className={"ip-bubble " + (m.who === "me" ? "me" : "bot")} style={{ fontSize:13.5 }}>{m.text}</div>)}
            <div ref={end} />
          </div>
          <div style={{ display:"flex", gap:6 }}>
            <input className="ip-input" style={{ fontSize:13.5, padding:"9px 11px" }} placeholder="Ask a quick question…" value={chatIn} onChange={(e) => setChatIn(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendChat()} />
            <button className="ip-btn ip-sm" onClick={() => sendChat()}>Send</button>
          </div>
        </div>
      )}
      <button className="ip-fab" onClick={() => setOpen((o) => !o)} aria-label="Open trip assistant"><ChatIcon /></button>
    </>
  );
}

/* ------------------------------ 10. Review ------------------------------ */
function Review({ survey, setSurvey, onNext }) {
  if (survey.done) return (
    <div className="ip-fade">
      <div className="ip-eye" style={{ marginBottom:16 }}>Step 10 · Feedback</div>
      <div className="ip-panel" style={{ padding:"16px 18px", display:"flex", gap:10, alignItems:"center", borderColor:"var(--sage)" }}>
        <Check /><span style={{ fontSize:14.5 }}>Thanks — your {survey.stars}-star rating is in. It feeds straight into your profile.</span>
      </div>
      <div style={{ marginTop:32 }}><button className="ip-btn" onClick={onNext}>See how your profile changed →</button></div>
    </div>
  );
  return (
    <div className="ip-fade">
      <div className="ip-eye" style={{ marginBottom:16 }}>Step 10 · Post-trip survey</div>
      <h2 className="ip-disp" style={{ fontSize:"clamp(24px,4.4vw,34px)" }}>How was Ipoh?</h2>
      <p className="ip-mut" style={{ fontSize:14.5, marginTop:12, marginBottom:22 }}>Sent automatically once your trip wraps up. One rating, one optional note.</p>
      <div className="ip-panel" style={{ padding:22, maxWidth:460 }}>
        <span className="ip-mono ip-mut" style={{ fontSize:10.5, letterSpacing:".14em", textTransform:"uppercase", display:"block", marginBottom:8 }}>Your rating</span>
        <div style={{ display:"flex", marginBottom:16 }}>{[1,2,3,4,5].map((n) => <button key={n} className={"ip-star " + (n <= survey.stars ? "on" : "")} onClick={() => setSurvey((s) => ({ ...s, stars:n }))} aria-label={n + " stars"}>★</button>)}</div>
        <span className="ip-mono ip-mut" style={{ fontSize:10.5, letterSpacing:".14em", textTransform:"uppercase", display:"block", marginBottom:8 }}>Anything to tell us?</span>
        <textarea className="ip-input" rows={3} placeholder="The food was the highlight…" value={survey.text} onChange={(e) => setSurvey((s) => ({ ...s, text:e.target.value }))} />
        <button className="ip-btn" style={{ marginTop:16 }} disabled={!survey.stars} onClick={() => setSurvey((s) => ({ ...s, done:true }))}>Submit</button>
      </div>
    </div>
  );
}

/* ------------------------------ 11. Refine ------------------------------ */
function Refine({ note, onAgain }) {
  return (
    <div className="ip-fade">
      <div className="ip-eye" style={{ marginBottom:16 }}>Step 11 · Next time</div>
      <h2 className="ip-disp" style={{ fontSize:"clamp(26px,5vw,44px)", maxWidth:560 }}>The loop closes — and the next trip starts easier.</h2>
      <p className="ip-mut" style={{ fontSize:14.5, marginTop:14, marginBottom:24, maxWidth:560 }}>Your choices, your bucket-list ticks, and your feedback update the profile. Come back and your answers are pre-filled.</p>
      <div className="ip-panel" style={{ padding:"18px 20px", borderColor:"var(--clay)", marginBottom:30 }}>
        <div className="ip-mono" style={{ fontSize:10.5, letterSpacing:".14em", textTransform:"uppercase", color:"var(--clay)", marginBottom:8 }}>What we learned</div>
        <p className="ip-serif" style={{ fontSize:18.5, margin:0, lineHeight:1.4 }}>{note}</p>
      </div>
      <div style={{ display:"flex", gap:12, flexWrap:"wrap" }}>
        <button className="ip-btn" onClick={onAgain}>Plan another Ipoh trip →</button>
        <Link href="/" className="ip-btn ip-ghost" style={{ textDecoration:"none" }}>Back to kipohchi.my</Link>
      </div>
    </div>
  );
}

/* ------------------------------ 9. On your trip — journey + bucket lists ------------------------------ */
function TripJourney({ plan, tripDate, visited, toggleVisited, bucketDone, toggleBucket, onFinish }) {
  const flat = [];
  plan.days.forEach((d, di) => d.slots.forEach((id, si) => flat.push({ di, si, id })));
  const totalStops = flat.length;
  const visitedCount = flat.filter((f) => visited[ckey(f.di, f.si)]).length;
  const bucketTotal = flat.reduce((s, f) => s + bucketListFor(byId(f.id)).length, 0);
  const bucketDoneCount = Object.values(bucketDone).filter(Boolean).length;
  const nextIdx = flat.findIndex((f) => !visited[ckey(f.di, f.si)]);

  return (
    <div className="ip-fade">
      <div className="ip-eye" style={{ marginBottom:16 }}>Step 09 · On your trip</div>
      <h2 className="ip-disp" style={{ fontSize:"clamp(26px,4.6vw,38px)" }}>Follow the journey.</h2>
      <p className="ip-mut" style={{ fontSize:14.5, marginTop:12, marginBottom:20 }}>Mark each stop as you go, and work through its bucket list — small things worth doing right there.</p>

      <div style={{ display:"flex", gap:22, flexWrap:"wrap", marginBottom:26 }}>
        <div style={{ flex:1, minWidth:160 }}>
          <div className="ip-mono ip-mut" style={{ fontSize:10.5, letterSpacing:".1em", textTransform:"uppercase", marginBottom:6 }}>Stops visited</div>
          <div className="ip-prog" style={{ background:"var(--soft)" }}><div className="ip-prog-bar" style={{ width: (totalStops ? visitedCount / totalStops * 100 : 0) + "%" }} /></div>
          <div className="ip-mono" style={{ fontSize:12, marginTop:6 }}>{visitedCount} / {totalStops}</div>
        </div>
        <div style={{ flex:1, minWidth:160 }}>
          <div className="ip-mono ip-mut" style={{ fontSize:10.5, letterSpacing:".1em", textTransform:"uppercase", marginBottom:6 }}>Bucket list ticked</div>
          <div className="ip-prog" style={{ background:"var(--soft)" }}><div className="ip-prog-bar" style={{ width: (bucketTotal ? bucketDoneCount / bucketTotal * 100 : 0) + "%", background:"var(--sage)" }} /></div>
          <div className="ip-mono" style={{ fontSize:12, marginTop:6 }}>{bucketDoneCount} / {bucketTotal}</div>
        </div>
      </div>

      {plan.days.map((day, di) => (
        <div key={di} style={{ marginBottom:20 }}>
          <div className="ip-mono" style={{ fontSize:11, letterSpacing:".14em", textTransform:"uppercase", color:"var(--clay)", marginBottom:10 }}>
            Day {di + 1}{tripDate ? " · " + fmtDate(dateForDay(tripDate, di)) : ""}
          </div>
          {day.slots.map((id, si) => {
            const flatIdx = flat.findIndex((f) => f.di === di && f.si === si);
            const status = visited[ckey(di, si)] ? "done" : flatIdx === nextIdx ? "now" : "upcoming";
            return (
              <Checkpoint key={si} place={byId(id)} number={flatIdx + 1} status={status}
                visited={!!visited[ckey(di, si)]} onToggleVisited={() => toggleVisited(di, si)}
                bucket={bucketListFor(byId(id))} bucketDone={bucketDone} di={di} si={si} onToggleBucket={(idx) => toggleBucket(di, si, idx)}
                defaultOpen={flatIdx === nextIdx} />
            );
          })}
          {day.slots.length === 0 && <div className="ip-mut ip-ital" style={{ fontSize:14, padding:"6px 2px" }}>No stops planned for this day.</div>}
        </div>
      ))}

      <div className="ip-bar">
        <div className="ip-mut" style={{ fontSize:12.5 }}>{visitedCount === totalStops && totalStops > 0 ? "All stops visited — nicely done." : "Mark stops as you go."}</div>
        <button className="ip-btn" onClick={onFinish}>Wrap up the trip →</button>
      </div>
    </div>
  );
}

function Checkpoint({ place, number, status, visited, onToggleVisited, bucket, bucketDone, di, si, onToggleBucket, defaultOpen }) {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <div className={"ip-ckpt " + (status === "now" ? "now" : "")}>
      <button className="ip-ckpt-h" onClick={() => setOpen((o) => !o)}>
        <span className={"ip-ckpt-num " + (status === "done" ? "done" : status === "now" ? "now" : "")}>{status === "done" ? <Check inline light /> : number}</span>
        <span style={{ flex:1 }}>
          <span className="ip-serif" style={{ fontSize:16.5, display:"block" }}>{place.name}</span>
          <span className="ip-mono ip-mut" style={{ fontSize:10.5, letterSpacing:".08em", textTransform:"uppercase" }}>
            {status === "now" ? "You are here" : status === "done" ? "Visited" : "Upcoming"} · {CATS[place.cat].tag}
          </span>
        </span>
        <Chevron />
      </button>
      {open && (
        <div className="ip-fade" style={{ padding:"0 16px 16px" }}>
          <p style={{ fontSize:13.5, lineHeight:1.5, margin:"0 0 12px" }}>{place.expect}</p>
          <div className="ip-mono ip-mut" style={{ fontSize:10, letterSpacing:".14em", textTransform:"uppercase", marginBottom:8 }}>Bucket list for this stop</div>
          <div style={{ marginBottom:14 }}>
            {bucket.map((item, idx) => {
              const k = ckey(di, si) + "-" + idx;
              const on = !!bucketDone[k];
              return (
                <div key={idx} className="ip-bucket-row" onClick={() => onToggleBucket(idx)}>
                  <span className={"ip-cb " + (on ? "on" : "")}>{on && <Check inline light />}</span>
                  <span className={"ip-bucket-text " + (on ? "done" : "")}>{item}</span>
                </div>
              );
            })}
          </div>
          <button className={"ip-btn ip-sm " + (visited ? "ip-ghost" : "")} onClick={onToggleVisited}>{visited ? "Mark as not yet visited" : "Mark as visited"}</button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Sheets ------------------------------ */
function PlaceDetail({ place, onSwap, onRemove }) {
  const [showMap, setShowMap] = useState(false);
  const pid = placeIdOf(place.link);
  const popular = place.reviews > 1500;
  return (
    <div>
      <div className="ip-mono" style={{ fontSize:10.5, letterSpacing:".14em", textTransform:"uppercase", color:"var(--sage)", marginBottom:4 }}>{CATS[place.cat].tag} · {place.sub}</div>
      <h3 className="ip-disp" style={{ fontSize:26 }}>{place.name}</h3>
      <div style={{ display:"flex", gap:8, flexWrap:"wrap", margin:"12px 0 16px" }}>
        <span className="ip-chip clay">{place.rating}★ Google</span>
        <span className="ip-chip">{place.reviews.toLocaleString()} reviews</span>
        <span className="ip-chip sage">{place.entry ? RM(place.entry) + " entry" : "Free entry"}</span>
        {popular && <span className="ip-chip" style={{ borderStyle:"dashed" }}>Popular</span>}
      </div>
      <p style={{ fontSize:15, lineHeight:1.55, marginBottom:14 }}>{place.expect}</p>
      <div className="ip-panel" style={{ padding:"12px 14px", marginBottom:14 }}>
        <div className="ip-mono" style={{ fontSize:10, letterSpacing:".14em", textTransform:"uppercase", color:"var(--clay)", marginBottom:6 }}>Good to know</div>
        <p style={{ fontSize:14, margin:0, lineHeight:1.5 }}>{place.know}</p>
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"auto 1fr", gap:"6px 12px", fontSize:13.5, marginBottom:16 }}>
        <span className="ip-mut">Hours</span><span>{place.hours}</span>
        <span className="ip-mut">Address</span><span>{place.address}</span>
      </div>
      <div style={{ display:"flex", gap:10, flexWrap:"wrap" }}>
        <a href={place.link} target="_blank" rel="noopener noreferrer" className="ip-btn ip-ghost ip-sm" style={{ textDecoration:"none" }}>Open in Google Maps ↗</a>
        {pid && <button className="ip-btn ip-ghost ip-sm" onClick={() => setShowMap((s) => !s)}>{showMap ? "Hide map" : "Show on map"}</button>}
      </div>
      {showMap && pid && (
        <iframe title={"Map — " + place.name} src={"https://www.google.com/maps?q=place_id:" + pid + "&output=embed"}
          style={{ width:"100%", height:190, border:0, borderRadius:8, marginTop:12 }} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
      )}
      {(onSwap || onRemove) && (
        <div style={{ display:"flex", gap:10, marginTop:18, borderTop:"1px solid var(--line)", paddingTop:16 }}>
          {onSwap && <button className="ip-btn ip-sm" onClick={onSwap}>Swap this place</button>}
          {onRemove && <button className="ip-btn ip-ghost ip-sm" onClick={onRemove}>Remove</button>}
        </div>
      )}
    </div>
  );
}

function Picker({ used, onPick, onClose }) {
  const [q, setQ] = useState("");
  const [filt, setFilt] = useState("all");
  const list = PLACES.filter((p) => !used.has(p.id))
    .filter((p) => filt === "all" ? true : p.cat === filt)
    .filter((p) => q ? (p.name + " " + p.sub).toLowerCase().includes(q.toLowerCase()) : true)
    .sort((a, b) => conf(b) - conf(a));
  return (
    <div>
      <h3 className="ip-disp" style={{ fontSize:24, marginBottom:12 }}>Add a place</h3>
      <input className="ip-input" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom:12 }} />
      <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:12 }}>
        {[["all","All"],["heritage","Heritage"],["nature","Nature"],["food","Food"],["wellness","Wellness"],["shopping","Shopping"]].map(([k, l]) => (
          <button key={k} className="ip-chip" style={{ cursor:"pointer", borderColor: filt === k ? "var(--clay)" : "var(--line)", color: filt === k ? "var(--clay)" : "rgba(36,26,20,.65)" }} onClick={() => setFilt(k)}>{l}</button>
        ))}
      </div>
      <div style={{ maxHeight:"46vh", overflowY:"auto" }}>
        {list.length === 0 && <div className="ip-mut" style={{ fontSize:14, padding:"14px 0" }}>Nothing left in this filter.</div>}
        {list.map((p) => (
          <button key={p.id} className="ip-place" onClick={() => onPick(p.id)}>
            <div style={{ flex:1 }}>
              <div className="ip-serif" style={{ fontSize:16 }}>{p.name}</div>
              <div className="ip-mono ip-mut" style={{ fontSize:11, marginTop:2 }}>{CATS[p.cat].tag} · {p.rating}★ · {p.entry ? RM(p.entry) : "Free"}</div>
            </div>
            <span className="ip-mono" style={{ fontSize:18, color:"var(--clay)" }}>+</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* trip settings — travellers, nights and the exact stay within the chosen tier (add-ons live in Package) */
function Settings({ plan, price, setStay, setTravelers, setNights, onClose }) {
  const [tier, setTier] = useState(plan.tier);
  return (
    <div>
      <h3 className="ip-disp" style={{ fontSize:24, marginBottom:6 }}>Trip settings</h3>
      <p className="ip-mut" style={{ fontSize:13.5, marginBottom:16 }}>Total updates as you change these. Add-ons are chosen with your package.</p>

      <div style={{ marginBottom:18 }}>
        <div className="ip-mono ip-mut" style={{ fontSize:10.5, letterSpacing:".14em", textTransform:"uppercase", marginBottom:8 }}>Travellers &amp; nights</div>
        <div style={{ display:"flex", gap:12 }}>
          <Stepper label="Travellers" value={plan.travelers} min={1} max={8} onChange={setTravelers} />
          <Stepper label="Nights" value={plan.nights} min={1} max={7} onChange={setNights} />
        </div>
      </div>

      <div style={{ marginBottom:6 }}>
        <div className="ip-mono ip-mut" style={{ fontSize:10.5, letterSpacing:".14em", textTransform:"uppercase", marginBottom:8 }}>Where you sleep</div>
        <div style={{ display:"flex", gap:6, marginBottom:10 }}>
          {["hostel","boutique","luxury"].map((t) => (
            <button key={t} className="ip-chip" style={{ cursor:"pointer", flex:1, justifyContent:"center", borderColor: tier === t ? "var(--clay)" : "var(--line)", color: tier === t ? "var(--clay)" : "rgba(36,26,20,.65)" }} onClick={() => setTier(t)}>{TIER_LABEL[t]}</button>
          ))}
        </div>
        <div style={{ display:"grid", gap:8, maxHeight:280, overflowY:"auto" }}>
          {STAYS.filter((s) => s.tier === tier).sort((a,b) => conf(b)-conf(a)).map((s) => (
            <button key={s.id} className={"ip-opt " + (plan.stayId === s.id ? "sel" : "")} style={{ padding:"12px 14px" }} onClick={() => setStay(s.id)}>
              <span><span className="ip-serif" style={{ fontSize:15.5 }}>{s.name}</span><span className="ip-mut" style={{ fontSize:12.5, display:"block" }}>{s.sub} · {s.rating}★</span></span>
              <span className="ip-mono" style={{ fontSize:13, whiteSpace:"nowrap" }}>{RM(s.nightly)}/night {plan.stayId === s.id && <Check inline />}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="ip-bar" style={{ position:"sticky", bottom:0, borderTop:"1px solid var(--line)" }}>
        <div><div className="ip-serif" style={{ fontSize:20, color:"var(--clay)", lineHeight:1 }}>{RM(price.total)}</div><div className="ip-mut" style={{ fontSize:11 }}>total</div></div>
        <button className="ip-btn ip-sm" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}
function Stepper({ label, value, min, max, onChange }) {
  return (
    <div style={{ flex:1 }}>
      <div className="ip-mut" style={{ fontSize:12, marginBottom:6 }}>{label}</div>
      <div style={{ display:"flex", alignItems:"center", border:"1px solid var(--line)", borderRadius:6, overflow:"hidden" }}>
        <button className="ip-btn ip-ghost" style={{ border:0, borderRadius:0, padding:"8px 14px" }} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min}>−</button>
        <span className="ip-mono" style={{ flex:1, textAlign:"center", fontSize:16 }}>{value}</span>
        <button className="ip-btn ip-ghost" style={{ border:0, borderRadius:0, padding:"8px 14px" }} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max}>+</button>
      </div>
    </div>
  );
}

/* ------------------------------ icons ------------------------------ */
function Check({ inline, light }) {
  return <svg width="15" height="15" viewBox="0 0 16 16" style={{ display:"inline", verticalAlign: inline ? "middle" : "baseline", marginLeft: inline ? 5 : 0, flexShrink:0 }} aria-hidden="true"><path d="M3 8.5l3 3 7-7.5" fill="none" stroke={light ? "#F3E6CF" : "#3E6957"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function Chevron() {
  return <svg width="9" height="14" viewBox="0 0 9 14" style={{ flexShrink:0, opacity:.4 }} aria-hidden="true"><path d="M1.5 1l6 6-6 6" fill="none" stroke="#241A14" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function ChatIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 5.5h16v10H9.5L5 19v-3.5H4v-10z" stroke="#FBF2E3" strokeWidth="1.6" strokeLinejoin="round" /></svg>;
}
