import { before, after, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} from "@firebase/rules-unit-testing";
import {
  doc, getDoc, setDoc, updateDoc, getDocs, collection, serverTimestamp
} from "firebase/firestore";

const PROJECT_ID = "spatally-rules-audit";
const OWNER_A = "ownerAlphaUID123";
const OWNER_B = "ownerBetaUID456";
const EMP_A = "employeeAlphaUID";
const EMP_B = "employeeBetaUID";
const ADMIN = "8qzT5mvmg6SX9MkEhywAb5iVB8u2";
const EMAIL_A = "a.staff@example.com";
const EMAIL_B = "b.staff@example.com";

let testEnv;

function authed(uid, email, verified = true) {
  return testEnv.authenticatedContext(uid, {
    email,
    email_verified: verified
  }).firestore();
}
function unauth() { return testEnv.unauthenticatedContext().firestore(); }
function ref(db, path) { return doc(db, path); }

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: fs.readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") }
  });
});
after(async () => { await testEnv.cleanup(); });
beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(ref(db, `pos_systems/tenant_${OWNER_A}`), { ownerUid: OWNER_A });
    await setDoc(ref(db, `pos_systems/tenant_${OWNER_B}`), { ownerUid: OWNER_B });
    await setDoc(ref(db, `store_codes/${OWNER_A}/email_portals/${EMAIL_A}`), {
      email: EMAIL_A, uid: EMP_A, employeeId: "emp-A", accessRole: "therapist",
      portalDisabled: false, workspace: {}
    });
    await setDoc(ref(db, `store_codes/${OWNER_A}/email_portals/${EMAIL_B}`), {
      email: EMAIL_B, uid: EMP_B, employeeId: "emp-B", accessRole: "therapist",
      portalDisabled: false, workspace: {}
    });
    await setDoc(ref(db, `businesses/${OWNER_A}/staffTimerAccess/policy`), {
      mode: "all-read", bookingMode: "all-read"
    });
    await setDoc(ref(db, `businesses/${OWNER_A}/staffTimerAccess/board`), {
      revision: 1, employees: [], timers: [], services: []
    });
    await setDoc(ref(db, `businesses/${OWNER_A}/payrollStatements/emp-A/items/statement-1`), {
      staffName: "Employee A", from: "2026-12-01", to: "2026-12-07",
      amounts: {base:1000,commission:0,bonus:0,cashTip:0,cardTip:0,otherTip:0,tax:0,room:0},
      netCents:1000,status:"signed",revision:1,updatedAt:new Date()
    });
    await setDoc(ref(db, `businesses/${OWNER_A}/payrollStatements/emp-B/items/statement-2`), {
      staffName: "Employee B", from: "2026-12-01", to: "2026-12-07",
      amounts: {base:1000,commission:0,bonus:0,cashTip:0,cardTip:0,otherTip:0,tax:0,room:0},
      netCents:1000,status:"signed",revision:1,updatedAt:new Date()
    });
    await setDoc(ref(db, `businesses/COMFIGLOW/staffTimerAccess/policy`), {
      mode: "own-read", bookingMode: "own-read"
    });
    await setDoc(ref(db, `pos_systems/default_store`), { legacy: true });
  });
});

describe("SpaTally Firestore tenant isolation", () => {
  it("owner A can read and write only tenant_A ledger", async () => {
    const a = authed(OWNER_A, "owner-a@example.com");
    const b = authed(OWNER_B, "owner-b@example.com");
    await assertSucceeds(getDoc(ref(a, `pos_systems/tenant_${OWNER_A}`)));
    await assertFails(getDoc(ref(a, `pos_systems/tenant_${OWNER_B}`)));
    await assertFails(getDoc(ref(b, `pos_systems/tenant_${OWNER_A}`)));
  });

  it("unverified owner must not access the tenant ledger (expected security control)", async () => {
    const a = authed(OWNER_A, "owner-a@example.com", false);
    // This is expected to fail against the current pasted rules because tenantOwner()
    // currently checks UID but does not require email_verified. Keep as a regression target.
    await assertFails(getDoc(ref(a, `pos_systems/tenant_${OWNER_A}`)));
  });

  it("business records are isolated by owner UID", async () => {
    const a = authed(OWNER_A, "owner-a@example.com");
    const b = authed(OWNER_B, "owner-b@example.com");
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await setDoc(ref(ctx.firestore(), `businesses/${OWNER_A}/appointments/appt-1`), {
        id:"appt-1", key:"appointments", record:{client:"Example"}
      });
    });
    await assertSucceeds(getDoc(ref(a, `businesses/${OWNER_A}/appointments/appt-1`)));
    await assertFails(getDoc(ref(a, `businesses/${OWNER_B}/appointments/appt-1`)));
    await assertFails(getDoc(ref(b, `businesses/${OWNER_A}/appointments/appt-1`)));
  });

  it("unauthenticated users cannot read protected tenant or business data", async () => {
    const db = unauth();
    await assertFails(getDoc(ref(db, `pos_systems/tenant_${OWNER_A}`)));
    await assertFails(getDoc(ref(db, `businesses/${OWNER_A}/appointments/appt-1`)));
  });
});

