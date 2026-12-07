# n8n-nodes-brandiz

The [Brandiz.io](https://www.brandiz.io) node for [n8n](https://n8n.io). Brandiz.io is a business's own social media studio: it reads the business's website and makes on-brand posters and reels from it, checks every word, and schedules them on the business's connected channels.

With this node a workflow (or n8n's AI Agent) can:

- read the business: its brief, voice, language and facts, the strategist's ideas, the calendar, the package and the results;
- see what's working in the business's niche, and have the strategist write the business's own version of a post that worked;
- add a post's words and have the studio design the poster or make the reel;
- upload pictures and video, and post the business's own files with a caption;
- schedule a post on its channels (next free time, now, or a set time) and stop it;
- pass on a reviewer's decision (say, a client in your portal): approve, ask for changes with a note, or disapprove, on the version they saw, with who decided.

Posts wait for the owner's **Approve** in Brandiz.io, unless the API key was made with **Let it schedule and post for me** (which also lets it approve and disapprove).

## Install

It needs n8n 1.85 or later. In n8n, go to **Settings → Community nodes → Install**, type `n8n-nodes-brandiz` and install it. See n8n's guide to [installing community nodes](https://docs.n8n.io/integrations/community-nodes/installation/) for other ways.

## Connect your business

1. In Brandiz.io, open **Connect AI** (in the sidebar) and tap **Make an API key**.
2. Give it a name (for example "n8n"). Tick **Let it schedule and post for me** only if posts from n8n may go out without your Approve.
3. Copy the key. It starts with `bzapi_` and is shown once.
4. In n8n, add a **Brandiz API** credential and paste the key into **API Key**. Leave **Base URL** as `https://www.brandiz.io`.

n8n checks the key when you save the credential. You can disconnect the key in Brandiz.io at any time; it stops working at once.

## What it does

| Resource       | Operation        | What it does                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Post           | Ask the Team     | Says what a post should be about (up to 600 characters; optionally a carousel, the day it is for, a headline and a line set as typed, and up to 3 of the business's own photos by media ID). The team writes the post from the business's own facts and the designer makes it, from one post of the package. It waits for the owner's Approve in Brandiz.io, like every post the team makes. |
| Post           | Create           | Adds a new post's words (kind, recipe, title, slides, caption, picture idea; a reel's look, length, voice, music and captions). Nothing is made or spent yet.                                                                                                                                                                                                                                |
| Post           | Create Own Post  | Posts the business's own pictures or video with a caption: files from the input item (uploaded first) or media IDs, the channels, when, a first comment and a title. Uses no post from the package.                                                                                                                                                                                          |
| Post           | Get              | One post.                                                                                                                                                                                                                                                                                                                                                                                    |
| Post           | Get Many         | Posts, newest first, filtered by state (one item per post).                                                                                                                                                                                                                                                                                                                                  |
| Post           | Update           | Changes a post's caption or title.                                                                                                                                                                                                                                                                                                                                                           |
| Post           | Make Poster      | Has the studio design the post's poster or carousel. Uses one post from the package the first time.                                                                                                                                                                                                                                                                                          |
| Post           | Make Reel        | Has the studio direct and render the reel (look, length, voice, music, captions). Uses one reel from the package.                                                                                                                                                                                                                                                                            |
| Post           | Get Status       | How the studio is coming along: `being_made`, the steps so far and the last one.                                                                                                                                                                                                                                                                                                             |
| Post           | Schedule         | Picks the channels (empty: every connected channel that can take it) and when: the next free posting time, now, or a set time at least 5 minutes ahead.                                                                                                                                                                                                                                      |
| Post           | Stop             | Stops a post from going out.                                                                                                                                                                                                                                                                                                                                                                 |
| Post           | Approve          | Approves a post waiting for approval at the channels and time it has, on the version the person saw. Needs a key made with **Let it schedule and post for me**.                                                                                                                                                                                                                              |
| Post           | Ask for Changes  | Sends a post waiting for approval back with what should change.                                                                                                                                                                                                                                                                                                                              |
| Post           | Disapprove       | Says no to a post: it comes off the calendar and is never posted. It can't be undone. Needs a key made with **Let it schedule and post for me**.                                                                                                                                                                                                                                             |
| Media          | Upload           | Uploads a picture or video from the input item's binary field, or from a public link (Brandiz.io fetches it, up to 100 MB).                                                                                                                                                                                                                                                                  |
| Media          | Download         | Downloads a post's picture or video into a binary field.                                                                                                                                                                                                                                                                                                                                     |
| Channel        | Get Many         | The connected social accounts (one item per channel).                                                                                                                                                                                                                                                                                                                                        |
| Business       | Get              | The business's name, website, language, brief and facts.                                                                                                                                                                                                                                                                                                                                     |
| Calendar       | Get              | What goes out when, for the days ahead (up to 60).                                                                                                                                                                                                                                                                                                                                           |
| Package        | Get              | What's used and what's left this month.                                                                                                                                                                                                                                                                                                                                                      |
| Result         | Get              | How the posts did in the last 30 days: reach, likes, comments, engagement and the top posts (each with `times_usual` when it did far better than the account's usual).                                                                                                                                                                                                                       |
| Setting        | Get              | Every setting the team follows: positioning, look, taste samples, colours, fonts, rules, voice, the creative profile and more (with **Include Guide**, the creative profile's whole shape).                                                                                                                                                                                                  |
| Setting        | Update           | Changes any settings, as JSON with only the parts to change. Brandiz.io says which it saved and which it didn't, and why.                                                                                                                                                                                                                                                                    |
| Idea           | Get Many         | The strategist's poster and reel ideas (one item per idea).                                                                                                                                                                                                                                                                                                                                  |
| What's Working | Get Many         | Posts that did far better than their account's usual in the business's niche this month (one item per post): the account, the network, the link, `times_usual`, likes, comments, views, why it works and the move behind it, with `niche` and `more_with_a_package`.                                                                                                                         |
| What's Working | Make Our Version | The strategist writes the business's own idea built the way that post works (its own offer and words, never the post's) onto its Ideas board. Uses nothing from the package; five a day.                                                                                                                                                                                                     |

Every post operation outputs the post's own fields (`id`, `title`, `kind`, `state`, `caption`, `slides`, `media`, `schedule`, `being_made` and more) with anything the answer adds, such as `message` or `approved`.

### Files

- Files up to 4 MB go through Brandiz.io's server. Bigger files go straight to Brandiz.io's storage with a one-time link, then Brandiz.io checks them.
- An own post takes one video, or 1 to 10 pictures.
- **Media → Download** takes a media `id`, or the `url` from a post's `media` list.

### A typical workflow

The shortest way: **Brandiz → Post → Ask the Team** with a few lines about the post (a new blog post, a product, an offer). The team writes it and designs it; it then waits for the owner's Approve in Brandiz.io.

To write the words yourself:

1. **Brandiz → Business → Get**, so the words use the business's own facts.
2. **Brandiz → Post → Create** with the post's words.
3. **Brandiz → Post → Make Poster** with `{{ $json.id }}`.
4. **Wait** a few minutes, then **Brandiz → Post → Get Status** until `being_made` is false.
5. **Brandiz → Post → Schedule** on the next free posting time.

The studio checks every word: numbers, prices and dates must come from the business's facts.

## Use it as a tool for n8n's AI Agent

The node can be used as a tool: add an **AI Agent** node, then add **Brandiz** under its tools and let the model define the parameters it needs. For a post's **Slides**, the model can give one JSON list of `{ headline, body }`. A good instruction for the agent:

> Read the business first (Business → Get). Use only its facts for numbers, prices and dates. After Make Poster or Make Reel, check Get Status before you schedule. Tell the owner the post waits for their Approve in Brandiz.io unless it was scheduled.

On a self-hosted n8n, community nodes may show up as AI Agent tools only when n8n runs with `N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE=true`.

## When something goes wrong

The node shows Brandiz.io's own message and what to do next. Turn on **Continue On Fail** to get the message as an item (`error`, `description`, `code`, `httpCode`) and carry on with the next items.

- `unauthorized`: the key was disconnected or mistyped. Make a new one in Brandiz.io.
- `limit`: this month's package is used up.
- `not_ready`: the studio is still making the post. Check **Get Status** and try again.
- `rate_limited`: each key may make 120 requests a minute. Wait and try again.

## Links

- [Brandiz.io API reference](https://www.brandiz.io/developers)
- [Brandiz.io and n8n](https://www.brandiz.io/agents/n8n)
- [n8n community nodes](https://docs.n8n.io/integrations/community-nodes/)

## Version history

- 0.2.3: errors are n8n's own (`NodeApiError` with the HTTP status, `NodeOperationError` for a parameter to fix), so n8n shows them with their item; inputs and outputs use `NodeConnectionTypes`, the icon has light and dark versions, and the node sits under Marketing & Content. Continue On Fail gives the same item as before. It needs n8n 1.85 or later, the first with `NodeConnectionTypes`.
- 0.2.2: the node's source sits where n8n's verification looks for it (`credentials/` and `nodes/` at the root); nothing changes in n8n.
- 0.2.1: the package names its author's email, which n8n reads for its verified community nodes.
- 0.2.0: **Post → Ask the Team**: the team writes and designs a post about what you tell it. **Setting → Get** and **Update**: every setting the team follows.
- 0.1.1: published from its own GitHub repo with provenance; API keys are made under Connect AI.
- 0.1.0: first release.

## License

[MIT](LICENSE)
