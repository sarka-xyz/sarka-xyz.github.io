# SARKA*FEYMI journal

A responsive journal site based on the supplied Figma PDF. The PDF's two side-by-side columns are the desktop and phone layouts of the same page. This uses one responsive layout that reflows the article and its image stack on narrow screens. It uses the supplied logo, wordmark, star, year, and photo assets, with Inter for text. The private owner editor opens from the S*F logo.

## Connect private publishing

The site uses Supabase Auth and Postgres. Until connected, the public page shows sample placeholder entries and the owner sign-in stays disabled.

1. Create a Supabase project and add your own email/password user in **Authentication → Users**. Keep public sign-ups disabled.
2. Copy your project's API URL and anon/publishable key from **Project Settings → API**.
3. Copy `config.example.js` to `config.js` and fill in `SUPABASE_URL` and `SUPABASE_ANON_KEY`.
4. In **Authentication → Users**, copy your user's UUID. Replace both `OWNER-USER-UUID` values in `schema.sql` with it, then run the SQL in **SQL Editor**.
5. Serve this folder from a static host over HTTPS. Keep `config.js` with the site files; it contains the public anon key, while row-level security in `schema.sql` limits writing to your owner UUID.

The public page only queries published entries. Drafts are visible to the signed-in owner. Anyone else is blocked from creating, editing, or deleting entries by the database policies. The editor supports two optional photo URLs per entry to match the stacked photo blocks in the design.

## Preview locally

Open the folder through a local static web server (ES modules and the Supabase client need HTTP, not `file://`). Without backend setup, the site displays sample entries so you can review the design.
