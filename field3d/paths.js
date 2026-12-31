// Fixed scenery in metres. Only tap destinations and returned steering
// points use the original 42 px/m coordinates shared with the game.
window.FieldPaths = function FieldPaths(world, trunks) {
  "use strict";
  const { abs, sin, cos, hypot, min, max, PI } = Math;
  const clamp = (x,lo,hi) => min(hi,max(lo,x));
  const hall = world.id==="slavie";
  const xMin = hall?11.3:(world.id==="malse" ? 347 : 24)/42;
  const zMin = hall?4.55:(world.id==="besednice" ? 120 : 24)/42;
  const xMax = hall?30.7:(world.w-24)/42, zMax = hall?27.4:(world.h-24)/42;
  const boxes = [];
  function box(x,z,w,h,angle) {
    boxes.push({x,z,w,h,c:cos(angle),s:sin(angle)});
  }
  // The Slavie facade continues beyond the north and east map edges.
  if (world.id==="malse") {
    box(24.65+xMax,5.16-zMax,xMax,zMax,0);
    // Leave the evidence stations reachable from the riverside.
    for(const [x,z,w,h] of [[17.20,18.75,2.64,1.35],[26.45,11.86,2.58,1.25],
      [30.10,6.70,2.64,1.10],[36.77,6.57,2.64,.70],[19.93,14.75,.28,.28],[25.56,14.75,.28,.28]])
      box(x,z,w/2+.31,h/2+.31,0);
  }
  for (const p of world.props || []) {
    if (p.type==="excavator" && p.active!==false) {
      // Same chassis pivot and heading as FieldMotors. Leave the boom free.
      box(p.x/42,p.y/42,1.91,1.35,Math.atan2(600-p.y,900-p.x)+(p.angle||0));
    }
  }
  for (const o of world.obstacles || []) {
    box(o.x/42,o.y/42,(o.w/2+17)/42,(o.h/2+17)/42,0);
  }
  function depth(b,x,z) {
    const dx=x-b.x,dz=z-b.z;
    return min(b.w-abs(dx*b.c+dz*b.s),b.h-abs(dz*b.c-dx*b.s));
  }
  function blocked(x,z,fromX,fromZ) {
    if ((x<xMin && !(x>=fromX)) || (x>xMax && !(x<=fromX)) ||
        (z<zMin && !(z>=fromZ)) || (z>zMax && !(z<=fromZ))) return true;
    // A previous save may already be inside scenery. Never trap it there.
    for (const b of boxes) if (depth(b,x,z)>0 && !(depth(b,fromX,fromZ)>0)) return true;
    for (const t of trunks) {
      const d=(x-t.x)**2+(z-t.z)**2;
      if (d<t.r*t.r && !(d>=(fromX-t.x)**2+(fromZ-t.z)**2)) return true;
    }
    return false;
  }

  // Exact segment tests let the player take long straight paths. Taper
  // clearance at either end for a person standing close to a tree or door.
  function visible(x,z,u,v,pad) {
    const dx=u-x,dz=v-z, length2=dx*dx+dz*dz;
    if (length2<1e-10) return true;
    const x0=min(x,u),x1=max(x,u),z0=min(z,v),z1=max(z,v);
    for (const t of trunks) {
      const r=t.r+pad;
      if (t.x+r<x0||t.x-r>x1||t.z+r<z0||t.z-r>z1) continue;
      const a=t.x-x,b=t.z-z;
      const f=(a*dx+b*dz)/length2;
      if (f<=0 || f>=1) continue;
      if ((a-f*dx)**2+(b-f*dz)**2<r*r) return false;
    }
    for (const b of boxes) {
      const a=(x-b.x)*b.c+(z-b.z)*b.s, d=(z-b.z)*b.c-(x-b.x)*b.s;
      const e=a+dx*b.c+dz*b.s, f=d+dz*b.c-dx*b.s;
      const start=max(abs(a)-b.w,abs(d)-b.h);
      if (start<0) continue;
      const margin=min(pad,start,max(abs(e)-b.w,abs(f)-b.h))-.00001;
      const w=b.w+margin,h=b.h+margin;
      if (min(a,e)>=w||max(a,e)<=-w||min(d,f)>=h||max(d,f)<=-h) continue;
      if (abs(a*f-e*d)<w*abs(f-d)+h*abs(e-a)) return false;
    }
    return true;
  }

  // Resolve a tap on a solid object to its nearest walkable edge. A moving
  // character's own coordinates are never altered.
  function approach(target,x,z) {
    let u=clamp(target.x/42,xMin,xMax),v=clamp(target.y/42,zMin,zMax);
    for (const b of boxes) if (depth(b,u,v)>0) {
      const a=(u-b.x)*b.c+(v-b.z)*b.s, d=(v-b.z)*b.c-(u-b.x)*b.s;
      let best=Infinity,walk=Infinity;
      for (const [i,j] of [[-b.w-.12,d],[b.w+.12,d],[a,-b.h-.12],[a,b.h+.12]]) {
        const px=b.x+i*b.c-j*b.s,pz=b.z+j*b.c+i*b.s,dist=(a-i)**2+(d-j)**2;
        // Tapping the centre of a showcase gives four equal edges.
        // Prefer the nearest open edge on the player's side.
        const cost=(px-x)**2+(pz-z)**2;
        if ((dist<best-1e-8 || abs(dist-best)<1e-8 && cost<walk) && !blocked(px,pz)) {
          best=dist;walk=cost;u=px;v=pz;
        }
      }
    }
    for (const t of trunks) if ((u-t.x)**2+(v-t.z)**2<t.r*t.r) {
      const angle=Math.atan2(z-t.z,x-t.x);
      u=clamp(t.x+(t.r+.105)*cos(angle),xMin,xMax);
      v=clamp(t.z+(t.r+.105)*sin(angle),zMin,zMax);
    }
    return u===target.x/42 && v===target.y/42 ? target : {x:u*42,y:v*42};
  }

  // A* over a sparse set of possible bends. Populate the graph lazily only
  // for obstructed taps. A second, narrower pass fits tight spaces at edges.
  const graphs = new Map();
  function graph(pad) {
    if (graphs.has(pad)) return graphs.get(pad);
    const nodes=[];
    function add(x,z) {
      if (!blocked(x,z)) nodes.push({x,z,point:{x:x*42,y:z*42}});
    }
    for (const t of trunks) {
      const radius=(t.r+pad+.012)/cos(PI/8);
      for (let k=0;k<8;k++) add(t.x+radius*cos(k*PI/4),t.z+radius*sin(k*PI/4));
    }
    for (const b of boxes) for (const sx of [-1,1]) for (const sz of [-1,1]) {
      const a=sx*(b.w+pad+.02),d=sz*(b.h+pad+.02);
      add(b.x+a*b.c-d*b.s,b.z+d*b.c+a*b.s);
    }
    graphs.set(pad,nodes);
    return nodes;
  }
  function plan(x,z,u,v,pad) {
    const nodes=graph(pad);
    for (const n of nodes) {
      n.cost=Infinity;n.done=false;n.prev=null;
      n.remaining=hypot(n.x-u,n.z-v);
    }
    let here={x,z,cost:0};
    while (here) {
      if (visible(here.x,here.z,u,v,pad)) {
        const path=[];
        for (let n=here;n.point;n=n.prev) path.push(n.point);
        return path;
      }
      here.done=true;
      let next=null,best=Infinity;
      for (const n of nodes) {
        if (n.done) continue;
        const cost=here.cost+hypot(n.x-here.x,n.z-here.z);
        if (cost<n.cost && visible(here.x,here.z,n.x,n.z,pad)) {
          n.cost=cost;n.prev=here;
        }
        const score=n.cost+n.remaining;
        if (score<best) {next=n;best=score}
      }
      here=next;
    }
    return null;
  }

  let tap,tx,tz,steps=[],goal;
  function steer(player,waypoint) {
    const x=player.x/42,z=player.y/42;
    const target=waypoint.target;
    if (tap!==waypoint || (target.x-tx)**2+(target.y-tz)**2>21*21) {
      tap=waypoint;
      goal=approach(target,x,z);
      if (!waypoint.ref && goal!==target) waypoint.target=goal;
      tx=waypoint.target.x;tz=waypoint.target.y;
      const u=goal.x/42,v=goal.y/42;
      steps=visible(x,z,u,v,.24) ? [] : plan(x,z,u,v,.24) || plan(x,z,u,v,.035) || [];
    }
    while (steps.length) {
      const current=steps[steps.length-1],next=steps[steps.length-2]||goal;
      if (hypot(player.x-current.x,player.y-current.y)>8 && !visible(x,z,next.x/42,next.y/42,.185)) return current;
      steps.pop();
    }
    return goal;
  }
  return {blocked,steer};
};
