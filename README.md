# CognitoPlan

An AI-Powered Study Schedule Generator designed to prevent student burnout by balancing cognitive load and handling missed sessions intelligently.

## Problem Statement
Students often struggle with rigid to-do lists and calendars that treat every study hour equally. When a session is missed, standard apps simply pile the task onto the next day, increasing burnout and breaking the learning order of dependent topics.

## Key Features
* **Cognitive Load & Fatigue Balancing:** Dynamically schedules heavy, concept-dense topics during your peak mental energy hours (Morning, Afternoon, or Night) and shifts lighter review tasks into low-energy slots.
* **Prerequisite-Aware "Panic Mode" Re-routing:** If you miss a foundational session, the scheduler detects topic dependencies, compresses less critical reviews, and pulls the prerequisite forward so you never study advanced material out of order.
* **Quick Syllabus Input & Sample Data:** Add topics with exam deadlines, cognitive load tags, and prerequisites, or load a sample exam week with one click.
* **Burnout Risk Dashboard:** Displays Exam Countdown, Tasks Balanced, and current Burnout Risk Level (Low / Moderate / High).

## Tech Stack
* **Frontend:** React, TypeScript, Vite, Tailwind CSS
* **Storage:** Browser `localStorage` (100% client-side, no backend or paid APIs required)

## Getting Started

git clone https://github.com/pranathikorvi-code/cognitoplan.git
cd cognitoplan
npm install
npm run dev
