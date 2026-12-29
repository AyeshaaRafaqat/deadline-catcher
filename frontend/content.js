// Words shown in the app. Roles and goals are copied from deadline_mas.py and assistant.py.
export const PARTS = {
  orchestrator: ['Orchestrator', 'Program', { Job: 'Routes messages to the deadline crew, questions to the Assistant and saved work to the planner. Applies limits and switches to backup rules if Gemini fails.' }],
  reader: ['Reader', 'Agent', { Role: 'Message Reader', Goal: 'Say what a class message announces and quote its date words, without working out any date.', Tools: 'None', 'Hands over to': 'Calendar Resolver, Verifier' }],
  calendar: ['Calendar Resolver', 'Agent', { Role: 'Calendar Resolver', Goal: 'Turn date words into a calendar date using only the calendar tool.', Tools: 'resolve_date', 'Hands over to': 'Verifier' }],
  verifier: ['Verifier', 'Agent', { Role: 'Verifier', Goal: 'Stop wrong deadlines from being saved.', Tools: 'None', 'Hands over to': 'Evidence gate, or back to the Reader once' }],
  tool: ['Calendar tool', 'Program', { Job: 'Works out a date from the day the message was sent. Answers ok, ambiguous or invalid.' }],
  gate: ['Evidence gate', 'Program', { Job: 'Allows a save only if the calendar tool confirmed exactly that date. Otherwise you are asked.' }],
  assistant: ['Assistant', 'Agent', { Role: 'Student Assistant', Goal: 'Help a student manage coursework deadlines, and explain how this app works when asked.', Tools: 'read_my_deadlines, search_app_notes, resolve_date, suggest_change', 'Hands over to': 'You. Changes need your button press.' }],
  notes: ['Notes and deadlines', 'Memory', { Job: 'Your saved deadlines and study plan, and the notes about the app.' }],
  planner: ['Study planner', 'Program', { Job: 'Spreads study hours over your free time, earliest deadline first.' }],
};
const alias = { message: 'orchestrator', save: 'gate', ask: 'gate', ignore: 'gate', answer: 'assistant' };
export const partOf = id => PARTS[id] ? id : alias[id];
export const EXAMPLES = [
  ['Clear date', 'kal subah 9 baje CN ka quiz hoga, chapter 3 and 4'], ['Two dates', 'OS assignment Tuesday or Thursday'], ['Already past', 'kal AI ka quiz tha'],
  ['Wrong weekday', 'CN viva Monday 15 Jan 2027', '2027-01-04'], ['Not coursework', 'Friday ko cricket match hai, sab aana'],
  ['Three messages', 'OS assignment jumma tak submit karni hai\nkal DBMS quiz hoga\nAI project deadline 20 January'],
];
export const QUESTIONS = ['What is due this week?', 'What should I study today?', 'Mera agla quiz kab hai?', 'Add an OS quiz on 20 January', 'How do you check a date?'];
const p = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  inbox: p('<path d="M4 13l2.5-8h11L20 13v6H4zM4 13h5l1 2.5h4l1-2.5h5"/>'), deadlines: p('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4M9 15l2 2 4-4"/>'),
  plan: p('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>'), insights: p('<path d="M5 20V11M12 20V4M19 20v-6"/>'), agents: p('<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 8V4M9.5 13v1M14.5 13v1"/>'),
  tests: p('<path d="M9.500 4h5M10.500 4v5.500L5.500 18a1.500 1.500 0 001.300 2.200h10.400a1.500 1.500 0 001.300-2.200l-5-8.500V4M8 15h8"/>'),
  lab: p('<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.3"/><path d="M3 19c0-3 2-5 5-5s5 2 5 5M15 14.5c3-.6 5.500 1.300 5.500 4.500"/>'), sound: p('<path d="M4 10v4h4l5 4V6L8 10zM16.500 9a4 4 0 010 6"/>'), mute: p('<path d="M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4"/>'),
};
