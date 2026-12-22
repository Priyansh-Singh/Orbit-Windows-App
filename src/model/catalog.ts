// Routine ideas, list templates and emoji guesses, copied from the iPhone app (Orbit/Model/Catalog.swift).
import type { TimeOfDay } from './types';

export interface CatalogItem {
  id: string;
  title: string;
  emoji: string;
  color: number;
  minutes: number;
  start: number;
  tod: TimeOfDay;
}

export const MORNING: CatalogItem[] = [
  { id: 'm.wake', title: 'Wake up', emoji: '🌅', color: 0, minutes: 5, start: 420, tod: 'morning' },
  { id: 'm.prayer', title: 'Morning prayer', emoji: '🧎', color: 4, minutes: 10, start: 425, tod: 'morning' },
  { id: 'm.bed', title: 'Make bed', emoji: '🛏️', color: 7, minutes: 3, start: 435, tod: 'morning' },
  { id: 'm.teeth', title: 'Brush teeth', emoji: '🪥', color: 1, minutes: 5, start: 440, tod: 'morning' },
  { id: 'm.water', title: 'Drink water', emoji: '💧', color: 7, minutes: 2, start: 445, tod: 'morning' },
  { id: 'm.meds', title: 'Take meds', emoji: '💊', color: 2, minutes: 2, start: 450, tod: 'morning' },
  { id: 'm.shower', title: 'Shower', emoji: '🛁', color: 0, minutes: 10, start: 455, tod: 'morning' },
  { id: 'm.breakfast', title: 'Breakfast', emoji: '🍳', color: 8, minutes: 20, start: 470, tod: 'morning' },
  { id: 'm.plan', title: 'Plan your day', emoji: '📝', color: 9, minutes: 10, start: 490, tod: 'morning' },
  { id: 'm.tidy', title: 'Quick tidy', emoji: '🧹', color: 2, minutes: 10, start: 500, tod: 'morning' },
  { id: 'm.commute', title: 'Commute to work', emoji: '🚌', color: 7, minutes: 30, start: 510, tod: 'morning' },
];

export const AFTERNOON: CatalogItem[] = [
  { id: 'a.plan', title: 'Plan your day', emoji: '📝', color: 9, minutes: 10, start: 720, tod: 'afternoon' },
  { id: 'a.study', title: 'Study', emoji: '📚', color: 4, minutes: 60, start: 840, tod: 'afternoon' },
  { id: 'a.work', title: 'Start work', emoji: '🧑‍💻', color: 5, minutes: 15, start: 750, tod: 'afternoon' },
  { id: 'a.emails', title: 'Check emails', emoji: '📪', color: 7, minutes: 15, start: 735, tod: 'afternoon' },
  { id: 'a.deep', title: 'Deep work', emoji: '🎧', color: 0, minutes: 90, start: 840, tod: 'afternoon' },
  { id: 'a.lunch', title: 'Lunch', emoji: '🌯', color: 8, minutes: 30, start: 780, tod: 'afternoon' },
  { id: 'a.coffee', title: 'Coffee break', emoji: '☕', color: 2, minutes: 15, start: 930, tod: 'afternoon' },
  { id: 'a.water', title: 'Drink water', emoji: '💧', color: 7, minutes: 2, start: 960, tod: 'afternoon' },
  { id: 'a.workout', title: 'Workout', emoji: '💪', color: 5, minutes: 45, start: 1020, tod: 'afternoon' },
  { id: 'a.kids', title: 'Pick up kids', emoji: '🧒', color: 8, minutes: 20, start: 900, tod: 'afternoon' },
  { id: 'a.grocery', title: 'Grocery shopping', emoji: '🥫', color: 3, minutes: 40, start: 990, tod: 'afternoon' },
  { id: 'a.social', title: 'Socialize', emoji: '💜', color: 4, minutes: 60, start: 960, tod: 'afternoon' },
  { id: 'a.commute', title: 'Commute home', emoji: '🚌', color: 7, minutes: 30, start: 1005, tod: 'afternoon' },
];

