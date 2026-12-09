# Task Management App

A full-stack project management application built with Next.js, TypeScript and PostgreSQL. It organizes tasks into projects, tracks progress and includes an AI assistant that suggests tasks for a project.

---

## Live Demo

Live application: https://task-management-app-cyan-kappa.vercel.app/

You can try the application without creating an account:

- Email: `testuser@example.com`
- Password: `Test12345`

---

## Features

### Accounts

- Registration and login with email and password
- Passwords are hashed with bcrypt
- Dashboard routes are protected and redirect unauthenticated users to the login page
- All projects and tasks are scoped to the signed-in user

### Projects

- Create, edit and delete projects
- Project overview with the number of projects and tasks
- Project page with tasks grouped into To do, In progress and Done
- Progress bar showing the percentage of completed tasks

### Tasks

- Create, edit and delete tasks
- Status: To do, In progress, Done
- Priority: Low, Medium, High (selectable when creating or editing a task, shown with a colour-coded label on the project page)
- Optional due date
- Optional assignment to a project
- Filter by All, Open or Done
- Sort by due date or by status

### Dashboard

- Statistics for total, open and done tasks
- List of the three most recent tasks

### AI Task Generator

The project page can generate five task suggestions from the project name and description. You select the suggestions you want, and they are saved as tasks in the project.

- Uses the Google Gemini API (`gemini-3.5-flash-lite`) on the server, so the API key is never sent to the browser
- Limit of 5 generations per user in a 24-hour window. The window starts with the first generation after the previous window has expired. Failed requests count towards the limit.
- A single generation may take at most 60 seconds, including database work and retries
- Temporary overload errors (HTTP 429 and 503) are retried once after a 2-second delay
- While a request is pending, the button shows a spinner, changes its label to "Generating tasks..." and is disabled to prevent duplicate requests
- Errors are shown with a specific message for the limit, service overload, timeout, an invalid response or other failures

---

## Tech Stack

### Frontend

- Next.js 16 (App Router)
- React 19
- TypeScript
- Tailwind CSS 4
- Lucide React icons

### Backend

- Next.js Server Actions
- Prisma ORM 7 with the `@prisma/adapter-pg` driver adapter
- PostgreSQL (Neon in production)
- bcryptjs for password hashing

### Authentication

- Auth.js (next-auth 5 beta) with the Credentials provider

### AI

- Google Gemini API via `@google/genai`

### Testing

- Jest 30
- React Testing Library

### Deployment

- Vercel (production)
- Neon (PostgreSQL)

---

## Getting Started

### Prerequisites

- Node.js 20.9 or newer
- PostgreSQL, either local or a Neon database

### Installation

```bash
git clone https://github.com/lina98st/task-management-app.git
cd task-management-app
npm install
```

`npm install` runs `prisma generate` automatically.

### Environment Variables

Create a `.env` file in the project root:

```env
DATABASE_URL="postgresql://user:password@host:5432/database"
AUTH_SECRET=""
GEMINI_API_KEY=""
```

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `AUTH_SECRET` | Yes | Secret used by Auth.js. Generate one with `openssl rand -base64 32`. |
| `GEMINI_API_KEY` | For AI features | Google Gemini API key. Without it, the AI task generator returns an error. |
| `SHADOW_DATABASE_URL` | Only for `prisma migrate dev` | Shadow database used by Prisma when creating migrations |

### Database Setup

Apply the migrations to your database:

```bash
npx prisma migrate deploy
```

### Development

```bash
npm run dev
```

Open the local address shown in your terminal.

### Other Scripts

```bash
npm run build   # production build
npm run start   # start the production build
npm run lint    # run ESLint
npm test        # run the Jest test suite
```

---

## AI-Assisted Development

This project is designed, implemented and maintained by me.

AI is used as a development assistant for brainstorming, refactoring, code reviews and improving development speed. All generated code is reviewed, adapted and integrated manually before becoming part of the project.

---

## Author

**Alina Schmidt**
