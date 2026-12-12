# Lumo Learn (Stage 2)

Responsive learning platform with subject and topic browsing, Supabase-backed learner accounts, study tracking, practice quizzes, a private journal, academic support messaging, and an installable app shell.

## Run locally
    npm install
    Copy .env.example to .env and set the Supabase project URL and anon key.
    npm run dev

Open the address shown in the terminal (usually http://localhost:5173).

## Supabase setup
1. Create a Supabase project.
2. In the Supabase SQL Editor, run `supabase/migrations/20261212120000_create_profiles.sql`.
3. Run `supabase/migrations/20261212154800_create_past_papers.sql` to create the public past-paper library and admin-only upload policies.
4. Run `supabase/migrations/20261212170000_create_study_features.sql` for private study sessions, goals, journal entries, practice-assessment history, learner-scoped study summaries, and conflict-safe journal sync.
5. Run `supabase/migrations/20261212173000_academic_support.sql` for private learner/tutor conversations and attachments.
6. Run `supabase/migrations/20261212180000_profiles_and_tutor_permissions.sql` for saved avatars, tutor subject permissions, tutor past-paper policies, and guarded administrator user-management functions.
7. Run `supabase/migrations/20261212190000_quizzes_and_support_enquiries.sql` for tutor-created quizzes, server-scored attempts, tutor performance summaries, and the administrator support inbox.
8. Copy the project URL and anon key into `.env` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The anon key is intended for browser use; never use a service-role key in the frontend.
9. Configure Supabase Auth's site URL and redirect URLs for local development and your deployed site. Add `/reset-password` to the allowed redirect URLs for the password-recovery flow. Enable email confirmation if desired.
10. Register a learner account in the app. A database trigger creates its profile with the `student` role.

The profile table has row-level security enabled. Learners can update only their display name and avatar. Role changes are handled by a guarded database function and cannot be made by profile-edit requests.

The sign-in page's **Remember this device** choice uses Supabase's auth storage adapter: checked sessions persist in local storage as before; unchecked sessions use tab-scoped session storage. Passwords are never stored by the application.

To bootstrap the first administrator, use the SQL Editor after applying the profile migration and replace the email in the example below. After that, administrators can assign roles in **Admin Dashboard**. Tutors only see questions assigned to their account. Administrators assign and reassign questions in the Academic Support page. Do not expose service-role credentials in the browser.

## Uploading past papers
The past-paper library stores PDF files in the Supabase `past-papers` Storage bucket and metadata in PostgreSQL. Uploaded PDFs are publicly downloadable; administrators and tutors explicitly granted content permission for a subject can upload papers. The uploader accepts PDF files up to 20 MB.

To grant your account upload access, first register and sign in, then run this in the Supabase SQL Editor, replacing the email with the one used for your Lumo Learn account:

```sql
update public.profiles
set role = 'admin'
where id = (
  select id from auth.users where email = 'you@example.com'
);
```

In Lumo Learn, open **Past papers**, complete the paper details, choose the PDF, and select **Upload and publish**. Include the source page URL for attribution. If EC Exams provides a ZIP archive, extract the PDF before uploading. Files live in Supabase Storage, not in the GitHub repository; keep an eye on your Supabase storage quota when adding large collections.

The Past Papers page also links to verified EC Exams session pages for Grade 12 during 2022-2024 and Grade 11 November exams during those years, for Mathematics and Life Sciences. These are external source-page links, not DBE publications; some source downloads are ZIP archives. Lumo Learn does not copy or host those files. No Grade 10 session pages for these years were listed in the checked EC Exams index.

## Hosting
The recommended arrangement is GitHub for source control, Vercel for the React/Vite website, and Supabase for authentication and PostgreSQL. GitHub stores the code; it does not host the database or authentication service.

1. Push this project to a GitHub repository.
2. Import the repository in Vercel. Set the project root to the folder containing `package.json` if the app is inside a subfolder. Vercel detects Vite; the build command is `npm run build` and the output directory is `dist`.
3. In Vercel project settings, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for each environment, then redeploy.
4. Add the deployed Vercel URL to Supabase Auth's site and redirect URL settings.

`vercel.json` contains the SPA rewrite needed for direct links to app routes. GitHub Pages can serve the static frontend, but it does not replace Supabase and requires extra routing configuration.

## Notes
- Topic titles in `src/data/curriculum.ts` are demonstration data, not verified curriculum.
- Completed focus sessions, study goals, journals, and academic-support messages are stored in Supabase; the dashboard checklist and recently accessed subjects are stored locally per account and do not sync between devices.
- When offline, completed focus sessions, journal check-ins, and practice-quiz results are queued in this browser’s IndexedDB for the signed-in account and sync when the app is open and reconnects. Journal sync detects edits from another device and asks which version to keep. Pending journal content is stored locally on the device until synced or discarded; browser storage is not encrypted by the app.
- Academic-support attachments are private PDFs/images with a 20 MB limit. Signed-in contact enquiries are stored in the administrator inbox; the direct email option opens a draft and does not send automatically.
- Focus audio is generated locally in the browser (white noise, filtered noise, and synthetic ambient tones); no audio files or third-party tracks are used.
- The practice centre currently contains short original starter quizzes for Mathematics and Life Sciences. They are not official or CAPS-verified assessments; results are saved privately when the assessment migration is applied.
- **Study Resources** (`/study-resources`) provides a curated catalogue of verified official DBE Mathematics and Life Sciences study guides. PDFs open from DBE-hosted links and are not copied into this repository. Mind the Gap resources are Grade 12 only; self-study listings retain the DBE Grades 10-12 range when the individual PDF's exact grade is not specified. Update `src/data/studyResources.ts` only with resources verified on the official DBE pages.
- The installable app caches its shell and visited static assets; open Focus Mode, Daily Check-in, and Practice Quiz while online before relying on them offline. Learners can save up to five public past-paper PDFs per browser/device; the list is cached locally so saved papers remain reachable offline. Private materials and tutor messaging still require an internet connection. Queued study progress syncs in the foreground on app open/reconnection, not through background sync.
- Avatar illustrations are built into the app and stored by ID in each profile. Administrators manage roles and tutor subject permissions; account deactivation and custom avatar administration are not enabled.
- Administrators and permitted tutors can create, edit, publish, and delete custom quizzes. Quiz answers are not returned to learners before submission; a database function scores and saves each attempt. Tutor performance access returns aggregated scores by assigned subject, not individual learner records.
- Signed-in users can submit contact enquiries into the administrator inbox. The contact email remains available as a direct email option; the application does not send automated email or notifications.
- Subjects and the demonstration curriculum are still defined in `src/data/curriculum.ts`; adding arbitrary subjects or editing topic content through the administrator UI is not implemented. Account activation/deactivation is also unavailable through the current Supabase Auth client integration.
- Password reset requires the deployed site's `/reset-password` URL to be included in Supabase Auth's allowed redirect URLs.
- Authenticator-app MFA enrollment/verification and logout-from-other-devices are available in account security settings. Enforcing AAL2 for administrator actions still requires server-side Supabase Auth/RLS configuration; the client page alone does not enforce it.