export const EVENING: CatalogItem[] = [
  { id: 'e.dinner', title: 'Have dinner', emoji: '🥙', color: 5, minutes: 30, start: 1170, tod: 'evening' },
  { id: 'e.workout', title: 'Workout', emoji: '🏋️', color: 3, minutes: 45, start: 1110, tod: 'evening' },
  { id: 'e.yoga', title: 'Yoga', emoji: '🧘', color: 6, minutes: 20, start: 1110, tod: 'evening' },
  { id: 'e.homework', title: 'Homework', emoji: '📚', color: 4, minutes: 45, start: 1140, tod: 'evening' },
  { id: 'e.tidy', title: 'Quick tidy', emoji: '🧹', color: 2, minutes: 10, start: 1215, tod: 'evening' },
  { id: 'e.laundry', title: 'Do laundry', emoji: '🧺', color: 6, minutes: 45, start: 1230, tod: 'evening' },
  { id: 'e.shower', title: 'Take a shower', emoji: '🛁', color: 0, minutes: 15, start: 1260, tod: 'evening' },
  { id: 'e.prayer', title: 'Evening prayer', emoji: '🤲', color: 4, minutes: 10, start: 1290, tod: 'evening' },
  { id: 'e.journal', title: 'Journal', emoji: '📝', color: 9, minutes: 10, start: 1305, tod: 'evening' },
  { id: 'e.tv', title: 'Watch tv', emoji: '📺', color: 3, minutes: 45, start: 1200, tod: 'evening' },
  { id: 'e.read', title: 'Read a book', emoji: '📖', color: 3, minutes: 20, start: 1320, tod: 'evening' },
  { id: 'e.dog', title: 'Walk the dog', emoji: '🐕', color: 8, minutes: 20, start: 1080, tod: 'evening' },
  { id: 'e.tea', title: 'Drink tea', emoji: '🍵', color: 2, minutes: 10, start: 1275, tod: 'evening' },
  { id: 'e.teeth', title: 'Brush teeth', emoji: '🪥', color: 1, minutes: 5, start: 1350, tod: 'evening' },
  { id: 'e.bed', title: 'Go to bed', emoji: '🥱', color: 0, minutes: 5, start: 1380, tod: 'evening' },
];

export function catalogItems(tod: TimeOfDay): CatalogItem[] {
  return tod === 'morning' ? MORNING : tod === 'afternoon' ? AFTERNOON : tod === 'evening' ? EVENING : [];
}

export const SUGGESTED_ROUTINE: Record<TimeOfDay, string[]> = {
  morning: ['m.wake', 'm.teeth', 'm.water', 'm.meds', 'm.shower', 'm.breakfast', 'm.plan'],
  afternoon: ['a.lunch', 'a.deep', 'a.coffee', 'a.water'],
  evening: ['e.dinner', 'e.tidy', 'e.read', 'e.teeth', 'e.bed'],
  anytime: [],
};

export interface ListTemplate {
  id: string;
  name: string;
  emoji: string;
}

export const LIST_TEMPLATES: ListTemplate[] = [
  { id: 'groceries', name: 'Groceries', emoji: '🛒' },
  { id: 'home', name: 'Home', emoji: '🏠' },
  { id: 'cleaning', name: 'Cleaning', emoji: '🧹' },
  { id: 'work', name: 'Work', emoji: '💼' },
  { id: 'admin', name: 'Admin', emoji: '📌' },
  { id: 'money', name: 'Money', emoji: '💸' },
  { id: 'health', name: 'Health', emoji: '💊' },
  { id: 'school', name: 'School', emoji: '🎒' },
  { id: 'travel', name: 'Travel', emoji: '🧳' },
  { id: 'braindump', name: 'Brain dump', emoji: '🧠' },
  { id: 'watch', name: 'Watch list', emoji: '🍿' },
  { id: 'reading', name: 'Reading list', emoji: '📚' },
  { id: 'likes', name: 'Things I like', emoji: '🌈' },
  { id: 'holiday', name: 'Holiday', emoji: '🎄' },
  { id: 'newyear', name: 'New Year', emoji: '✨' },
];

export const SUGGESTED_LISTS = ['groceries', 'home', 'cleaning', 'braindump'];

