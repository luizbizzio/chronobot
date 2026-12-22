export function easeAction(p) {
  return p*p*(3-2*p);
}

// Hold the contact briefly, then let the mechanism settle past its resting point.
export function pressStroke(p) {
  if (p<.16) return -.13*Math.sin(Math.PI*p/.16);
  if (p<.47) return easeAction((p-.16)/.31);
  if (p<.62) return 1;
  if (p<.86) return 1-easeAction((p-.62)/.24);
  return -.085*Math.sin(Math.PI*(p-.86)/.14);
}

export function springRelease(p) {
  return Math.sin(p*Math.PI)*Math.sin(p*Math.PI*3);
}
