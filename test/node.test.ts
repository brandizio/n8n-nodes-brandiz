import { NodeApiError, NodeOperationError } from "n8n-workflow";
import { describe, expect, it } from "vitest";
import { Brandiz } from "../nodes/Brandiz/Brandiz.node";
import { THROUGH_SERVER } from "../nodes/Brandiz/transport";
import { bodyOf, fakeContext, SECRET_KEY, type FakeOptions } from "./fake";

/**
 * The Brandiz node against the §147 API contract: every operation's method, path, query and
 * body, uploads big and small, files out as binary, errors in n8n's shape, and the API key never
 * touched by the node's own code.
 */

const API = "https://www.brandiz.io/api/v1";

const POST = {
  id: "p_1",
  title: "Friday offer",
  kind: "poster",
  state: "draft",
  version: 1,
  caption: "Half off on Friday.",
  slides: [{ headline: "Half off" }],
  media: [],
  schedule: [],
  made_by_studio: false,
  being_made: false,
  updated_at: "2026-11-09T10:00:00.000Z",
};

async function run(o: FakeOptions) {
  const fake = fakeContext(o);
  const [out] = await new Brandiz().execute.call(fake.ctx);
  return { ...fake, out: out ?? [] };
}

describe("reads", () => {
  it("gets the business with the credential's key, one item", async () => {
    const business = { name: "Gul Honey", website: "https://gulhoney.pk", language: "en" };
    const { calls, out } = await run({
      params: { resource: "business", operation: "get" },
      routes: { "GET /api/v1/business": { body: business } },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      credential: "brandizApi",
      method: "GET",
      url: `${API}/business`,
    });
    expect(calls[0]!.options).toMatchObject({
      returnFullResponse: true,
      ignoreHttpStatusErrors: true,
    });
    expect(calls[0]!.options.headers?.["user-agent"]).toBe("n8n-nodes-brandiz/0.2.3");
    expect(out).toEqual([{ json: business, pairedItem: { item: 0 } }]);
  });

  it("reads the Base URL with or without a trailing slash or /api/v1", async () => {
    for (const baseUrl of [
      "https://staging.brandiz.test/",
      "https://staging.brandiz.test/api/v1/",
    ]) {
      const { calls } = await run({
        params: { resource: "package", operation: "get" },
        credentials: { baseUrl },
      });
      expect(calls[0]!.url).toBe("https://staging.brandiz.test/api/v1/package");
    }
  });

  it("refuses a Base URL that isn't a web address", async () => {
    await expect(
      run({
        params: { resource: "package", operation: "get" },
        credentials: { baseUrl: "ftp://x" },
      }),
    ).rejects.toThrow("'Base URL' in the Brandiz credential must start with https://");
  });

  it("gives one item per channel and per idea", async () => {
    const channels = [
      { id: "c_ig", platform: "instagram", handle: "@gulhoney", label: "Gul Honey" },
      { id: "c_fb", platform: "facebook", handle: "gulhoney", label: "Gul Honey" },
    ];
    const ch = await run({
      params: { resource: "channel", operation: "getMany" },
      routes: { "GET /api/v1/channels": { body: { channels } } },
    });
    expect(ch.out.map((x) => x.json)).toEqual(channels);
    expect(ch.out.map((x) => x.pairedItem)).toEqual([{ item: 0 }, { item: 0 }]);

    const ideas = await run({
      params: { resource: "idea", operation: "getMany" },
      routes: {
        "GET /api/v1/ideas": {
          body: {
            posters: [{ angle: "Raw honey", recipe: "offer", hook: "h", picture: "p", why: "w" }],
            reels: [
              { title: "How we harvest", recipe: "explainer", hook: "h", beats: ["a"], why: "w" },
            ],
          },
        },
      },
    });
    expect(ideas.out.map((x) => [x.json.kind, x.json.recipe])).toEqual([
      ["poster", "offer"],
      ["reel", "explainer"],
    ]);
  });

  it("asks the calendar for the days picked (1 to 60) and results with no query", async () => {
    const cal = await run({
      params: [
        { resource: "calendar", operation: "get", days: 30 },
        { resource: "calendar", operation: "get", days: 400 },
      ],
      routes: { "GET /api/v1/calendar": { body: { channels: [], upcoming: [] } } },
    });
    expect(cal.calls.map((c) => c.options.qs)).toEqual([{ days: 30 }, { days: 60 }]);
    expect(cal.out).toHaveLength(2);

    const results = { state: "ready", days: 30, posted: 4, coming: 2, tiles: [], top: [] };
    const res = await run({
      params: { resource: "results", operation: "get" },
      routes: { "GET /api/v1/results": { body: results } },
    });
    expect(res.calls[0]!.options.qs).toBeUndefined();
    expect(res.out[0]!.json).toEqual(results);
  });

  it("reads every setting, with the guide when asked, and changes only the parts given (§178)", async () => {
    const got = await run({
      params: [
        { resource: "settings", operation: "get" },
        { resource: "settings", operation: "get", guide: true },
      ],
      routes: { "GET /api/v1/settings": { body: { look: { notes: "" } } } },
    });
    expect(got.calls.map((c) => c.options.qs)).toEqual([undefined, { guide: "1" }]);
    expect(got.out[0]!.json).toEqual({ look: { notes: "" } });

    const answer = { changed: [{ part: "look", said: "Saved." }], refused: [], settings: {} };
    const changed = await run({
      params: {
        resource: "settings",
        operation: "update",
        changes: '{"look": {"notes": "More white space"}}',
      },
      routes: { "PATCH /api/v1/settings": { body: answer } },
    });
    expect(changed.calls[0]!.options.method).toBe("PATCH");
    expect(bodyOf(changed.calls[0]!)).toEqual({ look: { notes: "More white space" } });
    expect(changed.out[0]!.json).toEqual(answer);

    for (const changes of ["{not json", "{}", "[]"])
      await expect(
        run({ params: { resource: "settings", operation: "update", changes } }),
      ).rejects.toThrow(/'Changes' (isn't valid JSON|is empty)/);
  });

  it("gets posts: one, many (filtered, at most 50) and a post's status", async () => {
    const one = await run({
      params: { resource: "post", operation: "get", postId: " p/1 " },
      routes: { "GET /api/v1/posts/p%2F1": { body: { post: POST } } },
    });
    expect(one.calls[0]!.url).toBe(`${API}/posts/p%2F1`);
    expect(one.out[0]!.json).toEqual(POST);

    const many = await run({
      params: {
        resource: "post",
        operation: "getMany",
        limit: 500,
        filters: { state: "scheduled" },
      },
      routes: { "GET /api/v1/posts": { body: { posts: [POST, { ...POST, id: "p_2" }] } } },
    });
    expect(many.calls[0]!.options.qs).toEqual({ limit: 50, state: "scheduled" });
    expect(many.out.map((x) => x.json.id)).toEqual(["p_1", "p_2"]);

    const status = await run({
      params: { resource: "post", operation: "getStatus", postId: "p_1" },
      routes: {
        "GET /api/v1/posts/p_1/status": {
          body: {
            post: { ...POST, being_made: true },
            working: true,
            steps: 3,
            last_step: "Drawing",
            started_at: null,
          },
        },
      },
    });
    expect(status.out[0]!.json).toMatchObject({
      id: "p_1",
      being_made: true,
      working: true,
      steps: 3,
      last_step: "Drawing",
    });
  });
});

describe("posts", () => {
  it("creates a poster's words for the studio", async () => {
    const { calls, out } = await run({
      params: {
        resource: "post",
        operation: "create",
        kind: "poster",
        posterRecipe: "offer",
        title: " Friday offer ",
        slides: { slide: [{ headline: "Half off", body: "" }] },
        caption: "Half off on Friday.",
        picture: "A jar of honey in the sun",
        additionalFields: { why: "Fridays sell" },
      },
      routes: {
        "POST /api/v1/posts": { status: 201, body: { post: POST, next: "Make Poster next." } },
      },
    });
    expect(calls[0]!.options.headers?.["content-type"]).toBe("application/json");
    expect(bodyOf(calls[0])).toEqual({
      kind: "poster",
      recipe: "offer",
      title: "Friday offer",
      slides: [{ headline: "Half off" }],
      caption: "Half off on Friday.",
      picture: "A jar of honey in the sun",
      why: "Fridays sell",
    });
    expect(out[0]!.json).toEqual({ ...POST, next: "Make Poster next." });
  });

  it("creates a carousel with its own recipe, and a reel with its look and options", async () => {
    const carousel = await run({
      params: {
        resource: "post",
        operation: "create",
        kind: "carousel",
        carouselRecipe: "how-to",
        title: "Order a cake",
        slides: {
          slide: [{ headline: "One" }, { headline: "Two", body: "More" }, { headline: "Three" }],
        },
        caption: "c",
        picture: "p",
      },
      routes: { "POST /api/v1/posts": { status: 201, body: { post: POST, next: "" } } },
    });
    expect(bodyOf(carousel.calls[0])).toMatchObject({
      kind: "carousel",
      recipe: "how-to",
      slides: [{ headline: "One" }, { headline: "Two", body: "More" }, { headline: "Three" }],
    });

    const reel = await run({
      params: {
        resource: "post",
        operation: "create",
        kind: "reel",
        reelRecipe: "explainer",
        title: "How it works",
        slides: { slide: [{ headline: "How it works" }, { headline: "Pick" }] },
        caption: "c",
        picture: "p",
        reelLook: "riso",
        reelOptions: { length: "short", voice: false, music: "warm", captions: true },
      },
      routes: { "POST /api/v1/posts": { status: 201, body: { post: POST, next: "" } } },
    });
    expect(bodyOf(reel.calls[0])).toMatchObject({
      kind: "reel",
      recipe: "explainer",
      reel: { look: "riso", length: "short", voice: false, music: "warm", captions: true },
    });
  });

  it("takes the slides as a list or as JSON from one expression, as an AI Agent gives them", async () => {
    const base = {
      resource: "post",
      operation: "create",
      kind: "carousel",
      carouselRecipe: "faq",
      title: "t",
      caption: "c",
      picture: "p",
    };
    const routes = { "POST /api/v1/posts": { status: 201, body: { post: POST, next: "" } } };
    const { calls } = await run({
      params: [
        { ...base, slides: [{ headline: "Q1", body: "A1" }, { headline: "Q2" }] },
        { ...base, slides: '[{"headline":"Q1","body":"A1"},{"headline":"Q2","body":""}]' },
      ],
      routes,
    });
    const want = [{ headline: "Q1", body: "A1" }, { headline: "Q2" }];
    expect(calls.map((c) => (bodyOf(c) as { slides: unknown }).slides)).toEqual([want, want]);
    await expect(run({ params: { ...base, slides: "Q1, Q2" }, routes })).rejects.toThrow(
      "'Slides' isn't a list of slides",
    );
  });

  it("refuses a post with no slides, or a slide with no headline, before calling", async () => {
    const base = {
      resource: "post",
      operation: "create",
      kind: "poster",
      posterRecipe: "offer",
      title: "t",
      caption: "c",
      picture: "p",
    };
    await expect(run({ params: { ...base, slides: {} } })).rejects.toThrow("'Slides' is empty");
    await expect(
      run({
        params: { ...base, slides: { slide: [{ headline: "A" }, { headline: " ", body: "b" }] } },
      }),
    ).rejects.toThrow("Slide 2 has no 'Headline'");
  });

  it("updates only the fields given, and refuses an empty update", async () => {
    const { calls } = await run({
      params: {
        resource: "post",
        operation: "update",
        postId: "p_1",
        updateFields: { caption: "New words", title: "" },
      },
      routes: { "PATCH /api/v1/posts/p_1": { body: { post: POST } } },
    });
    expect(calls[0]!.method).toBe("PATCH");
    expect(bodyOf(calls[0])).toEqual({ caption: "New words" });
    await expect(
      run({ params: { resource: "post", operation: "update", postId: "p_1", updateFields: {} } }),
    ).rejects.toThrow("There's nothing to change");
  });

  it("has the studio make the poster and the reel", async () => {
    const poster = await run({
      params: { resource: "post", operation: "makePoster", postId: "p_1" },
      routes: {
        "POST /api/v1/posts/p_1/poster": {
          status: 202,
          body: { post: POST, message: "Designing." },
        },
      },
    });
    expect(poster.calls[0]!.url).toBe(`${API}/posts/p_1/poster`);
    expect(poster.out[0]!.json.message).toBe("Designing.");

    const reel = await run({
      params: {
        resource: "post",
        operation: "makeReel",
        postId: "p_1",
        options: {
          look: "brut",
          length: "long",
          voice: "none",
          music: "desi",
          captions: "karaoke",
        },
      },
      routes: {
        "POST /api/v1/posts/p_1/reel": { status: 202, body: { post: POST, message: "Rendering." } },
      },
    });
    expect(bodyOf(reel.calls[0])).toEqual({
      look: "brut",
      length: "long",
      voice: "none",
      music: "desi",
      captions: "karaoke",
    });

    const plain = await run({
      params: { resource: "post", operation: "makeReel", postId: "p_1", options: {} },
      routes: { "POST /api/v1/posts/p_1/reel": { status: 202, body: { post: POST, message: "" } } },
    });
    expect(bodyOf(plain.calls[0])).toEqual({});
  });

  it("schedules on the queue, now, or at a time read in the workflow's time zone", async () => {
    const answer = {
      post: POST,
      approved: false,
      scheduled: [{ channel_id: "c_ig", at: "2026-11-10T13:00:00.000Z" }],
      message: "It goes out once the owner approves it.",
    };
    const { calls, out } = await run({
      params: [
        { resource: "post", operation: "schedule", postId: "p_1", when: "queue", channels: [] },
        { resource: "post", operation: "schedule", postId: "p_1", when: "now", channels: ["c_ig"] },
        {
          resource: "post",
          operation: "schedule",
          postId: "p_1",
          when: "at",
          at: "2026-11-10T18:00:00",
          channels: ["c_ig", "c_fb"],
        },
        {
          resource: "post",
          operation: "schedule",
          postId: "p_1",
          when: "at",
          at: "2026-11-10T18:00:00+01:00",
        },
        // A time put straight into 'When' by an expression or an AI Agent.
        { resource: "post", operation: "schedule", postId: "p_1", when: "2026-11-10 20:00" },
      ],
      timezone: "Asia/Karachi",
      routes: { "POST /api/v1/posts/p_1/schedule": { body: answer } },
    });
    expect(calls.map(bodyOf)).toEqual([
      { when: "queue" },
      { when: "now", channels: ["c_ig"] },
      { when: "2026-11-10T13:00:00.000Z", channels: ["c_ig", "c_fb"] },
      { when: "2026-11-10T17:00:00.000Z" },
      { when: "2026-11-10T15:00:00.000Z" },
    ]);
    expect(out[0]!.json).toMatchObject({ id: "p_1", approved: false, message: answer.message });
  });

  it("refuses a time that isn't one", async () => {
    await expect(
      run({
        params: {
          resource: "post",
          operation: "schedule",
          postId: "p_1",
          when: "at",
          at: "next Friday",
        },
      }),
    ).rejects.toThrow("'Time' isn't a date and time");
  });

  it("stops a post", async () => {
    const { calls, out } = await run({
      params: { resource: "post", operation: "stop", postId: "p_1" },
      routes: {
        "POST /api/v1/posts/p_1/stop": {
          body: { post: { ...POST, state: "stopped" }, message: "Stopped." },
        },
      },
    });
    expect(calls[0]!.method).toBe("POST");
    expect(out[0]!.json).toMatchObject({ state: "stopped", message: "Stopped." });
  });

  it("approves, sends back and disapproves the version seen, naming who decided (§149)", async () => {
    const yes = await run({
      params: {
        resource: "post",
        operation: "approve",
        postId: "p_1",
        decisionOptions: { version: 2, by: "Anastasia (Strategex)" },
      },
      routes: {
        "POST /api/v1/posts/p_1/approve": {
          body: { post: { ...POST, state: "scheduled" }, approved: true, message: "Approved." },
        },
      },
    });
    expect(yes.calls[0]!.options.body).toEqual({ version: 2, by: "Anastasia (Strategex)" });
    expect(yes.out[0]!.json).toMatchObject({ state: "scheduled", approved: true });

    // No version given: the post's version now, read first.
    const back = await run({
      params: { resource: "post", operation: "askForChanges", postId: "p_1", note: "Brighter." },
      routes: {
        "GET /api/v1/posts/p_1": { body: { post: { ...POST, version: 3 } } },
        "POST /api/v1/posts/p_1/changes": {
          body: { post: { ...POST, state: "changes_requested" }, message: "Sent back." },
        },
      },
    });
    expect(back.calls.map((c) => c.method)).toEqual(["GET", "POST"]);
    expect(back.calls[1]!.options.body).toEqual({ version: 3, note: "Brighter." });

    const no = await run({
      params: {
        resource: "post",
        operation: "disapprove",
        postId: "p_1",
        decisionOptions: { version: 1, reason: "Off season." },
      },
      routes: {
        "POST /api/v1/posts/p_1/disapprove": {
          body: { post: { ...POST, state: "disapproved" }, message: "Disapproved." },
        },
      },
    });
    expect(no.calls[0]!.options.body).toEqual({ version: 1, reason: "Off season." });
    expect(no.out[0]!.json).toMatchObject({ state: "disapproved" });

    await expect(
      run({ params: { resource: "post", operation: "askForChanges", postId: "p_1", note: " " } }),
    ).rejects.toThrow("'Note' is empty");
  });

  it("asks the team for a post about what it's told, with its options (§235)", async () => {
    const answer = {
      post: { ...POST, state: "waiting_for_approval", made_by_studio: true },
      designing: true,
      message: "The team wrote it and the designer is making it now (a few minutes).",
    };
    const { calls, out } = await run({
      params: [
        { resource: "post", operation: "ask", about: "  Our winter menu starts this Friday " },
        {
          resource: "post",
          operation: "ask",
          about: "Five things to know before you buy honey",
          // The date picker's wall time: its own day.
          additionalFields: { carousel: true, day: "2026-12-12T00:00:00" },
        },
        {
          resource: "post",
          operation: "ask",
          about: "Our new raw honey jar",
          additionalFields: {
            headline: "Raw honey, new jar ",
            line: "From the hills",
            photoIds: "uploads/ws/a.jpg, uploads/ws/b.jpg,",
            // A time with a zone, from an expression: the day it is in the workflow's zone.
            day: "2026-12-11T20:00:00.000Z",
          },
        },
      ],
      timezone: "Asia/Karachi",
      routes: { "POST /api/v1/posts/ask": { status: 202, body: answer } },
    });
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(
      Array.from({ length: 3 }, () => `POST ${API}/posts/ask`),
    );
    expect(calls.map(bodyOf)).toEqual([
      { about: "Our winter menu starts this Friday" },
      { about: "Five things to know before you buy honey", carousel: true, day: "2026-12-12" },
      {
        about: "Our new raw honey jar",
        headline: "Raw honey, new jar",
        line: "From the hills",
        photos: ["uploads/ws/a.jpg", "uploads/ws/b.jpg"],
        day: "2026-12-12",
      },
    ]);
    expect(out).toHaveLength(3);
    expect(out[0]!.json).toMatchObject({
      id: "p_1",
      state: "waiting_for_approval",
      designing: true,
      message: answer.message,
    });
  });

  it("refuses an empty About, or a day that isn't one, before calling (§235)", async () => {
    for (const [params, said] of [
      [{ resource: "post", operation: "ask", about: "  " }, "'About' is empty"],
      [
        { resource: "post", operation: "ask", about: "Menu", additionalFields: { day: "Friday" } },
        "'Day' isn't a date",
      ],
      [
        {
          resource: "post",
          operation: "ask",
          about: "Menu",
          additionalFields: { day: "2026-02-30" },
        },
        "'Day' isn't a date",
      ],
    ] as const) {
      const fake = fakeContext({ params });
      await expect(new Brandiz().execute.call(fake.ctx)).rejects.toThrow(said);
      expect(fake.calls).toHaveLength(0);
    }
  });

  it("posts the owner's own files by media ID", async () => {
    const { calls, out } = await run({
      params: {
        resource: "post",
        operation: "createOwn",
        caption: "Our new shop",
        mediaSource: "ids",
        mediaIds: "uploads/ws/a.jpg, uploads/ws/b.jpg,",
        when: "draft",
        channels: ["c_ig"],
        additionalFields: { firstComment: "Open from 9", title: "New shop" },
      },
      routes: {
        "POST /api/v1/posts/own": {
          status: 201,
          body: {
            post: { ...POST, kind: "own" },
            approved: false,
            scheduled: [],
            message: "Saved.",
          },
        },
      },
    });
    expect(bodyOf(calls[0])).toEqual({
      caption: "Our new shop",
      media: ["uploads/ws/a.jpg", "uploads/ws/b.jpg"],
      when: "draft",
      channels: ["c_ig"],
      first_comment: "Open from 9",
      title: "New shop",
    });
    expect(out[0]!.json).toMatchObject({
      kind: "own",
      approved: false,
      scheduled: [],
      message: "Saved.",
    });
  });

  it("uploads the input's files first, then posts them", async () => {
    let n = 0;
    const { calls } = await run({
      params: {
        resource: "post",
        operation: "createOwn",
        caption: "Two photos",
        mediaSource: "binary",
        binaryPropertyName: "data, photo2",
        when: "queue",
      },
      binary: {
        data: { data: Buffer.from("jpeg-one"), mimeType: "image/jpeg", fileName: "one.jpg" },
        photo2: { data: Buffer.from("png-two"), mimeType: "image/png" },
      },
      routes: {
        "POST /api/v1/media": () => ({
          status: 201,
          body: { media: { id: `uploads/ws/${++n}`, kind: "image", name: "x", bytes: 8 } },
        }),
        "POST /api/v1/posts/own": {
          status: 201,
          body: { post: POST, approved: true, scheduled: [], message: "" },
        },
      },
    });
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      "POST /api/v1/media",
      "POST /api/v1/media",
      "POST /api/v1/posts/own",
    ]);
    expect(String(bodyOf(calls[1]))).toContain('filename="upload.png"');
    expect(bodyOf(calls[2])).toEqual({
      caption: "Two photos",
      media: ["uploads/ws/1", "uploads/ws/2"],
      when: "queue",
    });
  });
});

