import type { INodeProperties, INodePropertyOptions } from "n8n-workflow";

/*
 * The node's parameters (§147.6). The lists below follow Brandiz.io's own (recipes from
 * apps/web/lib/post-kinds.ts, looks and voices from lib/look-options.ts, music and captions
 * from lib/reel-recipes.ts); a test keeps them in step. Lists of five or more are sorted by
 * name, as n8n's checks for community nodes ask.
 */

const show = (resource: string, operation: string[], more: Record<string, string[]> = {}) => ({
  show: { resource: [resource], operation, ...more },
});

const APPROVE =
  "It waits for the owner's Approve in Brandiz.io, unless the API key was made with 'Let it schedule and post for me'.";

// ── Lists ──────────────────────────────────────────────────────────────────────────────────

export const POSTER_RECIPES: INodePropertyOptions[] = [
  { name: "Customer Says", value: "testimonial", description: "A customer's own words" },
  { name: "Event", value: "event", description: "Something happening on a date" },
  { name: "Hiring", value: "hiring", description: "A job the business is hiring for" },
  { name: "Holiday", value: "holiday", description: "A greeting for a holiday or season" },
  { name: "News", value: "feature-spotlight", description: "Something new at the business" },
  { name: "Offer", value: "offer", description: "A deal, a discount or a limited-time price" },
  { name: "Product", value: "product-showcase", description: "One product or service" },
  { name: "Tip", value: "tip", description: "A useful tip for the business's customers" },
];

export const CAROUSEL_RECIPES: INodePropertyOptions[] = [
  { name: "Behind the Scenes", value: "behind-the-scenes", description: "How the work gets done" },
  { name: "How-To", value: "how-to", description: "Steps to do something" },
  { name: "List", value: "listicle", description: "A list of things, one a slide" },
  {
    name: "Menu or Prices",
    value: "menu",
    description: "What the business sells and for how much",
  },
  { name: "Myth vs Fact", value: "myth-fact", description: "A common belief and the truth" },
  { name: "Questions", value: "faq", description: "The questions people ask most" },
];

export const REEL_RECIPES: INodePropertyOptions[] = [
  { name: "Big Words", value: "kinetic-quote", description: "One line, set big and moving" },
  { name: "Explainer", value: "explainer", description: "How something works" },
  { name: "Feature", value: "feature-reel", description: "One feature, shown in use" },
  { name: "Launch", value: "launch-film", description: "Something new, announced" },
  { name: "Photo Slideshow", value: "slideshow", description: "The business's photos to music" },
  { name: "Product", value: "product-reel", description: "One product or service" },
];

export const LOOKS: INodePropertyOptions[] = [
  { name: "Liquid Glass", value: "glass", description: "Soft, glowing and modern" },
  {
    name: "Narrated Story",
    value: "dispatch",
    description: "A voice tells the story, word by word",
  },
  { name: "Paper Collage", value: "collage", description: "Cut-outs and paper textures" },
  { name: "Riso Print", value: "riso", description: "Grainy two-colour print" },
  { name: "Sketch", value: "sketch", description: "Hand-drawn, painted live" },
  { name: "Soft Brutalism", value: "brut", description: "Big type, bold blocks" },
  {
    name: "Studio Classic",
    value: "classic",
    description: "The business's homepage on a 3D laptop, with light bars",
  },
  { name: "Swiss Grid", value: "grid", description: "Clean, calm and precise" },
];

export const VOICES: INodePropertyOptions[] = [
  { name: "Asad (Urdu)", value: "ur_asad" },
  { name: "Brian (Studio Voice)", value: "el_brian" },
  { name: "Emma (UK)", value: "bf_emma" },
  { name: "Fatima (Gulf Arabic)", value: "ar_fatima" },
  { name: "George (UK)", value: "bm_george" },
  { name: "George, British (Studio Voice)", value: "el_george" },
  { name: "Hamdan (Gulf Arabic)", value: "ar_hamdan" },
  { name: "Hamed (Arabic)", value: "ar_hamed" },
  { name: "Heart (US)", value: "af_heart" },
  { name: "Jessica (Studio Voice)", value: "el_jessica" },
  { name: "Layla (Levantine Arabic)", value: "ar_layla" },
  { name: "Matilda (Studio Voice)", value: "el_matilda" },
  { name: "Michael (US)", value: "am_michael" },
  { name: "No Voice", value: "none", description: "Music only" },
  { name: "Rami (Levantine Arabic)", value: "ar_rami" },
  { name: "Salma (Egyptian Arabic)", value: "ar_salma" },
  { name: "Shakir (Egyptian Arabic)", value: "ar_shakir" },
  { name: "Uzma (Urdu)", value: "ur_uzma" },
  { name: "Zariyah (Arabic)", value: "ar_zariyah" },
];

