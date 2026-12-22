import * as THREE from '/vendor/three.module.js';
import { trackZ } from './layout.js';
import { entryZ, stageZ } from './production.js';

const end = trackZ(stageZ[0]);
// Local coordinates stay in the outer bay and enter each scanner straight.
export const inletShapes = ['S','I','U','L'];
const points = [
  [[2.8,-11.68],[2.7,-11.08],[1.55,-10.71],[.35,-11.26],[0,-10.39],[0,end]],
  [[0,-11.65],[0,end]],
  [[3.65,-9.38],[3.65,-10.63],[3.31,-11.42],[2.37,-11.68],[.96,-11.65],[0,-11.12],[0,end]],
  [[-4,-11.57],[-1.1,-11.57],[-.28,-11.29],[0,-10.77],[0,end]]
];
export function makeInlet(index) {
  const curve = new THREE.CatmullRomCurve3(points[index].map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal');
  curve.arcLengthDivisions = 120;
  const length = curve.getLength();
  const progress = z => THREE.MathUtils.clamp((z-entryZ)/(stageZ[0]-entryZ),0,1);
  return { curve,length,progress,shape:inletShapes[index] };
}
