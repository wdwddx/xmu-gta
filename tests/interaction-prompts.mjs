// python3 tools/slot --budget 2800,1500,480 node tests/interaction-prompts.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const server = await createServer({ server: { host: "127.0.0.1", open: false } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : "chrome"),
    args: ["--enable-gpu"],
  });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => document.querySelector("footer")?.innerText.includes("WASD"));
  const results = await page.evaluate(async () => {
    const { world, obstacle } = await import("/src/world.ts");
    const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
    const press = code => {
      key("keydown", code);
      key("keyup", code);
    };
    const save = () => {
      press("KeyK");
      return JSON.parse(localStorage.getItem("jingxian1"));
    };
    const base = { ...save(), status: 3 };
    // Seed only this temporary browser context. Use the game's actual L/F/K handlers.
    async function attempt(x, z, bx, bz, ride = false) {
      localStorage.setItem("jingxian1", JSON.stringify({ ...base, x, z, bx, bz, ride }));
      press("KeyL");
      await new Promise(requestAnimationFrame);
      const offered = document.querySelector("footer").textContent.includes("借用凤凰");
      press("KeyF");
      const state = save();
      return { offered, riding: state.ride, x: state.x };
    }
    const far = await attempt(10.82, -68.8, 10.82, -71.6);
    const near = await attempt(10.82, -69.1, 10.82, -71.6);
    // The direct segment cuts across the corner of the east gate's plinth.
    const corner = await attempt(9, 3.25, 9.85, 1.75);
    const parked = await attempt(10.7, 0, 9.77, 0);
    const car = world.children.find(o => o.userData.ready && o.position.x > 0);
    const occupied = await attempt(1, car.position.z, car.position.x, car.position.z);
    const exit = await attempt(1, car.position.z, 1, car.position.z, true);
    const trapped = await attempt(car.position.x, car.position.z, car.position.x, car.position.z, true);
    const clear = await attempt(10.82, -71.6, 10.82, -71.6, true);
    async function handoff(distance) {
      const people = [[11.35, -37 + distance], ...base.people.slice(1)];
      localStorage.setItem("jingxian1", JSON.stringify({
        ...base, x: 11.35, z: -37, helper: 0, status: 1, people,
      }));
      press("KeyL");
      await new Promise(requestAnimationFrame);
      const offered = document.querySelector("footer").textContent.startsWith("E");
      press("KeyE");
      return { offered, status: save().status };
    }
    const waiting = await handoff(4);
    const arrived = await handoff(2);
    // At x=9.77 there is only 5 mm of spare clearance beside the plinth.
    // A rejected turn must not leave the front or rear wheel inside it.
    async function steer(x, drive, turn, escape, z = 0) {
      const mounted = await attempt(x + 0.8, z, x, z);
      key("keydown", drive);
      key("keydown", turn);
      await new Promise(resolve => setTimeout(resolve, 400));
      key("keyup", turn);
      key("keyup", drive);
      const pose = save();
      const hits = [0.55, -0.55].map(q => obstacle(
        pose.x + Math.sin(pose.heading) * q, pose.z - Math.cos(pose.heading) * q, 0.39,
      ));
      key("keydown", escape);
      await new Promise(resolve => setTimeout(resolve, 650));
      key("keyup", escape);
      return { riding: mounted.riding, hits, heading: pose.heading, yaw: pose.yaw,
        minWheelX: pose.x - 0.55 * Math.abs(Math.sin(pose.heading)), travel: save().z - pose.z };
    }
    const forward = await steer(9.77, "KeyW", "KeyD", "KeyW");
    const reverse = await steer(9.77, "KeyS", "KeyD", "KeyS");
    const backOut = await steer(9.77, "KeyW", "KeyA", "KeyS");
    const open = await steer(10.82, "KeyW", "KeyD", "KeyW");
    // A stopped car beside the bike leaves the same 5 mm of lateral clearance.
    car.position.z = -52;
    car.userData.speed = 0;
    const besideCar = await steer(car.position.x + 1.365, "KeyW", "KeyA", "KeyS", -53);
    const carEdge = car.position.x + 1.36;
    return { far, near, corner, parked, occupied, exit, trapped, clear, waiting, arrived,
      forward, reverse, backOut, open, besideCar, carEdge };
  });
  console.log(results);
  assert.deepEqual(errors, []);
  const { far, near, corner, parked, occupied, exit, trapped, clear } = results;
  for (const sample of [far, corner, occupied]) {
    assert.ok(!sample.offered && !sample.riding, "Inaccessible bike should not be offered or mounted");
  }
  for (const sample of [near, parked]) {
    assert.ok(sample.offered && sample.riding, "Reachable bike should remain usable");
  }
  assert.ok(!exit.riding && exit.x < 1, "Dismount on the side away from traffic");
  assert.ok(trapped.riding, "Stay mounted when both exits are obstructed");
  assert.ok(!clear.riding && clear.x > 10.82, "Use the usual side when clear");
  assert.deepEqual(results.waiting, { offered: false, status: 1 });
  assert.deepEqual(results.arrived, { offered: true, status: 2 });
  for (const sample of [results.forward, results.reverse, results.backOut, results.open, results.besideCar]) {
    assert.ok(sample.riding);
    assert.deepEqual(sample.hits, ["", ""]);
    assert.equal(sample.yaw, sample.heading, "Rejected turns must not rotate the camera");
  }
  assert.ok(results.besideCar.minWheelX >= results.carEdge, "Keep both wheels clear of the car");
  assert.ok(results.besideCar.travel > 0.1, "Can back out alongside the car");
  assert.ok(results.forward.travel < -0.1, "Can ride past the plinth");
  assert.ok(results.reverse.travel > 0.1 && results.backOut.travel > 0.1, "Can reverse away");
  assert.ok(results.open.heading > 0.05, "Steering still works in open space");
} finally {
  await browser?.close();
  await server.close();
}