export const MUSIC: INodePropertyOptions[] = [
  { name: "Acoustic", value: "acoustic" },
  { name: "Cinematic", value: "cinematic" },
  { name: "Desi", value: "desi" },
  { name: "Electronic", value: "electronic" },
  { name: "Playful", value: "playful" },
  { name: "Premium", value: "premium" },
  { name: "Upbeat", value: "upbeat" },
  { name: "Warm", value: "warm" },
];

export const CAPTIONS: INodePropertyOptions[] = [
  { name: "Boxed", value: "boxed", description: "Each line in a box" },
  { name: "Karaoke", value: "karaoke", description: "Each word lights up as it's said" },
  { name: "None", value: "none", description: "No captions" },
  { name: "Pop", value: "pop", description: "Each word pops in as it's said" },
];

const LENGTHS: INodePropertyOptions[] = [
  { name: "Short", value: "short", description: "About 15 seconds" },
  { name: "Standard", value: "standard", description: "20 to 35 seconds" },
  { name: "Long", value: "long", description: "About 60 seconds" },
];

export const STATES: INodePropertyOptions[] = [
  { name: "Approved", value: "approved" },
  { name: "Changes Requested", value: "changes_requested" },
  { name: "Disapproved", value: "disapproved" },
  { name: "Draft", value: "draft" },
  { name: "Failed", value: "failed" },
  { name: "Posted", value: "posted" },
  { name: "Scheduled", value: "scheduled" },
  { name: "Stopped", value: "stopped" },
  { name: "Waiting for Approval", value: "waiting_for_approval" },
];

// ── Resources and operations ───────────────────────────────────────────────────────────────

const resource: INodeProperties = {
  displayName: "Resource",
  name: "resource",
  type: "options",
  noDataExpression: true,
  options: [
    { name: "Business", value: "business" },
    { name: "Calendar", value: "calendar" },
    { name: "Channel", value: "channel" },
    { name: "Idea", value: "idea" },
    { name: "Media", value: "media" },
    { name: "Package", value: "package" },
    { name: "Post", value: "post" },
    { name: "Result", value: "results" },
    { name: "Setting", value: "settings" },
    { name: "What's Working", value: "working" },
  ],
  default: "post",
};

const operation = (
  forResource: string,
  options: INodePropertyOptions[],
  fallback: string,
): INodeProperties => ({
  displayName: "Operation",
  name: "operation",
  type: "options",
  noDataExpression: true,
  displayOptions: { show: { resource: [forResource] } },
  options,
  default: fallback,
});

