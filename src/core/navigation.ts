/** Pure 2D navigation helpers on the ground plane (x, z). No rendering dependencies. */

export interface Vec2 {
  x: number;
  z: number;
}

export interface Circle extends Vec2 {
  r: number;
}

/**
 * Keeps a point of radius `bodyR` inside a circular boundary and outside circular obstacles.
 * Pushing out along the contact normal makes the player slide around things instead of sticking.
 */
export function resolveCollisions(pos: Vec2, obstacles: readonly Circle[], boundsR: number, bodyR = 0.45): Vec2 {
  let { x, z } = pos;
  for (let pass = 0; pass < 2; pass++) {
    for (const o of obstacles) {
      const dx = x - o.x;
      const dz = z - o.z;
      const min = o.r + bodyR;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min) {
        const d = Math.sqrt(d2);
        if (d < 1e-6) {
          x = o.x + min;
        } else {
          x = o.x + (dx / d) * min;
          z = o.z + (dz / d) * min;
        }
      }
    }
  }
  const limit = boundsR - bodyR;
  const d = Math.hypot(x, z);
  if (d > limit) {
    x = (x / d) * limit;
    z = (z / d) * limit;
  }
  return { x, z };
}

/**
 * Direction to walk from `from` toward `to`, bending around the nearest obstacle that blocks
 * the straight line. Good enough for an open plaza; not a general pathfinder.
 */
export function steer(from: Vec2, to: Vec2, obstacles: readonly Circle[], clearance = 1.1): Vec2 {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-6) return { x: 0, z: 0 };
  const ux = dx / dist;
  const uz = dz / dist;

  let blocker: Circle | null = null;
  let blockerAlong = Infinity;
  for (const o of obstacles) {
    const ox = o.x - from.x;
    const oz = o.z - from.z;
    const along = ox * ux + oz * uz;
    if (along <= 0 || along >= dist) continue;
    const perp = Math.abs(ox * uz - oz * ux);
    if (perp < o.r + clearance && along < blockerAlong) {
      // An obstacle that contains the destination is the thing we are walking to, not a blocker.
      if (Math.hypot(to.x - o.x, to.z - o.z) < o.r + clearance) continue;
      blocker = o;
      blockerAlong = along;
    }
  }
  if (!blocker) return { x: ux, z: uz };

  // Aim at the tangent-side waypoint on whichever side of the blocker is the shorter detour.
  const ox = blocker.x - from.x;
  const oz = blocker.z - from.z;
  // (-uz, ux) is the path's left-hand normal. Pass on the side away from the blocker's centre.
  const side = ox * uz - oz * ux > 0 ? 1 : -1;
  const wx = blocker.x + -uz * side * (blocker.r + clearance + 0.4);
  const wz = blocker.z + ux * side * (blocker.r + clearance + 0.4);
  const sx = wx - from.x;
  const sz = wz - from.z;
  const sd = Math.hypot(sx, sz) || 1;
  return { x: sx / sd, z: sz / sd };
}

/** Yaw (radians) that faces from `from` toward `to`, where yaw 0 looks down -z. */
export function yawToward(from: Vec2, to: Vec2): number {
  return Math.atan2(-(to.x - from.x), -(to.z - from.z));
}
