import fs from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const source = fs.readFileSync(new URL("../functions/index.js", import.meta.url), "utf8");
const app = fs.readFileSync(new URL("../assets/app.mjs", import.meta.url), "utf8");
const billingModule = fs.readFileSync(new URL("../assets/merchant-billing.mjs", import.meta.url), "utf8");
const audit = JSON.parse(fs.readFileSync(new URL("./phase8.5-otter-security-audit.json", import.meta.url), "utf8"));

test("Otter callable requires authenticated, verified Firebase owner", () => {
  assert.match(source, /request\.auth\?\.\s*uid/);
  assert.match(source, /request\.auth\.token\.email_verified\s*!==\s*true/);
  assert.match(source, /ownerPath\(uid\)/);
  assert.match(source, /storeData\.ownerUid\s*&&\s*storeData\.ownerUid\s*!==\s*uid/);
});

test("Otter never accepts a client-supplied tenant/store path", () => {
  assert.match(source, /Resolve tenant from authenticated UID only/);
  assert.doesNotMatch(source, /request\.data\?\.(storeCode|businessId|tenantId|storePath)/);
});

test("OpenAI key is server-side Secret Manager only", () => {
  assert.match(source, /defineSecret\("OPENAI_API_KEY"\)/);
  assert.match(source, /secrets:\s*\[OPENAI_API_KEY, BILLING_SECRET\]/);
  assert.doesNotMatch(app, /OPENAI_API_KEY/);
});

test("Otter has transactional per-owner daily quota and accurate remaining count", () => {
  assert.match(source, /runTransaction/);
  assert.match(source, /usageRef\s*=\s*storeRef\.collection\("_otterUsage"\)/);
  assert.match(source, /count\s*>=\s*DAILY_LIMIT/);
  assert.match(source, /remainingToday:\s*Math\.max\(0,\s*DAILY_LIMIT\s*-\s*usageCount\)/);
});

test("Otter context is allowlisted and excludes direct customer identifiers", () => {
  assert.match(source, /const allowed\s*=\s*\[/);
  assert.doesNotMatch(source.match(/const allowed\s*=\s*\[([\s\S]*?)\];/)?.[1] || "", /phone|email|address|customerName|fullName/i);
  assert.match(source, /MAX_QUESTION\s*=\s*500/);
});

test("client and backend Premium gates exist", () => {
  assert.match(app, /function otterOpen\(\)[\s\S]{0,250}requireMerchantPlan\('premium'\)/);
  assert.match(billingModule, /call\(\{action:'status'\}\)/);
  assert.match(source, /await hasPremium/);
});

test("App Check is not falsely marked enforced before client initialization", () => {
  assert.match(source, /enforceAppCheck:\s*false/);
  assert.equal(audit.blockers.some(x => x.includes("App Check")), true);
});

test("provider errors do not return raw upstream response details to clients", () => {
  assert.match(source, /console\.error\("Otter provider error"/);
  assert.match(source, /throw new HttpsError\("unavailable", "Otter AI could not complete the request\."\)/);
});