const operations: INodeProperties[] = [
  operation(
    "business",
    [
      {
        name: "Get",
        value: "get",
        action: "Get business",
        description: "Retrieve the business's brief, voice, language and facts",
      },
    ],
    "get",
  ),
  operation(
    "calendar",
    [
      {
        name: "Get",
        value: "get",
        action: "Get calendar",
        description: "Retrieve what goes out when in the days ahead",
      },
    ],
    "get",
  ),
  operation(
    "channel",
    [
      {
        name: "Get Many",
        value: "getMany",
        action: "Get many channels",
        description: "Retrieve many of the social accounts connected to the business",
      },
    ],
    "getMany",
  ),
  operation(
    "idea",
    [
      {
        name: "Get Many",
        value: "getMany",
        action: "Get many ideas",
        description: "Retrieve many poster and reel ideas from the business's strategist",
      },
    ],
    "getMany",
  ),
  operation(
    "media",
    [
      {
        name: "Download",
        value: "download",
        action: "Download media",
        description: "Download a post's picture or video as a file",
      },
      {
        name: "Upload",
        value: "upload",
        action: "Upload media",
        description: "Upload a picture or video to use in a post",
      },
    ],
    "upload",
  ),
  operation(
    "package",
    [
      {
        name: "Get",
        value: "get",
        action: "Get package",
        description: "Retrieve what's left in the business's package this month",
      },
    ],
    "get",
  ),
  operation(
    "post",
    [
      {
        name: "Approve",
        value: "approve",
        action: "Approve post",
        description:
          "Approve a post waiting for approval at the channels and time it has. Needs a key made with 'Let it schedule and post for me'.",
      },
      {
        name: "Ask for Changes",
        value: "askForChanges",
        action: "Ask for changes on post",
        description: "Send a post waiting for approval back with what should change",
      },
      {
        name: "Ask the Team",
        value: "ask",
        action: "Ask the team for a post",
        description:
          "Say what a post should be about: the team writes it from the business's own facts and the designer makes it. Uses one post from the package.",
      },
      {
        name: "Create",
        value: "create",
        action: "Create post",
        description:
          "Add a new post's words for the studio. Nothing is made or spent until 'Make Poster' or 'Make Reel'.",
      },
      {
        name: "Create Own Post",
        value: "createOwn",
        action: "Create own post",
        description:
          "Post the business's own pictures or video with a caption. It waits for the owner's Approve in Brandiz.io, unless the API key was made with 'Let it schedule and post for me'.",
      },
      {
        name: "Disapprove",
        value: "disapprove",
        action: "Disapprove post",
        description:
          "Say no to a post: it comes off the calendar and is never posted. Can't be undone. Needs a key made with 'Let it schedule and post for me'.",
      },
      { name: "Get", value: "get", action: "Get post", description: "Retrieve a post" },
      {
        name: "Get Many",
        value: "getMany",
        action: "Get many posts",
        description: "Retrieve many posts, newest first",
      },
      {
        name: "Get Status",
        value: "getStatus",
        action: "Get post status",
        description: "See how the studio is coming along with a post",
      },
      {
        name: "Make Poster",
        value: "makePoster",
        action: "Make poster for post",
        description:
          "Have the studio design a post's poster or carousel. Uses one post from the package the first time.",
      },
      {
        name: "Make Reel",
        value: "makeReel",
        action: "Make reel for post",
        description:
          "Have the studio direct and render a reel post's video. Uses one reel from the package.",
      },
      {
        name: "Schedule",
        value: "schedule",
        action: "Schedule post",
        description:
          "Pick a post's channels and time. It waits for the owner's Approve in Brandiz.io, unless the API key was made with 'Let it schedule and post for me'.",
      },
      {
        name: "Stop",
        value: "stop",
        action: "Stop post",
        description: "Stop a post from going out",
      },
      {
        name: "Update",
        value: "update",
        action: "Update post",
        description: "Change a post's caption or title",
      },
    ],
    "create",
  ),
  operation(
    "results",
    [
      {
        name: "Get",
        value: "get",
        action: "Get results",
        description: "Retrieve how the business's posts did in the last 30 days",
      },
    ],
    "get",
  ),
  operation(
    "settings",
    [
      {
        name: "Get",
        value: "get",
        action: "Get settings",
        description:
          "Retrieve every setting the team follows: positioning, look, taste samples, colours, fonts, rules, voice, the creative profile and more",
      },
      {
        name: "Update",
        value: "update",
        action: "Update settings",
        description:
          "Change any settings so every post the team makes from now on follows them: send only the parts to change",
      },
    ],
    "get",
  ),
  operation(
    "working",
    [
      {
        name: "Get Many",
        value: "getMany",
        action: "Get many posts that worked",
        description:
          "Retrieve many posts that did far better than their account's usual in the business's niche this month, with why each works",
      },
      {
        name: "Make Our Version",
        value: "makeOurVersion",
        action: "Make our version of a post",
        description:
          "Have the strategist write the business's own idea built the way a post that worked works, onto its Ideas board. Uses nothing from the package.",
      },
    ],
    "getMany",
  ),
];

// ── Post fields ────────────────────────────────────────────────────────────────────────────

const postId: INodeProperties = {
  displayName: "Post ID",
  name: "postId",
  type: "string",
  required: true,
  default: "",
  displayOptions: show("post", [
    "approve",
    "askForChanges",
    "disapprove",
    "get",
    "getStatus",
    "makePoster",
    "makeReel",
    "schedule",
    "stop",
    "update",
  ]),
  description: "The post's ID, as 'Create' or 'Get Many' gives it",
};

const channels = (op: string): INodeProperties => ({
  displayName: "Channel Names or IDs",
  name: "channels",
  type: "multiOptions",
  typeOptions: { loadOptionsMethod: "getChannels" },
  default: [],
  displayOptions: show("post", [op]),
  description:
    'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
  hint: "Leave empty to post on every connected channel that can take it",
});

