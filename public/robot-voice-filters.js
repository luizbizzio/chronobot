const profiles = {
  chrono: [58,22,32,18,72], oleo: [70,12,58,32,48], mimi: [46,38,24,10,112],
  bolt: [72,14,62,36,86], glitch: [74,46,42,48,130], byte: [60,12,44,30,92],
  bip: [54,32,22,24,148], thief: [66,24,55,30,62], boss: [70,18,60,24,52]
};
export const robotFilterFields = [
  ['metal','Voz metálica',0,100], ['chorus','Duplicação eletrônica',0,100],
  ['radio','Rádio',0,100], ['digital','Textura digital',0,100], ['carrier','Frequência metálica',40,180]
];
export function robotFilterDefaults(actor) {
  return Object.fromEntries(robotFilterFields.map(([key],i)=>[key,(profiles[actor] || profiles.chrono)[i]]));
}
export function validateRobotFilters(input) {
  return input && typeof input==='object' && !Array.isArray(input) &&
    Object.keys(input).length===robotFilterFields.length &&
    robotFilterFields.every(([key,,min,max])=>Number.isInteger(input[key]) && input[key]>=min && input[key]<=max);
}
