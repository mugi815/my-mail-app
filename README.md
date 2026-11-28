# My Mail App

A LINE-style chat app with a local demo mode and an optional shared Supabase backend.

## Run locally

```sh
npm install
npm run dev
```

Without Supabase configuration, the app opens in local demo mode. Demo data is stored in the browser and is not shared with other people.

## Enable shared chat with Supabase

1. Create a Supabase project.
2. In **Authentication → Providers**, enable **Anonymous Sign-Ins**. Each browser will receive its own account without requiring an email address.
3. Open the Supabase **SQL Editor**, paste in [`supabase/schema.sql`](./supabase/schema.sql), and run it once on the new project.
4. Run [`supabase/chat-enhancements.sql`](./supabase/chat-enhancements.sql) in the SQL Editor to enable shared reactions and sticker messages, then run [`supabase/group-enhancements.sql`](./supabase/group-enhancements.sql) to enable group management. If the project already has the original schema, run these enhancement scripts only; do not rerun the original schema.
5. In the project API settings, copy the **Project URL** and the **publishable key** (or legacy `anon` key). Do not use or expose the `service_role` key in this app.
6. Copy `.env.example` to `.env.local` and fill in the values:

   ```dotenv
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-publishable-or-anon-key
   ```

7. Restart the Vite server. In Codespaces, run:

   ```sh
   npm run dev -- --host 0.0.0.0 --port 5173
   ```

8. Set port `5173` visibility to **Public** in the Codespaces Ports panel, then share its forwarded URL with your friends.

With both environment variables set, the app selects the shared Supabase interface. People can find one another by chat ID and must accept friend requests before starting a conversation. Row-level security in the schema restricts conversations and messages to their members.

If setup has already been run and the app reports `permission denied for table profiles`, run the `grant usage on schema public ...` and `grant ... on public...` statements from the grants section of [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL Editor. These grants allow the authenticated app role to reach the tables; row-level security continues to restrict which rows each user can access.

### Account and access notes

- Anonymous accounts are tied to the current browser's stored site data. Clearing browser data or switching browsers loses access to that account; there is no account recovery flow.
- Anyone with the public link can open the site and create an anonymous account. Friend approval controls who can start a conversation; it does not restrict who can visit the site.
- The database schema creates a private storage bucket for profile images and message attachments. Its policies restrict access to conversation members and the uploader as appropriate.
- Keep `.env.local` private. The publishable/anon key is intended for client apps and relies on the schema's row-level security policies; never place a service-role key in frontend code.
