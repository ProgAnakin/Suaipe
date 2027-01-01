import { describe, expect, it } from "vitest";
import { build, Motion, moved } from "@/components/kiosk/live-icon";
import { RIGS } from "@/components/kiosk/rigs";
import DATA from "@/components/kiosk/rig-data.json";
import { CATEGORY_ORDER } from "@/components/kiosk/categories";

const STRIDE = 13;
/** every point where the bones take it, in the picture (1 = half of it) */
const place = (points: Float32Array, bones: number[][]) => {
  const out = new Float32Array((points.length / STRIDE) * 2);
  for (let i = 0; i < points.length / STRIDE; i++) {
    const p = points.subarray(i * STRIDE, (i + 1) * STRIDE);
    for (let j = 0; j < 4; j++) for (const row of [0, 1]) {
      const m = bones[p[5 + j]], r = row * 4;
      out[i * 2 + row] += p[9 + j] * (m[r] * p[0] + m[r + 1] * p[1] + m[r + 2] * p[2] + m[r + 3]);
    }
  }
  return out;
};
const areas = (at: Float32Array, triangles: Uint16Array) => {
  const out = new Float32Array(triangles.length / 3);
  for (let i = 0; i < out.length; i++) {
    const [a, b, c] = [0, 1, 2].map((k) => triangles[i * 3 + k] * 2);
    out[i] = (at[b] - at[a]) * (at[c + 1] - at[a + 1]) - (at[c] - at[a]) * (at[b + 1] - at[a + 1]);
  }
  return out;
};

describe("the live topic objects", () => {
  it("has a skeleton for every topic", () => { expect([...RIGS.keys()].sort()).toEqual([...CATEGORY_ORDER].sort()); });

  it.each([...RIGS])("%s: at rest the still, never torn or folded, at rest again before the next beat", (tag, rig) => {
    const data = DATA[tag as keyof typeof DATA];
    expect(rig.skins).toHaveLength(data.layers.length);
    expect(rig.bones.length).toBeLessThanOrEqual(16);
    const { points, triangles } = build(rig, data), motion = new Motion(rig, data.view, 0);
    const still = place(points, motion.bones()), before = areas(still, triangles);
    const off = (at: Float32Array) => triangles.reduce((most, i) => Math.max(most, Math.hypot(at[i * 2] - still[i * 2], at[i * 2 + 1] - still[i * 2 + 1])), 0);
    let most = 0, least = 1, largest = 1;
    const look = () => {
      const at = place(points, motion.bones());
      most = Math.max(most, off(at));
      areas(at, triangles).forEach((a, i) => { least = Math.min(least, a / before[i]); largest = Math.max(largest, a / before[i]); });
      return at;
    };
    let pictures = 0, quiet = 0, jump = 0, shown = still, drawn = motion.bones().flat();
    for (let t = 0; t < rig.every - 0.05; t += 1 / 60) {
      motion.step(1 / 60);
      const at = look(), bones = motion.bones().flat();
      pictures++;
      if (moved(bones, drawn)) { shown = at; drawn = bones; } else { quiet++; jump = Math.max(jump, at.reduce((m, v, i) => Math.max(m, Math.abs(v - shown[i])), 0)); }
    }
    const end = off(look()), alone = most;
    // a card thrown about by an impatient finger
    for (let i = 0; i < 240; i++) { motion.step(1 / 60, i % 50 < 25 ? 0.35 : -0.35); look(); }
    if (process.env.RIGS) console.log(tag, "moves", alone.toFixed(3), "with the finger", most.toFixed(3), "cells", least.toFixed(2), largest.toFixed(2), "left at the end", end.toFixed(4), "points", points.length / STRIDE, "not drawn", (quiet / pictures).toFixed(2), "jump", jump.toFixed(4));
    expect(alone).toBeGreaterThan(0.05);
    expect(end).toBeLessThan(0.006); // under two pixels: the eye sees it at rest
    expect(quiet / pictures, "the device rests between two beats").toBeGreaterThan(0.1);
    expect(jump, "and what is left out cannot be seen").toBeLessThan(0.004);
    expect(least).toBeGreaterThan(0.25); // a cell that turned over would be below 0
    expect(largest).toBeLessThan(2.5);
  });
});
