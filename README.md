# Lumo Learn (Stage 2)

Responsive learning platform with subject and topic browsing, Supabase-backed learner accounts, and a protected learner dashboard.

## Run locally
    npm install
    Copy .env.example to .env and set the Supabase project URL and anon key.
    npm run dev

Open the address shown in the terminal (usually http://localhost:5173).

## Supabase setup
1. Create a Supabase project.
2. In the Supabase SQL Editor, run `supabase/migrations/20261212120000_create_profiles.sql`.
3. Run `supabase/migrations/20261212154800_create_past_papers.sql` to create the public past-paper library and admin-only upload policies.
4. Copy the project URL and anon key into `.env` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The anon key is intended for browser use; never use a service-role key in the frontend.
5. Configure Supabase Auth's site URL and redirect URLs for local development and your deployed site. Enable email confirmation if desired.
6. Register a learner account in the app. A database trigger creates its profile with the `student` role.

The profile table has row-level security enabled. Learners can read their own profile and update only their display name; role changes cannot be made from the client.

## Uploading past papers
The past-paper library stores PDF files in the Supabase `past-papers` Storage bucket and metadata in PostgreSQL. Uploaded PDFs are publicly downloadable; only accounts with the `admin` profile role can upload or manage records. The uploader accepts PDF files up to 20 MB.

To grant your account upload access, first register and sign in, then run this in the Supabase SQL Editor, replacing the email with the one used for your Lumo Learn account:

```sql
update public.profiles
set role = 'admin'
where id = (
  select id from auth.users where email = 'you@example.com'
);
```

In Lumo Learn, open **Past papers**, complete the paper details, choose the PDF, and select **Upload and publish**. Include the source page URL for attribution. If EC Exams provides a ZIP archive, extract the PDF before uploading. Files live in Supabase Storage, not in the GitHub repository; keep an eye on your Supabase storage quota when adding large collections.

## Hosting
The recommended arrangement is GitHub for source control, Vercel for the React/Vite website, and Supabase for authentication and PostgreSQL. GitHub stores the code; it does not host the database or authentication service.

1. Push this project to a GitHub repository.
2. Import the repository in Vercel. Set the project root to the folder containing `package.json` if the app is inside a subfolder. Vercel detects Vite; the build command is `npm run build` and the output directory is `dist`.
3. In Vercel project settings, add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and (optionally) `VITE_CONTACT_EMAIL` for each environment, then redeploy.
4. Add the deployed Vercel URL to Supabase Auth's site and redirect URL settings.

`vercel.json` contains the SPA rewrite needed for direct links to app routes. GitHub Pages can serve the static frontend, but it does not replace Supabase and requires extra routing configuration.

## Notes
- Topic titles in `src/data/curriculum.ts` are demonstration data, not verified curriculum.
- Focus time and study tasks on the dashboard are saved locally in the learner's browser; they do not sync between devices.
- Online assessments and assessment history remain planned features.
