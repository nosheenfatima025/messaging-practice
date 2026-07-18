# Messaging Practice Project

This is a small practice version of the messaging module (Tutor <-> Client chat),
built the same way you would build it inside the real project.

## How to run it

1. Install PostgreSQL locally (or use a free cloud database like Neon or Supabase).
2. Copy `.env.example` to `.env` and fill in your real DATABASE_URL.
3. Install dependencies:
   npm install
4. Create the database tables:
   npx prisma migrate dev --name init
5. Start the app:
   npm run dev
6. Open http://localhost:3000 in TWO different browser tabs (or one normal + one incognito).
   - In tab 1, log in as a Tutor (e.g. name "Ali", role Tutor)
   - In tab 2, log in as a Client (e.g. name "Sara", role Client)
7. In the Tutor tab, type the Client's name ("Sara") in the "Start Chat" box and click Start Chat.
8. Send messages back and forth between the two tabs and watch them arrive instantly.

## What each part does

- `server.js` — runs Next.js and Socket.IO together on one server.
- `prisma/schema.prisma` — defines the Conversation and Message tables.
- `pages/api/...` — all backend APIs (conversations, messages, login).
- `lib/socket.js` — frontend Socket.IO connection.
- `components/` — the actual chat UI (list, chat window, input, bubble).

Once this works locally, the same logic (just reorganized into the real project's
existing file structure) is what you will add to the actual company repo, in your
own branch, in separate files as instructed.
"# messaging-practice" 
