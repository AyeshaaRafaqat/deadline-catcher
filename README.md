# DeadlineCatcher

Three AI agents that read class group messages in English and Roman Urdu, find coursework deadlines, and ask the student when a date is not certain.

**The problem.** In a class chat, *kal quiz hoga* means a quiz tomorrow and *kal quiz tha* means a quiz yesterday. A tool that guesses can save a wrong date, and the student then trusts a wrong calendar.

**Live page:** https://deadlinecatcher.streamlit.app

## How it works

```mermaid
flowchart LR
    M[Message or question] --> O[Orchestrator]
    O --> R[Reader agent]
    R -->|task, date words, verb, doubt| C[Calendar Resolver agent]
    C <--> T[resolve_date tool]
    C -->|draft action| V[Verifier agent]
    V -.->|revise, at most once| R
    V --> G[Evidence gate]
    T -->|confirmed dates| G
    G --> D[Save, ask or ignore]
    O --> E[Assistant agent]
    E <--> K[Notes and deadlines]
    E --> A[Spoken answer]
    O --> P[Study planner]
```

| Part | Job | Tool |
|---|---|---|
| Reader (agent) | Says what the message announces and quotes its date words | None |
| Calendar Resolver (agent) | Turns the date words into a date | `resolve_date` |
| Verifier (agent) | Checks both against the message, and can send the work back once | None |
| Assistant (agent) | Answers questions about your deadlines and the app, and suggests changes | `read_my_deadlines`, `search_app_notes`, `resolve_date`, `suggest_change` |
| Orchestrator (code) | Routes each request and keeps it inside its limits | |
| Evidence gate (code) | Saves a date only if the calendar tool returned it as certain. A date counted from *kal* or *parson* also needs a verb that is really in the message. | |

The architecture is hybrid: central routing, a sequential crew and one feedback loop. Built with CrewAI, Gemini 3.1 Flash-Lite and Streamlit.

## The app

- **Inbox**: paste, type or speak class messages, in English or Urdu, and watch the agents work in 3D. An uncertain message is kept until you choose the day, and "postponed to" moves the saved deadline.
- **Deadlines**: list and month view, search, manual entry, edit, done and undo, calendar export
- **Study plan**: spreads study hours over your free time and warns when the work does not fit. It can be read aloud.
- **Insights**: charts of your progress and of what the agents decided
- **Agents**: the 3D system, each agent's role and tools, and a log of runs that can be replayed
- **Experiments**: runs one agent, one agent with a tool, two agents and the full crew on the same message, with a judge score, and charts the logged results. Results can be downloaded.
- **Class lab**: an agent-based simulation of a class with and without the app. Its chances are assumed.
- **Assistant**: answers typed or spoken questions about your deadlines and the app, in English or Roman Urdu. It can suggest a change, which you confirm with a button.

## Measured results

29 December 2026, `gemini-3.1-flash-lite`, 15 marked test messages, one run each. Raw answers: `experiment/llm_15_results.csv`.

| System | Correct | Wrong dates saved | Needless questions | Median seconds | Tokens per message | Judge score |
|---|---|---|---|---|---|---|
| One agent | 13/15 | 2 | 0 | 1.3 | 419 | 4.5 |
| One agent and tool | 13/15 | 2 | 0 | 1.9 | 1,411 | 4.5 |
| Two agents | 12/15 | 1 | 2 | 5.4 | 2,170 | 4.3 |
| Three agents and gate | 13/15 | 0 | 2 | 6.2 | 3,382 | 4.6 |

Three agents with the gate saved no wrong dates, and one agent saved two, for the same number of correct answers. The price was two needless questions, about eight times the tokens and a slower answer. The gate stopped one wrong date and also blocked two correct ones. Fifteen messages is a small sample, so this is a first sign and not proof. Six calls failed on the Gemini side and were repeated.

## Backup mode

If there is no Gemini key, the quota is used up, or Gemini is too slow, the page runs the same three roles as plain rules (`backup.py`) and says so on screen. Backup answers are not part of any reported result. Its rules were adjusted using the test messages, so a score for it on them would not be fair.

## Run it on your computer

Use Python 3.12.

```
pip install -r requirements.txt
streamlit run app.py
```

For the language-model agents, get a free key at https://aistudio.google.com/apikey, copy `.streamlit/secrets.toml.example` to `.streamlit/secrets.toml` and put the key there. That file is ignored by git. Never commit a key.

Tests, no key needed: `python -m unittest discover tests`

## Files

| Path | What it is |
|---|---|
| `app.py` | Connects the page to the orchestrator |
| `orchestrator.py` | Routes messages, questions and recordings |
| `deadline_mas.py` | The deadline crew, the calendar tool and the evidence gate, plus the simpler systems used for comparison |
| `assistant.py`, `knowledge.md` | The Assistant agent and its notes |
| `engine.py`, `backup.py` | Time limits and the rule-based backup |
| `frontend/` | The interface. Three.js (MIT) and two open fonts are included in `frontend/vendor`. |
| `experiment/` | Test set of 60 messages, logged results, notebook and scripts |
