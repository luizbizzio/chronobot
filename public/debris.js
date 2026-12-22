
// Bounds of the sealed crate, including the tape and the plates on the front.
export const sealedCrate = { cx: 0, cy: .7475 / 2, cz: .0095, hx: .502, hy: .7475 / 2, hz: .5175 };

export function rotatedBounds(body, out, box = sealedCrate) {
  const { x, y, z, w } = body.quaternion;
  const m11 = 1 - 2 * (y * y + z * z), m12 = 2 * (x * y - z * w), m13 = 2 * (x * z + y * w);
  const m21 = 2 * (x * y + z * w), m22 = 1 - 2 * (x * x + z * z), m23 = 2 * (y * z - x * w);
  const m31 = 2 * (x * z - y * w), m32 = 2 * (y * z + x * w), m33 = 1 - 2 * (x * x + y * y);
  const cx = box.cx * body.scale.x, cy = box.cy * body.scale.y, cz = box.cz * body.scale.z;
  const hx = box.hx * body.scale.x, hy = box.hy * body.scale.y, hz = box.hz * body.scale.z;
  out.x = body.position.x + m11 * cx + m12 * cy + m13 * cz;
  out.y = body.position.y + m21 * cx + m22 * cy + m23 * cz;
  out.z = body.position.z + m31 * cx + m32 * cy + m33 * cz;
  out.rx = Math.abs(m11) * hx + Math.abs(m12) * hy + Math.abs(m13) * hz;
  out.ry = Math.abs(m21) * hx + Math.abs(m22) * hy + Math.abs(m23) * hz;
  out.rz = Math.abs(m31) * hx + Math.abs(m32) * hy + Math.abs(m33) * hz;
  return out;
}

export function supportHeight(bounds, surfaces, floor = 0) {
  let top = floor;
  for (const surface of surfaces) {
    if (Math.abs(bounds.x - surface.x) <= bounds.rx + surface.half &&
        Math.abs(bounds.z - surface.z) <= bounds.rz + surface.half) top = Math.max(top, surface.y);
  }
  return top;
}

export function keepAboveSurface(body, surfaces, bounds, restitution = 0, velocity = null, collider = sealedCrate) {
  rotatedBounds(body, bounds, collider);
  const floor = supportHeight(bounds, surfaces);
  const penetration = floor - (bounds.y - bounds.ry);
  if (penetration <= 0) return 0;
  body.position.y += penetration + .0001;
  bounds.y += penetration + .0001;
  const impact = velocity ? Math.max(0, -velocity.y) : 0;
  if (impact && velocity) {
    velocity.y = impact > 1.3 ? impact * restitution : 0;
    velocity.x *= .74;
    velocity.z *= .74;
  }
  return impact;
}

export function dissolveCrate(body, dt, surfaces, bounds, collider = sealedCrate) {
  rotatedBounds(body, bounds, collider);
  const previousBottom = bounds.y - bounds.ry;
  const scale = Math.exp(-dt * 3.4);
  body.scale.x *= scale;
  body.scale.y *= scale;
  body.scale.z *= scale;
  rotatedBounds(body, bounds, collider);
  body.position.y += previousBottom - (bounds.y - bounds.ry);
  keepAboveSurface(body, surfaces, bounds, 0, null, collider);
}