const at = (op: string): INodeProperties => ({
  displayName: "Time",
  name: "at",
  type: "dateTime",
  required: true,
  default: "",
  displayOptions: show("post", [op], { when: ["at"] }),
  description:
    "When it goes out, at least 5 minutes from now. A time with no time zone is read in the workflow's time zone.",
});

const createFields: INodeProperties[] = [
  {
    displayName:
      "The studio checks every word. Numbers, prices and dates must come from the business's facts (see Business → Get).",
    name: "createNotice",
    type: "notice",
    default: "",
    displayOptions: show("post", ["create"]),
  },
  {
    displayName: "Kind",
    name: "kind",
    type: "options",
    required: true,
    options: [
      { name: "Carousel", value: "carousel", description: "3 to 7 slides people swipe" },
      { name: "Poster", value: "poster", description: "One designed picture" },
      { name: "Reel", value: "reel", description: "A short video with music" },
    ],
    default: "poster",
    displayOptions: show("post", ["create"]),
    description: "What the studio makes",
  },
  {
    displayName: "Recipe",
    name: "posterRecipe",
    type: "options",
    required: true,
    options: POSTER_RECIPES,
    default: "offer",
    displayOptions: show("post", ["create"], { kind: ["poster"] }),
    description: "The kind of poster, so the studio follows its structure",
  },
  {
    displayName: "Recipe",
    name: "carouselRecipe",
    type: "options",
    required: true,
    options: CAROUSEL_RECIPES,
    default: "listicle",
    displayOptions: show("post", ["create"], { kind: ["carousel"] }),
    description: "The kind of carousel, so the studio follows its structure",
  },
  {
    displayName: "Recipe",
    name: "reelRecipe",
    type: "options",
    required: true,
    options: REEL_RECIPES,
    default: "product-reel",
    displayOptions: show("post", ["create"], { kind: ["reel"] }),
    description: "The kind of reel, so the studio follows its structure",
  },
  {
    displayName: "Title",
    name: "title",
    type: "string",
    required: true,
    default: "",
    placeholder: "e.g. Friday offer",
    displayOptions: show("post", ["create"]),
    description: "The post's name in the owner's calendar, a few words",
  },
  {
    displayName: "Slides",
    name: "slides",
    type: "fixedCollection",
    typeOptions: { multipleValues: true },
    placeholder: "Add Slide",
    default: {},
    displayOptions: show("post", ["create"]),
    description:
      "The words on the picture. A poster has one slide, a carousel 3 to 7, a reel its title and then 1 to 4 scenes.",
    options: [
      {
        displayName: "Slide",
        name: "slide",
        values: [
          {
            displayName: "Headline",
            name: "headline",
            type: "string",
            default: "",
            description: "The words set big, up to 120 characters",
          },
          {
            displayName: "Body",
            name: "body",
            type: "string",
            default: "",
            description: "The line under the headline, when there is one",
          },
        ],
      },
    ],
  },
  {
    displayName: "Caption",
    name: "caption",
    type: "string",
    typeOptions: { rows: 4 },
    required: true,
    default: "",
    displayOptions: show("post", ["create"]),
    description: "The caption posted with it, in the business's voice",
  },
  {
    displayName: "Picture Idea",
    name: "picture",
    type: "string",
    required: true,
    default: "",
    placeholder: "e.g. A plate of our biryani on a wooden table, steam rising",
    displayOptions: show("post", ["create"]),
    description: "The picture idea in one sentence, as the owner will read it",
  },
  {
    displayName: "Look",
    name: "reelLook",
    type: "options",
    required: true,
    options: LOOKS,
    default: "glass",
    displayOptions: show("post", ["create"], { kind: ["reel"] }),
    description: "How the reel looks",
  },
  {
    displayName: "Reel Options",
    name: "reelOptions",
    type: "collection",
    placeholder: "Add option",
    default: {},
    displayOptions: show("post", ["create"], { kind: ["reel"] }),
    options: [
      {
        displayName: "Captions",
        name: "captions",
        type: "boolean",
        default: true,
        description: "Whether the words said show on the reel",
      },
      {
        displayName: "Length",
        name: "length",
        type: "options",
        options: LENGTHS,
        default: "standard",
        description: "How long the reel runs",
      },
      {
        displayName: "Music",
        name: "music",
        type: "options",
        options: MUSIC,
        default: "upbeat",
        description: "How the music feels",
      },
      {
        displayName: "Voice",
        name: "voice",
        type: "boolean",
        default: true,
        description: "Whether a voice reads it, in the business's own voice",
      },
    ],
  },
  {
    displayName: "Additional Fields",
    name: "additionalFields",
    type: "collection",
    placeholder: "Add Field",
    default: {},
    displayOptions: show("post", ["create"]),
    options: [
      {
        displayName: "Why",
        name: "why",
        type: "string",
        default: "",
        description: "One short line to the owner on why this post",
      },
    ],
  },
];

