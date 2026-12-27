# GamersSpot (version 1)

Accounts, player profiles with game IDs, "looking for players" posts, live one-to-one and squad chat, report and block.

## Set up
1. Create a free project at supabase.com.
2. Open **SQL Editor**, paste all of `schema.sql`, and run it once.
   Then run `reels.sql` the same way to add video highlights.
3. For testing only, open the **Authentication** settings and turn off **Confirm email**. Supabase's built-in email sender is very limited.
4. Copy the project URL and **publishable** key into `config.js`. Never use a secret or service_role key.
5. In this folder run `python3 -m http.server 8000` and open http://localhost:8000.
6. Make two accounts (use a second browser or a private window) and chat between them.

## Phone notifications
Run `push.sql`, create an Edge Function named `push` from `push-function.txt` with Verify JWT off, and add the `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` secrets. Never commit the private key.

## Account deletion
Run `delete-account.sql` once, after `push.sql`.

## Moderation
Check the admin username in `moderation.sql` and run it once, after `delete-account.sql`.

## Photos in chat
Run `chat-photos.sql` once, after `moderation.sql`.

## Deleting messages
Run `delete-messages.sql` once, after `chat-photos.sql`.

## Online and typing status
Run `presence.sql` once, after `delete-messages.sql`.

## Following
Run `follows.sql` once, after `presence.sql`, and redeploy the `push` function.

## Put it online
Upload the folder to any static host with HTTPS (Netlify, Vercel, Cloudflare Pages or GitHub Pages).
Then set that address as the Site URL in the Authentication settings.
On a phone, use the browser's "Add to Home Screen" or "Install app".

## Limits
Run `limits.sql` once, after `follows.sql`. It caps uploads and how fast one player can post.
Then run `reel-size.sql` (10 MB reels) and `leaderboard.sql` (leaderboard and badges). Run `voice.sql` (voice notes), then `edit.sql` (editing) `games.sql` (more games) and `photos.sql` (profile photos).

## Before strangers join
- Turn **Confirm email** back on and connect your own email (SMTP) provider.
- Read the `reports` table in the dashboard often, and decide how you remove abusive users.
- Add a password reset screen, a privacy policy, community rules and a way to delete an account.
- Consider CAPTCHA on sign-up and limits on how fast one person can post.

## Not in this version
Calls.
