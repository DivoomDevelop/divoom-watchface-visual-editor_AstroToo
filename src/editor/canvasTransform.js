// Coordinates are canvas pixels. Grip radii are converted from CSS pixels at the current zoom.
export function grips({x,y,w,h}, scale) {
  const handles=[];
  for(const [xSide,fx] of [["w",0],["",0.5],["e",1]]) {
    for(const [ySide,fy] of [["n",0],["",0.5],["s",1]]) {
      if(!xSide && !ySide) continue;
      if((!xSide && w<36*scale) || (!ySide && h<36*scale)) continue;
      handles.push({edge:ySide+xSide,x:x+w*fx,y:y+h*fy});
    }
  }
  return handles;
}

export function hitGrip(box,point,scale) {
  const {x,y,w,h}=box;
  // Keep the middle draggable even when the box is smaller than the normal target.
  if(Math.abs(point.x-x-w/2)<w/4 && Math.abs(point.y-y-h/2)<h/4) return "";
  let nearest="",distance=8*scale;
  for(const g of grips(box,scale)){
    const d=Math.hypot(point.x-g.x,point.y-g.y);
    if(d<=distance){nearest=g.edge;distance=d;}
  }
  return nearest;
}

const limit=(v,min,max)=>Math.max(min,Math.min(max,v));

function rotationPadding(angle) {
  const r=angle*Math.PI/180,c=Math.abs(Math.cos(r)),s=Math.abs(Math.sin(r));
  return (a,b)=>Math.max(0,Math.ceil((a*c+b*s-a)/2-1e-8));
}

// Keep the text's alignment anchor where possible. Both the editing box and
// the rotated content must fit, including the preview's 8 px minimum size.
export function fitTextWidth({x,y,w,h,angle=0}, need, align, width, height) {
  if (![x,y,w,h,need,width,height].every(Number.isInteger) || !Number.isFinite(angle) ||
      h <= 0 || need <= w) return null;
  const pad = rotationPadding(angle);
  const target = Math.max(8, need), boxH = Math.max(8, h);
  const px = pad(target, boxH), py = pad(boxH, target);
  if (target + 2 * px > width || boxH + 2 * py > height) return null;
  const anchor = align === "center" ? 0.5 : align === "right" ? 1 : 0;
  return {
    w: need,
    x: limit(Math.round(x - (target - Math.max(8, w)) * anchor), px, width - target - px),
    y: limit(y, py, height - boxH - py)
  };
}

export function transformBox(original,edge,dx,dy,width,height,minSize) {
  const {x,y,w,h,angle=0}=original;
  const pad=rotationPadding(angle);
  dx=Math.round(dx);
  dy=Math.round(dy);
  if(!edge){
    const px=pad(w,h),py=pad(h,w);
    return {x:limit(x+dx,px,width-w-px),y:limit(y+dy,py,height-h-py)};
  }
  const left=edge.includes("w"),top=edge.includes("n");
  const minW=Math.min(w,minSize),minH=Math.min(h,minSize);
  const dw=left?limit(-dx,minW-w,x):edge.includes("e")?limit(dx,minW-w,width-x-w):0;
  const dh=top?limit(-dy,minH-h,y):edge.includes("s")?limit(dy,minH-h,height-y-h):0;
  function candidate(t) {
    const a=Math.round(dw*t),b=Math.round(dh*t);
    return {x:left?x-a:x,y:top?y-b:y,w:w+a,h:h+b};
  }
  function fits(box) {
    const px=pad(box.w,box.h),py=pad(box.h,box.w);
    return box.x>=px && box.y>=py && box.x+box.w+px<=width && box.y+box.h+py<=height;
  }
  // For rotated content, stop at the last valid size without moving the opposite edge.
  if(!angle || fits(candidate(1)) || !fits(original)) return candidate(1);
  let lo=0,hi=1;
  for(let i=0;i<16;i++){
    const mid=(lo+hi)/2;
    if(fits(candidate(mid))) lo=mid;
    else hi=mid;
  }
  return candidate(lo);
}
