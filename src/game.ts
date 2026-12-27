import { travel } from "./sound";
import * as T from "three";
import {
  world,
  cam,
  renderer,
  architecture,
  obstacle, clearLine, plan,
  level,
  light,
  pi,
  V,
} from "./world";
import { group, cycle, human, car, shadow } from "./people";
import { bag } from "./scene/cast";
import { loadPlayer } from "./scene/player";
const hud = document.querySelector("main")!,
  tip = document.querySelector("footer")!,
  info = document.querySelector("aside")!,
  toast = document.querySelector("#toast")!;
const [player, updateCampus] = await Promise.all([loadPlayer(), architecture()]);
const root = group(), person = player.root;
root.add(person);
shadow(root);
let waveUntil = 0;
const attendant = human(2, true);
attendant.root.position.set(13.36, 0.14, -37);
attendant.root.rotation.y = -pi / 2;
const bike = cycle(),
  luggage = bag(),
  caseObj = luggage.root,
  helpers = [human(1, true), human(2, true), human(3, true)],
  crowd = Array.from({ length: 14 }, (_, i) => human(i)),
  cars = [car(0xe6e6db), car(0x355775)];
world.add(caseObj);
shadow(caseObj, 0.7, 0.55);
for (let i = 0; i < 7; i++) {
  let parked = cycle();
  parked.g.position.set(13.95, 0.14, 7.33 + i * 1.22);
  parked.g.rotation.y = 1.13;
  parked.g.rotation.z = 0.1;
}

const fresh = () => ({
  x: plan.spawn.x,
  z: plan.spawn.z,
  yaw: 0,
  heading: 0,
  mode: 0,
  ride: false,
  bx: plan.bike.x,
  bz: plan.bike.z,
  ba: 0,
  status: 0,
  helper: -1,
  people: [
    [9.48, 18.2],
    [12.4, 13.6],
    [12.39, -6.72],
  ],
  path: [] as number[][],
  lx: plan.spawn.x-.66,
  lz: plan.spawn.z,
});
let p = fresh(),
  speed = 0,
  vY = 0,
  y = 0,
  t = 0,
  pitch = -0.014,
  first = false,
  auto = false,
  keys = new Set<string>(),
  timer = 0;
const dist = (x: number, z: number, X = p.x, Z = p.z) =>
  Math.hypot(x - X, z - Z);
