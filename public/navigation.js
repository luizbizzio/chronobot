import { sceneBounds } from './camera-visibility.js';
import { floorWidth, floorLength } from './layout.js';

export function createNavigation(scene, {height=2.32}={}) {
  const boxes=sceneBounds(scene);
  function clear(a,b,radius=.63) {
    const bottom=Math.min(a.y??0,b.y??0)+.08;
    for (const box of boxes) {
      if(box.max.y<=bottom || box.min.y>=bottom+height) continue;
      let enter=0,exit=1;
      for(const axis of ['x','z']) {
        const lo=box.min[axis]-radius,hi=box.max[axis]+radius;
        const delta=b[axis]-a[axis];
        if(Math.abs(delta)<1e-8) {
          if(a[axis]<lo || a[axis]>hi) { enter=2; break; }
        } else {
          const first=(lo-a[axis])/delta,last=(hi-a[axis])/delta;
          enter=Math.max(enter,Math.min(first,last));
          exit=Math.min(exit,Math.max(first,last));
        }
      }
      if(enter>exit) continue;
      if(enter===0) {
        const depth=p=>Math.min(p.x-box.min.x+radius,box.max.x+radius-p.x,p.z-box.min.z+radius,box.max.z+radius-p.z);
        if(depth(b)<depth(a)-1e-5) continue;
      }
      return false;
    }
    return true;
  }
  const cell=.85, width=Math.floor((floorWidth-2)/cell), length=Math.floor((floorLength-2)/cell);
  const caches=new Map();
  const point=index=>({x:(index%width-(width-1)/2)*cell,z:(Math.floor(index/width)-(length-1)/2)*cell});
  function route(from,to,radius=.63,extraClear=()=>true) {
    if(!clear(to,to,radius) || !extraClear(to,to))return null;
    if(clear(from,to,radius) && extraClear(from,to)) return [{...to}];
    let available=caches.get(radius);
    if(!available) { available=new Map(); caches.set(radius,available); }
    const walkable=index=>{
      if(!available.has(index)) available.set(index,clear(point(index),point(index),radius));
      return available.get(index);
    };
    function anchor(position) {
      const x=Math.round(position.x/cell+(width-1)/2),z=Math.round(position.z/cell+(length-1)/2);
      const candidates=[];
      for(let dz=-2;dz<=2;dz++) for(let dx=-2;dx<=2;dx++) {
        const cx=x+dx,cz=z+dz;
        if(cx<0 || cz<0 || cx>=width || cz>=length)continue;
        const id=cz*width+cx,p=point(id);
        if(walkable(id) && clear(position,p,radius) && extraClear(position,p)) candidates.push({id,d:Math.hypot(position.x-p.x,position.z-p.z)});
      }
      candidates.sort((a,b)=>a.d-b.d);
      return candidates[0]?.id;
    }
    const start=anchor(from),goal=anchor(to);
    if(start===undefined || goal===undefined)return null;
    const costs=new Map([[start,0]]),previous=new Map(),open=[start],closed=new Set();
    const target=point(goal);
    const heuristic=id=>{const p=point(id);return Math.hypot(p.x-target.x,p.z-target.z);};
    while(open.length) {
      let best=0;
      for(let i=1;i<open.length;i++) if(costs.get(open[i])+heuristic(open[i])<costs.get(open[best])+heuristic(open[best]))best=i;
      const current=open.splice(best,1)[0];
      if(current===goal) {
        const path=[{...to}];
        for(let id=goal;id!==undefined;id=previous.get(id))path.unshift(point(id));
        const smooth=[];
        let origin=from;
        while(path.length) {
          let next=path.length-1;
          while(next>0 && (!clear(origin,path[next],radius) || !extraClear(origin,path[next])))next--;
          smooth.push(path[next]);origin=path[next];path.splice(0,next+1);
        }
        return smooth;
      }
      closed.add(current);
      const x=current%width,z=Math.floor(current/width);
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
        const nx=x+dx,nz=z+dz,id=nz*width+nx;
        if(nx<0 || nz<0 || nx>=width || nz>=length || closed.has(id) || !walkable(id) ||
          !clear(point(current),point(id),radius) || !extraClear(point(current),point(id)))continue;
        const cost=costs.get(current)+Math.hypot(dx,dz)*cell;
        if(cost>=(costs.get(id)??Infinity))continue;
        costs.set(id,cost);previous.set(id,current);
        if(!open.includes(id))open.push(id);
      }
    }
    return null;
  }
  return {clear,route};
}
