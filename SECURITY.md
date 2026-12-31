# Security

## Report a problem

Email **edward@tvangler.com** with what you found and how to repeat it. Please don't open a public issue or pull request for it, and don't look at or change other people's data. Only the live site and the main branch are covered.

## How the site is protected

**Who someone is.** There are no passwords. A name typed on a device, or a Google sign-in, becomes a session: 32 random bytes, of which the database holds only a SHA-256 hash. Google's token is checked for its signature, audience, issuer, expiry and a verified email. A Google sign-in unused for 180 days ends. Typed names are self-declared and prove nothing, so anything that matters (running a shop, a public profile, posting a flyer, the admin's tools) needs Google.

**What they may do.** Every check is on the server. The admin is a list of verified Google addresses in the environment. A list of private things (life lists, messages, photos not yet screened) is read with the owner's ID in the query itself. Names that would pass for the site's own are refused.

**Requests from other sites.** The session travels in a header that a script on our own page adds, not in a cookie, so another site can't act as a visitor.

**What a page may run.** The Content-Security-Policy allows our own files, Google sign-in and Google Analytics, and refuses scripts written into a page. Text from visitors is escaped when a page is drawn. The site can't be framed by others.

**The database.** Connections are encrypted. Every statement passes values separately from its text. Every table has row-level security on with no policies, which closes Supabase's public data API; only the server reads them.

**Abuse.** Posting, signing in, uploads and questions to the trip planner are limited by person and by connection, with daily caps for the whole site on anything that costs money. Connections are stored as keyed hashes, never as addresses. Photos have their metadata stripped on the server and are screened before they show. Three separate reports hide a post until the admin looks.

**AI.** Models get public data and the visitor's question, have no access to accounts or the database, and what they return is checked by code before it is saved.

**Secrets** are only in Vercel's environment settings. GitHub's secret scanning and push protection are on.

## What visitors should know

Names are self-declared, so anyone can type any name; a name is not proof of who someone is. Clubs are listed on the site, and anyone can read a club's calendar, threads, reports and member names (emails and Google profile details are never sent to the page), so keep anything private out of trips. A life list stays private to its owner. Only a trip's host or the club organizer can edit or delete a trip, and only the organizer can change club details or remove members (a removed device can't post again under that name, though a person can still start over with a new one). New names, new clubs, planner questions and posts are rate limited, and the trip planner has a daily cap overall. Clearing a browser's site data means a new identity, unless the person added Google, which carries the name and clubs to other devices. Members from the password days are attached to a name the first time that device opens the site.
