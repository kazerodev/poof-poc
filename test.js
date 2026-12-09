import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./server.js";

const AT_POINT = { lat: 51.0359, lng: 3.7108 };
const FAR_AWAY = { lat: 51.0543, lng: 3.7174 };
const everyone = ["u1", "u2", "u3", "u4", "u5"];

async function start() {
  const server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://localhost:${server.address().port}`;
  const call = async (user, method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: { "content-type": "application/json", "x-user-id": user },
      body: body ? JSON.stringify(body) : undefined
    });
    return { status: res.status, body: await res.json() };
  };
  return { server, call };
}

test("full meetup day: vote, pay, check in, reveal", async () => {
  const { server, call } = await start();

  let r = await call("u1", "GET", "/api/meetups/m1");
  assert.equal(r.body.status, "pending");
  assert.equal(r.body.activity, null);
  assert.equal(r.body.clue, null);

  for (const id of everyone) r = await call(id, "POST", "/api/meetups/m1/votes", { date: "2026-12-19", answer: "yes" });
  assert.equal(r.body.status, "approved");
  assert.equal(r.body.clue, "Dress in comfortable shoes and bring a warm jacket.");
  assert.equal(r.body.activity, null);

  r = await call("u1", "POST", "/api/meetups/m1/pay");
  assert.equal(r.status, 402);

  r = await call("u1", "POST", "/api/wallet/topup", { amount: 50 });
  assert.equal(r.body.wallet, 55);

  for (const id of everyone) r = await call(id, "POST", "/api/meetups/m1/pay");
  assert.equal(r.body.meetup.status, "confirmed");

  r = await call("u2", "POST", "/api/meetups/m1/checkin", FAR_AWAY);
  assert.equal(r.status, 422);

  for (const id of everyone.slice(0, 4)) await call(id, "POST", "/api/meetups/m1/checkin", AT_POINT);
  r = await call("u1", "POST", "/api/meetups/m1/reveal");
  assert.equal(r.status, 409);
  assert.deepEqual(r.body.waitingFor, ["Jens"]);

  await call("u5", "POST", "/api/meetups/m1/checkin", AT_POINT);
  r = await call("u1", "POST", "/api/meetups/m1/reveal");
  assert.equal(r.status, 200);
  assert.equal(r.body.activity.name, "Night kayaking on the Leie");

  server.close();
});

test("outsiders and unknown users get nothing", async () => {
  const { server, call } = await start();
  const r = await call("hacker", "GET", "/api/meetups/m1");
  assert.equal(r.status, 401);
  server.close();
});

test("voting needs a real date and answer", async () => {
  const { server, call } = await start();
  let r = await call("u1", "POST", "/api/meetups/m1/votes", { date: "2027-01-01", answer: "yes" });
  assert.equal(r.status, 400);
  r = await call("u1", "POST", "/api/meetups/m1/votes", { date: "2026-12-19", answer: "sure" });
  assert.equal(r.status, 400);
  server.close();
});
