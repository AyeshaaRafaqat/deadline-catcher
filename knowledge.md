# Project notes
The Assistant answers questions about the app only from these notes. The first paragraph of each section is written to be read aloud.

## Research question
keywords: research question, rq, investigate, find out, hypothesis, aim, tehqeeq, sawal
Our research question is: does dividing the work among specialised agents, supported by a calendar tool and a verifier, reduce wrongly saved deadlines in Roman Urdu and English messages compared with a single agent, and what does it cost in time and tokens?
We test it by giving the same messages, the same model and the same instructions to one agent, one agent with a tool, two agents, and our three agents.

## Problem statement
keywords: problem statement, problem, solve, why needed, motivation, masla
Students miss coursework because deadlines are buried in class group chats that mix English and Roman Urdu. A program that guesses the date is worse than none, because the student trusts a wrong calendar.
Given a message and the date it was sent, the system must choose one of three actions: save one due date, ask the student, or ignore the message. The word kal is the clearest example. Kal quiz hoga means a quiz tomorrow, and kal quiz tha means a quiz yesterday. Only the verb decides.

## Research gap
keywords: research gap, gap, literature, previous work, existing, papers, novelty, new, contribution, different
In the ten papers we reviewed, no single system resolves dates in Roman Urdu chat, treats asking the student as a correct answer, and checks the result with something other than a language model. Our project does all three.
Date tools such as HeidelTime were built for formal text. Roman Urdu studies classify messages but extract no dates. CLAMBER shows that language models are weak at noticing unclear questions. Huang and others show that a model checking its own answer without new information can make it worse.

## Proposed solution
keywords: solution, idea, what is deadlinecatcher, about, overview, app, system do, project
DeadlineCatcher uses three agents to read a class message, work out the date and check it. A date is saved only when a calendar program confirms it. Otherwise the student is asked.
Language models read the informal text, and ordinary code counts the days, because models are good at language and unreliable at dates.

## Architecture
keywords: architecture, hybrid, sequential, centralized, decentralized, hierarchical, pipeline, design, structure, orchestration, orchestrator, workflow, diagram
The architecture is hybrid. An orchestrator, which is ordinary code, sends each request to the right place. Inside the deadline crew, three agents work in sequence, and the Verifier can send the work back once, which makes a feedback loop.
We did not choose a decentralised or debate design, because the steps depend on each other: the date cannot be worked out before the message is read. Sequential is also cheaper, which matters because we measure cost.

## Orchestrator
keywords: orchestrator, manager, coordinate, route, routing, controller, delegate, delegation
The orchestrator is a program, not an agent. It sends a class message to the deadline crew, a question to the Assistant and a list of tasks to the study planner. It also controls the feedback loop, the time limits and the backup mode.
We kept it as code because routing here is a fixed decision, so a language model would add cost and a new way to fail.

## Reader agent
keywords: reader, first agent, agent one, read message, date words, tense
The Reader is the first agent. It decides whether the message is about coursework and copies the date words, the verb and the tense, plus anything that is unclear. It is not allowed to work out a date.
Its backstory is a bilingual class representative who reads English and Roman Urdu messages all day. It has no tools.

## Calendar Resolver agent
keywords: calendar resolver, calendar, second agent, resolve_date, tool, date calculation, tools
The Calendar Resolver is the second agent. It turns the date words into a call to the calendar tool, called resolve date, and drafts an action. It never counts days itself.
The tool is ordinary Python. It answers ok, ambiguous or invalid. For example, it says ambiguous for next Friday and invalid for 30 February.

## Verifier agent
keywords: verifier, critic, evaluator, reviewer, third agent, check, feedback, revise, loop
The Verifier is the third agent and acts as the critic. It compares the original message with both reports, then approves, corrects, or sends the work back with feedback, at most once.
The limit of one extra round keeps the cost under control and makes sure the process always ends.

## Evidence gate
keywords: evidence gate, gate, hallucination, wrong date, safety, guarantee, final check, trust
The evidence gate is the last check, and it is ordinary code, so no agent can talk its way past it. A date is saved only if the calendar tool returned exactly that date as certain. If the date was counted from kal or parson, the Reader must also quote a verb that is really in the message. If a weekday is written beside the date, the two must match.
A real example is quiz Friday 21 January ko hoga. In 2027 that day is a Thursday. The Verifier wanted to save it anyway, twice, and the gate stopped it and asked the student.

## Assistant agent
keywords: assistant, explainer, question answering, voice, audio, answer questions, speak, who are you, fourth agent
I am the Assistant, the fourth agent. I answer questions about your deadlines and study plan, and about how this app works. I look things up with tools before I answer, and I say so when I do not know.
I can suggest a change, such as adding or moving a deadline, but nothing changes until you press the button. A date I suggest must first be confirmed by the calendar tool. Questions can be typed or spoken. Gemini turns the recording into text, and the browser reads the answer aloud.

## How to use the app
keywords: how to use, use the app, start, add a message, export, calendar file, help, features, what can you do
Paste, type or speak a class message in the Inbox and press Find deadlines. Choose English or Urdu beside the Speak button. Urdu speech is written in Roman Urdu. A certain date is saved. If the date is not certain, you choose the day. The Study plan page spreads the work over your free hours, and Insights shows your progress.
You can also add a deadline by hand, see the month, search, change a date, mark work as done, and export everything to your calendar app. The Experiments page runs four systems on the same message and shows the measured results.

