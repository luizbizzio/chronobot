export function interruptForFarewell({speech,escape,shows,upgrade,maintenance,clips,events,leisure,repair,mixer,clearQueue,stopScream}) {
  speech?.controller.abort();
  escape.cancel();
  shows.stop();upgrade.cancel();maintenance.stop();
  clearQueue();
  clips.stop();events.finish(true);leisure.stop();repair.stop();
  mixer.stopDonation();stopScream();
  mixer.setMuted(true);
}
export function chorusVoiceLevel(master,voice,count) {
  return Math.min(1,Math.max(0,master*voice)/Math.sqrt(Math.max(1,count)));
}