const SUGGESTIONS: Record<string, [string, string][]> = {
  groceries: [['Milk', '🥛'], ['Eggs', '🥚'], ['Bread', '🍞'], ['Bananas', '🍌'], ['Coffee', '☕'], ['Rice', '🍚'], ['Veggies', '🥦'], ['Cheese', '🧀'], ['Pasta', '🍝'], ['Yogurt', '🥣'], ['Apples', '🍎'], ['Snacks', '🍪'], ['Toilet paper', '🧻'], ['Chicken', '🍗']],
  cleaning: [['Vacuum', '🧹'], ['Wipe counters', '🧽'], ['Take out trash', '🗑️'], ['Clean bathroom', '🚽'], ['Change bedsheets', '🛏️'], ['Do the dishes', '🍽️'], ['Mop floors', '🪣'], ['Dust shelves', '🪶'], ['Clean the fridge', '🧊']],
  home: [['Water the plants', '🪴'], ['Change a lightbulb', '💡'], ['Fix that drip', '🔧'], ['Organize closet', '👕'], ['Declutter a drawer', '🗄️'], ['Replace filters', '🌬️']],
  work: [['Reply to emails', '📧'], ['Prep for meeting', '🗂️'], ['Update the board', '📋'], ['Follow up with team', '🤝'], ['Write report', '📝'], ['Plan next week', '🗓️']],
  admin: [['Pay bills', '💳'], ['Renew ID', '🪪'], ['File documents', '🗂️'], ['Cancel unused subscriptions', '✂️'], ['Book doctor', '🩺'], ['Tax paperwork', '🧾']],
  money: [['Check budget', '📊'], ['Pay credit card', '💳'], ['Move money to savings', '🏦'], ['Review subscriptions', '🔁'], ['Log expenses', '🧾']],
  health: [['Book a checkup', '🩺'], ['Refill meds', '💊'], ['Dentist appointment', '🦷'], ['Take vitamins', '🍊'], ['Stretch 10 min', '🧘'], ['Go for a walk', '🚶']],
  school: [['Finish assignment', '📝'], ['Study for test', '📚'], ['Email teacher', '✉️'], ['Pack bag', '🎒'], ['Review notes', '🗒️']],
  travel: [['Book tickets', '🎫'], ['Pack charger', '🔌'], ['Passport', '🛂'], ['Toiletries', '🧴'], ['Book hotel', '🏨'], ['Download maps', '🗺️']],
  braindump: [['That idea from the shower', '💡'], ['Thing I keep forgetting', '🧠'], ['Someone to text back', '💬'], ['Something to look up', '🔎']],
  watch: [['Documentary night', '🎬'], ['That show everyone talks about', '📺'], ['A comfort movie', '🍿'], ['An anime to try', '✨']],
  reading: [['A cozy novel', '📖'], ['Non-fiction pick', '🧠'], ['Poetry collection', '✒️'], ['A graphic novel', '💥']],
  likes: [['Sunny walks', '☀️'], ['Good coffee', '☕'], ['Favorite playlist', '🎧'], ['Baking', '🧁']],
  holiday: [['Gift list', '🎁'], ['Decorations', '🎄'], ['Holiday cards', '💌'], ['Plan a get-together', '🥂']],
  newyear: [['Pick a word for the year', '✨'], ['Reflect on this year', '📓'], ['One tiny habit', '🌱'], ['Clear the inbox', '📭']],
  todo: [['Reply to messages', '💬'], ['Book an appointment', '📅'], ['Pay a bill', '💳'], ['Refill prescription', '💊'], ['Call someone back', '📞'], ['Return a package', '📦'], ['Water the plants', '🪴'], ['Back up phone', '📱'], ['Schedule a haircut', '💇'], ['Update calendar', '🗓️']],
};

/** Ideas shown under "Suggested" for a list. */
export function listSuggestions(templateId: string | undefined): [string, string][] {
  return SUGGESTIONS[templateId ?? 'todo'] ?? SUGGESTIONS.todo;
}

export const EMOJI_CHOICES: string[] = ['✨', '📝', '📚', '💼', '🧑‍💻', '📧', '📞', '💬', '📅', '🗓️', '🪥', '🛁', '🚿', '💊', '💧', '🍳', '🥪', '🌯', '🥙', '🍵', '☕', '🍎', '🥦', '🛒', '🧺', '🧹', '🧽', '🗑️', '🛏️', '🪴', '💪', '🏃', '🚶', '🧘', '🚲', '🏊', '⚽', '🎧', '🎸', '🎮', '📖', '🎬', '📺', '🎨', '✏️', '🧠', '💡', '🔎', '💳', '💰', '🚌', '🚗', '✈️', '🧳', '🐕', '🐈', '🧒', '👨‍👩‍👧', '🫂', '💜', '🙏', '🤲', '🌅', '🌙', '🥱', '🎁', '🎂', '🩺', '🦷', '🔧'];