## Communication between agents
keywords: communicate, communication, message passing, context, share, pass, talk
The agents communicate through shared task context. The Reader's report goes to the Calendar Resolver, both reports go to the Verifier, and the Verifier's feedback goes back to the first two agents if a second round is needed.
Each report is JSON with fixed fields, so the program can check it.

## Memory and knowledge base
keywords: memory, knowledge base, store, storage, data, database, rag, retrieval, notes, saved, privacy
There are three kinds of memory. Task context holds the reports for one message. The knowledge base holds the notes that the Assistant searches. The student's saved deadlines stay in their own browser.
There is no user database. Messages are sent to Google Gemini for processing, so private details should not be pasted.

## Framework and model
keywords: framework, crewai, langgraph, autogen, model, llm, gemini, technology, python, streamlit, temperature, why crewai, tech stack
The agents are built in Python with CrewAI and use Gemini 3.1 Flash-Lite at temperature zero. The page is a Streamlit app with a custom interface.
We chose CrewAI because our design is a small team with fixed roles, which is what it is made for. LangGraph gives more control over complex graphs, but our workflow has only one loop.

## Dataset
keywords: dataset, test set, messages, data collected, sixty, sample, ground truth, labels, test cases
Our test set has 60 class messages in English and Roman Urdu: 20 with a clear deadline, 20 where the right action is to ask, and 20 with no deadline. Each one has a known correct answer.
The messages were drafted with an AI assistant in the style of class groups. They were not collected from real students, so real messages are still needed to confirm the results. Fifteen of them, five from each group, are marked for the lecture's evaluation.

## Evaluation method
keywords: evaluation, evaluate, metrics, measure, judge, experiment, experimental, baseline, compare, likert, accuracy
We run the same 15 messages through every system and compare each answer with the known correct one. We count correct decisions, wrongly saved dates, response time, model calls and tokens. A separate judge model also grades each answer from 1 to 5, as in the lecture.
Wrongly saved dates matter most, because a wrong save is silent, while an extra question costs only a few seconds.

## Limitations
keywords: limitation, limit, weakness, fail, drawback, error, mistake, not work, problem with system
The test set is small and was not collected from real students. The agents read each message alone. If a later message says that a deadline moved, the app updates the saved deadline only when the names match. The gate checks that a verb was quoted, but not that its tense was understood.
One of the 15 test messages, kal OOP viva, was seen failing before we added the verb rule, so it can no longer count as unseen.

## Future work
keywords: future, next, improve, extend, whatsapp, later
Next we want to test on real class messages with names removed, understand cancelled deadlines and changes that use a different name, support Urdu script, and connect to a chat app with the students' permission.

## Class simulation
keywords: simulation, class simulation, agent based model, agent-based, abm, students, 3d, netlogo, emergent, class experiment
The class simulation is an agent-based model. Each student is a simple agent who may see a message, may forget it, and may be reminded by a friend. The same class gets the same ten deadlines twice, with and without the app.
The chances in it are assumed, not measured from students, so it shows how the idea could spread through a class. It is not proof that the app works.

## Agent-based modelling and multi-agent systems
keywords: difference, abm vs mas, single agent, multi agent, why three agents, why multiple, one agent enough, chatbot
In agent-based modelling, many simple agents follow rules and we watch what the whole group does. In a language-model multi-agent system, a few specialised agents work together on one task. This project uses both: the crew finds deadlines, and the class simulation shows their effect on a group.
We use three agents instead of one so that each has a single job and the output of each step can be seen and checked. More agents do not automatically mean better results, which is why we measure it. In our 15 message test, one agent saved 2 wrong dates and the three agents with the gate saved none, at about 8 times the tokens.

## Why not plain rules
keywords: rules, rule-based, rule based agent, without ai, why llm, why gemini, 14 of 15, simple program
The rule-based agent got 14 of 15 on the same messages, which looks better than the language-model agents. That comparison is not fair, because its rules were written by the same AI assistant that helped draft the test messages. It only knows the words we typed into it, so new spellings can break it, and it saved one wrong date. New messages from real students are needed to compare the two fairly.

## Answer to the research question
keywords: finding, conclusion, answer to the research question, hypothesis supported, is it worth it, which is better, one agent or three, compare, natija, faida
In our 15 message test, one agent and three agents with the gate both got 13 right. The difference is the kind of mistake: one agent saved 2 wrong dates, and the three agents saved none. Their 2 mistakes were needless questions. The cost was about 8 times the tokens and a slower answer. The gate stopped one wrong date, for the message quiz Friday 21 January ko hoga, and it also blocked two dates that were correct. Fifteen messages is a small sample, so this is a first sign and not proof.

## Backup mode
keywords: backup, offline, fail, quota, slow, no internet, rules
If Gemini is unavailable, too slow or out of quota, the page switches to plain rules that play the same three roles, and says so on the screen. Backup answers are never counted in the language-model results.

## Study plan
keywords: study plan, planner, hours, schedule, plan
The study planner is a program. It spreads the hours each task needs over the free hours before its due date, starting with the earliest deadline, and warns when the work will not fit.
