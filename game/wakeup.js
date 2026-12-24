import { santaBed } from './santabedroom.js';

// Asleep in bed (the start of the story, after dying, or in the igloo's stick bed): E to wake, a few blinks, then sitting up and getting out of bed.
const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

// How open the eyes are over time while waking: flutter, close, open a bit more, close, open.
const BLINK = [[0, 0], [0.35, 0.35], [0.55, 0.04], [0.95, 0.7], [1.15, 0.08], [1.6, 1]];
const BLINK_END = 1.6;
// Going to bed: the eyes grow heavy once the head is down, flutter once, then shut.
const DROWSY = [[0, 1], [2.1, 1], [2.55, 0.3], [2.85, 0.55], [3.5, 0]];
const DROWSY_END = 3.7;
const lidsAt = (keys, t) => {
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, o0] = keys[i], [t1, o1] = keys[i + 1];
    if (t <= t1) return lerp(o0, o1, smooth(Math.max(0, (t - t0) / (t1 - t0))));
  }
  return keys[keys.length - 1][1];
};

// The player wakes in the bed they last chose: 'town' (their own), 'igloo' or 'santa' (the spare bedroom in Santa's quarters).
export function createWakeUp(camera, underground, igloo, saved) {
  // Keyframes in the bedroom (house-local x, eye height, z; looking along a house-local direction; pitch).
  const TOWN = [
    { at: 0, p: [-9.15, 0.95, -2.26], look: [1, 0], pitch: 0.95 },   // head on the pillow, looking up
    { at: 1.0, p: [-8.85, 1.3, -2.26], look: [1, 0], pitch: -0.1 },  // sit up
    { at: 1.8, p: [-8.6, 1.25, -1.6], look: [0, 1], pitch: -0.25 },  // swing round to the edge of the bed
    { at: 2.7, p: [-8.5, 1.7, -0.85], look: [0, 1], pitch: 0 },      // stand up
    { at: 3.4, p: [-8.5, 1.7, -0.85], look: [1, 0.2], pitch: 0 },    // turn to face the room
  ].map((k) => ({ ...k, pos: underground.houseToWorld(...k.p), yaw: underground.houseYaw(...k.look) }));
  // The same on the igloo floor (relative to the bed, pillow at -x), ending beside it facing the way out.
  const IGLOO = [
    { at: 0, p: [-0.78, 0.6, 0], look: [1, 0], pitch: 0.95 },
    { at: 1.0, p: [-0.5, 1.0, 0], look: [1, 0], pitch: -0.15 },
    { at: 1.8, p: [-0.3, 0.95, 0.45], look: [0.3, 1], pitch: -0.2 },
    { at: 2.7, p: [-0.2, 1.7, 1.05], look: [0.3, 1], pitch: 0 },
    { at: 3.4, p: [-0.2, 1.7, 1.05], look: [1, 0.15], pitch: 0 },
  ].map((k) => ({ ...k, pos: igloo.bedToWorld(...k.p), yaw: igloo.bedYaw(...k.look) }));
  const BEDS = { town: TOWN, igloo: IGLOO, santa: santaBed.rise() };
  const known = (b) => (Object.hasOwn(BEDS, b) ? b : 'town');
  let bed = known(saved?.spawnBed);
  const setBed = (b) => { bed = known(b); };
  const RISE_END = TOWN[TOWN.length - 1].at;

  // Asleep on a brand-new game, or if the last save was still asleep.
  let state = !saved || saved.asleep ? 'asleep' : 'awake', t = 0;

  const lidTop = document.createElement('div'), lidBot = document.createElement('div');
  for (const [l, side] of [[lidTop, 'top'], [lidBot, 'bottom']]) {
    l.style.cssText = `position:fixed;left:0;right:0;${side}:0;height:50%;background:#000;pointer-events:none;z-index:20;
      border-${side === 'top' ? 'bottom' : 'top'}-left-radius:50% 30px;border-${side === 'top' ? 'bottom' : 'top'}-right-radius:50% 30px`;
    document.body.append(l);
  }
  const prompt = document.createElement('div');
  prompt.textContent = 'Press E to wake up';
  prompt.style.cssText = 'position:fixed;left:50%;bottom:22%;transform:translateX(-50%);color:#dfe8f2;font:bold 22px sans-serif;letter-spacing:1px;pointer-events:none;z-index:21;text-shadow:0 1px 4px black';
  document.body.append(prompt);
  // Eyes shut: a solid black screen with no gaps at the lid corners.
  const dark = document.createElement('div');
  dark.style.cssText = 'position:fixed;inset:0;background:#000;pointer-events:none;z-index:20;display:none';
  document.body.append(dark);

  function setLids(open) {
    const h = 50 * (1 - open) + (open >= 1 ? -6 : 0);
    lidTop.style.height = lidBot.style.height = Math.max(0, h) + '%';
    lidTop.style.display = lidBot.style.display = open >= 1 ? 'none' : 'block';
    dark.style.display = open <= 0.05 ? 'block' : 'none';
  }
  let down = null; // keyframes of getting into bed, starting from wherever the player stood
  function pose(time, K = BEDS[bed]) {
    let i = 0;
    while (i < K.length - 2 && time > K[i + 1].at) i++;
    const a = K[i], b = K[i + 1];
    const f = smooth(Math.min(1, Math.max(0, (time - a.at) / (b.at - a.at))));
    camera.position.lerpVectors(a.pos, b.pos, f);
    camera.rotation.set(lerp(a.pitch, b.pitch, f), lerpAngle(a.yaw, b.yaw, f), 0);
  }
  function show() {
    const asleep = state === 'asleep';
    prompt.style.display = asleep ? 'block' : 'none';
    if (state === 'awake') setLids(1);
  }
  if (state === 'asleep') { pose(0); setLids(0); }
  else if (saved.waking) pose(RISE_END); // saved while getting up: straight onto their feet
  show();

  return {
    // True while the wake-up scene is in control of the camera.
    get active() { return state !== 'awake'; },
    get asleep() { return state === 'asleep'; },
    get bed() { return bed; }, // where the player wakes up after dying
    setBed,
    sleep(b = bed) { setBed(b); state = 'asleep'; t = 0; pose(0); setLids(0); show(); },
    // Climb into the igloo's bed, or Santa's spare one, from where the player stands: sit down on it, lie back, eyes close.
    lieDown(b = 'igloo') {
      setBed(b);
      const K = BEDS[bed], sit = bed === 'santa' ? santaBed.sit(camera.position) : { pos: igloo.bedToWorld(-0.4, 1.0, 0.1), yaw: igloo.bedYaw(1, 0.15), pitch: -0.3 };
      down = [
        { at: 0, pos: camera.position.clone(), yaw: camera.rotation.y, pitch: camera.rotation.x },
        { at: 1.0, ...sit },
        { ...K[0], at: 2.0 },
      ];
      state = 'lying'; t = 0; show();
    },
    skip() { state = 'awake'; show(); },
    wake() { if (state !== 'asleep') return; state = 'waking'; t = 0; show(); },
    // Returns true on the frame the player is fully up.
    update(dt) {
      if (state === 'asleep') { pose(0); return false; }
      if (state === 'lying') {
        t += dt;
        pose(t, down); setLids(lidsAt(DROWSY, t));
        if (t >= DROWSY_END) { state = 'asleep'; t = 0; show(); }
        return false;
      }
      if (state !== 'waking') return false;
      t += dt;
      let open = 1;
      for (let i = 0; i < BLINK.length - 1; i++) {
        const [t0, o0] = BLINK[i], [t1, o1] = BLINK[i + 1];
        if (t >= t0 && t <= t1) open = lerp(o0, o1, smooth((t - t0) / (t1 - t0)));
      }
      setLids(t >= BLINK_END ? 1 : open);
      pose(Math.max(0, t - BLINK_END * 0.55));
      if (t - BLINK_END * 0.55 >= RISE_END) { state = 'awake'; show(); return true; }
      return false;
    },
    // If saved mid-wake, the reload puts the player straight up on their feet.
    finish() { state = 'awake'; pose(RISE_END); show(); },
    save: () => ({ asleep: state === 'asleep' || state === 'lying', waking: state === 'waking', spawnBed: bed }),
  };
}
