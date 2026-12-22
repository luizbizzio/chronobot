
import { userFromEvent } from './leaderboard.js';

export function acceptChat(event, brain, markActive) {
  const user = userFromEvent(event);
  if (user) markActive(user);
  const id = event?.msgId ?? event?.common?.msgId;
  return brain.enqueue({
    user, message: typeof event?.comment === 'string' ? event.comment : '',
    id: id == null || String(id) === '0' ? undefined : String(id)
  });
}
