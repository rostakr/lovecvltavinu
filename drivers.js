// Service car along the Malše and working tractor at Chlum.
// Distances use the game's existing scale of roughly 42 world units per metre.
(() => {
  "use strict";
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const wrap=(v,m)=>((v%m)+m)%m;
  const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const approach=(a,b,k)=>a+clamp(b-a,-k,k);
  const tracked=p=>p.type==="car"||p.type==="tractor";
  const routes=new WeakMap();

  // Sample the centre line by arc length. Steering, collision prediction,
  // wheel travel and tyre marks all refer to this same track.
  function path(x,y){
    const nodes=[{x,y,s:0}];
    function append(x,y){
      const a=nodes[nodes.length-1], length=Math.hypot(x-a.x,y-a.y);
      if(length>.0001)nodes.push({x,y,s:a.s+length});
    }
    function cubic(ax,ay,bx,by,x,y){
      const start=nodes[nodes.length-1];
      const count=Math.ceil((Math.hypot(ax-start.x,ay-start.y)+Math.hypot(bx-ax,by-ay)+Math.hypot(x-bx,y-by))/4);
      for(let i=1;i<=count;i++){
        const t=i/count,u=1-t;
        append(u*u*u*start.x+3*u*u*t*ax+3*u*t*t*bx+t*t*t*x,
               u*u*u*start.y+3*u*u*t*ay+3*u*t*t*by+t*t*t*y);
      }
    }
    function finish(closed=true){
      const length=nodes[nodes.length-1].s;
      function at(s){
        if(!length)return nodes[0];
        s=closed?wrap(s,length):clamp(s,0,length);
        let lo=0,hi=nodes.length-1;
        while(hi-lo>1){const mid=(lo+hi)>>1;if(nodes[mid].s<=s)lo=mid;else hi=mid}
        const a=nodes[lo],b=nodes[hi],t=(s-a.s)/(b.s-a.s);
        return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
      }
      function heading(s){
        const a=at(s-5),b=at(s+5);
        return Math.atan2(b.y-a.y,b.x-a.x);
      }
      function bend(s,span=30){return delta(heading(s+span),heading(s-span))/(2*span)}
      function nearest(p){
        let cost=Infinity,s=0;
        for(const n of nodes){
          const d=distance(n,p)+Math.abs(delta(heading(n.s),p.angle||0))*18;
          if(d<cost){s=n.s;cost=d}
        }
        return s;
      }
      return {at,heading,bend,nearest,length,closed};
    }
    return {cubic,append,finish};
  }

  // Parallel furrows, joined by two broad, tangent headland turns.
  const field=path(300,405);
  field.cubic(575,322,930,221,1200,140);
  field.cubic(1328,102,1384,294,1256,332);
  field.cubic(986,413,631,514,356,597);
  field.cubic(228,635,172,443,300,405);
  const tractor=field.finish();

  // Both turns are beyond the ends of the quay. The car always moves forward,
  // even when it leaves the camera. The two directions have a slight offset.
  const quay=path(1002,1390);
  quay.cubic(1003,1150,999,965,974,794);
  quay.cubic(949,623,944,165,962,-190);
  quay.cubic(965,-280,1095,-292,1095,-404);
  quay.cubic(1095,-607,777,-607,777,-404);
  quay.cubic(777,-284,949,-280,944,-190);
  quay.cubic(926,165,931,623,956,794);
  quay.cubic(981,965,985,1150,984,1390);
  quay.cubic(983,1480,832,1510,832,1610);
  quay.cubic(832,1830,1154,1830,1154,1610);
  quay.cubic(1154,1510,1001,1480,1002,1390);
  const car=quay.finish();

  // Round joining corners of an individually supplied open route.
  function fromPoints(points){
    const curve=path(points[0].x,points[0].y);
    for(let i=1;i+1<points.length;i++){
      const a=points[i-1],b=points[i],c=points[i+1];
      const l=distance(a,b),r=distance(b,c);
      const inset=Math.min(105,.44*l,.44*r);
      if(inset<=0)continue;
      const x=b.x+(a.x-b.x)*inset/l,y=b.y+(a.y-b.y)*inset/l;
      const u=b.x+(c.x-b.x)*inset/r,v=b.y+(c.y-b.y)*inset/r;
      curve.append(x,y);
      curve.cubic(x+(b.x-x)*.5523,y+(b.y-y)*.5523,u+(b.x-u)*.5523,v+(b.y-v)*.5523,u,v);
    }
    const last=points[points.length-1];
    curve.append(last.x,last.y);
    return curve.finish(false);
  }

  function configure(p,custom=false){
    const route=custom?fromPoints(p.points):p.type==="tractor"?tractor:car;
    routes.set(p,route);
    if(!custom&&p.driveVersion===1&&Number.isFinite(p.routeS))p.routeS=wrap(p.routeS,route.length);
    else p.routeS=custom?0:route.nearest(p);
    p.driveVersion=1;
    p.speed=Number.isFinite(p.speed)?clamp(p.speed,0,320):p.type==="tractor"?115:190;
    p.velocity=custom?0:clamp(Number(p.velocity)||0,0,p.speed);
    p.accel=0;p.braking=false;p.yielding=false;
    p.hold=0;
    p.distanceTravelled=Math.max(0,Number(p.distanceTravelled)||0);
    p.markLength=Math.min(route.length,Math.max(0,Number(p.markLength)||0));
    if(route.length){
      const pos=route.at(p.routeS);
      p.x=pos.x;p.y=pos.y;p.angle=p.visualAngle=route.heading(p.routeS);
    }
    return route;
  }

  // Test where the pedestrian will be when the nose of the vehicle reaches
  // a given point, including on a curve. Check current occupancy as well.
  function pedestrian(p,route,walker,range,width,front){
    const speed=Math.max(64,p.velocity);
    if(p.debugNoCollision||!walker||distance(p,walker)>range+390)return Infinity;
    const dx=walker.x-p.x,dy=walker.y-p.y;
    if(dx*Math.cos(p.angle)+dy*Math.sin(p.angle)<-18)return Infinity;
    const vx=walker.vx||0,vy=walker.vy||0;
    function inside(s){
      const spot=route.at(p.routeS+s),t=clamp((s-front)/speed,0,.92);
      const sx=walker.x-spot.x,sy=walker.y-spot.y;
      return Math.hypot(sx,sy)<width||Math.hypot(sx+vx*t,sy+vy*t)<width+6;
    }
    for(let s=0;s<=range;s+=10){
      if(!inside(s))continue;
      // Refine to subpixel distance so a slow approach cannot make the
      // brake lights flicker or repeatedly accelerate between coarse samples.
      let lo=Math.max(0,s-10),hi=s;
      for(let j=0;j<7;j++){
        const middle=(lo+hi)/2;
        if(inside(middle))hi=middle;else lo=middle;
      }
      return hi;
    }
    return Infinity;
  }

  // Vehicle bodies are capsules. Lateral contact and a parked bumper should
  // block the step, never punish a player for a stationary overlap.
  function footprint(p,x,y){
    const dx=x-p.x,dy=y-p.y,ux=Math.cos(p.angle),uy=Math.sin(p.angle);
    const farm=p.type==="tractor",axis=farm?42:49;
    const t=clamp(dx*ux+dy*uy,-axis,axis);
    return Math.hypot(dx-ux*t,dy-uy*t)-(farm?40:32);
  }
  function blocks(p,player,x,y){
    if(!p?.active||!tracked(p)||p.debugNoCollision||distance(p,player)>136)return false;
    const d=footprint(p,x,y);
    return d<player.r+1&&d<footprint(p,player.x,player.y)-.00001;
  }
  function step(p,dt,player){
    const route=routes.get(p)||configure(p);
    const farm=p.type==="tractor";
    const accel=farm?54:92,brake=farm?89:133,emergency=farm?225:310;
    const cruise=p.speed,old=p.velocity,s=p.routeS;
    const ahead=old*old/(2*brake)+old*.6+48;
    let goal=route.length?cruise:0;
    if(!route.closed)goal=Math.min(goal,Math.sqrt(Math.max(0,2*brake*(route.length-s))));
    // Limit lateral acceleration and brake in advance of the headland.
    for(let d=0;d<=ahead;d+=14){
      const k=Math.abs(route.bend(s+d,23));
      const limit=Math.sqrt((farm?37:80)/Math.max(k,.00001));
      goal=Math.min(goal,Math.sqrt(limit*limit+2*brake*Math.max(0,d-15)));
    }
    const bend=route.bend(s+8),width=farm?68:56;
    const front=farm?82:81;
    const gap=pedestrian(p,route,player,ahead+156,width,front);
    const room=gap-front-13;
    let decel=brake;
    if(Number.isFinite(room)){
      // The sampled gap already includes the pedestrian's lateral buffer.
      const safe=.95*Math.sqrt(2*brake*Math.max(0,room));
      if(safe<goal||room<=0){
        goal=Math.min(goal,safe);
        p.hold=farm?.64:.52;
        if(room<old*old/(2*brake)-5)decel=emergency;
      }
    }
    if(!Number.isFinite(room)||room>18)p.hold=Math.max(0,p.hold-dt);
    if(p.hold>0&&old<2)goal=0;
    p.yielding=p.hold>0;
    const speed=approach(old,goal,(goal>old?accel:decel)*dt);
    const travel=Math.min((old+speed)*.5*dt,route.closed?Infinity:Math.max(0,route.length-s));
    p.velocity=travel>0?speed:0;
    p.accel=(p.velocity-old)/Math.max(.0001,dt);
    p.braking=p.accel< -6||p.yielding&&p.velocity<1;
    p.routeS=route.closed?wrap(s+travel,route.length):s+travel;
    if(travel>0){
      const next=route.at(p.routeS);
      p.x=next.x;p.y=next.y;
      const target=route.heading(p.routeS);
      p.angle=target;
      p.visualAngle+=delta(target,p.visualAngle);
    }
    const steering=clamp(Math.atan((farm?94:104)*bend)/.8,-1,1);
    p.turnAmount=approach(p.turnAmount||0,steering,dt*2.35);
    p.moving=travel>0&&speed>.25;
    p.motionRatio=clamp(speed/(farm?115:190),0,1);
    p.distanceTravelled+=travel;
    p.wheelRotation=(p.wheelRotation||0)+travel/(farm?24.5:15.8);
    if(farm){
      p.working=Math.abs(bend)<.0035&&p.moving;
      if(p.working)p.workPhase=(p.workPhase||0)+travel*.075;
      p.markLength=Math.min(620,p.markLength+travel);
    }
    // A very late sprint across a moving bumper can still result in a hit.
    if(!p.debugNoCollision&&speed>(farm?44:65)&&distance(p,player)<125){
      const forward=(player.x-p.x)*Math.cos(p.angle)+(player.y-p.y)*Math.sin(p.angle);
      if(forward>36&&footprint(p,player.x,player.y)<player.r-1)return true;
    }
    return false;
  }

  // Two tyre prints with individual diagonally pitched lugs. They remain
  // attached to the field when the tractor slows, turns or comes to a stop.
  function tracks(ctx,p){
    const r=routes.get(p);
    if(!r||!r.closed||p.markLength<7)return;
    const last=Math.floor(p.distanceTravelled/9)*9;
    ctx.save();ctx.lineCap="round";
    for(let n=0;n<70;n++){
      const d=p.distanceTravelled-last+n*9;
      if(d>p.markLength)break;
      const s=p.routeS-d-45,a=r.at(s),b=r.heading(s);
      ctx.save();ctx.translate(a.x,a.y);ctx.rotate(b);
      ctx.globalAlpha=.4*(1-d/640);
      ctx.lineWidth=3.25;ctx.strokeStyle="#251a10";
      ctx.beginPath();
      for(const y of [-32,32]){
        ctx.moveTo(-3,y-6);ctx.lineTo(1,y);ctx.lineTo(-3,y+6);
      }
      ctx.stroke();ctx.restore();
    }
    ctx.restore();
  }
  window.Drivers=Object.freeze({tracked,configure,step,tracks,blocks});
})();
