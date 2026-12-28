# DeadlineCatcher

Three AI agents that read class group messages in English and Roman Urdu, find coursework deadlines, and ask the student when a date is not certain.

**The problem.** In a class chat, *kal quiz hoga* means a quiz tomorrow and *kal quiz tha* means a quiz yesterday. A tool that guesses can save a wrong date, and the student then trusts a wrong calendar.

## How it works

```mermaid
flowchart TD
    M[Class message and sent date] --> R[Reader agent]
    R -->|task, date words, tense, doubt| C[Calendar Resolver agent]
    C <-->|date words, dates| T[resolve_date tool]
    C -->|draft action| V[Verifier agent]
    V -.->|revise, at most once| R
    V -->|final action| G[Evidence gate]
    T -->|confirmed dates| G
    G --> O[Save, ask or ignore]
```

| Agent | Job | Tool |
|---|---|---|
| Reader | Says what the message announces and quotes its date words | None |
| Calendar Resolver | Turns the date words into a date | `resolve_date` |
| Verifier | Checks both against the message, and can send the work back once | None |

The evidence gate is ordinary code. A date is saved only if the calendar tool returned it as certain. If the date was counted from *kal* or *parson*, the Reader must also quote a verb that is really in the message. Otherwise the student is asked.

Built with CrewAI, Gemini 3.1 Flash-Lite and Streamlit.

## Backup mode

If there is no Gemini key, or the free quota is used up, the page runs the same three roles as plain rules (`backup.py`) and says so on screen. Backup mode is only there to keep the page working. It is not one of the systems compared in the paper, and its rules were adjusted using the test messages, so its score on them would not be a fair result.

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
| `app.py` | The web page |
| `deadline_mas.py` | The agents, the calendar tool and the evidence gate, plus the simpler systems used for comparison |
| `engine.py` | Runs a message and falls back to backup mode if the model fails |
| `backup.py` | The rule-based backup |
| `experiment/` | Test set of 60 messages, experiment notebook and scripts |