function say(s: string) {
  toast.textContent = s;
  timer = t + 3;
}
function nearby() {
  return p.people.findIndex(([x, z]) => dist(x, z) < 3.35);
}
function blocked(x: number, z: number, r: number, camera = false) {
  return Boolean(obstacle(x,z,r,camera?1:0,!camera))
}
const bikeReach = 2.6, bikeRadius = 0.39;
const wheelOffsets = [0.55, -0.55];
const bikeOffsets = [0, ...wheelOffsets], footOffsets = [0];
// Positive values mean the point is inside the car's movement clearance.
function overlap(c: T.Object3D, x: number, z: number) {
  return Math.min(
    1.36 - Math.abs(c.position.x - x),
    2.6 - Math.abs(c.position.z - z),
  );
}
// A braking car can roll onto the player. Allow movement out of its footprint.
function blockedMove(x: number, z: number, fromX: number, fromZ: number) {
  return blocked(x, z, p.ride ? bikeRadius : 0.43) ||
    cars.some(c => overlap(c, x, z) > Math.max(0, overlap(c, fromX, fromZ)));
}
function turnBlocked(oldHeading: number, dx: number, dz: number) {
  const oldX = Math.sin(oldHeading), oldZ = -Math.cos(oldHeading);
  return wheelOffsets.some(q =>
    blockedMove(p.x + dx * q, p.z + dz * q, p.x + oldX * q, p.z + oldZ * q),
  );
}
function bikeBlocker() {
  // Keep the riding clearance so a bike parked beside a wall stays usable.
  const dx = Math.sin(p.ba), dz = -Math.cos(p.ba);
  for (const q of bikeOffsets) {
    const x = p.bx + dx * q, z = p.bz + dz * q;
    if (blocked(x, z, bikeRadius)) return "车卡住了，骑不上去";
    if (cars.some(c => overlap(c, x, z) > 0)) return "请等汽车驶离再上车";
  }
  if (!clearLine(p.x, p.z, p.bx, p.bz, bikeRadius)) return "请绕到自行车旁";
}
function board() {
  if (p.ride) {
    if (pivot || Math.abs(speed) > 0.42) return say("先按空格刹停");
    for (let s of [1, -1]) {
      let x = p.x + s * 0.92 * Math.cos(p.heading),
        z = p.z + s * 0.92 * Math.sin(p.heading);
      if (
        !blocked(x, z, 0.44) &&
        clearLine(p.x, p.z, x, z, bikeRadius) &&
        !cars.some(c => overlap(c, x, z) > 0)
      ) {
        p.x = x;
        p.z = z;
        p.ride = false;
        speed = 0;
        auto = false;
        return;
      }
    }
    return say("两侧空间不足");
  }
  if (dist(p.bx, p.bz) > bikeReach)
    return say("凤凰自行车停在 " + Math.round(dist(p.bx, p.bz)) + " 米外");
  const reason = bikeBlocker();
  if (reason) return say(reason);
  p.x = p.bx;
  p.z = p.bz;
  p.ride = true;
  p.yaw = p.heading = p.ba;
  speed = 0;
  auto = false;
}
function atDesk() {
  return dist(plan.desk.x, plan.desk.z) < 4;
}
function waitingForLuggage() {
  return p.helper >= 0 && dist(...pair(p.people[p.helper])) > 2.8;
}
function interact() {
  if (p.ride) return say("下车后办理");
  if (atDesk()) {
    if (waitingForLuggage())
      return say("行李还在路上，等一下同学");
    if (p.helper >= 0) {
      p.people[p.helper][0] = helpers[p.helper].root.position.x;
      helpers[p.helper].root.userData.side = 0;
      p.helper = -1;
      p.status = 2;
      p.path = [];
      say("拿好箱子，欢迎来厦大！");
      waveUntil = t + 1.2;
      return;
    }
    if (p.status !== 3) {
      p.status = 3;
      waveUntil = t + 1.2;
      say("登记完成，开学快乐！");
      save();
    }
    return;
  }
  let i = nearby();
  if (p.status === 0 && i >= 0) {
    p.status = 1;
    waveUntil = t + 1.2;
    p.helper = i;
    p.path = [[p.x, p.z]];
    say("好呀！我拉箱子，咱们红棚见。");
  }
}
function pair(a: number[]): [number, number] {
  return [a[0], a[1]];
}
function save() {
  try {
    localStorage.setItem("jingxian1", JSON.stringify(p));
    say(p.status === 3 ? "报到完成 · 已保存" : "已保存");
  } catch {
    say("存储不可用");
  }
}
function validPoint(v: unknown) {
  return Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);
}
function load() {
  try {
    let a = JSON.parse(localStorage.getItem("jingxian1")!);
    if (
      !a ||
      Object.keys(fresh()).some((k) => typeof a[k] !== typeof (p as any)[k]) ||
      !Array.isArray(a.people) ||
      a.people.length !== 3 ||
      a.helper > 2 ||
      a.helper < -1 ||
      !Array.isArray(a.path) ||
      !a.path.every(validPoint) ||
      !a.people.every(validPoint) ||
      ![0, 1, 2, 3].includes(a.status) ||
      ![0, 1, 2].includes(a.mode) ||
      !Number.isInteger(a.helper) ||
      (a.status === 1) !== a.helper >= 0 ||
      Math.abs(a.x) > 35 ||
      a.z < -350 ||
      a.z > 29
    )
      throw Error();
    p = a;
    speed = vY = pivot = waveUntil = 0;
    y = level(p.x, p.z);
    auto = false;
    say("已回到保存位置");
  } catch {
    say("没有可用的存档");
  }
}
window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  keys.add(e.code);
  switch (e.code) {
    case "KeyE":
      interact();
      break;
    case "KeyQ":
    case "Escape":
      if (!p.status && nearby() >= 0) {
        p.status = 2;
        say("谢谢，我自己来！");
      }
      auto = false;
      break;
    case "KeyF":
      board();
      break;
    case "KeyV":
      first = !first;
      break;
    case "KeyH":
      hud.hidden = !hud.hidden;
      break;
    case "KeyT":
      p.mode = (p.mode + 1) % 3;
      break;
    case "KeyK":
      save();
      break;
    case "KeyL":
      load();
      break;
    case "KeyR":
      auto = !auto;
      break;
    case "KeyW":
    case "KeyS":
      auto = false;
      break;
    case "KeyB":
      if (!p.ride) p.yaw += pi;
      else if (Math.abs(speed) < 0.1 && !blocked(p.x, p.z, 0.97) && !pivot)
        pivot = pi;
      else say("在空旷处刹停后掉头");
      break;
    case "Space":
      auto = false;
      if (!p.ride && y <= level(p.x, p.z) + 0.005) vY = 4;
      break;
  }
});
window.onkeyup = (e) => keys.delete(e.code);
window.onblur = () => {
  keys.clear();
  auto = false;
};
renderer.domElement.onclick = () =>
  renderer.domElement.requestPointerLock()?.catch(() => {});
