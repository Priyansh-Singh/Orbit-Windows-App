// Asking Claude, the game master, with the person's own Claude plan. Orbit can't talk to Claude by itself,
// so it opens a new chat with the question already typed. Claude answers through the sync repository (the planner skill).
import { openUrl } from './bridge';
import { engine } from './sync/engine';
import { ui } from './ui/state';

export const ASK_PRICES = 'Use my Orbit planner skill: price my new Orbit tasks.';
export const ASK_CHECK_IN = 'Use my Orbit planner skill: do my Orbit check-in now.';

export async function askClaude(question: string) {
  if (engine.phase === 'off') return ui.say('Turn on GitHub sync in Settings first, so Claude can see your tasks');
  // What was just added has to be there before Claude looks.
  await engine.flush().catch(() => {});
  try {
    await openUrl(`https://claude.ai/new?q=${encodeURIComponent(question)}`);
    ui.say('Press send in Claude. The points show up here by themselves.');
  } catch {
    ui.say("Couldn't open Claude");
  }
}