describe("media", () => {
  it("uploads a small file as multipart through the server", async () => {
    const data = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01, 0x02]);
    const media = { id: "uploads/ws/photo.jpg", kind: "image", name: "photo.jpg", bytes: 6 };
    const { calls, out } = await run({
      params: {
        resource: "media",
        operation: "upload",
        source: "binary",
        binaryPropertyName: "data",
      },
      binary: { data: { data, mimeType: "image/jpeg", fileName: 'my "photo".jpg' } },
      routes: { "POST /api/v1/media": { status: 201, body: { media } } },
    });
    expect(calls).toHaveLength(1);
    const type = String(calls[0]!.options.headers?.["content-type"] ?? "");
    const boundary = /^multipart\/form-data; boundary=(.+)$/.exec(type)?.[1];
    expect(boundary).toBeTruthy();
    const body = calls[0]!.options.body as Buffer;
    expect(Buffer.isBuffer(body)).toBe(true);
    const head = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="my _photo_.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`;
    expect(body.subarray(0, head.length).toString()).toBe(head);
    expect(body.subarray(head.length, head.length + data.length).equals(data)).toBe(true);
    expect(body.subarray(head.length + data.length).toString()).toBe(`\r\n--${boundary}--\r\n`);
    expect(out[0]!.json).toEqual(media);
  });

  it("sends a big file straight to storage with only the headers it was given", async () => {
    const data = Buffer.alloc(THROUGH_SERVER + 1, 7);
    const media = {
      id: "uploads/ws/film.mp4",
      kind: "video",
      name: "film.mp4",
      bytes: data.length,
    };
    const { calls, out } = await run({
      params: {
        resource: "media",
        operation: "upload",
        source: "binary",
        binaryPropertyName: "data",
      },
      binary: { data: { data, mimeType: "video/mp4", fileName: "film.mp4" } },
      routes: {
        "POST /api/v1/media/uploads": {
          body: {
            id: "uploads/ws/film.mp4",
            upload_url: "https://storage.example.test/object/upload/sign/media/film.mp4?token=abc",
            method: "PUT",
            headers: { "x-upsert": "false", "content-type": "video/mp4" },
          },
        },
        "PUT /object/upload/sign/media/film.mp4": { status: 200, body: {} },
        "POST /api/v1/media/uploads/finish": { status: 201, body: { media } },
      },
    });
    expect(calls.map((c) => `${c.credential ?? "none"} ${c.method} ${c.path}`)).toEqual([
      "brandizApi POST /api/v1/media/uploads",
      "none PUT /object/upload/sign/media/film.mp4",
      "brandizApi POST /api/v1/media/uploads/finish",
    ]);
    expect(bodyOf(calls[0])).toEqual({ name: "film.mp4", bytes: data.length });
    expect(calls[1]!.options.headers).toEqual({ "x-upsert": "false", "content-type": "video/mp4" });
    expect(calls[1]!.options.body).toBe(data);
    expect(bodyOf(calls[2])).toEqual({ id: "uploads/ws/film.mp4" });
    expect(out[0]!.json).toEqual(media);
  });

  it("gives storage the file's type when the link names none", async () => {
    const { calls } = await run({
      params: {
        resource: "media",
        operation: "upload",
        source: "binary",
        binaryPropertyName: "data",
      },
      binary: { data: { data: Buffer.alloc(THROUGH_SERVER + 10), mimeType: "video/quicktime" } },
      routes: {
        "POST /api/v1/media/uploads": {
          body: {
            id: "u/1",
            upload_url: "https://storage.example.test/put",
            method: "PUT",
            headers: {},
          },
        },
        "POST /api/v1/media/uploads/finish": { status: 201, body: { media: { id: "u/1" } } },
      },
    });
    expect(bodyOf(calls[0])).toEqual({ name: "upload.mov", bytes: THROUGH_SERVER + 10 });
    expect(calls[1]!.options.headers).toEqual({ "content-type": "video/quicktime" });
  });

  it("falls back to multipart when this Brandiz.io takes no direct uploads", async () => {
    const data = Buffer.alloc(THROUGH_SERVER + 1, 1);
    const { calls, out } = await run({
      params: {
        resource: "media",
        operation: "upload",
        source: "binary",
        binaryPropertyName: "data",
      },
      binary: { data: { data, mimeType: "video/mp4", fileName: "film.mp4" } },
      routes: {
        "POST /api/v1/media/uploads": {
          status: 400,
          body: { error: { code: "invalid", message: "direct uploads need the hosted app" } },
        },
        "POST /api/v1/media": { status: 201, body: { media: { id: "uploads/ws/film.mp4" } } },
      },
    });
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      "POST /api/v1/media/uploads",
      "POST /api/v1/media",
    ]);
    expect(calls[1]!.options.headers?.["content-type"]).toMatch(/^multipart\/form-data; boundary=/);
    expect(out[0]!.json).toEqual({ id: "uploads/ws/film.mp4" });
  });

  it("says so when storage refuses the file, and never shows its link or headers", async () => {
    const error = await run({
      params: {
        resource: "media",
        operation: "upload",
        source: "binary",
        binaryPropertyName: "data",
      },
      binary: {
        data: {
          data: Buffer.alloc(THROUGH_SERVER + 1),
          mimeType: "video/mp4",
          fileName: "film.mp4",
        },
      },
      routes: {
        "POST /api/v1/media/uploads": {
          body: {
            id: "u/1",
            upload_url: "https://storage.example.test/put?token=SIGNED",
            method: "PUT",
            headers: { "x-storage-token": "TOKEN-123" },
          },
        },
        "PUT /put": { status: 403, body: { message: "token=SIGNED TOKEN-123" } },
      },
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NodeApiError);
    const e = error as NodeApiError;
    expect(e.message).toBe("Brandiz.io's storage didn't take film.mp4 (HTTP 403)");
    expect(e.httpCode).toBe("403");
    expect(JSON.stringify({ ...e, message: e.message })).not.toMatch(/SIGNED|TOKEN-123/);
  });

  it("refuses an input with no such binary field", async () => {
    await expect(
      run({
        params: {
          resource: "media",
          operation: "upload",
          source: "binary",
          binaryPropertyName: "photo",
        },
      }),
    ).rejects.toThrow("binary file 'photo'");
  });

  it("uploads from a URL as JSON", async () => {
    const { calls } = await run({
      params: {
        resource: "media",
        operation: "upload",
        source: "url",
        url: "https://example.com/photo.jpg",
      },
      routes: {
        "POST /api/v1/media": { status: 201, body: { media: { id: "uploads/ws/photo.jpg" } } },
      },
    });
    expect(bodyOf(calls[0])).toEqual({ url: "https://example.com/photo.jpg" });
    expect(calls[0]!.options.headers?.["content-type"]).toBe("application/json");
    await expect(
      run({
        params: {
          resource: "media",
          operation: "upload",
          source: "url",
          url: "file:///etc/passwd",
        },
      }),
    ).rejects.toThrow("'File URL' must start with https://");
  });

  it("downloads a file as binary output, from its ID or its URL", async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const route = {
      "GET /api/v1/media/file": {
        body: png,
        headers: {
          "Content-Type": "image/png; charset=binary",
          "content-disposition": 'inline; filename="poster.png"',
        },
      },
    };
    const { calls, out } = await run({
      params: [
        {
          resource: "media",
          operation: "download",
          mediaId: "uploads/ws/poster.png",
          binaryPropertyName: "file",
        },
        {
          resource: "media",
          operation: "download",
          mediaId: "https://www.brandiz.io/api/v1/media/file?id=uploads%2Fws%2Fposter.png",
          binaryPropertyName: "data",
        },
      ],
      routes: route,
    });
    expect(calls.map((c) => [c.options.qs, c.options.encoding])).toEqual([
      [{ id: "uploads/ws/poster.png" }, "arraybuffer"],
      [{ id: "uploads/ws/poster.png" }, "arraybuffer"],
    ]);
    expect(out[0]!.json).toEqual({
      id: "uploads/ws/poster.png",
      fileName: "poster.png",
      mimeType: "image/png",
      bytes: 7,
    });
    expect(out[0]!.binary?.file).toMatchObject({
      mimeType: "image/png",
      fileName: "poster.png",
      data: png.toString("base64"),
    });
    expect(out[1]!.binary?.data).toBeDefined();
  });

  it("names a downloaded file from its ID when the answer doesn't", async () => {
    const { out } = await run({
      params: {
        resource: "media",
        operation: "download",
        mediaId: "uploads/ws/reel",
        binaryPropertyName: "data",
      },
      routes: {
        "GET /api/v1/media/file": {
          body: Buffer.from("mp4"),
          headers: { "content-type": "video/mp4" },
        },
      },
    });
    expect(out[0]!.json).toMatchObject({ fileName: "reel.mp4", mimeType: "video/mp4" });
  });
});