describe("Employee portal boundaries", () => {
  it("employee can read their own portal but not another employee portal", async () => {
    const a = authed(EMP_A, EMAIL_A);
    await assertSucceeds(getDoc(ref(a, `store_codes/${OWNER_A}/email_portals/${EMAIL_A}`)));
    await assertFails(getDoc(ref(a, `store_codes/${OWNER_A}/email_portals/${EMAIL_B}`)));
    await assertFails(getDocs(collection(a, `store_codes/${OWNER_A}/email_portals`)));
  });

  it("employee can bind UID once, but cannot rebind or edit portal fields", async () => {
    const pendingEmail = "new.staff@example.com";
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await setDoc(ref(ctx.firestore(), `store_codes/${OWNER_A}/email_portals/${pendingEmail}`), {
        email: pendingEmail, employeeId:"emp-new", accessRole:"therapist", workspace:{}
      });
    });
    const employee = authed("newEmployeeUID", pendingEmail);
    await assertSucceeds(updateDoc(ref(employee, `store_codes/${OWNER_A}/email_portals/${pendingEmail}`), {uid:"newEmployeeUID"}));
    await assertFails(updateDoc(ref(employee, `store_codes/${OWNER_A}/email_portals/${pendingEmail}`), {uid:"anotherUID"}));
    await assertFails(updateDoc(ref(employee, `store_codes/${OWNER_A}/email_portals/${pendingEmail}`), {name:"Changed"}));
  });

  it("owner disabling an employee portal revokes portal, timer board and payroll reads", async () => {
    const owner = authed(OWNER_A, "owner-a@example.com");
    const employee = authed(EMP_A, EMAIL_A);

    await assertSucceeds(getDoc(ref(employee, `store_codes/${OWNER_A}/email_portals/${EMAIL_A}`)));
    await assertSucceeds(getDoc(ref(employee, `businesses/${OWNER_A}/staffTimerAccess/board`)));
    await assertSucceeds(getDoc(ref(employee, `businesses/${OWNER_A}/payrollStatements/emp-A/items/statement-1`)));

    await assertSucceeds(updateDoc(
      ref(owner, `store_codes/${OWNER_A}/email_portals/${EMAIL_A}`),
      { portalDisabled: true }
    ));

    await assertFails(getDoc(ref(employee, `store_codes/${OWNER_A}/email_portals/${EMAIL_A}`)));
    await assertFails(getDoc(ref(employee, `businesses/${OWNER_A}/staffTimerAccess/board`)));
    await assertFails(getDoc(ref(employee, `businesses/${OWNER_A}/payrollStatements/emp-A/items/statement-1`)));
  });

  it("disabled employee cannot re-enable their own portal or rebind identity", async () => {
    const owner = authed(OWNER_A, "owner-a@example.com");
    const employee = authed(EMP_A, EMAIL_A);

    await assertSucceeds(updateDoc(
      ref(owner, `store_codes/${OWNER_A}/email_portals/${EMAIL_A}`),
      { portalDisabled: true }
    ));

    await assertFails(updateDoc(
      ref(employee, `store_codes/${OWNER_A}/email_portals/${EMAIL_A}`),
      { portalDisabled: false }
    ));
    await assertFails(updateDoc(
      ref(employee, `store_codes/${OWNER_A}/email_portals/${EMAIL_A}`),
      { uid: "attackerControlledUID" }
    ));
  });

  it("employee cannot read another employee payroll statement", async () => {
    const a = authed(EMP_A, EMAIL_A);
    const b = authed(EMP_B, EMAIL_B);
    await assertSucceeds(getDoc(ref(a, `businesses/${OWNER_A}/payrollStatements/emp-A/items/statement-1`)));
    await assertFails(getDoc(ref(a, `businesses/${OWNER_A}/payrollStatements/emp-B/items/statement-2`)));
    await assertSucceeds(getDoc(ref(b, `businesses/${OWNER_A}/payrollStatements/emp-B/items/statement-2`)));
  });

  it("employee cannot change payroll amount or status directly", async () => {
    const a = authed(EMP_A, EMAIL_A);
    await assertFails(updateDoc(ref(a, `businesses/${OWNER_A}/payrollStatements/emp-A/items/statement-1`), {
      netCents: 999999
    }));
  });
});

