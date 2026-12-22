export function formationQueueBlocked(member,members,next) {
  const direction=Math.sign(member.target.x-member.previous.x);
  if(Math.abs(member.target.x-member.previous.x)<=.5)return false;
  return members.some(other=>other!==member && !other.arrived && Math.abs(other.target.z-member.target.z)<.1 &&
    Math.sign(other.target.x-other.previous.x)===direction && (other.target.x-member.target.x)*direction>.1 &&
    (next.x-other.robot.group.position.x)*direction>-1.1);
}