describe("what's working (§154)", () => {
  const WORKED = {
    id: "5f0c1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b",
    kind: "reel",
    account: "Cafe Bloom",
    platform: "instagram",
    link: "https://www.instagram.com/p/abc/",
    times_usual: 14,
    likes: 1200,
    comments: 80,
    views: null,
    posted_at: "2026-11-05T10:00:00.000Z",
    why: "The pour comes before a word is said.",
    move: "The pour first, the price last.",
  };

  it("gives one item per post that worked, each with the niche and what a package opens", async () => {
    const { calls, out } = await run({
      params: { resource: "working", operation: "getMany" },
      routes: {
        "GET /api/v1/working": {
          body: {
            niche: "restaurants, cafés and bakeries",
            posts: [WORKED, { ...WORKED, id: "6a1d", kind: "carousel", why: null }],
            more_with_a_package: 3,
          },
        },
      },
    });
    expect(calls.map((c) => `${c.credential} ${c.method} ${c.url}`)).toEqual([
      `brandizApi GET ${API}/working`,
    ]);
    expect(calls[0]!.options.qs).toBeUndefined();
    expect(out).toEqual([
      {
        json: { ...WORKED, niche: "restaurants, cafés and bakeries", more_with_a_package: 3 },
        pairedItem: { item: 0 },
      },
      {
        json: {
          ...WORKED,
          id: "6a1d",
          kind: "carousel",
          why: null,
          niche: "restaurants, cafés and bakeries",
          more_with_a_package: 3,
        },
        pairedItem: { item: 0 },
      },
    ]);

    const none = await run({
      params: { resource: "working", operation: "getMany" },
      routes: {
        "GET /api/v1/working": { body: { niche: "x", posts: [], more_with_a_package: 0 } },
      },
    });
    expect(none.out).toEqual([]);
  });

  it("has the strategist write the business's own version of one, for each item", async () => {
    const idea = {
      idea_id: "9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a",
      kind: "reel",
      message: "Your version is on your Ideas board.",
    };
    const { calls, out } = await run({
      params: [
        { resource: "working", operation: "makeOurVersion", workingPostId: ` ${WORKED.id} ` },
        { resource: "working", operation: "makeOurVersion", workingPostId: "a/b" },
      ],
      routes: (call) =>
        call.method === "POST" && call.path === `/api/v1/working/${WORKED.id}/version`
          ? { status: 201, body: idea }
          : { status: 201, body: { ...idea, kind: "poster" } },
    });
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      `POST ${API}/working/${WORKED.id}/version`,
      `POST ${API}/working/a%2Fb/version`,
    ]);
    expect(bodyOf(calls[0])).toEqual({});
    expect(out).toEqual([
      { json: idea, pairedItem: { item: 0 } },
      { json: { ...idea, kind: "poster" }, pairedItem: { item: 1 } },
    ]);
  });

  it("refuses an empty ID before calling, and passes on Brandiz.io's refusals", async () => {
    const empty = await run({
      params: { resource: "working", operation: "makeOurVersion", workingPostId: "  " },
    }).catch((e: unknown) => e);
    expect(empty).toMatchObject({ message: "'Working Post ID' is empty" });

    const closed = await run({
      params: { resource: "working", operation: "getMany" },
      routes: {
        "GET /api/v1/working": {
          status: 403,
          body: {
            error: {
              code: "forbidden",
              message: "What's working isn't open for this business yet.",
            },
          },
        },
      },
    }).catch((e: unknown) => e);
    expect(closed).toBeInstanceOf(NodeApiError);
    expect(closed).toMatchObject({
      message: "What's working isn't open for this business yet.",
      httpCode: "403",
      errorResponse: { error: { code: "forbidden" } },
    });

    const gone = await run({
      params: { resource: "working", operation: "makeOurVersion", workingPostId: WORKED.id },
      routes: {
        [`POST /api/v1/working/${WORKED.id}/version`]: {
          status: 404,
          body: { error: { code: "not_found", message: "That post isn't here any more." } },
        },
      },
    }).catch((e: unknown) => e);
    expect(gone).toMatchObject({
      message: "That post isn't here any more.",
      errorResponse: { error: { code: "not_found" } },
    });
  });
});