// ── Ask the Team (§235): the team writes and designs a post about what it's told ─────────────

const askFields: INodeProperties[] = [
  {
    displayName:
      "The team writes the post in the business's voice from its own facts, and the designer makes it in a few minutes. It uses one post from the package and waits for the owner's Approve in Brandiz.io, like every post the team makes.",
    name: "askNotice",
    type: "notice",
    default: "",
    displayOptions: show("post", ["ask"]),
  },
  {
    displayName: "About",
    name: "about",
    type: "string",
    typeOptions: { rows: 4 },
    required: true,
    default: "",
    placeholder: "e.g. Our winter menu starts this Friday",
    displayOptions: show("post", ["ask"]),
    description:
      "What the post is about, in a few lines: an offer, news, a product or a blog post (up to 600 characters)",
  },
  {
    displayName: "Additional Fields",
    name: "additionalFields",
    type: "collection",
    placeholder: "Add Field",
    default: {},
    displayOptions: show("post", ["ask"]),
    options: [
      {
        displayName: "Carousel",
        name: "carousel",
        type: "boolean",
        default: false,
        description:
          "Whether the team makes a carousel of slides people swipe instead of one poster",
      },
      {
        displayName: "Day",
        name: "day",
        type: "dateTime",
        default: "",
        description:
          "The day the post is for. Left out, it takes the next free posting time once approved.",
      },
      {
        displayName: "Headline",
        name: "headline",
        type: "string",
        default: "",
        description: "Words the poster must say, set as typed (up to 80 characters)",
      },
      {
        displayName: "Line",
        name: "line",
        type: "string",
        default: "",
        description: "A line under the headline, set as typed (up to 160 characters)",
      },
      {
        displayName: "Photo IDs",
        name: "photoIds",
        type: "string",
        default: "",
        description:
          "Up to 3 of the business's own photos for a poster, as IDs from Media → Upload, comma-separated",
      },
    ],
  },
];

const createOwnFields: INodeProperties[] = [
  {
    displayName: `${APPROVE} It uses no post from the package.`,
    name: "createOwnNotice",
    type: "notice",
    default: "",
    displayOptions: show("post", ["createOwn"]),
  },
  {
    displayName: "Caption",
    name: "caption",
    type: "string",
    typeOptions: { rows: 4 },
    required: true,
    default: "",
    displayOptions: show("post", ["createOwn"]),
    description: "The caption posted with the pictures or video",
  },
  {
    displayName: "Media Source",
    name: "mediaSource",
    type: "options",
    options: [
      {
        name: "Files From Input",
        value: "binary",
        description: "Upload the input item's files first",
      },
      {
        name: "Media IDs",
        value: "ids",
        description: "Use files already uploaded with Media → Upload",
      },
    ],
    default: "binary",
    displayOptions: show("post", ["createOwn"]),
    description: "Where the pictures or video come from",
  },
  {
    displayName: "Input Binary Fields",
    name: "binaryPropertyName",
    type: "string",
    required: true,
    default: "data",
    placeholder: "e.g. data, data_1",
    displayOptions: show("post", ["createOwn"], { mediaSource: ["binary"] }),
    description:
      "The input item's binary fields with the pictures or video, comma-separated: one video, or 1 to 10 pictures",
  },
  {
    displayName: "Media IDs",
    name: "mediaIds",
    type: "string",
    required: true,
    default: "",
    displayOptions: show("post", ["createOwn"], { mediaSource: ["ids"] }),
    description:
      "IDs from Media → Upload, comma-separated: one video, or 1 to 10 pictures in the order they show",
  },
  channels("createOwn"),
  {
    displayName: "When",
    name: "when",
    type: "options",
    options: [
      {
        name: "Next Free Posting Time",
        value: "queue",
        description: "The next free time on the business's posting schedule",
      },
      { name: "Now", value: "now", description: "As soon as it's approved" },
      { name: "At a Set Time", value: "at", description: "At the time you pick" },
      { name: "Keep as Draft", value: "draft", description: "Don't plan it yet" },
    ],
    default: "queue",
    displayOptions: show("post", ["createOwn"]),
    description: "When it goes out",
  },
  at("createOwn"),
  {
    displayName: "Additional Fields",
    name: "additionalFields",
    type: "collection",
    placeholder: "Add Field",
    default: {},
    displayOptions: show("post", ["createOwn"]),
    options: [
      {
        displayName: "First Comment",
        name: "firstComment",
        type: "string",
        default: "",
        description: "A comment posted under it straight after, where the channel allows",
      },
      {
        displayName: "Title",
        name: "title",
        type: "string",
        default: "",
        description: "The post's name in the owner's calendar",
      },
    ],
  },
];

