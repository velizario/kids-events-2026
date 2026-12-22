# Putting the site online

A guide for the owner. You need no experience with Cloudflare, Supabase or GitHub secrets. The setup takes about half an hour, once. After that, every change merged to `main` goes online by itself.

The menu names were checked on 2026-12-22. If a name has changed, look for the nearest one, or open the linked page.

**Keep these values private.** You will collect six values and a database password. The six values go **only into GitHub's secrets**. Never put any of them into a chat, an email or a file in the repository, and don't give them to an AI assistant.

- The two **tokens** are like passwords: whoever has one can change your site or your database.
- The **address** is secret too, because anyone who has it can open the site. Share it only with people who may see the trial version.
- Save the address, the tokens and the database password in a password manager. GitHub never shows you a saved secret again.

## What you need and what it costs

| Service | What it does | Cost for the trial |
|---|---|---|
| [GitHub](https://github.com) | keeps the code, checks it and puts it online | Free. The free plan includes a monthly amount of running time for a private repository. If it is used up and there is no payment method, nothing runs until it is renewed. |
| [Supabase](https://supabase.com) | the database | Free, for up to two active projects. A project with little use is paused after about a week: see [Resume a paused database](#resume-a-paused-database). |
| [Cloudflare](https://dash.cloudflare.com) | runs the site and gives it an address | Free, up to 100,000 requests a day. |

You need an account at each. None of the steps below needs a paid plan.

## Setup

Do this **before** you merge the change that adds the deployment. Otherwise the first deployment fails, and nothing goes online.

### 1. Create the database at Supabase

1. Open <https://supabase.com/dashboard/new> and sign in. If you have no organization yet, create one on the free plan.
2. Give the project a name, for example `kids-events`.
3. Create a strong database password and save it in your password manager. Neither this guide nor the site uses it, so it goes nowhere else, not even into GitHub.
4. As the region, choose exactly **Central EU (Frankfurt)**, `eu-central-1`, not just "Europe". **The region can't be changed later.** ([Regions](https://supabase.com/docs/guides/platform/regions))
5. If you are asked about the **Data API**, leave it on: the site reads its events through it. **Automatically expose new tables** can be off.
6. Create the project and wait until it is ready.
7. Look at the address in your browser. It contains `/dashboard/project/` and then 20 small letters or digits. These 20 characters are the **project ID**. Save them as `SUPABASE_PROJECT_REF`.
8. In the project, open **Settings > API Keys**. ([API keys](https://supabase.com/docs/guides/api/api-keys))
9. Copy the **publishable** key, which starts with `sb_publishable_`. If there is none, create one on this page. Save it as `SUPABASE_PUBLISHABLE_KEY`.

> Never use a key that starts with `sb_secret_`, or a long one that starts with `eyJ`. A secret key opens the whole database. The deployment refuses both.

### 2. Create the Supabase token

The token lets the deployment change this one database. ([Access tokens](https://supabase.com/docs/guides/platform/personal-access-tokens))

1. Open <https://supabase.com/dashboard/account/tokens>.
2. Start to generate a new token, and name it, for example `kids-events deployment`.
3. Limit it to the one project from step 1. Don't create a token with access to your whole account.
4. Give it these permissions, and no others:

   | Permission | Access |
   |---|---|
   | Database | Read and write |
   | Project settings | Read only |
   | Connection pooling | Read only |

5. If you can choose when it expires, choose a date and put a reminder in your calendar for a week earlier.
6. Create the token and copy it at once. It starts with `sbp_`. Save it as `SUPABASE_ACCESS_TOKEN`.

### 3. Get the Cloudflare account ID

1. Open <https://dash.cloudflare.com> and sign in, or create an account.
2. Open **Workers & Pages**.
3. Find **Account Details** and select the copy button beside **Account ID**. Save it as `CLOUDFLARE_ACCOUNT_ID`. ([Find the account ID](https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/))
4. On the same page, find **Your subdomain**. It looks like `something.workers.dev`. Write it down: you need it for the address in step 5. If you want another one, select **Change** now, not later, because this changes the site's address.

### 4. Create the Cloudflare token

The token lets the deployment publish the site. ([Account API tokens](https://developers.cloudflare.com/fundamentals/api/get-started/account-owned-tokens/))

1. In Cloudflare, open **Manage account > Settings > Access management > Account API tokens**.
2. Select **Create token**, and name it, for example `kids-events deployment`.
3. Under **Permission policies**, open **Custom** and select **Edit Cloudflare Workers**.
4. If you are asked for an account, choose only the one from step 3.
5. Under **Token expiration**, choose **1 year**, and put a reminder in your calendar for a week earlier.
6. Select **Review token**, then **Create token**.
7. Copy the token at once: it is shown only once. Save it as `CLOUDFLARE_API_TOKEN`.

### 5. Make the address

The address has a random part, so that nobody can guess it.

1. Open PowerShell or Git Bash. Node.js has to be installed, as for running the site locally.
2. Run this command:

   ```sh
   node -p "'events-' + require('node:crypto').randomBytes(10).toString('hex')"
   ```

3. It prints a name: `events-` and 20 random characters. Don't shorten or change them.
4. Put the address together from this name and your subdomain from step 3:

   ```
   https://<the printed name>.<your subdomain>.workers.dev
   ```

   Write no `<` or `>`, and nothing after `.workers.dev`.
5. Save it as `PREVIEW_URL`.

### 6. Put the six values into GitHub

1. Open the repository on GitHub, then **Settings**. If you don't see it, look under **More**.
2. In the sidebar, under **Security and quality**, open **Secrets and variables > Actions**.
3. Open the **Secrets** tab. Don't use **Variables**: those aren't hidden.
4. Select **New repository secret**.
5. In **Name**, type the name exactly as in the table. In **Secret**, paste the value, without spaces or line breaks.
6. Select **Add secret**.
7. Repeat steps 4 to 6 until all six are in the list.

| Name | Where the value comes from |
|---|---|
| `SUPABASE_PROJECT_REF` | step 1: the 20 characters of the project ID |
| `SUPABASE_PUBLISHABLE_KEY` | step 1: the key that starts with `sb_publishable_` |
| `SUPABASE_ACCESS_TOKEN` | step 2: the Supabase token |
| `CLOUDFLARE_ACCOUNT_ID` | step 3: the account ID |
| `CLOUDFLARE_API_TOKEN` | step 4: the Cloudflare token |
| `PREVIEW_URL` | step 5: the whole address, with `https://` |

([Secrets in GitHub](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets))

## The first deployment

1. Merge the pull request. This starts the deployment.
2. On GitHub, open **Actions** and select **Deploy** on the left.
3. Open the newest run. It first repeats all checks. Then the job **deploy** updates the database, loads the made-up events, publishes the site and checks it.
4. Wait until the run is green.
5. Open your address on your phone. You should see the list of events, and at the top "Пробна версия. Събитията са измислени."

**If it fails at "publishing the site" with a permission error:** the site doesn't exist at Cloudflare yet, and creating it can need more rights than changing it. Cloudflare's documentation doesn't say whether the token from step 4 is enough. ([Rights for Workers](https://developers.cloudflare.com/workers/authorization/))

1. Create another token as in step 4, but choose **Start from scratch** instead of **Edit Cloudflare Workers**.
2. As the scope, choose **Entire Account**. In the list of permissions, look for the one for Workers and give it the access level **Admin**. Add nothing else.
3. Let this token expire after **7 days**.
4. Put it into the secret `CLOUDFLARE_API_TOKEN`: see [Replace a secret](#replace-a-secret).
5. [Start a deployment by hand](#start-a-deployment-by-hand), and wait until it is green.
6. Put the first token back into the secret. If you no longer have it, create it again as in step 4.
7. Start one more deployment, to see that the first token is now enough. If it isn't, create a token as in points 1 and 2 with the access level **Editor**.
8. Delete the tokens you don't use on the **Account API tokens** page.

## When something goes wrong

GitHub can send you an email when a run fails, if notifications for Actions are on in your GitHub settings. It goes to the person who started the run or merged the change.

### Read a failed deployment

1. On GitHub, open **Actions**, then **Deploy**, then the run with the red mark.
2. Select the job with the red mark.
3. If it is **verify** or one of the **checks**, the code has a problem. Nothing online has changed. The fix is a new pull request.
4. If it is **deploy**, look at the end of the failed step for the line that starts with `Failed:`. It says which part failed and what has changed online. The lines above or below it give the reason.

Secret values appear as `***`.

| The line says | What is online now | What to do |
|---|---|---|
| `Failed: checking the settings.` | Nothing has changed. | The lines below name each secret that is missing or wrong. Correct it: [Replace a secret](#replace-a-secret). |
| `Failed: finding the built site.` | Nothing has changed. | A problem in the code or the pipeline, not in your settings. |
| `Failed: applying the database changes.` | The old site. The database may have some of the changes. | See if the [database is paused](#resume-a-paused-database) or the Supabase token has [expired](#replace-an-expired-token). If the message names a missing permission, create a new token that has it too. Otherwise the change itself needs a fix. |
| `Failed: loading the sample events.` | The old site, with the new database changes. | The same as above. |
| `Failed: publishing the site.` | Usually the old site. Cloudflare shows which version is in use: **Workers & Pages**, the site, **Deployments**. | See if the Cloudflare token has [expired](#replace-an-expired-token). For a permission error at a new address, see [The first deployment](#the-first-deployment). |
| `Failed: checking the site online.` | **The new version.** | The lines below say what is wrong: see the next table. |

| What is wrong with the site online | What it usually means |
|---|---|
| Almost everything has `no answer`, or `answered 404, not 200` together with `search engines may list it` | Your site isn't what answers at this address. A new address can take a few minutes: start again. If it stays, compare the subdomain in `PREVIEW_URL` with **Your subdomain** in Cloudflare. |
| `the site can't reach its database` | The database is paused, the publishable key is wrong, or the Data API is off. |
| Anything else | A problem in the code. If the site is unusable, [go back to the previous version](#go-back-to-the-previous-version). |

### Start again

When you have corrected the reason, [start a deployment by hand](#start-a-deployment-by-hand). Repeating is safe: it changes nothing twice.

**Don't use "Re-run jobs" on an older run.** It repeats the code of that time, and would put an older version online. "Run workflow" always takes the newest code.

### Resume a paused database

Supabase pauses a free project that had little use for seven days. It sends one email about a week before, and one when it has paused it. The site then shows its error page. ([Pausing](https://supabase.com/docs/guides/platform/free-project-pausing))

1. Open <https://supabase.com/dashboard>.
2. Select your organization, then the paused project.
3. Select **Resume project** and confirm. This works for one year after the pause.
4. Wait until the project is ready, then open the site.
5. If the list is empty, start a deployment by hand.

### The list is empty

The made-up events cover six weeks from the last deployment. After six weeks without one, none are left. Start a deployment by hand: it loads them with new dates.

### Go back to the previous version

The quick way, in Cloudflare ([Rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)):

1. Open **Workers & Pages** and select the site.
2. Open **Deployments**.
3. Select the three dots beside the version you want, then **Rollback**.

This lasts only **until the next deployment**, which puts the newest code from `main` online again. So the problem must also be corrected on `main`, through a pull request.

Going back doesn't undo database changes. If you undo a pull request that contained a file in `supabase/migrations/`, that file has to stay. Without it, the next deployment stops at "applying the database changes".

## Everyday tasks

### Start a deployment by hand

1. On GitHub, open **Actions** and select **Deploy** on the left.
2. Select **Run workflow**.
3. As the branch, leave **main**. For any other branch nothing is deployed.
4. Select the green **Run workflow** button.

([Run a workflow by hand](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow))

### Replace a secret

1. Open the list of secrets, as in [step 6 of the setup](#6-put-the-six-values-into-github).
2. Beside the secret's name, look for the button to edit it. If you don't find one, delete the secret and add it again under the same name.
3. Paste the new value and save.
4. Start a deployment by hand. A new value is used only from the next deployment on.

### Replace an expired token

The site stays online when a token expires. Only new deployments fail.

1. Create a new token: [step 2](#2-create-the-supabase-token) for Supabase, [step 4](#4-create-the-cloudflare-token) for Cloudflare.
2. Replace the secret `SUPABASE_ACCESS_TOKEN` or `CLOUDFLARE_API_TOKEN` with it.
3. Start a deployment by hand, and wait until it is green.
4. Delete the old token on the page where you created the new one.

Do the same at once, and delete the old token **first**, if somebody else may have seen it.

### Change the address

Do this when the address has reached people who shouldn't have it. **All old links stop working**, also links to events that you or others have shared.

1. Make a new address, as in [step 5 of the setup](#5-make-the-address).
2. Replace the secret `PREVIEW_URL` with it. Keep the old address at hand for point 6.
3. Start a deployment by hand. It creates a second site at the new address. If publishing fails with a permission error, see [The first deployment](#the-first-deployment).
4. Open the new address and look whether everything works.
5. In Cloudflare, open **Workers & Pages**. You now see two sites, each with its name.
6. Select the one with the **old** name, which is the part of the old address between `https://` and the first dot.
7. Open **Settings**, scroll to the bottom and select **Delete**. Type the name to confirm.
8. Open the old address. It must no longer show the site. Until you have deleted the old site, it stays open to everyone who has the old address.

### Take the site offline

1. On GitHub, delete the secret `PREVIEW_URL`. Otherwise the next merge puts the site online again.
2. In Cloudflare, open **Workers & Pages** and select the site.
3. Open **Settings**, scroll to the bottom and select **Delete**. Type the name to confirm.
4. Open the address. It must no longer show the site.

The database stays. From now on each deployment fails with `PREVIEW_URL isn't set`, and changes nothing online. To put the site online again, add the secret and start a deployment by hand.