describe("errors", () => {
  it("throws the API's message with what to do next, for the right item", async () => {
    const error = await run({
      params: { resource: "post", operation: "makePoster", postId: "p_1" },
      routes: {
        "POST /api/v1/posts/p_1/poster": {
          status: 402,
          body: { error: { code: "limit", message: "This month's posts are used up." } },
        },
      },
    }).catch((e: unknown) => e);
    // n8n's own API error, so n8n shows the status and the item it failed on.
    expect(error).toBeInstanceOf(NodeApiError);
    expect(error).toMatchObject({
      message: "This month's posts are used up.",
      httpCode: "402",
      errorResponse: { error: { code: "limit", message: "This month's posts are used up." } },
      context: { itemIndex: 0 },
    });
    expect((error as NodeApiError).description).toContain("package is used up");
  });

  it("reads an error even from a file download, and tells when to retry", async () => {
    const error = await run({
      params: {
        resource: "media",
        operation: "download",
        mediaId: "x",
        binaryPropertyName: "data",
      },
      routes: {
        "GET /api/v1/media/file": {
          status: 429,
          body: { error: { code: "rate_limited", message: "Too many requests." } },
          headers: { "Retry-After": "17" },
        },
      },
    }).catch((e: unknown) => e);
    expect(error).toMatchObject({
      message: "Too many requests.",
      errorResponse: { error: { code: "rate_limited" } },
    });
    expect((error as NodeApiError).description).toContain("Wait 17 seconds");
  });

  it("goes on with the next items when 'Continue On Fail' is on", async () => {
    const { out } = await run({
      params: [
        { resource: "post", operation: "get", postId: "missing" },
        { resource: "post", operation: "get", postId: "p_1" },
      ],
      continueOnFail: true,
      routes: {
        "GET /api/v1/posts/missing": {
          status: 404,
          body: { error: { code: "not_found", message: "There's no post with that ID." } },
        },
        "GET /api/v1/posts/p_1": { body: { post: POST } },
      },
    });
    expect(out).toEqual([
      {
        json: {
          error: "There's no post with that ID.",
          description: "Check the ID. Use 'Get Many' to see the IDs this business has.",
          code: "not_found",
          httpCode: "404",
        },
        pairedItem: { item: 0 },
      },
      { json: POST, pairedItem: { item: 1 } },
    ]);
  });

  it("says what happened when Brandiz.io can't be reached or answers oddly", async () => {
    await expect(
      run({
        params: { resource: "business", operation: "get" },
        networkError: new Error("getaddrinfo ENOTFOUND"),
      }),
    ).rejects.toThrow("Couldn't reach Brandiz.io at www.brandiz.io");
    await expect(
      run({
        params: { resource: "business", operation: "get" },
        routes: { "GET /api/v1/business": { status: 500, body: "<html>" } },
      }),
    ).rejects.toThrow("Brandiz.io answered with HTTP 500");
    await expect(
      run({
        params: { resource: "post", operation: "get", postId: "p" },
        routes: { "GET /api/v1/posts/p": { body: "<html>" } },
      }),
    ).rejects.toThrow("Brandiz.io answered with something this node didn't expect");
  });

  it("throws n8n's operation error for what the node was given, on its item", async () => {
    const error = await run({
      params: [
        { resource: "business", operation: "get" },
        { resource: "post", operation: "create", kind: "story" },
      ],
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NodeOperationError);
    expect(error).toMatchObject({
      message: "'Kind' must be poster, carousel or reel, not 'story'",
      description: "Pick a kind from the list.",
      context: { itemIndex: 1 },
    });
  });

  it("keeps n8n's own errors as they are, and wraps anything else", async () => {
    // n8n's helper refuses a missing binary field with its own operation error.
    const missing = await run({
      params: { resource: "media", operation: "upload", source: "binary", binaryPropertyName: "x" },
    }).catch((e: unknown) => e);
    expect(missing).toBeInstanceOf(NodeOperationError);
    expect(missing).toMatchObject({ context: { itemIndex: 0 } });

    // Anything that isn't n8n's (here a parameter n8n couldn't give) as n8n's, on its item.
    const odd = await run({ params: [{ resource: "business", operation: "get" }, {}] }).catch(
      (e: unknown) => e,
    );
    expect(odd).toBeInstanceOf(NodeOperationError);
    expect(odd).toMatchObject({
      message: 'Could not get parameter "resource"',
      context: { itemIndex: 1 },
    });

    // A big upload with a Base URL that can't be used stays an operation error, not an API one.
    const base = await run({
      params: { resource: "media", operation: "upload", source: "binary", binaryPropertyName: "f" },
      binary: { f: { data: Buffer.alloc(THROUGH_SERVER + 1), mimeType: "video/mp4" } },
      credentials: { baseUrl: "ftp://brandiz.io" },
    }).catch((e: unknown) => e);
    expect(base).toBeInstanceOf(NodeOperationError);
    expect(base).toMatchObject({
      message: "The 'Base URL' in the Brandiz credential must start with https://",
    });
  });

  it("never keeps the failed request itself, which can hold its headers", async () => {
    const failed = Object.assign(new Error("getaddrinfo ENOTFOUND www.brandiz.io"), {
      config: { headers: { authorization: `Bearer ${SECRET_KEY}` } },
    });
    const error = await run({
      params: { resource: "business", operation: "get" },
      networkError: failed,
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NodeApiError);
    const e = error as NodeApiError;
    expect(e.message).toBe("Couldn't reach Brandiz.io at www.brandiz.io");
    expect(e.description).toContain("getaddrinfo ENOTFOUND");
    expect(e.cause).toBeUndefined();
    // As it is, and as n8n keeps it in the execution (its own toJSON).
    const seen = JSON.stringify({ ...e }) + JSON.stringify(e);
    expect(seen).not.toContain(SECRET_KEY);
    expect(seen).not.toMatch(/authorization/i);
  });

  it("refuses an operation it doesn't know", async () => {
    await expect(run({ params: { resource: "post", operation: "delete" } })).rejects.toThrow(
      "'delete' isn't an operation for 'post'",
    );
  });

  it("never puts the API key anywhere itself: n8n adds it", async () => {
    const { calls, out } = await run({
      params: [
        { resource: "business", operation: "get" },
        { resource: "post", operation: "get", postId: "nope" },
      ],
      continueOnFail: true,
      routes: {
        "GET /api/v1/posts/nope": {
          status: 401,
          body: { error: { code: "unauthorized", message: "Sign in again." } },
        },
      },
    });
    expect(calls.every((c) => c.credential === "brandizApi")).toBe(true);
    const seen = JSON.stringify({ options: calls.map((c) => c.options), out });
    expect(seen).not.toContain(SECRET_KEY);
    expect(seen).not.toMatch(/authorization/i);
  });
});

describe("channel list in the editor", () => {
  it("names each connected channel with its network", async () => {
    const { loadOptions, calls } = fakeContext({
      params: {},
      routes: {
        "GET /api/v1/channels": {
          body: {
            channels: [
              { id: "c_ig", platform: "instagram", handle: "@gulhoney", label: "Gul Honey" },
              { id: "c_li", platform: "linkedin", handle: "gul-honey", label: "" },
            ],
          },
        },
      },
    });
    const options = await new Brandiz().methods.loadOptions.getChannels.call(loadOptions);
    expect(calls[0]!.credential).toBe("brandizApi");
    expect(options).toEqual([
      { name: "Gul Honey (Instagram)", value: "c_ig" },
      { name: "gul-honey (LinkedIn)", value: "c_li" },
    ]);
  });
});
