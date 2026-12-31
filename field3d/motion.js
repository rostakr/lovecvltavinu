// Local joint poses for the shared T-pose rig. The scene owns position and heading.
window.FieldAnimator = function FieldAnimator(T, bones, person, role) {
  "use strict";
  const { clips, offsets } = window.FieldMotion;
  const { walk, run, idle, pickup } = clips;
  const vector = () => new T.Vector3(), quat = () => new T.Quaternion();
  const up = vector().set(0,1,0), pitchAxis = vector().set(1,0,0);
  const a = quat(), b = quat(), inverse = quat(), temp = vector(), next = vector();
  const hips = bones[0].position, q = bones.map(bone => bone.quaternion);
  const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
  const smooth = (lo,hi,x) => {
    const u = clamp((x-lo)/(hi-lo),0,1);
    return u*u*(3-2*u);
  };
  const lerp = (a,b,t) => a+(b-a)*t;
  const hero = role === "hunter";
  const seed = Math.abs(Math.sin((person.x || 0)*.63+(person.y || 0)*.117+role.length));
  let phase = hero ? 0 : seed, rest = seed;
  let stride = 0, running = 0, gaze = 0, lean = 0;
  let lastX = person.x, lastY = person.y, lastDistance = person.distanceTravelled;
  let reach = 0, lastReach = 0;
  for (let i=1;i<bones.length;i++) bones[i].position.fromArray(offsets[i]);

  function pose(clip, unit, weight) {
    if (weight <= 0) return;
    const frame = unit*(clip.loop ? clip.frames : clip.frames-1);
    const i = Math.floor(frame), j = i+1 < clip.frames ? i+1 : clip.loop ? 0 : i;
    const t = frame-i;
    const u = i * 4 * q.length, v = j * 4 * q.length;
    for (let k=0;k<q.length;k++) {
      a.fromArray(clip.q,u+k*4).slerp(b.fromArray(clip.q,v+k*4),t);
      if (weight === 1) q[k].copy(a);
      else q[k].slerp(a,weight);
    }
    temp.fromArray(clip.root,i*3).lerp(next.fromArray(clip.root,j*3),t);
    hips.lerp(temp,weight);
  }

  // Solve the two rigid links of a supporting leg. Keep its recorded knee
  // plane and the sole orientation after moving the ankle up to the surface.
  const axis = vector(), pole = vector(), toKnee = vector(), toFoot = vector();
  const thigh = offsets[14][1] * -1, shin = offsets[15][1] * -1;
  function fitKnee(leg, rise) {
    if (rise < .0005) return;
    const {index, upper, lower, foot, hip, knee, ankle} = leg;
    axis.subVectors(ankle,hip).normalize();
    pole.subVectors(knee,hip);
    pole.addScaledVector(axis,-pole.dot(axis));
    if (pole.lengthSq()<1e-6) {
      pole.set(0,0,1).applyQuaternion(upper);
      pole.addScaledVector(axis,-pole.dot(axis));
    }
    pole.normalize();
    axis.subVectors(ankle,hip);
    axis.y += Math.min(.25,rise);
    const length = Math.max(.1,axis.length());
    axis.normalize();
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    const along = (thigh*thigh-shin*shin+length*length)/(2*length);
    toKnee.copy(axis).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,thigh*thigh-along*along)));
    toFoot.copy(axis).multiplyScalar(length).sub(toKnee);
    upper.premultiply(a.setFromUnitVectors(temp.subVectors(knee,hip).normalize(),toKnee.normalize()));
    lower.premultiply(a.setFromUnitVectors(temp.subVectors(ankle,knee).normalize(),toFoot.normalize()));
    q[index].multiplyQuaternions(inverse.copy(q[0]).invert(),upper);
    q[index+1].multiplyQuaternions(inverse.copy(upper).invert(),lower);
    q[index+2].multiplyQuaternions(inverse.copy(lower).invert(),foot);
  }

  const legs = [13,17].map(index => ({
    index, upper:quat(),lower:quat(),foot:quat(),toe:quat(),
    hip:vector(),knee:vector(),ankle:vector(),heel:vector(),ball:vector(),tip:vector()
  }));
  function sole(leg) {
    const {index,ankle,foot,heel,ball,tip,toe} = leg;
    toe.multiplyQuaternions(foot,q[index+3]);
    heel.set(0,-.081,-.063).applyQuaternion(foot).add(ankle);
    ball.fromArray(offsets[index+3]).applyQuaternion(foot).add(ankle);
    tip.set(0,-.036,.055).applyQuaternion(toe).add(ball);
    ball.add(temp.set(0,-.036,0).applyQuaternion(toe));
    return Math.min(heel.y,ball.y,tip.y);
  }

  let cs, sn, x, z, y, scale, terrain;
  function height(dx,dz) {
    if (!terrain) return 0;
    const h = terrain(x+scale*(cs*dx+sn*dz),z+scale*(cs*dz-sn*dx));
    return clamp((h-y)/scale,-.25,.25);
  }
  function contact(leg) {
    const {index,upper,lower,foot,hip,knee,ankle,heel,ball,tip} = leg;
    upper.multiplyQuaternions(q[0],q[index]);
    lower.multiplyQuaternions(upper,q[index+1]);
    foot.multiplyQuaternions(lower,q[index+2]);
    hip.fromArray(offsets[index]).applyQuaternion(q[0]).add(hips);
    knee.fromArray(offsets[index+1]).applyQuaternion(upper).add(hip);
    ankle.fromArray(offsets[index+2]).applyQuaternion(lower).add(knee);
    leg.flat = sole(leg);
    const support = (1-smooth(.015,.115,leg.flat))*(1-smooth(.02,.14,Math.abs(heel.y-tip.y)));
    if (terrain && support>0) {
      const px=ankle.x,pz=ankle.z;
      const dx=height(px-.09,pz)-height(px+.09,pz);
      const dz=height(px,pz-.09)-height(px,pz+.09);
      temp.set(clamp(dx,-.06,.06)*support,.18,clamp(dz,-.06,.06)*support).normalize();
      foot.premultiply(a.setFromUnitVectors(up,temp));
      q[index+2].multiplyQuaternions(inverse.copy(lower).invert(),foot);
      sole(leg);
    }
    leg.gap = Math.min(heel.y-height(heel.x,heel.z),ball.y-height(ball.x,ball.z),tip.y-height(tip.x,tip.z));
  }
  function groundFeet(ground,angle,runWeight) {
    const group = bones[0].parent?.parent;
    terrain = ground;
    x = person.x/42;
    z = person.y/42;
    scale = group?.scale.y || 1;
    y = terrain ? terrain(x,z) : 0;
    cs = Math.sin(angle);
    sn = Math.cos(angle);
    const left=legs[0], right=legs[1];
    contact(left); contact(right);
    // Blending a slow step towards the standing pose can bring the swinging
    // toe below the planted heel. Use its gait phase to select the support.
    for (const leg of legs) {
      const side = leg.index===13 ? 0 : .5;
      const swing = Math.abs((phase+side+.14)%1-.5);
      leg.passing = smooth(.285,.39,swing)*stride*(1-running)*(1-reach);
      leg.support = leg.flat+.31*leg.passing*(1-stride);
    }
    const lowest = Math.min(left.support,right.support);
    // Keep the aerial portion of the run. Smooth small capture discrepancies
    // when both soles are down and let the swinging leg clear small obstacles.
    const flight = Math.max(0,lowest-.001)*runWeight;
    for (const leg of legs) {
      const passing = leg.passing;
      const lift = Math.max(.034*passing, leg.flat-lowest);
      const clearance = lift*lerp(smooth(.004,.033,lift),1,passing);
      leg.minimum = .001+.037*passing;
      leg.delta = .001+flight+clearance-leg.gap;
      leg.weight = 1-smooth(.02,.11,lift);
    }
    const low = left.delta < right.delta ? left : right;
    const high = low === left ? right : left;
    const base = lerp(high.delta,low.delta,low.weight);
    for (const leg of legs) {
      const rise = leg.delta-base;
      fitKnee(leg, Math.max(rise*leg.weight, leg.minimum-leg.gap-base));
    }
    hips.y += base;
  }

  return function animate(dt, time, ground) {
    dt = clamp(dt,0,.1);
    const angle = person.bodyAngle ?? person.angle ?? 0;
    const distance = person.distanceTravelled;
    const travel = Number.isFinite(distance) && Number.isFinite(lastDistance)
      ? Math.max(0,distance-lastDistance) : Math.hypot(person.x-lastX,person.y-lastY);
    lastX=person.x; lastY=person.y; lastDistance=distance;
    const speed = hero ? Math.hypot(person.vx||0,person.vy||0)/42
      : travel < 42 && dt > 0 ? travel/(42*dt) : 0;
    const reachSignal = hero ? clamp(person.reach||0,0,1) : 0;
    if (reachSignal>0) lastReach = 1-reachSignal;
    const pickupWeight = smooth(0,.14,lastReach)*(1-smooth(.82,1,lastReach));
    reach = reachSignal ? pickupWeight : reach*Math.exp(-dt*17);
    if (reach < .0001) reach=0;

    // Both recorded cycles start on the same foot. Advance by distance, so
    // turning the camera or waiting at an obstacle cannot cause a footstep.
    const wanted = smooth(.045,.87,speed);
    stride = lerp(stride,wanted,1-Math.exp(-dt*(wanted>stride?17:12)));
    running = lerp(running,smooth(person.running ? 1.77 : 1.96,2.88,speed),1-Math.exp(-dt*11));
    const strideLength = lerp(walk.duration*walk.speed,run.duration*run.speed,running);
    const rate = speed>.045 ? clamp(speed/(strideLength*Math.max(.47,wanted)),.49,2.12) : 0;
    phase = (phase+rate*dt)%1;
    rest = (rest+dt*(.9+.2*seed)/idle.duration)%1;
    if (stride<.0001) stride=0;
    if (1-stride<.0001) stride=1;
    if (stride<1) pose(idle,rest,1);
    pose(walk,phase,stride);
    pose(run,phase,running*stride);
    pose(pickup,lastReach,reach);

    // Gaze follows the faster head angle from People. Preserve captured neck
    // movement, then layer the small greeting nod and the player's inertia.
    const gap = angle-(person.angle ?? angle);
    const turn = clamp(Math.atan2(Math.sin(gap),Math.cos(gap)),-.92,.92);
    gaze = lerp(gaze,turn,1-Math.exp(-dt*13));
    lean = lerp(lean,clamp(person.lean||0,-1,1),1-Math.exp(-dt*8));
    const look = (gaze-.20*(1-stride*running))*(1-reach);
    const nod = (person.greeting||0)*.245;
    q[2].multiply(a.setFromAxisAngle(pitchAxis,(lean*.074+.015*Math.sin(time*2.15+seed*6))*(1-reach)));
    q[3].multiply(a.setFromAxisAngle(up,look*.49)).multiply(a.setFromAxisAngle(pitchAxis,nod*.48));
    q[4].multiply(a.setFromAxisAngle(up,look*.51)).multiply(a.setFromAxisAngle(pitchAxis,nod*.52));
    groundFeet(ground,angle,running*stride*(1-reach));
  };
};
