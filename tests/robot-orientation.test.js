import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3} from 'three';
import {standUpright,facePoint,facingError} from '../public/robot-orientation.js';

test('robôs saem de estações rotacionadas sem conservar os eixos invertidos após reparenting',()=>{
  for(const parentYaw of [-Math.PI/2,Math.PI/2])for(const localYaw of [-.76,.76]){
    const world=new Group(),station=new Group(),robot=new Group();
    station.rotation.y=parentYaw;world.add(station);station.add(robot);robot.rotation.y=localYaw;
    const before=robot.getWorldDirection(new Vector3());
    world.attach(robot);standUpright(robot);
    assert.ok(robot.getWorldDirection(new Vector3()).dot(before)>.99999);
    assert.equal(robot.rotation.x,0);assert.equal(robot.rotation.z,0);
    const camera=new Vector3(0,12,18);
    for(let i=0;i<150;i++)facePoint(robot,camera,1/60);
    assert.ok(Math.abs(facingError(robot,camera))<.001);
    assert.ok(robot.getWorldDirection(new Vector3()).z>.999);
  }
});

test('olhar usa a câmera real, inclusive nas pontas da formação e sob outro pai',()=>{
  const world=new Group(),station=new Group(),robot=new Group();
  station.rotation.y=-Math.PI/2;world.add(station);station.add(robot);robot.position.set(3,0,0);
  const camera=new Vector3(-5,12,18);
  for(let i=0;i<180;i++)facePoint(robot,camera,1/60);
  const forward=robot.getWorldDirection(new Vector3());
  const desired=camera.clone().sub(robot.getWorldPosition(new Vector3())).setY(0).normalize();
  assert.ok(forward.dot(desired)>.99999);
});