const getManyFields: INodeProperties[] = [
  {
    displayName: "Limit",
    name: "limit",
    type: "number",
    typeOptions: { minValue: 1 },
    default: 50,
    displayOptions: show("post", ["getMany"]),
    description: "Max number of results to return",
    hint: "Brandiz.io returns at most 50 posts at a time",
  },
  {
    displayName: "Filters",
    name: "filters",
    type: "collection",
    placeholder: "Add Filter",
    default: {},
    displayOptions: show("post", ["getMany"]),
    options: [
      {
        displayName: "State",
        name: "state",
        type: "options",
        options: STATES,
        default: "waiting_for_approval",
        description: "Only posts in this state",
      },
    ],
  },
];

const makeReelFields: INodeProperties[] = [
  {
    displayName: "Options",
    name: "options",
    type: "collection",
    placeholder: "Add option",
    default: {},
    displayOptions: show("post", ["makeReel"]),
    options: [
      {
        displayName: "Captions",
        name: "captions",
        type: "options",
        options: CAPTIONS,
        default: "boxed",
        description: "How the words said show on the reel",
      },
      {
        displayName: "Length",
        name: "length",
        type: "options",
        options: LENGTHS,
        default: "standard",
        description: "How long the reel runs",
      },
      {
        displayName: "Look",
        name: "look",
        type: "options",
        options: LOOKS,
        default: "glass",
        description: "How the reel looks. Left out, the studio picks.",
      },
      {
        displayName: "Music",
        name: "music",
        type: "options",
        options: MUSIC,
        default: "upbeat",
        description: "How the music feels",
      },
      {
        displayName: "Voice",
        name: "voice",
        type: "options",
        options: VOICES,
        default: "el_matilda",
        description: "Who reads it, or No Voice for music only",
      },
    ],
  },
];

const scheduleFields: INodeProperties[] = [
  {
    displayName: APPROVE,
    name: "scheduleNotice",
    type: "notice",
    default: "",
    displayOptions: show("post", ["schedule"]),
  },
  channels("schedule"),
  {
    displayName: "When",
    name: "when",
    type: "options",
    options: [
      {
        name: "Next Free Posting Time",
        value: "queue",
        description: "The next free time on the business's posting schedule",
      },
      { name: "Now", value: "now", description: "As soon as it's approved" },
      { name: "At a Set Time", value: "at", description: "At the time you pick" },
    ],
    default: "queue",
    displayOptions: show("post", ["schedule"]),
    description: "When it goes out",
  },
  at("schedule"),
];

const updateFields: INodeProperties[] = [
  {
    displayName: "Update Fields",
    name: "updateFields",
    type: "collection",
    placeholder: "Add Field",
    default: {},
    displayOptions: show("post", ["update"]),
    options: [
      {
        displayName: "Caption",
        name: "caption",
        type: "string",
        typeOptions: { rows: 4 },
        default: "",
        description: "The new caption",
      },
      {
        displayName: "Title",
        name: "title",
        type: "string",
        default: "",
        description: "The post's new name in the owner's calendar",
      },
    ],
  },
];

// ── Decision fields (§149): a client portal's Approve, Ask for Changes and Disapprove ───────

const DECISIONS = ["approve", "askForChanges", "disapprove"];