onmousemove = (e) => {
  if (document.pointerLockElement || e.buttons) {
    p.yaw += e.movementX * 0.003;
    pitch = T.MathUtils.clamp(pitch + e.movementY * 0.0025, -0.68, 0.88);
  }
};
const key = (k: string) => +keys.has(k);
const approach = (a: number, b: number, d: number) =>
  a + Math.sign(b - a) * Math.min(Math.abs(a - b), d);
let pivot = 0;
let camLen = 4.9,
  phase = 0,
  turn = 0;
function frame(dt: number) {
  t += dt;
  updateCampus(p.x, p.z);
  if (t > timer) toast.textContent = "";
  let forward = auto ? 1 : key("KeyW") - key("KeyS"),
    side = key("KeyD") - key("KeyA");
  p.yaw += (key("ArrowRight") - key("ArrowLeft")) * dt * 1.85;
  pitch = T.MathUtils.clamp(
    pitch + dt * (key("ArrowDown") - key("ArrowUp")),
    -0.68,
    0.88,
  );
  let dx = 0,
    dz = 0;
  if (p.ride) {
    speed = approach(
      speed,
      key("Space") ? 0 : forward > 0 ? 7.6 : forward < 0 ? -1.5 : 0,
      dt * (key("Space") ? 8 : !forward ? 0.8 : forward * speed < 0 ? 5 : 2.45),
    );
    if (pivot > 0) {
      let delta = Math.min(pivot, dt * 2.42);
      pivot -= delta;
      p.heading += delta;
      p.yaw += delta;
      speed = 0;
    }
    const oldHeading = p.heading, oldYaw = p.yaw;
    let da =
      side * dt * 1.63 * Math.min(1, Math.abs(speed) * 0.74) * Math.sign(speed);
    p.heading += da;
    p.yaw += da;
    dx = Math.sin(p.heading);
    dz = -Math.cos(p.heading);
    // Keep the last clear wheel direction and camera angle before translating.
    if (p.heading !== oldHeading && turnBlocked(oldHeading, dx, dz)) {
      p.heading = oldHeading;
      p.yaw = oldYaw;
      dx = Math.sin(oldHeading);
      dz = -Math.cos(oldHeading);
    }
  } else {
    turn = Math.atan2(side, forward);
    speed = approach(
      speed,
      forward || side ? (key("ShiftLeft") ? 4.55 : 1.72) : 0,
      dt * 10,
    );
    if (forward || side) {
      let a = p.yaw + turn - p.heading;
      p.heading += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 16);
    }
    dx = Math.sin(p.heading);
    dz = -Math.cos(p.heading);
  }
  const test = (x: number, z: number) =>
    (p.ride ? bikeOffsets : footOffsets).some(
      q => blockedMove(x + dx * q, z + dz * q, p.x + dx * q, p.z + dz * q),
    );
  let X = p.x + dx * speed * dt,
    Z = p.z + dz * speed * dt;
  if (!test(X, p.z)) p.x = X;
  else if (p.ride) speed = 0;
  if (!test(p.x, Z)) p.z = Z;
  else if (p.ride) speed = 0;
  if (y <= level(p.x, p.z) + 0.01)
    travel(dt, Math.abs(speed), p.ride, p.mode === 1, key("Space") !== 0);
  vY -= dt * 11;
  y = Math.max(level(p.x, p.z), y + vY * dt);
  if (y <= level(p.x, p.z)) vY = 0;
  if (!p.status && (p.z < -8 || (nearby() < 0 && p.z > 27.95))) p.status = 2;
  if (p.ride) {
    p.bx = p.x;
    p.bz = p.z;
    p.ba = p.heading;
    phase += (speed * dt) / 0.338;
    if (forward > 0) bike.crank.rotation.x = phase * 0.44;
  }
  const f = level(p.bx + 0.55 * Math.sin(p.ba), p.bz - 0.55 * Math.cos(p.ba)),
    b = level(p.bx - 0.55 * Math.sin(p.ba), p.bz + 0.55 * Math.cos(p.ba));
  bike.g.position.set(p.bx, (f + b) / 2, p.bz);
  bike.g.rotation.set(-Math.atan2(f - b, 1.1), pi - p.ba, 0, "YXZ");
  bike.wheels.forEach((o) => (o.rotation.x = phase));
  root.position.set(p.x, y, p.z);
  if (p.ride) {
    root.position.copy(bike.g.position);
    root.quaternion.copy(bike.g.quaternion);
  } else root.rotation.set(0, pi - p.heading, 0);
  let near = nearby();
  helpers.forEach((a, i) => {
    let u = p.people[i],
      walking = false;
    if (i === p.helper) {
      // At a retraced street or loop, trim the unvisited detour only.
      // The walker keeps their position and follows the remaining breadcrumbs.
      if (p.path.length > 10) {
        const cross = p.path.findIndex(
          ([x, z], j) => j < p.path.length - 9 && dist(x, z) < 0.65,
        );
        if (cross !== -1) p.path.length = cross + 1;
      }
      let last = p.path.at(-1);
      if (!last || dist(last[0], last[1]) > 0.38) p.path.push([p.x, p.z]);
      while (p.path.length && dist(...pair(p.path[0]), u[0], u[1]) < 0.14)
        p.path.shift();
      if (p.path.length && (p.path.length > 4 || dist(...pair(u)) > 1.44)) {
        let [x, z] = p.path[0],
          d = dist(x, z, u[0], u[1]),
          r = Math.min(
            1,
            (dt * (p.ride || p.path.length > 9 ? 4.1 : 2.25)) / d,
          );
        u[0] += (x - u[0]) * r;
        u[1] += (z - u[1]) * r;
        walking = true;
        a.root.rotation.y = Math.atan2(x - u[0], z - u[1]);
      }
    }
    if (!walking) a.root.rotation.y = Math.atan2(p.x - u[0], p.z - u[1]);
    let desired =
      p.helper === i &&
      dist(...pair(u)) < 3 &&
      !blocked(u[0] - 0.94, u[1], 0.25)
        ? -0.94
        : 0;
    let offset = (a.root.userData.side = approach(
      a.root.userData.side ?? 0,
      desired,
      dt * 1.7,
    ));
    a.root.position.set(u[0] + offset, level(...pair(u)), u[1]);
    a.pose(t, walking, !p.status && near === i);
  });
  const owner = p.helper >= 0 ? helpers[p.helper].root : root;
  const onRack = p.ride && p.helper < 0;
  luggage.retract(onRack ? 1 : 0.039 / 0.298);
  const target = owner.localToWorld(
    onRack ? new V(0, 0.739, -0.584) :
      p.helper >= 0 ? new V(0.47, 0, -0.05) : new V(0.414, 0, -0.32),
  );
  // Ease the hand-off, then follow the grip or rack without trailing behind.
  const gap = dist(target.x, target.z, p.lx, p.lz);
  const step = onRack || gap < 0.25 ? 1 : Math.min(1, 5 * dt / gap);
  p.lx += (target.x - p.lx) * step;
  p.lz += (target.z - p.lz) * step;
  caseObj.position.set(p.lx, onRack ? target.y : level(p.lx, p.lz), p.lz);
  caseObj.quaternion.copy(owner.quaternion);
  crowd.forEach((a, i) => {
    let x = i === 0 ? Math.sin(t * 0.43) * 8 : i % 2 ? -7.2 : 10.18,
      z = i === 0 ? -53 : -6 - ((i * 18 + t * 1.16) % 248);
    a.root.position.set(x, level(x, z), z);
    a.root.rotation.y = i === 0 ? (Math.sign(Math.cos(t * 0.43)) * pi) / 2 : pi;
    a.pose(t + i, true);
  });
  cars.forEach((c, i) => {
    let dir = i ? 1 : -1,
      x = -dir * 2.81,
      z = c.position.z;
    if (!c.userData.ready) {
      z = i ? -118 : -24;
      c.userData.ready = true;
    }
    const stop = [root, crowd[0].root, ...helpers.map((h) => h.root)].some(
      (o) =>
        Math.abs(o.position.x - x) < 1.7 &&
        (o.position.z - z) * dir > 0 &&
        (o.position.z - z) * dir < 7,
    );
    c.userData.speed = approach(
      c.userData.speed || 0,
      stop ? 0 : 6.5,
      dt * (stop ? 9 : 2.2),
    );
    z += dir * c.userData.speed * dt;
    if (z < -307) z = -8;
    if (z > -7) z = -306;
    c.position.set(x, 0, z);
    c.rotation.y = i ? 0 : pi;
  });
  let prompt = "WASD 行走　Shift 跑　点击转视角　H 隐藏";
  const nearBike = dist(p.bx, p.bz) <= bikeReach;
  if (p.status === 3 && !p.ride && !nearBike)
    prompt = "已报到　·　自由探索敬贤路";
  else if (!p.status && near >= 0)
    prompt =
      ["阿芷", "小林", "嘉宁"][near] +
      "　同学，要帮你拉箱子吗？\nE 好呀　　 Q 不用了";
  else if (p.ride) prompt = "W 加速　A D 转向　空格 刹车　B 停车掉头　F 下车";
  else if (p.status !== 3 && atDesk()) {
    if (waitingForLuggage()) prompt = "等同伴走近后接回行李";
    else prompt = p.helper >= 0 ? "E　接回行李" : "E　办理新生报到";
  } else if (nearBike) prompt = bikeBlocker() ?? "F　借用凤凰自行车";
  else if (p.status)
    prompt =
      p.z > -55
        ? "红棚报到　·　前方 " +
          Math.round(dist(p.bx, p.bz)) +
          " m 可借车　 K 保存　 L 读取"
        : "沿敬贤路返回红棚　 K 保存　 L 读取";
  if (tip.textContent !== prompt) tip.textContent = prompt;
  const readout =
    (p.status === 3
      ? "敬贤路"
      : (p.z < plan.desk.z ? "↩ " : "") + "报到点 " + Math.round(dist(plan.desk.x,plan.desk.z)) + " m") +
    (p.helper >= 0
      ? "　同伴 " + Math.round(dist(...pair(p.people[p.helper]))) + " m"
      : "");
  if (info.textContent !== readout) info.textContent = readout;
  const eye = new V(p.x, y + (p.ride ? 2.14 : 1.68), p.z),
    dir = new V(
      Math.sin(p.yaw) * Math.cos(pitch),
      -Math.sin(pitch),
      -Math.cos(p.yaw) * Math.cos(pitch),
    );
  let len = p.ride ? 5.38 : 5.04;
  for (let q = 0.14; q < len; q += 0.115) {
    let v = eye.clone().addScaledVector(dir, -q);
    if (v.y < level(v.x, v.z) + 0.19 || blocked(v.x, v.z, 0.2, true)) {
      len = Math.max(0, q - 0.13);
      break;
    }
  }
  camLen = Math.min(len, camLen + dt * 6);
  person.visible = !first;
  if (!first && camLen < 2.4) {
    let f = 1 - camLen / 2.4;
    eye.y += f * 1.32;
    dir.y -= f * 2.55;
    dir.normalize();
  }
  cam.position.copy(eye).addScaledVector(dir, first ? 0 : -camLen);
  cam.lookAt(cam.position.clone().add(dir));
  if (!first) cam.rotateX(0.109);
  player.pose(t, dt, speed, t < waveUntil, p.helper < 0 && !p.ride,
    p.ride ? bike.crank.rotation.x : undefined);
  light(p.mode, t);
  renderer.render(world, cam);
}
let last = performance.now();
function run(now: number) {
  frame(Math.max(0.001, Math.min(0.05, (now - last) / 1000)));
  last = now;
  requestAnimationFrame(run);
}
requestAnimationFrame(run);
