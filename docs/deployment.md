# Putting the site online and collecting events

A guide for the owner. You need no experience with Cloudflare, Supabase or GitHub secrets. The setup takes about half an hour, once. After that, every change merged to `main` goes online by itself.

The menu names were checked on 2026-12-22, those for collecting events on 2026-12-23. Only those for the daily deletion (**Cron**) weren't: they come from Supabase's documentation. If a name has changed, look for the nearest one, or open the linked page.

**Keep these values private.** You will collect seven values and a database password. The seven values go **only into GitHub's secrets**. Never put any of them into a chat, an email or a file in the repository, and don't give them to an AI assistant.

- The two **tokens** and the **collection key** are like passwords: whoever has one can change your site or your database.
- The **address** is secret too, because anyone who has it can open the site. Share it only with people who may see the trial version.
- Save the address, the tokens, the collection key and the database password in a password manager. GitHub never shows you a saved secret again.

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

> For this value, never use a key that starts with `sb_secret_`, or a long one that starts with `eyJ`. The deployment refuses both. A secret key is needed only for [collecting events](#1-create-the-key), under another name.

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
3. Open the newest run. It first repeats all checks. Then the job **deploy** updates the database, publishes the site and checks it.
4. Wait until the run is green.
5. Open your address on your phone. You should see the list. It is empty until the first [collection of events](#collecting-events).

**If it fails at "publishing the site" with a permission error:** the site doesn't exist at Cloudflare yet, and creating it can need more rights than changing it. Cloudflare's documentation doesn't say whether the token from step 4 is enough. ([Rights for Workers](https://developers.cloudflare.com/workers/authorization/))

1. Create another token as in step 4, but choose **Start from scratch** instead of **Edit Cloudflare Workers**.
2. As the scope, choose **Entire Account**. In the list of permissions, look for the one for Workers and give it the access level **Admin**. Add nothing else.
3. Let this token expire after **7 days**.
4. Put it into the secret `CLOUDFLARE_API_TOKEN`: see [Replace a secret](#replace-a-secret).
5. [Start a deployment by hand](#start-a-deployment-by-hand), and wait until it is green.
6. Put the first token back into the secret. If you no longer have it, create it again as in step 4.
7. Start one more deployment, to see that the first token is now enough. If it isn't, create a token as in points 1 and 2 with the access level **Editor**.
8. Delete the tokens you don't use on the **Account API tokens** page.

## Collecting events

Every morning, a job on GitHub reads the programme of the Sofia Puppet Theatre for this month and the next two. It publishes performances for children and families, and removes those that the theatre has removed. What it may collect and why is in [the record of the source](sources/sofia-puppet-theatre.md).

It skips shows for adults, and performances on other stages, whose place isn't stated.

### 1. Create the key

Do this **before** you merge the change that adds the collection. ([API keys](https://supabase.com/docs/guides/api/api-keys))

1. In your Supabase project, open **Settings > API Keys**.
2. Under the secret keys, create a **new** one. If you can name it, call it `collector`. Use it for nothing else, so that you can replace it without breaking anything.
3. Copy the key and save it in your password manager. It starts with `sb_secret_`.
4. Put it into GitHub as in [step 6 of the setup](#6-put-the-six-values-into-github), with the name `SUPABASE_COLLECTOR_KEY`.

In our events, this key can only store a collection. It could also manage login accounts, so keep it as safe as a password.

### 2. Start the first collection

Merge the change in the morning or during the day, so that you can start the first collection yourself. The daily one starts early in the morning. If the deployment isn't green by the evening, [stop collecting](#stop-collecting) until it is: otherwise the old version of the site could show real events and still say that they are made up.

When the deployment is green:

1. On GitHub, open **Actions** and select **Collect events** on the left.
2. Select **Run workflow**. Leave the branch **main** and the source as they are, and leave the box for fewer performances empty.
3. Select the green **Run workflow** button. A run takes a few minutes, because the job waits five seconds between pages.
4. When the run is green, open your site and compare five events with <https://sofiapuppet.com/programa.php>: title, day, time, hall and age.

### 3. Check that you get emails

GitHub sends emails about a scheduled run to the person who created the workflow, or who last changed its schedule or switched it on again. For a run started by hand, it is the person who started it. ([Notifications](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs))

1. In your GitHub settings, open the notifications and look for **Actions**. Emails have to be on, at least for failed runs.
2. To test it, delete the secret `SUPABASE_COLLECTOR_KEY` for a moment, start a collection by hand, and wait for the email. The run fails before it reads or changes anything.
3. Add the secret again, with the key from your password manager, and start one more collection. It has to be green.

This tests the email for a run started by hand. The one for a scheduled run uses the same setting.

GitHub can start a scheduled run late or, when it is very busy, not at all, and then it sends no email. The event page shows when an event was last checked.

### Read a failed collection

Open **Actions**, then **Collect events**, then the run with the red mark, and in it the failed step. Each line is one message. Look for the one with `Failed:`; its `error` or `problems` gives the reason. If there is none, the run stopped before or during the job: start it again.

| The line says | What to do |
|---|---|
| `Failed: checking the settings.` | It names the secret that is missing or wrong. Correct it: [Replace a secret](#replace-a-secret). |
| `Failed: checking the source's record.` | A problem in the code. |
| `Failed: reading the source.` | Open the page that the line names, or the theatre's programme if it names none. If the theatre's site is down, wait for the next day. If the site refused us, don't try to get around it: ask the theatre to allow the name `KidsEventsSofia`. If the page looks different than before, or has a new kind of note, the job must be adapted to it. |
| `Failed: storing the collection.` with "more than half" | See [Accept fewer performances](#accept-fewer-performances). |
| `Failed: storing the collection.` with another reason | See if the last deployment failed, the [database is paused](#resume-a-paused-database) or the key was deleted. Then start the collection again: repeating is safe. |

After a failure, the events stay as they were. Only if the database took too long to answer may it still have stored them.

### Accept fewer performances

The job stops when more than half of the coming performances would disappear, because then the theatre's page is more likely broken than the shows cancelled.

1. Compare our site with the theatre's programme.
2. If the performances are really gone, start a collection by hand and tick the box **Accept fewer performances**. This counts only for that run.
3. If they are still in the theatre's programme, don't tick it. The job must be corrected.

### Stop collecting

Do this at once if the theatre withdraws its permission.

1. On GitHub, open **Actions** and select **Collect events**.
2. Select the button with the three dots, then **Disable workflow**. ([Disable a workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows))

The events that are already online stay until their dates have passed. To remove them too, ask for a change that hides them. **Enable workflow** starts the daily collection again.

## Events that people send

Anyone can send an event with the form on the site. It becomes public only when you publish it. Nobody tells you yet that a new one has come, so look every few days.

You do this in Supabase, by pasting a ready text and running it. Open your project, then **SQL Editor**, and start a new query. Use only the texts from this guide: this page can change and delete everything in the database.

The texts for publishing, hiding and deleting work only while the sender's email is stored: until 30 days after the event's last date. If you want to hide or delete a published event after that, ask for a change.

The results show the senders' emails. Use them only for questions about the event, and don't copy them into a chat, a file or an AI assistant.

### Find sent events

1. Paste this and select **Run**:

   ```sql
   select
     case when e.is_published then 'public' else 'waiting' end as state,
     e.id, s.contact_email, s.submitted_at, e.title, e.category, e.description,
     (
       select string_agg(
         to_char(p.starts_at at time zone 'Europe/Sofia', 'YYYY-MM-DD HH24:MI')
           || coalesce(
             to_char(p.ends_at at time zone 'Europe/Sofia', ' - HH24:MI'), ''
           ),
         ', ' order by p.starts_at
       )
       from event_performances p where p.event_id = e.id
     ) as dates_in_sofia,
     e.venue, e.address, e.area, e.age_min, e.age_max, e.price_min, e.price_max,
     e.organiser, e.organiser_url
   from events e
   join event_submissions s on s.event_id = e.id
   order by e.is_published, s.submitted_at;
   ```

2. Each row is one event. Those with `waiting` come first, the oldest at the top. No rows means that there is nothing to look at.
3. Read all of its details. `NULL` means that the sender didn't state it. A price of 0 means free.
4. If there is a link to the organiser, open it and compare the title, dates, place, age and price. Look for personal data, above all about children. If something is unclear, write to the sender. Put the event's title and its last date in the subject, and give the conversation a label in Gmail, the same one for all, for example `Изпратени събития`. You need both to [delete these emails](#delete-your-emails-with-a-sender) later.
5. Copy the event's `id`. You need it to publish or delete the event.

### Publish a sent event

1. In a new query, paste this. Replace `PASTE-THE-ID-HERE` with the ID and leave the quotes around it:

   ```sql
   update events set is_published = true
   where id = 'PASTE-THE-ID-HERE'
     and id in (select event_id from event_submissions)
   returning title;
   ```

2. Select **Run**. The result shows the title of the event that is now public. If it shows no row, nothing has changed: check the ID.
3. Open your address with `/events/` and the ID after it, and look at the page.

To hide the event again, run the same text with `false` instead of `true`. A hidden event counts as not published, so the [daily deletion](#see-that-old-emails-are-deleted) removes it for good 30 days after its last date.

### Delete a sent event

Do this when you don't accept an event, or when the sender asks for it. **Deleting the event deletes its dates and the sender's email too, at once. You can't undo it.** If the event was public, its page stops working. If the sender asked for it, also [delete your emails with them](#delete-your-emails-with-a-sender) at once.

1. In a new query, paste this, and replace `PASTE-THE-ID-HERE` as above:

   ```sql
   delete from events
   where id = 'PASTE-THE-ID-HERE'
     and id in (select event_id from event_submissions)
   returning title;
   ```

2. Select **Run**. If Supabase warns you that the query deletes something, check the ID once more, then confirm.
3. The result shows the title of the deleted event. If it shows no row, nothing was deleted: check the ID.

This text can delete only events whose sender's email is still stored. Collected events are safe from it.

### Delete your emails with a sender

The privacy notice promises that emails between you and a sender are deleted too. **Nothing does this automatically: the database can't reach your Gmail.**

- **When:** 30 days after the event's last date, and at once when a sender asks for deletion. When you write to a sender, put a reminder in your calendar for that day, with the event's title and not the sender's address.
- **How:** in Gmail, open the label that you gave these conversations, and look for events whose last date is more than 30 days ago, or for the event of the sender who asked. Don't rely on the sender's address: by then the database has deleted it. Delete the emails you received and those you sent. Then open the trash and delete them there too.

### See that old emails are deleted

The database does this by itself every day at 02:30 UTC, which is 04:30 in Sofia in winter and 05:30 in summer. 30 days after an event's last date it deletes the sender's email from the database, but not [your emails with them](#delete-your-emails-with-a-sender). If the event isn't public by then, it deletes the event too.

Look at this on the day after the first deployment with the form, and then about once a month:

1. In your Supabase project, open **Integrations > Cron**, and there the list of jobs. ([Supabase Cron](https://supabase.com/docs/guides/cron/quickstart))
2. Find `delete-old-submissions`. It has to be there once and be active.
3. Select **History** beside its name. There should be one run for each day, and the newest one should have succeeded.

If you can't find this page, run this in the **SQL Editor**. The newest run comes first, and `status` should be `succeeded`:

```sql
select r.start_time, r.status, r.return_message
from cron.job_run_details r
join cron.job j on j.jobid = r.jobid
where j.jobname = 'delete-old-submissions'
order by r.start_time desc
limit 10;
```

- **A day is missing:** nothing runs while the [database is paused](#resume-a-paused-database). The next run catches up.
- **A run has failed:** the next one tries again. If that fails too, the code needs a correction. Keep the message in `return_message`.
- **The job isn't there or isn't active:** emails stay too long, and the privacy notice is no longer true. Ask for a correction at once.

Never switch off **Cron** in Supabase: that deletes the job.

## When something goes wrong

GitHub can send you an email when a run fails, if notifications for Actions are on in your GitHub settings. It goes to the person who started the run or merged the change.

### Read a failed deployment

1. On GitHub, open **Actions**, then **Deploy**, then the run with the red mark.
2. Select the job with the red mark.
3. If it is **verify** or one of the **checks**, nothing online has changed. Start the deployment again once, because a check can fail by chance. If it fails again, the code has a problem, and the fix is a new pull request.
4. If it is **deploy**, look at the end of the failed step for the line that starts with `Failed:`. It says which part failed and what has changed online. The lines above or below it give the reason.

Secret values appear as `***`.

| The line says | What is online now | What to do |
|---|---|---|
| `Failed: checking the settings.` | Nothing has changed. | The lines below name each secret that is missing or wrong. Correct it: [Replace a secret](#replace-a-secret). |
| `Failed: finding the built site.` | Nothing has changed. | A problem in the code or the pipeline, not in your settings. |
| `Failed: applying the database changes.` | The old site. The database may have some of the changes. | See if the [database is paused](#resume-a-paused-database) or the Supabase token has [expired](#replace-an-expired-token). If the message names a missing permission, create a new token that has it too. If it names `pg_cron`, open **Integrations > Cron** in Supabase, switch it on and start again. Otherwise the change itself needs a fix. |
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
5. Start a [collection by hand](#2-start-the-first-collection), because the daily ones failed in the meantime.

### The list is empty

This is right when the theatre has no performances for children in the coming weeks, for example at the start of January. Compare with its programme. If it has some, look at the last run of **Collect events**: see [Read a failed collection](#read-a-failed-collection).

### Go back to the previous version

**Never go back to a version from before events were collected.** It would show real events and say that they are made up. In that case, wait for a correction instead, or [take the site offline](#take-the-site-offline).

The quick way, in Cloudflare ([Rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)):

1. Open **Workers & Pages** and select the site.
2. Open **Deployments**.
3. Select the three dots beside the version you want, then **Rollback**.

This lasts only **until the next deployment**, which puts the newest code from `main` online again. So the problem must also be corrected on `main`, through a pull request.

Going back doesn't undo database changes. If you undo a pull request that contained a file in `supabase/migrations/`, that file has to stay. Without it, the next deployment stops at "applying the database changes". Don't undo the pull request that started collecting events: the old deployment would load the made-up events again, beside the real ones.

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
4. Start a deployment by hand. A new value is used only from the next deployment on. For `SUPABASE_COLLECTOR_KEY`, start a collection instead.

### Replace an expired token

The site stays online when a token expires. Only new deployments fail.

1. Create a new token: [step 2](#2-create-the-supabase-token) for Supabase, [step 4](#4-create-the-cloudflare-token) for Cloudflare.
2. Replace the secret `SUPABASE_ACCESS_TOKEN` or `CLOUDFLARE_API_TOKEN` with it.
3. Start a deployment by hand, and wait until it is green.
4. Delete the old token on the page where you created the new one.

Do the same at once, and delete the old token **first**, if somebody else may have seen it. The collection key doesn't expire, but the same goes for it: delete it at Supabase, then [create a new one](#1-create-the-key).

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

The database stays, and events are still collected every day until you [stop that](#stop-collecting). From now on each deployment fails with `PREVIEW_URL isn't set`, and changes nothing online. To put the site online again, add the secret and start a deployment by hand.
