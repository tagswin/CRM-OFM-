import { findAdultLink } from "../base44/shared/adultLinkScan";
import { scoreLead } from "../base44/shared/leadRules";

const jane = findAdultLink("onlyfans.com/jane");
const help = findAdultLink("onlyfans.com/help");
if (jane?.platform !== "OnlyFans") throw new Error(`jane ${JSON.stringify(jane)}`);
if (help) throw new Error(`help ${JSON.stringify(help)}`);
const scored = scoreLead({ external_url: "https://linktr.ee/jane", biography: "more of me", last_post_at: new Date(Date.now() - 3 * 86400000) }, false);
if (scored.score !== 100) throw new Error(`score ${scored.score}`);
console.log("campaign rules ok");
