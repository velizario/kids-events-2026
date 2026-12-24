# Putting the site online and collecting events

A guide for the owner. You need no experience with Cloudflare, Supabase or GitHub secrets. The setup takes about half an hour, once. After that, every change merged to `main` goes online by itself.

The menu names were checked on 2026-12-22, those for collecting events on 2026-12-23. Two groups weren't checked, because they come only from the services' documentation: those for the daily deletion (**Cron**) at Supabase, and all those at Resend. If a name has changed, look for the nearest one, or open the linked page.

**Keep these values private.** You will collect seven values and a database password, and four more values if the site should send emails. All values but the password go **only into GitHub's secrets**. Never put any of them into a chat, an email or a file in the repository, and don't give them to an AI assistant.

- The two **tokens** and the **collection key** are like passwords: whoever has one can change your site or your database.
- The **site's key** and the **Resend key** are like passwords too: whoever has one can decide on events that people send, or send emails in your name.
- The **address** is secret too, because anyone who has it can open the site. Share it only with people who may see the trial version.
- Save the address, the tokens, all keys and the database password in a password manager. GitHub never shows you a saved secret again.

## What you need and what it costs

| Service | What it does | Cost for the trial |
|---|---|---|
| [GitHub](https://github.com) | keeps the code, checks it and puts it online | Free. The free plan includes a monthly amount of running time for a private repository. If it is used up and there is no payment method, nothing runs until it is renewed. |
| [Supabase](https://supabase.com) | the database | Free, for up to two active projects. A project with little use is paused after about a week: see [Resume a paused database](#resume-a-paused-database). |
| [Cloudflare](https://dash.cloudflare.com) | runs the site and gives it an address | Free, up to 100,000 requests a day. |
| [Resend](https://resend.com) | sends the site's emails about events that people send. You can add it later | Free, up to 100 emails a day. Emails to other people also need a domain of your own, which costs a yearly fee. |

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

Every morning, a job on GitHub reads the programme of each source that is switched on, for this month and the next two. It publishes performances for children and families, and removes those that the source has removed.

| Source | Name in the database | At the start |
|---|---|---|
| [Sofia Puppet Theatre](sources/sofia-puppet-theatre.md) | `sofia-puppet-theatre` | on |
| [Sofia Opera and Ballet](sources/sofia-opera.md) | `sofia-opera` | off, no permission yet |
| [Theatre Sofia](sources/sofia-theatre.md) | `sofia-theatre` | off, no permission yet |

The linked records say what may be collected and what is left out. For a source that is off, the job reads nothing and its run is green.

### 1. Create the key

Do this **before** you merge the change that adds the collection. ([API keys](https://supabase.com/docs/guides/api/api-keys))

1. In your Supabase project, open **Settings > API Keys**.
2. Under the secret keys, create a **new** one. If you can name it, call it `collector`. Use it for nothing else, so that you can replace it without breaking anything.
3. Copy the key and save it in your password manager. It starts with `sb_secret_`.
4. Put it into GitHub as in [step 6 of the setup](#6-put-the-six-values-into-github), with the name `SUPABASE_COLLECTOR_KEY`.

In our events, this key can only store a collection, count what waits for too long and list the sources that are quiet, which the [daily check](#read-a-red-daily-check) does. It could also manage login accounts, so keep it as safe as a password.

### 2. Start the first collection

Merge the change in the morning or during the day, so that you can start the first collection yourself. The daily one starts early in the morning. If the deployment isn't green by the evening, [stop collecting](#stop-collecting) until it is: otherwise the old version of the site could show real events and still say that they are made up.

When the deployment is green:

1. On GitHub, open **Actions** and select **Collect events** on the left.
2. Select **Run workflow**. Leave the branch **main** as it is, choose the source, and leave the box for fewer performances empty.
3. Select the green **Run workflow** button. A run takes a few minutes, because the job waits five seconds between pages.
4. When the run is green, open your site and compare five events with the source's own programme: title, day, time, hall and age.

### 3. Check that you get emails

GitHub sends emails about a scheduled run to the person who created the workflow, or who last changed its schedule or switched it on again. For a run started by hand, it is the person who started it. ([Notifications](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs))

1. In your GitHub settings, open the notifications and look for **Actions**. Emails have to be on, at least for failed runs.
2. To test it, delete the secret `SUPABASE_COLLECTOR_KEY` for a moment, start a collection by hand, and wait for the email. The run fails before it reads or changes anything.
3. Add the secret again, with the key from your password manager, and start one more collection. It has to be green.

This tests the email for a run started by hand. The one for a scheduled run uses the same setting.

GitHub can start a scheduled run late or, when it is very busy, not at all, and then it sends no email. For this there is another reminder: [A source is quiet](#a-source-is-quiet).

### Read a failed collection

Open **Actions**, then **Collect events**, then the run with the red mark. It has a job for each source; open the red one, and in it the failed step. Each line is one message. Look for the one with `Failed:`; its `error` or `problems` gives the reason. If there is none, the run stopped before or during the job: start it again.

| The line says | What to do |
|---|---|
| `Failed: checking the settings.` | It names the secret that is missing or wrong. Correct it: [Replace a secret](#replace-a-secret). |
| `Failed: checking the source's record.` | A problem in the code. |
| `Failed: asking whether the source is switched on.` | The database didn't answer. See if the last deployment failed, the [database is paused](#resume-a-paused-database) or the key was deleted. |
| `Failed: checking the source's permission.` | The source is on, but the code doesn't have its permission. [Switch it off](#switch-a-source-on-or-off), and follow [When a source gives its permission](#when-a-source-gives-its-permission). |
| `Failed: reading the source.` | Open the page that the line names, or the source's programme if it names none. If its site is down, wait for the next day. If the site refused us, don't try to get around it: ask the source to allow the name `KidsEventsSofia`. If the page looks different than before, or has a new kind of note, the job must be adapted to it. |
| `Failed: storing the collection.` with "more than half" | See [Accept fewer performances](#accept-fewer-performances). |
| `Failed: storing the collection.` with another reason | See if the last deployment failed, the [database is paused](#resume-a-paused-database) or the key was deleted. Then start the collection again: repeating is safe. |

After a failure, the events stay as they were. Only if the database took too long to answer may it still have stored them.

### A source is quiet

A source is quiet when its last successful collection was more than 36 hours ago, so at least one daily collection is missing. You hear about it in two ways:

- The [daily check](#read-a-red-daily-check) is red every day, with a line for each quiet source.
- If the site [sends emails](#emails-about-sent-events), you get one when the source becomes quiet, and one more when its events leave the list.

What parents see meanwhile:

| Last successful check | The event |
|---|---|
| up to 3 days ago | as always |
| more than 3 days ago | has a mark in the list, and a warning on its own page |
| more than 10 days ago | isn't in the list any more; its page stays, with the warning |

What to do:

1. On GitHub, open **Actions**, then **Collect events**, and look at the last run.
2. If it is red, see [Read a failed collection](#read-a-failed-collection).
3. If there is no run from today or yesterday, GitHub didn't start it. If the page says that the workflow is disabled, select **Enable workflow**: GitHub switches schedules off by itself when a public repository had no activity for 60 days. Then [start a collection by hand](#2-start-the-first-collection).

After the next successful collection all of this ends by itself, and the events come back.

If you want no more events from the source, [switch it off](#switch-a-source-on-or-off). That ends the reminders too.

### Accept fewer performances

The job stops when more than half of a source's coming performances would disappear, because then its page is more likely broken than the shows cancelled.

1. Compare our site with the source's programme.
2. If the performances are really gone, start a collection of that source by hand and tick the box **Accept fewer performances**. This counts only for that run.
3. If they are still in the source's programme, don't tick it. The job must be corrected.

### Switch a source on or off

Switch a source off **at once** if it withdraws its permission, or if its events are wrong. The quickest way is [the admin's page](#the-admins-page). Without it:

1. In Supabase, open **Table Editor** and the table `collection_sources`.
2. In the row of the source, change `is_enabled` to **FALSE** and save.

From that moment, all events of the source are gone from the list, and their pages say that they weren't found. Nothing is deleted. The daily job doesn't read the source any more, and there are no reminders about it.

To switch it on, change `is_enabled` to **TRUE** and [start a collection by hand](#2-start-the-first-collection). The old events are back at once, and the collection brings them up to date. Never switch on a source that hasn't given its permission: the job would refuse to read it.

### When a source gives its permission

Drafts of the requests are in [`sources/permission-requests-bg.md`](sources/permission-requests-bg.md). Send them yourself, because the answer has to come to you.

When a source agrees in writing:

1. Keep its letter.
2. Ask for a change that writes the day and what is allowed into the source's record, sets `permittedOn` in `collector/sources.ts`, and has a database change that sets `has_permission` for the source, so that the admin's page can switch it on. Forward what the source wrote about its texts and photos, and for Theatre Sofia where the children's shows are played.
3. Merge that change, and wait until the deployment is green.
4. [Switch the source on](#switch-a-source-on-or-off) and start a collection of it by hand.
5. Compare its events with its own programme. If something is wrong, switch it off again.

### Stop collecting

This stops the daily job for all sources, for example while something is being repaired. If a source withdraws its permission, [switch it off](#switch-a-source-on-or-off) instead.

1. On GitHub, open **Actions** and select **Collect events**.
2. Select the button with the three dots, then **Disable workflow**. ([Disable a workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows))

The events that are already online get a warning after 3 days and leave the list after 10, but their pages stay. You also get the reminders about [quiet sources](#a-source-is-quiet). **Enable workflow** starts the daily collection again.

## Emails about sent events

When someone sends an event, the site can email you its details and a link for deciding, and then email the result to the sender. The site also works without this: you then look for new events yourself and [decide in Supabase](#decide-in-supabase).

You need four values, all or none. With only some of them, the deployment stops before it changes anything.

There are two stages:

- **First, only you get emails.** Without a domain of your own, Resend delivers only to the address of your own Resend account. You can already decide by email. The senders get nothing yet: the emails to them wait, and are sent once your domain works, if the event is still stored.
- **Then the senders get theirs too**, from an address at your own domain.

### 1. Create the Resend account and its key

The names of menus and buttons at Resend come from its documentation and weren't checked. ([API keys](https://resend.com/docs/create-an-api-key))

1. Open <https://resend.com> and create an account, **with the email address at which you want to decide on events**. In the first stage, Resend delivers only to this address.
2. Open **API keys** and select **Create API Key**.
3. Name it, for example `kids-events`.
4. As the permission, choose **Sending access**. Such a key can send emails and nothing else. Don't choose full access.
5. Create the key and copy it at once: it is shown only once. It starts with `re_`. Save it as `RESEND_API_KEY`.

### 2. Make the site's key

With this key the site proves to the database that it may decide on events. The links in your emails are made from it too.

1. Open PowerShell or Git Bash, as for [the address](#5-make-the-address).
2. Run this command:

   ```sh
   node -p "require('node:crypto').randomBytes(32).toString('hex')"
   ```

3. It prints 64 random characters. Don't shorten or change them. Save them as `SITE_KEY`.

Never use the key from the file `.env.example`: everyone who sees the code knows it, and the deployment refuses it.

### 3. Put the four values into GitHub

Add them as in [step 6 of the setup](#6-put-the-six-values-into-github):

| Name | Value |
|---|---|
| `SITE_KEY` | step 2: the 64 characters |
| `RESEND_API_KEY` | step 1: the key that starts with `re_` |
| `EMAIL_FROM` | the address from which the site sends. In the first stage: `onboarding@resend.dev`, Resend's address for testing |
| `ADMIN_EMAIL` | your address, to which the emails about new events go. In the first stage: the address of your Resend account |

Write only the address, without a name and without `<` or `>`.

### 4. Try it

1. [Start a deployment by hand](#start-a-deployment-by-hand), and wait until it is green. Its log says `The site will send emails about sent events.`
2. Send a made-up event through the form on your site. If older events wait for a decision, you get an email for each of them too.
3. Wait for the email. It should come within a minute. If it doesn't, wait 10 minutes, and look in the spam folder.
4. Open the link, refuse the event and [delete it](#delete-a-sent-event).

If no email comes, open the list of emails at Resend. If the email isn't there, the site couldn't hand it over: compare the four values with the table above, then start a deployment again.

From now on, a [daily check](#read-a-red-daily-check) looks whether emails are stuck. In the first stage it also turns red for emails to senders, because Resend doesn't deliver them yet: [remove them](#remove-an-email-that-waits), or it stays red until your domain works.

### 5. Send from your own domain

Do this before you tell people about the form. ([Add a domain](https://resend.com/docs/add-a-domain))

1. Buy a domain from any seller of domains, if you have none.
2. At Resend, open **Domains** and select **Add Domain**.
3. Type a part of your domain that is used only for these emails, for example `mail.` and then your domain.
4. As the region, choose **Ireland** (`eu-west-1`). ([Regions](https://resend.com/docs/dashboard/domains/regions))
5. Resend shows a list of records under **Records**. Open the settings of your domain where you bought it, look for **DNS**, and add each record exactly as it is shown.
6. Wait until Resend shows the domain as verified. It often takes 15 minutes, but can take up to 3 days.
7. [Replace the secret](#replace-a-secret) `EMAIL_FROM` with an address at exactly this domain, for example `events@mail.` and then your domain. It needs no mailbox: the emails tell people to write to your contact address.
8. When the deployment is green, send a made-up event with a second address of yours, refuse it, and see that the result arrives there. Then delete the event.

### Stop sending emails

1. [Find the events that wait](#find-sent-events), and decide on all of them now. Later their links stop working, and the senders get no result by email. Wait 10 minutes, so that these results still go out.
2. On GitHub, delete all four secrets: `SITE_KEY`, `RESEND_API_KEY`, `EMAIL_FROM` and `ADMIN_EMAIL`.
3. Start a deployment by hand. Its log says `The site will send no emails`. From then on, the links in older emails don't work.
4. Delete the key at Resend, on the **API keys** page.

New events still wait in the database. The [daily check](#read-a-red-daily-check) now reminds you: it is red while an event has waited for more than 6 hours, also one about which you once got an email. Then [decide in Supabase](#decide-in-supabase). It no longer counts emails that wait.

## Accounts for organisers

Organisers can sign in with a code by email, see what became of their events, cancel them and send changes. A cancelled event leaves the list without asking you. A change waits for your decision, like a new event. This is off until you set it up, and everything else works without it. The names of menus at Supabase and Resend come from their documentation and weren't checked.

You need your [own domain at Resend](#5-send-from-your-own-domain) first: the codes go to other people.

### 1. Let Supabase send through Resend

1. At Resend, create a second key as in [step 1](#1-create-the-resend-account-and-its-key), with **Sending access**, and name it `kids-events sign-in`. Save it in your password manager. It goes only into Supabase, not to GitHub.
2. In Supabase, open your project, then **Authentication**, then **Email** under **Notifications**, then **SMTP Settings**. ([Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp))
3. Switch custom SMTP on and fill in:

   | Field | Value |
   |---|---|
   | Sender email | an address at the domain that Resend has verified, for example the one in `EMAIL_FROM` |
   | Sender name | `Детски събития в София` |
   | Host | `smtp.resend.com` |
   | Port | `465` |
   | Username | `resend` |
   | Password | the new key |

4. Save. From now on, Supabase sends at most 30 of these emails an hour. You can raise this under **Rate Limits**.

### 2. Put in the texts of the emails

1. In Supabase, open **Authentication**, then the email templates. ([Email templates](https://supabase.com/docs/guides/auth/auth-email-templates))
2. Open **Confirm sign up**. As the subject, type `Код за вход: {{ .Token }}`. Replace the whole text with that of the file `supabase/templates/sign-in-code.html` in the repository, and save.
3. Do exactly the same with **Magic link or OTP**. The first one goes to new organisers, the second to those with an account. Both must have the code.
4. Open **Authentication**, then **Sign In / Providers**, then **Email**. Set **Email OTP expiration** to `900` seconds, because the emails say 15 minutes. If there is a setting for the length of the code, choose `8`.
5. On the same page, check that new people can sign up and that the email has to be confirmed. Both are so by default.

### 3. Switch accounts on

1. On GitHub, open **Settings**, then **Secrets and variables > Actions**, then the tab **Variables**. This one value isn't secret, and as a secret it would spoil the logs.
2. Select **New repository variable**. Name: `ORGANISER_ACCOUNTS`. Value: `on`.
3. [Start a deployment by hand](#start-a-deployment-by-hand). Its log says `Organisers can sign in.`
4. On your site, open **За организатори: моите събития** and sign in with an address that isn't yours at Resend. Sign out, and sign in with it again: this checks the second template.
5. Look at **Моите събития**, then delete this account there.

To switch accounts off, change the variable to `off` and start a deployment. Accounts and events stay.

### Delete somebody's account

Organisers can do it themselves. If one asks you by email, make sure that the request comes from the address of the account. Then paste this in the [SQL Editor](#work-in-supabase), and replace the address **in the first line only**:

```sql
select set_config('app.leaving', lower('PASTE-THE-ADDRESS-HERE'), true);
delete from events e using event_submissions s
  where s.event_id = e.id and not e.is_published
    and lower(s.contact_email) = current_setting('app.leaving');
delete from event_submissions
  where lower(contact_email) = current_setting('app.leaving');
delete from auth.users where email = current_setting('app.leaving');
```

This deletes their events that aren't public, the address with their public events, and the account. The public events stay.

Accounts that nobody used for 24 months are deleted by themselves every day, at 02:40 UTC, by the job `delete-old-accounts`. You find it where the [other deletion](#see-that-old-emails-are-deleted) is.

## The admin's page

With accounts on, you have a page from which you can hide any event, block a sender and switch a source off, also from your phone.

1. On your site, open **За организатори: моите събития** and sign in with the address in `ADMIN_EMAIL`. Only this address opens the page. For everybody else it doesn't exist.
2. Select **Управление на сайта**. You see what waits for your decision, a search over all events, the sources and the blocked senders. The email about a new event also has a way there, at the bottom of its page.

| What you want | How |
|---|---|
| Hide an event, also a collected one | Find it by a part of its title or its address, open it, select **Скрийте събитието**. It stays hidden when its source is collected again. **Покажете събитието отново** brings it back. |
| Stop somebody who sends junk | Open one of their events and select **Спрете подателя**. What waits from this address is refused, and everything they send later. They get the reason by email, at most once a day, and can reply to you. |
| Let them send again | **Приемайте отново** on the first page. What was refused stays so, but they can send it again. A block ends by itself after 12 months. |
| Switch a source off or on | The buttons under **Източници**. A source without a recorded permission has none. |

Each step can be undone, except refusing events that waited. A sent event that is still hidden 30 days after its last date is deleted. The page can't change an event's details or publish one that was refused: [the texts for Supabase](#work-in-supabase) stay for that.

**Your mailbox opens this page.** Whoever can read your emails can sign in as you. Protect it with two-step verification. If you lose a device where you are signed in, change nothing on the site: in Supabase, open **Authentication**, then **Users**, and delete the user with your address. That ends all your sessions, and you can sign in again at once.

### Reports about mistakes

Every event's page has the link **Съобщете за грешка**, once the site sends emails. You get an email for each report, with links to the event, to its organiser and to the page where you can hide it. A report changes nothing by itself: anyone can write one, also a wrong one. So check with the organiser first.

- **The page can't change an event's details.** Hide the event, or correct it [in Supabase](#work-in-supabase). For a collected event, look whether the source itself is wrong: then the next collection brings the correction.
- **Then close the report** with **Готово, премахнете съобщението** on the admin's page, and delete the email in Gmail, also from the trash. The privacy notice promises both at the latest after 90 days. The database deletes old reports by itself, with the job `delete-old-reports`. In Gmail nobody does it but you: search for `subject:"Съобщение за грешка"` in your [monthly round](#delete-your-emails-about-an-event).
- At most 20 reports an hour are accepted, and three open ones for each event.

### Numbers

At the bottom of the admin's page you see how many visits, views and clicks to organisers there were in the last 7 and 30 days. The brief's target is 20 clicks for each 100 visits. The numbers are estimates: robots that don't say so are counted, and people without scripts can't be counted when they click. The site counts only once it sends emails, because it needs `SITE_KEY` for that.

## The launch

Until now the site has a secret address, and search engines are told not to list it. These steps make it public. They were written on 2026-12-24 from the services' documentation and **have never been tried**, so take an hour, and don't announce anything before the last check.

**1. Before you start.** All of this has to be true:

- There are at least 40 upcoming events. If not, look for more sources or invite organisers first.
- [Emails](#emails-about-sent-events) work, also to other people. Without them a listed site isn't published.
- You can open the [admin's page](#the-admins-page) and hide an event. It needs `ORGANISER_ACCOUNTS` to be `on`; without that a listed site isn't published.
- **A lawyer has checked** the terms (`/terms`), the privacy notice (`/privacy`), and the permissions of your sources. Both texts are drafts. Ask especially:
  - Does the site have to show a **postal address** or company details? They are missing on purpose. If so, they go into `app/texts/terms-bg.ts` and `app/texts/privacy-bg.ts`.
  - Are the grounds for keeping data right, and are the contracts with Supabase, Cloudflare, Google and Resend in place, also for data in the US?
  - Is a private Gmail address fine as the contact?

**2. Move Supabase to a paid plan.** A free project is paused after a week with little use and has no daily backups. The Pro plan was 25 US dollars a month in December 2026. It applies to the whole organisation. In Supabase, open the organisation's **Billing** and choose **Pro**. ([Pricing](https://supabase.com/pricing))

**3. Bring your domain to Cloudflare.** Cloudflare can serve the site only at a domain that it manages.

1. In Cloudflare, add your domain and follow the steps. It gives you two name servers, and you enter them where you bought the domain. ([Add a site](https://developers.cloudflare.com/fundamentals/manage-domains/add-site/))
2. Before you change the name servers, check that Cloudflare has copied all DNS records, **also those of Resend**. Otherwise emails stop.
3. Wait until Cloudflare shows the domain as active.
4. The name you want for the site, for example `www.` and your domain, must have no DNS record yet. Cloudflare makes it.
5. Under **SSL/TLS > Edge Certificates**, switch on **Always Use HTTPS**. The site also leads to HTTPS by itself, and the check at the end of a deployment looks whether it does.

**4. Let the token use the domain.** Besides Workers, the Cloudflare token needs the permission **Workers Routes** for your domain. ([Who may do what](https://developers.cloudflare.com/workers/authorization/)) [Make a new token](#replace-an-expired-token), and when it asks for zones or domains, choose yours.

**5. Switch.** Write down the old address first.

1. [Replace the secret](#replace-a-secret) `PREVIEW_URL` with `https://` and the name from step 3, with nothing after it. The secret keeps its name.
2. On GitHub, open **Settings**, then **Secrets and variables > Actions**, then the tab **Variables**. Make a variable `SITE_LISTED` with the value `on`.
3. [Start a deployment by hand](#start-a-deployment-by-hand). Its log says `Search engines may list the site.` The first certificate can take some minutes. If the check at the end finds no answer, start it again.

**6. Check, before you tell anybody.**

1. Open the new address on your phone: the list, an event, the form.
2. Open `/robots.txt` and `/sitemap.xml` behind the address. The second one names your events.
3. Send an event and decide on it through the link in the email, which now has the new address.
4. Report a mistake and close the report.
5. Delete the old site: points 5 to 8 of [Change the address](#change-the-address). Until then there are two, and links in older emails lead to the old one.

**7. Tell Google.** In [Google Search Console](https://search.google.com/search-console), add your domain, prove that it is yours with the DNS record it shows, and under **Sitemaps** enter the address of `sitemap.xml`. It can take days or weeks until events appear. This is optional: search engines also find the site by links.

**To go back,** set `SITE_LISTED` to `off`, put a [secret address](#5-make-the-address) into `PREVIEW_URL` and start a deployment. Then delete the site with your domain in Cloudflare. Search engines forget it only after some time.

## Events that people send

Anyone can send an event with the form on the site. It becomes public only when you publish it. If the site [sends emails](#emails-about-sent-events), you get one for each new event. The [daily check](#read-a-red-daily-check) then looks only whether emails are stuck, not whether you have decided. If the site sends no emails, the check reminds you: it is red while an event has waited for more than 6 hours.

### Decide by email

1. Read the details in the email. Everything in them was typed by the sender, so be careful with links.
2. If there is a link to the organiser, compare the title, dates, place, age and price with it. Look for personal data, above all about children.
3. Open the link for deciding. The page shows the event as parents will see it, with the sender's address. Opening it changes nothing, so you can come back later.
4. Choose one:
   - **Publish:** the event is public at once.
   - **Refuse:** the event stays hidden. You can write a reason, and the sender gets it. Write no personal data in it.
5. The sender gets the result by email. If they reply, label the conversation: see [Delete your emails about an event](#delete-your-emails-about-an-event). **Your first decision stands**: the page can't change it. You can [hide a published event](#hide-a-published-event) or [publish a refused one](#publish-an-event-that-was-refused-by-mistake).

Don't forward the email: whoever has the link can decide on this event. When its last date has passed, [delete the email](#delete-your-emails-about-an-event).

If the page isn't found, the event was deleted or the site's key was [replaced](#replace-the-sites-key). In the second case, decide in Supabase.

### Work in Supabase

You need this when the site sends no emails, and for everything that the page behind the link can't do. You paste a ready text and run it. Open your project, then **SQL Editor**, and start a new query. Use only the texts from this guide: this page can change and delete everything in the database. Never paste a key or a token there.

The texts for deciding, hiding and deleting work only while the sender's email is stored: until 30 days after the event's last date. After that you can still hide an event on [the admin's page](#the-admins-page). To delete a published one, ask for a change.

The results show the senders' emails. Use them only for questions about the event, and don't copy them into a chat, a file or an AI assistant.

### Find sent events

1. Paste this and select **Run**:

   ```sql
   select
     case
       when e.is_published and e.cancelled_at is not null then 'cancelled'
       when e.is_published then 'public'
       when s.decision = 'withdrawn' then 'withdrawn'
       when s.decision = 'refused' then 'refused'
       when s.decision = 'approved' and s.changes_event is not null then 'accepted'
       when s.decision = 'approved' then 'hidden'
       else 'waiting'
     end as state,
     s.changes_event as changes_the_event,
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
   order by e.is_published or s.decision is not null, s.submitted_at;
   ```

2. Each row is one event. Those with `waiting` come first, the oldest at the top. `hidden` means that you published the event and hid it again. `cancelled` and `withdrawn` are the organiser's doing. If `changes_the_event` isn't `NULL`, the row is a change of the public event with that ID: compare it with that event's page. No rows means that there is nothing to look at.
3. Read all of its details. `NULL` means that the sender didn't state it. A price of 0 means free.
4. If there is a link to the organiser, open it and compare the title, dates, place, age and price. Look for personal data, above all about children. If something is unclear, write to the sender. Put the event's title and its last date in the subject, and give the conversation a label in Gmail, the same one for all, for example `Изпратени събития`. You need both to [delete these emails](#delete-your-emails-about-an-event) later.
5. Copy the event's `id`. You need it for everything below.

### Decide in Supabase

If the site sends emails, the sender gets the result of this too.

1. **To publish**, paste this in a new query. Replace `PASTE-THE-ID-HERE` with the ID and leave the quotes around it:

   ```sql
   select decide_submission_as_admin('PASTE-THE-ID-HERE', 'approved', null) as result;
   ```

2. **To refuse**, paste this instead. Replace `WRITE-THE-REASON-HERE` with at most 500 characters for the sender, and leave the `$$` on both sides. If you want to give no reason, leave nothing between them:

   ```sql
   select decide_submission_as_admin('PASTE-THE-ID-HERE', 'refused', $$WRITE-THE-REASON-HERE$$) as result;
   ```

3. Select **Run**, and look at the result:

   | Result | Meaning |
   |---|---|
   | `decided` | Your decision is stored. |
   | `already_approved` or `already_refused` | Someone decided before, and that stands. Nothing has changed. |
   | `already_withdrawn` | The organiser took it back. There is nothing to decide. |
   | `over` | All dates have passed, so the event can't be published any more. |
   | `not_found` | Nobody sent an event with this ID: check the ID. |

4. If you published it, open your address with `/events/` and the ID after it, and look at the page. After a change, use the ID of the event that it changes.
5. If the site sends no emails, tell the sender the result yourself. If you may set up emails later, also [remove the email](#remove-an-email-that-waits) that waits for them: otherwise it goes out then.

### Remove an email that waits

The database plans an email to the sender for each decision, also when the site can't send any, and keeps it until it is sent or the sender's address is deleted. You need this in three cases:

- **In the first stage**, while Resend delivers only to you: results for senders wait, and the [daily check](#read-a-red-daily-check) is red because of them. Remove one when you have told the sender yourself. If you leave it, it goes out once your domain works.
- **When an email can't be delivered**, because the sender mistyped their address.
- **When the site sends no emails**, you have told the sender yourself, and you may set up emails later.

How to do it:

1. In a new query, paste this, and replace `PASTE-THE-ID-HERE` with the event's ID:

   ```sql
   delete from event_emails
   where event_id = 'PASTE-THE-ID-HERE' and kind <> 'review' and sent_at is null
   returning kind;
   ```

2. Select **Run**. If Supabase warns you that the query deletes something, check the ID once more, then confirm. The event and your decision stay.
3. The result shows what was removed: `approved` or `refused`. No row means that no email to the sender was waiting.

### Publish an event that was refused by mistake

This works for events only. A change that was refused can't be accepted later, and the database refuses to publish it: ask the organiser to send it again.

**No email about this goes out.** The sender has probably already got the refusal, so write to them yourself.

1. In a new query, paste this, and replace `PASTE-THE-ID-HERE` as above:

   ```sql
   with published as (
     update events set is_published = true
     where id = 'PASTE-THE-ID-HERE'
       and id in (select event_id from event_submissions where decision = 'refused')
     returning id, title
   ), not_sent_yet as (
     delete from event_emails
     where kind = 'refused' and sent_at is null
       and event_id in (select id from published)
   )
   update event_submissions as s
   set decision = 'approved', decided_at = now(), refusal_reason = null
   from published as p
   where s.event_id = p.id
   returning p.title;
   ```

2. Select **Run**. If Supabase warns you that the query deletes something, check the ID once more, then confirm: only a refusal that wasn't sent yet is deleted.
3. The result shows the title of the event that is now public. If it shows no row, nothing has changed: the ID is wrong, or the event wasn't refused.
4. Open your address with `/events/` and the ID after it, and look at the page.

### Hide a published event

The quickest way is [the admin's page](#the-admins-page), which can also hide collected events. Without it:

1. In a new query, paste this, and replace `PASTE-THE-ID-HERE` as above:

   ```sql
   update events set is_published = false
   where id = 'PASTE-THE-ID-HERE'
     and id in (select event_id from event_submissions)
   returning title;
   ```

2. Select **Run**. The result shows the title of the event that is now hidden. If it shows no row, nothing has changed: check the ID.

To show the event again, run the same text with `true` instead of `false`. No email goes out in either case. A hidden event counts as not published, so the [daily deletion](#see-that-old-emails-are-deleted) removes it for good 30 days after its last date.

### Delete a sent event

Do this when you don't accept an event, or when the sender asks for it. **Deleting the event deletes its dates and the sender's email too, at once. You can't undo it.** If the event was public, its page stops working. If the sender asked for it, also [delete your emails about the event](#delete-your-emails-about-an-event) at once.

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

### Delete your emails about an event

The privacy notice promises that emails between you and a sender are deleted too, and also the emails in which the site told you about a new event. **Nothing does this automatically: the database can't reach your Gmail.**

- **When:** at the latest 31 days after the event's last date, and at once when a sender asks for deletion. Do it once a month, always on the same day from the 1st to the 28th, because not every month has the days after it, for all events whose last date has passed. Put a reminder that repeats every month in your calendar.
- **Label every conversation with a sender** as soon as it starts, also when the sender starts it, for example by replying to the email with the result. Use the same label for all, for example `Изпратени събития`. If the subject doesn't have the event's last date, write the title and the last date in your calendar, not the sender's address: later you may not find the date any more. If the last date has already passed when they write, don't wait for the next monthly round: delete the conversation when it is finished, at the latest 30 days after the last date, and put that day in your calendar. If those 30 days are over, delete it as soon as you have answered.
- **Emails from the site:** in Gmail, search for `subject:"Ново събитие за преглед"`, and then for `subject:"Промяна за преглед"`. The title is in the subject, and the dates are in the email. Delete those of events whose last date has passed, and the one of a sender who asked.
- **Emails with senders:** open the label that you gave these conversations, and look for events whose last date has passed, or for the event of the sender who asked. Don't rely on the sender's address: by then the database has deleted it. Delete the emails you received and those you sent.
- **Then open the trash** and delete them there too.

Resend deletes its copies by itself after 30 days.

### See that old emails are deleted

The database does this by itself every day at 02:30 UTC, which is 04:30 in Sofia in winter and 05:30 in summer. 30 days after an event's last date it deletes the sender's email from the database, but not [your emails about the event](#delete-your-emails-about-an-event). If the event isn't public by then, it deletes the event too.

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
| `Failed: updating the site's key.` | The old site, with the database changes. If you have just replaced or removed `SITE_KEY`, the old site may already be unable to send emails and take decisions. Nothing is lost: emails wait. | See if the [database is paused](#resume-a-paused-database) or the Supabase token has [expired](#replace-an-expired-token), and if the token may read and write the database. Then start again. |
| `Failed: publishing the site.` | Usually the old site. Cloudflare shows which version is in use: **Workers & Pages**, the site, **Deployments**. If you have just replaced or removed `SITE_KEY`, the old site can't send emails or take decisions until a deployment is green. | See if the Cloudflare token has [expired](#replace-an-expired-token). For a permission error at a new address, see [The first deployment](#the-first-deployment). |
| `Failed: checking the site online.` | **The new version.** | The lines below say what is wrong: see the next table. |

| What is wrong with the site online | What it usually means |
|---|---|
| Almost everything has `no answer`, or `answered 404, not 200` together with `search engines may list it` | Your site isn't what answers at this address. A new address can take a few minutes: start again. If it stays, compare the subdomain in `PREVIEW_URL` with **Your subdomain** in Cloudflare. |
| `the site can't reach its database` | The database is paused, the publishable key is wrong, or the Data API is off. |
| Anything else | A problem in the code. If the site is unusable, [go back to the previous version](#go-back-to-the-previous-version). |

### Read a red daily check

Every day at 07:43 UTC, which is 09:43 in Sofia in winter and 10:43 in summer, **Daily checks** on GitHub looks whether emails about sent events or reports are stuck, and whether every source is still collected. It changes nothing. A red run means that you have something to do, and GitHub emails you, in the same way as for a [failed collection](#3-check-that-you-get-emails). It stays red every day until it is done.

1. On GitHub, open **Actions**, then **Daily checks**, then the run with the red mark, and in it the failed step.
2. Look for the line with `Failed:`. Its `problems` or `error` gives the reason.

| The line says | What to do |
|---|---|
| `Emails waiting for more than 6 hours` | See the steps below. |
| `was last collected at` with a time in UTC, or that a source was never collected | See [A source is quiet](#a-source-is-quiet). |
| `Sent events waiting for your decision` | The site has no email settings, so this is your reminder. [Find the events](#find-sent-events) and [decide](#decide-in-supabase). |
| `Failed: checking the settings.` | It names the secret that is missing or wrong: `SUPABASE_PROJECT_REF` or `SUPABASE_COLLECTOR_KEY`. Correct it: [Replace a secret](#replace-a-secret). |
| Something else, with `error` | The check couldn't ask the database. See if the last deployment failed, the [database is paused](#resume-a-paused-database) or the collection key was deleted. |

If emails are stuck:

1. See which ones, and why. In Supabase, run this in the **SQL Editor**:

   ```sql
   select m.event_id, m.kind, m.attempts, m.last_problem, m.next_attempt_at, e.title
   from (
     select event_id, kind, attempts, last_problem, next_attempt_at, created_at
     from event_emails where sent_at is null
     union all
     select event_id, 'report', attempts, last_problem, next_attempt_at, reported_at
     from event_reports where sent_at is null
   ) m
   join events e on e.id = m.event_id
   order by m.created_at;
   ```

   `review` and `report` are emails to you, `approved` and `refused` are results for a sender. You can also read the reports on the [admin's page](#the-admins-page); closing one ends its email.
2. Look at `last_problem`:

   | Problem | What it usually means |
   |---|---|
   | nothing, and `attempts` is 0 | The site doesn't try. Look whether all four secrets are on GitHub, then start a deployment by hand. If you wanted to [switch emails off](#stop-sending-emails), delete all four and do the same. |
   | nothing, and `attempts` is above 0 | The site stopped before it could store the result, so the email may have gone out. It tries again by itself, and Resend drops a repeat within 24 hours. |
   | `status_401` | Resend refuses the key: [replace it](#replace-the-resend-key). |
   | `status_403` | Resend may not send to this address, or from yours, or has switched off the [key](#replace-the-resend-key). In the first stage this is normal for senders: [remove the email](#remove-an-email-that-waits) or leave it until your domain works. Otherwise look whether your domain is still verified at Resend. |
   | `status_400` or `status_422` | Resend probably doesn't accept an address. Compare `EMAIL_FROM` and `ADMIN_EMAIL`. If they are right, the sender mistyped theirs: [remove the email](#remove-an-email-that-waits). |
   | `status_409` | Resend already got this email within the last 24 hours, and either still works on it or got it with other content, for example before you changed `EMAIL_FROM`. It has probably gone out. The site tries again by itself, and after 24 hours Resend takes it as new, so it may arrive twice. If it stays for more than two days, it is a problem in the code. |
   | `status_429` | Too many emails for today. The site tries again by itself. |
   | `no_answer`, or `status_` with 500 or more | Resend has a problem. The site tries again by itself. |
   | `broken_answer` or `not_written` | A problem in the code. |

3. The site tries again by itself, but after several failures only once a day. So the check can stay red for a day after you have corrected the reason.
4. Don't let the events wait meanwhile: you can always [decide in Supabase](#decide-in-supabase).

To start the check by hand, open **Actions > Daily checks > Run workflow**, as for a [deployment](#start-a-deployment-by-hand).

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

This is right when no source has performances for children in the coming weeks, for example at the start of January. Compare with their programmes, and see if the [sources are switched on](#switch-a-source-on-or-off). If there are some, no collection may have worked for more than 10 days: see [A source is quiet](#a-source-is-quiet).

### Go back to the previous version

**Never go back to a version from before events were collected.** It would show real events and say that they are made up. In that case, wait for a correction instead, or [take the site offline](#take-the-site-offline).

The quick way, in Cloudflare ([Rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)):

1. Open **Workers & Pages** and select the site.
2. Open **Deployments**.
3. Select the three dots beside the version you want, then **Rollback**.

If `SITE_KEY` was replaced since that version, the site can't send emails or take decisions until the next deployment. Emails wait, and you can [decide in Supabase](#decide-in-supabase).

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
4. Start a deployment by hand. A new value is used only from the next deployment on. For `SUPABASE_COLLECTOR_KEY`, start a collection instead; the daily checks use the new key by themselves.

### Replace an expired token

The site stays online when a token expires. Only new deployments fail.

1. Create a new token: [step 2](#2-create-the-supabase-token) for Supabase, [step 4](#4-create-the-cloudflare-token) for Cloudflare.
2. Replace the secret `SUPABASE_ACCESS_TOKEN` or `CLOUDFLARE_API_TOKEN` with it.
3. Start a deployment by hand, and wait until it is green.
4. Delete the old token on the page where you created the new one.

Do the same at once, and delete the old token **first**, if somebody else may have seen it. The collection key doesn't expire, but the same goes for it: delete it at Supabase, then [create a new one](#1-create-the-key).

### Replace the site's key

Do this at once if somebody else may have seen `SITE_KEY`: with it they can read who sent the events that are stored, and decide on those that wait. **All links in emails you have already got stop working.**

1. Make a new key, as in [step 2 of the emails](#2-make-the-sites-key).
2. Replace the secret `SITE_KEY` with it.
3. Start a deployment by hand, and wait until it is green. From then on only the new key works.
4. For events that still wait, you get no second email. [Find them](#find-sent-events) and decide in Supabase.

### Replace the Resend key

Do this when Resend refuses the key, or when somebody else may have seen `RESEND_API_KEY`. In the second case, do point 5 **first**. The links in earlier emails keep working, and emails wait in the meantime.

1. At Resend, create a new key with **Sending access**, as in [step 1 of the emails](#1-create-the-resend-account-and-its-key), points 2 to 5.
2. [Replace the secret](#replace-a-secret) `RESEND_API_KEY` with it.
3. Start a deployment by hand, and wait until it is green.
4. Emails that waited go out by themselves, after several failures within a day.
5. Delete the old key at Resend, on the **API keys** page.

### Change the address

Do this when the address has reached people who shouldn't have it. **All old links stop working**, also links to events that you or others have shared, and those in emails.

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
