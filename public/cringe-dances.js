const macarena = [-1.55,-1.55,-1.65,-1.65,-2.65,-2.65,-.55,-.55];
export function dancePose(robot, name, time, variant, config) {
  const { body, head } = robot;
  const [l, r] = robot.limbs;
  const profile = robot.profile || { energy: .7, danceStyle: 'formal' };
  const accent = { shy:.66, slow:.72, bouncy:1.18, offbeat:1.13, sharp:1.09, precise:.89, formal:1 }[profile.danceStyle];
  const power = (.55 + config.cringeLevel * .52) * accent * (.82 + profile.energy * .24);
  const t = time * (7.8 + variant * config.variation * 2) + (accent - 1) * config.variation * 2.5;
  const s = Math.sin(t), c = Math.cos(t), pulse = Math.max(0,s), step = Math.floor(t / 1.57);
  let face = ':D';
  switch (name) {
    case 'npc':
      l.arm.rotation.x = r.arm.rotation.x = step % 4 < 2 ? -1.45 : -.12;
      body.rotation.y = Math.floor(t / 6.28) % 2 ? .42 : -.42;
      head.rotation.y = Math.sign(s) * .22; face = '-_-'; break;
    case 'romance':
      l.arm.rotation.x = r.arm.rotation.x = -1.27;
      l.elbow.rotation.x = r.elbow.rotation.x = -.8;
      body.rotation.z = s * .29; body.rotation.y = c * .46; head.rotation.z = -s * .18; face = 'UwU'; break;
    case 'chicken':
      l.arm.rotation.z = -.75 - pulse * .6; r.arm.rotation.z = -l.arm.rotation.z;
      l.elbow.rotation.x = r.elbow.rotation.x = -1.3;
      body.position.y = pulse * .26; head.position.z = .15 * c; head.rotation.x = s * .23; break;
    case 'shame': {
      const spotted = time % 4 > 2.4;
      l.arm.rotation.x = spotted ? -1.2 : s * 1.5;
      r.arm.rotation.x = spotted ? -.14 : -s * 1.5;
      body.rotation.z = spotted ? 0 : s * .31; head.rotation.x = spotted ? .52 : -.08;
      face = spotted ? '>_<' : ':D'; break;
    }
    case 'screw':
      head.rotation.z = s * .58; head.rotation.y = Math.sin(t * 1.7) * .53;
      l.arm.rotation.x = s * 1.5; r.arm.rotation.x = Math.sin(t * .71) * 1.65;
      body.rotation.z = c * .23; face = '?_?'; break;
    case 'boss':
      l.arm.rotation.x = macarena[Math.floor((time * 3 + accent * config.variation) % 8)];
      r.arm.rotation.x = -1.1 + s * .48; body.rotation.y = s * .34; head.rotation.y = -s * .25; face = '-_-'; break;
    case 'wifi':
      if (step % 5 < 3) {
        l.arm.rotation.x = -1.9; r.arm.rotation.x = -.4; body.rotation.z = .33; l.leg.rotation.x = -.58;
      } else { r.arm.rotation.x = -1.7; body.rotation.z = -.27; r.leg.rotation.x = -.56; }
      head.rotation.x = step % 5 < 3 ? -.2 : s * .21; face = '?_?'; break;
    case 'treadmill':
      l.leg.rotation.x = s * .82; r.leg.rotation.x = -s * .82;
      l.arm.rotation.x = -s * 1.1; r.arm.rotation.x = s * 1.1;
      body.position.y = Math.abs(s) * .13; body.rotation.x = .19; head.rotation.y = c * .23; break;
    case 'drama':
      body.position.y = -.48 + pulse * .19; l.leg.rotation.x = -1.3; r.leg.rotation.x = -.53;
      head.rotation.x = -.7; l.arm.rotation.x = -2.45 + c * .5; r.arm.rotation.x = -2.1 - c * .45; face = 'T_T'; break;
    case 'tax': {
      const paid = time % 3.5 > 1.55;
      body.rotation.x = paid ? c * .22 : .26; head.rotation.x = paid ? .18 : .55;
      l.arm.rotation.x = paid ? -1.4 + s * .75 : -.55;
      r.arm.rotation.x = paid ? -1.4 - s * .75 : -.55;
      body.position.y = paid ? pulse * .25 : 0; face = paid ? ':D' : 'T_T'; break;
    }
    case 'pigeon':
      head.position.z = .22 * pulse; head.rotation.y = Math.sign(c) * .4;
      body.position.y = pulse * .23; body.rotation.y = Math.floor(t / 6.28) % 4 * .78;
      l.arm.rotation.z = -.53; r.arm.rotation.z = .53; face = 'O_O'; break;
    case 'printer':
      l.arm.rotation.x = -1.25; r.arm.rotation.x = -1.25; l.elbow.rotation.x = -.7 + s * .59;
      r.elbow.rotation.x = -.7 - s * .59; body.position.x = s * .31;
      head.rotation.y = s * .44; face = '-_-'; break;
    case 'late': {
      const rogue = profile.danceStyle === 'offbeat' || profile.danceStyle === 'bouncy';
      if (time % 4 < 2.7 || rogue) {
        l.arm.rotation.z = -.6 - pulse * .8; r.arm.rotation.z = .6 + pulse * .8;
        l.leg.rotation.x = s * .54; body.position.y = pulse * .17;
      } else { head.rotation.y = .48; face = '?_?'; }
      break;
    }
    case 'microwave':
      body.rotation.y = t * .24; l.arm.rotation.x = r.arm.rotation.x = -1;
      l.arm.rotation.z = -.5 + s * .47; r.arm.rotation.z = .5 + s * .47;
      head.rotation.z = c * .23; face = 'O_O'; break;
    case 'error404':
      body.rotation.x = time % 2 < 1.4 ? Math.sign(s) * .31 : .55;
      head.rotation.z = Math.sign(c) * .44; l.arm.rotation.x = step % 2 ? -2.2 : -.27;
      r.arm.rotation.x = step % 2 ? -.27 : -2.2; face = time % 2 > 1.4 ? 'X_X' : '?_?'; break;
    case 'banana':
      body.position.x = s * .42; body.rotation.z = s * .29; body.position.y = pulse * .25;
      l.arm.rotation.x = -2.3; r.arm.rotation.x = -2.3; l.arm.rotation.z = r.arm.rotation.z = -s * .44;
      l.leg.rotation.x = s * .35; r.leg.rotation.x = -s * .35; face = ':P'; break;
    default: return null;
  }
  body.position.multiplyScalar(power);
  body.rotation.x *= power; body.rotation.z *= power;
  head.rotation.x *= power; head.rotation.z *= power;
  for (const { arm, leg } of robot.limbs) { arm.rotation.z *= power; leg.rotation.x *= power; }
  return face;
}