const decisionFields: INodeProperties[] = [
  {
    displayName: "Note",
    name: "note",
    type: "string",
    typeOptions: { rows: 3 },
    required: true,
    default: "",
    displayOptions: show("post", ["askForChanges"]),
    description: "What should change, in the person's words",
  },
  {
    displayName: "Options",
    name: "decisionOptions",
    type: "collection",
    placeholder: "Add Option",
    default: {},
    displayOptions: show("post", DECISIONS),
    options: [
      {
        displayName: "Decided By",
        name: "by",
        type: "string",
        default: "",
        description:
          "Who decided (say, a client in your portal), shown in the business's activity list",
      },
      {
        displayName: "Reason",
        name: "reason",
        type: "string",
        default: "",
        description: "Why it was disapproved (Disapprove only)",
      },
      {
        displayName: "Version Seen",
        name: "version",
        type: "number",
        typeOptions: { minValue: 1 },
        default: 1,
        description:
          "The post's version the person looked at ('version' from Get). Left out: the post's version now. A newer version than this is refused.",
      },
    ],
  },
];

// ── Media fields ───────────────────────────────────────────────────────────────────────────

const mediaFields: INodeProperties[] = [
  {
    displayName: "Source",
    name: "source",
    type: "options",
    options: [
      { name: "Binary File", value: "binary", description: "A file from the input item" },
      { name: "URL", value: "url", description: "A public link Brandiz.io fetches, up to 100 MB" },
    ],
    default: "binary",
    displayOptions: show("media", ["upload"]),
    description: "Where the file comes from",
  },
  {
    displayName: "Input Binary Field",
    name: "binaryPropertyName",
    type: "string",
    required: true,
    default: "data",
    displayOptions: show("media", ["upload"], { source: ["binary"] }),
    hint: "The name of the input binary field with the picture or video",
  },
  {
    displayName: "File URL",
    name: "url",
    type: "string",
    required: true,
    default: "",
    placeholder: "e.g. https://example.com/photo.jpg",
    displayOptions: show("media", ["upload"], { source: ["url"] }),
    description: "A public link to the picture or video",
  },
  {
    displayName: "Media ID",
    name: "mediaId",
    type: "string",
    required: true,
    default: "",
    displayOptions: show("media", ["download"]),
    description: "The ID (or URL) from a post's 'media' list",
  },
  {
    displayName: "Put Output File in Field",
    name: "binaryPropertyName",
    type: "string",
    required: true,
    default: "data",
    displayOptions: show("media", ["download"]),
    hint: "The name of the output binary field to put the file in",
  },
];

// ── What's working (§154) ──────────────────────────────────────────────────────────────────

const workingFields: INodeProperties[] = [
  {
    displayName:
      "The idea lands on the business's Ideas board, in its own offer and words, never the post's. Make it a post there, or with Post → Create. Five a day.",
    name: "workingNotice",
    type: "notice",
    default: "",
    displayOptions: show("working", ["makeOurVersion"]),
  },
  {
    displayName: "Working Post ID",
    name: "workingPostId",
    type: "string",
    required: true,
    default: "",
    displayOptions: show("working", ["makeOurVersion"]),
    description: "The post's ID, as What's Working → Get Many gives it",
  },
];

// ── Calendar ───────────────────────────────────────────────────────────────────────────────

const calendarFields: INodeProperties[] = [
  {
    displayName: "Days",
    name: "days",
    type: "number",
    typeOptions: { minValue: 1, maxValue: 60 },
    default: 14,
    displayOptions: show("calendar", ["get"]),
    description: "How many days ahead to look, up to 60",
  },
];

const settingsFields: INodeProperties[] = [
  {
    displayName: "Include Guide",
    name: "guide",
    type: "boolean",
    default: false,
    displayOptions: show("settings", ["get"]),
    description: "Whether to also return the creative profile's whole shape (its JSON schema)",
  },
  {
    displayName: "Changes (JSON)",
    name: "changes",
    type: "json",
    default: '{\n  "look": { "notes": "More white space; no gradients" }\n}',
    required: true,
    displayOptions: show("settings", ["update"]),
    description:
      "Only the parts to change, such as look, taste_samples, brief, colours, fonts, team, rules, voice, language, profile or posting_days. Get settings with Include Guide for every part and value.",
  },
];

export const properties: INodeProperties[] = [
  resource,
  ...operations,
  postId,
  ...askFields,
  ...createFields,
  ...createOwnFields,
  ...getManyFields,
  ...makeReelFields,
  ...scheduleFields,
  ...updateFields,
  ...decisionFields,
  ...mediaFields,
  ...calendarFields,
  ...workingFields,
  ...settingsFields,
];
