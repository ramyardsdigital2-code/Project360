# Project360 – Student Hub

Requires Node.js 22.13+ (SQLite is built in). Run `npm install` and `npm run dev`, then open http://localhost:3000. Register as a student. No external API keys required. The frontend uses CDN-hosted React, Babel and Tailwind, so internet access is needed to load the interface.

Features: personal subjects, attendance, assignments, study planner, academic projects, exams, dashboard reminders, academic and software engineering calculators, light/dark mode, and shared digital library with optional PDF metadata and all eight semesters. Library includes official VTU links, not a complete textbook collection. Uploaded PDFs are shared with authenticated users; only their owners can edit/delete them. Assignment tracking does not include attachment uploads.

SQLite creates project360.db automatically. Existing user and library tables are retained if you reuse an existing database. Old corporate records are not migrated into student tables. Back up your database before upgrading. For deployment set JWT_SECRET to a strong secret. Use npm test for existing calculator tests. No build step is needed.

Library opens first. Official VTU model paper catalogue covers published schemes; year metadata is optional. Individual historical exam PDFs are not bundled.