describe("Financial record authorization", () => {
  it("verified owner can read financial records while employees and other tenants cannot", async () => {
    const owner = authed(OWNER_A, "owner-a@example.com");
    const employee = authed(EMP_A, EMAIL_A);
    const otherOwner = authed(OWNER_B, "owner-b@example.com");

    await testEnv.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      for (const group of ["tips", "expenses", "serviceFees", "memberships", "receipts"]) {
        await setDoc(ref(db, `businesses/${OWNER_A}/${group}/${group}-1`), {
          id: `${group}-1`, key: group, record: { amount: 100, status: "recorded" }
        });
      }
    });

    for (const group of ["tips", "expenses", "serviceFees", "memberships", "receipts"]) {
      const path = `businesses/${OWNER_A}/${group}/${group}-1`;
      await assertSucceeds(getDoc(ref(owner, path)));
      await assertFails(getDoc(ref(employee, path)));
      await assertFails(getDoc(ref(otherOwner, path)));
    }
  });

  it("employee cannot create, update or delete financial records", async () => {
    const employee = authed(EMP_A, EMAIL_A);
    const path = `businesses/${OWNER_A}/expenses/expense-unauthorized`;
    await assertFails(setDoc(ref(employee, path), {
      id: "expense-unauthorized", key: "expenses", record: { amount: 99999 }
    }));
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await setDoc(ref(ctx.firestore(), `businesses/${OWNER_A}/expenses/expense-existing`), {
        id: "expense-existing", key: "expenses", record: { amount: 50 }
      });
    });
    await assertFails(updateDoc(ref(employee, `businesses/${OWNER_A}/expenses/expense-existing`), {
      record: { amount: 1 }
    }));
    await assertFails((await import("firebase/firestore")).deleteDoc(ref(employee, `businesses/${OWNER_A}/expenses/expense-existing`)));
  });

  it("unverified owner cannot read or write payroll and financial operational records", async () => {
    const unverified = authed(OWNER_A, "owner-a@example.com", false);
    await assertFails(getDoc(ref(unverified, `businesses/${OWNER_A}/tips/tips-1`)));
    await assertFails(getDoc(ref(unverified, `businesses/${OWNER_A}/payrollStatements/emp-A`)));
  });
});

describe("Legacy COMFIGLOW compatibility", () => {
  it("legacy admin can read default_store; unrelated owner cannot", async () => {
    const legacy = authed(ADMIN, "legacy@example.com");
    const modern = authed(OWNER_A, "owner-a@example.com");
    await assertSucceeds(getDoc(ref(legacy, "pos_systems/default_store")));
    await assertFails(getDoc(ref(modern, "pos_systems/default_store")));
  });

  it("legacy admin can read COMFIGLOW business data while other tenants cannot", async () => {
    const legacy = authed(ADMIN, "legacy@example.com");
    const modern = authed(OWNER_A, "owner-a@example.com");
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await setDoc(ref(ctx.firestore(), "businesses/COMFIGLOW/appointments/legacy-appt"), {
        id:"legacy-appt",key:"appointments",record:{}
      });
    });
    await assertSucceeds(getDoc(ref(legacy, "businesses/COMFIGLOW/appointments/legacy-appt")));
    await assertFails(getDoc(ref(modern, "businesses/COMFIGLOW/appointments/legacy-appt")));
  });
});
