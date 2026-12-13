import assert from "node:assert/strict";
import test from "node:test";
import { formatDuration, getEmbedUrl } from "./video.ts";

const EMBED = "https://www.youtube-nocookie.com/embed/FtP-S4mmidQ";

test("linkurile YouTube devin linkuri de încorporare", () => {
  assert.equal(getEmbedUrl("https://www.youtube.com/watch?v=FtP-S4mmidQ"), EMBED);
  assert.equal(getEmbedUrl("https://youtu.be/FtP-S4mmidQ"), EMBED);
  assert.equal(getEmbedUrl("https://www.youtube.com/embed/FtP-S4mmidQ"), EMBED);
});

test("linkurile lipsă, provizorii sau străine sunt refuzate", () => {
  for (const url of [
    null,
    "",
    "abc",
    "https://example.com/video-de-completat",
    "https://evil.com/watch?v=FtP-S4mmidQ",
    "https://youtu.be/../x",
    "javascript:alert(1)",
  ]) {
    assert.equal(getEmbedUrl(url), null);
  }
});

test("durata se afișează în minute și secunde", () => {
  assert.equal(formatDuration(91), "1:31");
  assert.equal(formatDuration(334), "5:34");
  assert.equal(formatDuration(60), "1:00");
});
