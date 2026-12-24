// Shared varied knock-down poses.  Each victim keeps the pose selected on the
// killing blow so the fall never changes direction halfway through.
export function chooseDeathPose(target, hitYaw = 0, kind = 'upright') {
  const r = Math.random();
  let x = -Math.PI / 2, z = 0;
  if (kind === 'dog' || kind === 'bear') {
    if (r < 0.42) { x = 0; z = Math.PI / 2; }
    else if (r < 0.84) { x = 0; z = -Math.PI / 2; }
    else { x = (Math.random() < 0.5 ? -1 : 1) * Math.PI * 0.92; z = (Math.random() - 0.5) * 0.28; }
  } else if (r < 0.28) { x = -Math.PI / 2; z = (Math.random() - 0.5) * 0.22; }
  else if (r < 0.56) { x = Math.PI / 2; z = (Math.random() - 0.5) * 0.22; }
  else { x = (Math.random() - 0.5) * 0.28; z = (Math.random() < 0.5 ? -1 : 1) * Math.PI / 2; }
  target.fallYaw = hitYaw;
  target.fallX = x;
  target.fallZ = z;
  target.fallTwist = (Math.random() - 0.5) * 0.55;
}

export function applyDeathPose(object, target, amount) {
  const k = amount * amount;
  object.rotation.order = 'YXZ';
  object.rotation.set((target.fallX ?? -Math.PI / 2) * k,
    (target.fallYaw ?? 0) + Math.PI + (target.fallTwist ?? 0) * k,
    (target.fallZ ?? 0) * k);
}