const RULES: [string[], string][] = [
  [['dog', 'puppy'], '🐕'],
  [['cat', 'litter'], '🐈'],
  [['brush teeth', 'teeth', 'floss'], '🪥'],
  [['shower'], '🚿'],
  [['bath'], '🛁'],
  [['meds', 'medication', 'medicine', 'pill', 'pills', 'vitamin', 'vitamins', 'prescription'], '💊'],
  [['water', 'hydrate'], '💧'],
  [['breakfast'], '🍳'],
  [['lunch'], '🥪'],
  [['dinner', 'cook', 'cooking', 'meal'], '🍲'],
  [['coffee'], '☕'],
  [['tea'], '🍵'],
  [['grocer', 'groceries', 'supermarket'], '🛒'],
  [['shop', 'shopping', 'buy', 'order'], '🛍️'],
  [['laundry', 'washing'], '🧺'],
  [['dishes'], '🍽️'],
  [['vacuum', 'tidy', 'clean', 'cleaning', 'declutter', 'sweep', 'mop'], '🧹'],
  [['trash', 'garbage', 'bins', 'recycling'], '🗑️'],
  [['bed', 'sleep', 'nap'], '🛌'],
  [['gym', 'workout', 'exercise', 'lift', 'weights'], '💪'],
  [['run', 'running', 'jog'], '🏃'],
  [['walk', 'stroll'], '🚶'],
  [['yoga', 'stretch', 'meditate', 'meditation', 'breathe'], '🧘'],
  [['bike', 'cycle', 'cycling'], '🚲'],
  [['swim', 'swimming'], '🏊'],
  [['read', 'reading', 'novel'], '📖'],
  [['study', 'homework', 'revise', 'revision', 'exam', 'class', 'lecture', 'course'], '📚'],
  [['write', 'essay', 'report', 'draft', 'journal', 'notes'], '📝'],
  [['code', 'coding', 'program', 'deploy', 'bug', 'pr'], '🧑‍💻'],
  [['email', 'emails', 'inbox', 'mail'], '📧'],
  [['call', 'phone', 'ring'], '📞'],
  [['text', 'message', 'reply', 'dm'], '💬'],
  [['meeting', 'standup', 'sync', 'interview'], '🗓️'],
  [['appointment', 'book', 'schedule'], '📅'],
  [['doctor', 'gp', 'checkup', 'therapy', 'therapist'], '🩺'],
  [['dentist'], '🦷'],
  [['pay', 'bill', 'bills', 'rent', 'invoice', 'tax', 'taxes'], '💳'],
  [['bank', 'budget', 'money', 'savings', 'finance'], '💰'],
  [['plan', 'planning', 'organize', 'organise', 'prioritize'], '📋'],
  [['plant', 'plants', 'garden', 'gardening'], '🪴'],
  [['car', 'drive', 'petrol', 'gas', 'fuel'], '🚗'],
  [['bus', 'train', 'commute'], '🚌'],
  [['flight', 'airport', 'travel', 'trip', 'pack', 'packing'], '🧳'],
  [['kids', 'kid', 'school run', 'pick up', 'daycare'], '🧒'],
  [['mom', 'mum', 'dad', 'family', 'parents', 'grandma', 'grandpa'], '👨‍👩‍👧'],
  [['friend', 'friends', 'hang', 'social', 'party'], '🫂'],
  [['birthday', 'cake'], '🎂'],
  [['gift', 'present'], '🎁'],
  [['guitar', 'piano', 'practice', 'music', 'sing'], '🎸'],
  [['game', 'gaming', 'play'], '🎮'],
  [['movie', 'film', 'watch', 'show', 'series', 'tv'], '🎬'],
  [['draw', 'paint', 'art', 'sketch', 'design'], '🎨'],
  [['haircut', 'hair', 'barber'], '💇'],
  [['fix', 'repair', 'assemble'], '🔧'],
  [['package', 'parcel', 'return', 'post office', 'post'], '📦'],
  [['idea', 'ideas', 'brainstorm'], '💡'],
  [['research', 'look up', 'google', 'search'], '🔎'],
  [['pray', 'prayer', 'church', 'mosque', 'temple'], '🙏'],
  [['relax', 'rest', 'break', 'chill'], '🌿'],
];

const DURATIONS: [string[], number][] = [
  [['email', 'emails', 'reply', 'text', 'message', 'call', 'phone', 'pay', 'bill', 'book', 'order', 'water', 'meds', 'pill'], 10],
  [['groceries', 'grocery', 'shopping', 'laundry', 'cook', 'dinner', 'clean', 'cleaning'], 45],
  [['gym', 'workout', 'exercise', 'run', 'meeting', 'study', 'homework', 'report', 'essay', 'deep'], 60],
  [['read', 'walk', 'yoga', 'lunch', 'tidy', 'journal', 'plan'], 20],
];

function words(title: string): string[] {
  return title.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
}

export function guessEmoji(title: string, fallback = '✨'): string {
  const lower = title.toLowerCase();
  const ws = words(title);
  for (const [keywords, emoji] of RULES) {
    for (const k of keywords) {
      if (k.includes(' ')) {
        if (lower.includes(k)) return emoji;
      } else if (ws.some((w) => w === k || ([...k].length >= 4 && w.startsWith(k)))) {
        return emoji;
      }
    }
  }
  return fallback;
}

export function guessMinutes(title: string): number {
  const ws = words(title);
  for (const [keywords, m] of DURATIONS) {
    if (ws.some((w) => keywords.some((k) => w === k || (k.length >= 4 && w.startsWith(k))))) return m;
  }
  return 15;
}
