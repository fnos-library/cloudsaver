import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  parseEpisodeInfo,
  prepareStagedEntries,
  resolveUniqueDest,
  removeAdJunkInDir,
  detectMediaLibrary,
} from "../utils/mediaStaging";

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("removeAdJunkInDir deletes small ad files while preserving Jellyfin artwork", () => {
  const dir = makeTempDir("cs-ad-");
  try {
    fs.writeFileSync(path.join(dir, "扫码进群.jpg"), "ad");
    fs.writeFileSync(path.join(dir, "免责声明.txt"), "ad");
    fs.writeFileSync(path.join(dir, "点我观看.url"), "ad");
    fs.writeFileSync(path.join(dir, "poster.jpg"), "keep-poster");
    fs.writeFileSync(path.join(dir, "fanart.png"), "keep-fanart");
    fs.writeFileSync(path.join(dir, "backdrop.jpeg"), "keep-backdrop");
    fs.writeFileSync(path.join(dir, "movie.mkv"), "video-bytes");

    const removed = removeAdJunkInDir(dir);
    assert.equal(removed, 3);
    assert.equal(fs.existsSync(path.join(dir, "扫码进群.jpg")), false);
    assert.equal(fs.existsSync(path.join(dir, "免责声明.txt")), false);
    assert.equal(fs.existsSync(path.join(dir, "点我观看.url")), false);
    assert.equal(fs.existsSync(path.join(dir, "poster.jpg")), true);
    assert.equal(fs.existsSync(path.join(dir, "fanart.png")), true);
    assert.equal(fs.existsSync(path.join(dir, "backdrop.jpeg")), true);
    assert.equal(fs.existsSync(path.join(dir, "movie.mkv")), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("prepareStagedEntries wraps multi-file loose downloads into cleanName folder", () => {
  const dir = makeTempDir("cs-multi-");
  try {
    fs.writeFileSync(path.join(dir, "Dune.Part.Two.2024.2160p.mkv"), "video");
    fs.writeFileSync(path.join(dir, "Dune.Part.Two.2024.2160p.chs.srt"), "sub");
    fs.writeFileSync(path.join(dir, "更多资源.txt"), "junk");

    const entries = prepareStagedEntries(dir, {
      canonicalName: "沙丘2 (2024)",
      hasExplicitCanonicalName: true,
    });

    assert.equal(entries.length, 1);
    assert.equal(path.basename(entries[0]), "沙丘2 (2024)");
    assert.equal(fs.existsSync(path.join(entries[0], "Dune.Part.Two.2024.2160p.mkv")), true);
    assert.equal(fs.existsSync(path.join(entries[0], "Dune.Part.Two.2024.2160p.chs.srt")), true);
    assert.equal(fs.existsSync(path.join(entries[0], "更多资源.txt")), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("parseEpisodeInfo parses SxxExx, EPxx, E02, and Chinese episode formats", () => {
  assert.deepEqual(parseEpisodeInfo("Show.S02E05.2160p.mkv"), {
    season: 2,
    episode: 5,
    key: "S02E05",
  });
  assert.deepEqual(parseEpisodeInfo("庆余年 EP03.mp4"), {
    season: 1,
    episode: 3,
    key: "S01E03",
  });
  assert.deepEqual(parseEpisodeInfo("三体.E12.4K.mkv"), {
    season: 1,
    episode: 12,
    key: "S01E12",
  });
  assert.deepEqual(parseEpisodeInfo("繁花 第08集 4K.mkv"), {
    season: 1,
    episode: 8,
    key: "S01E08",
  });
  assert.deepEqual(parseEpisodeInfo("漫长的季节 第2季 第04集.mkv"), {
    season: 2,
    episode: 4,
    key: "S02E04",
  });
  assert.equal(parseEpisodeInfo("Dune.Part.Two.2024.2160p.WEB-DL.mkv"), null);
});

test("prepareStagedEntries normalizes TV episodes into Season XX and keeps matching subtitles", () => {
  const dir = makeTempDir("cs-tv-");
  try {
    const rawSub = path.join(dir, "a1b2c3d4");
    fs.mkdirSync(rawSub, { recursive: true });
    fs.writeFileSync(path.join(rawSub, "繁花 第01集.mkv"), "ep1");
    fs.writeFileSync(path.join(rawSub, "繁花 第01集.chs.srt"), "sub1");
    fs.writeFileSync(path.join(rawSub, "繁花 EP02.mkv"), "ep2");
    fs.writeFileSync(path.join(rawSub, "繁花 EP02.ass"), "sub2");

    const entries = prepareStagedEntries(dir, {
      canonicalName: "繁花",
      hasExplicitCanonicalName: true,
    });

    assert.equal(entries.length, 1);
    const rootDir = entries[0];
    assert.equal(path.basename(rootDir), "繁花");
    assert.equal(fs.existsSync(path.join(rootDir, "Season 01", "繁花 - S01E01.mkv")), true);
    assert.equal(fs.existsSync(path.join(rootDir, "Season 01", "繁花 - S01E01.chs.srt")), true);
    assert.equal(fs.existsSync(path.join(rootDir, "Season 01", "繁花 - S01E02.mkv")), true);
    assert.equal(fs.existsSync(path.join(rootDir, "Season 01", "繁花 - S01E02.ass")), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("resolveUniqueDest avoids overwriting existing files and directories", () => {
  const dir = makeTempDir("cs-dest-");
  try {
    assert.equal(
      resolveUniqueDest(dir, "沙丘2 (2024)", "abcdef123456", true),
      path.join(dir, "沙丘2 (2024)")
    );
    fs.mkdirSync(path.join(dir, "沙丘2 (2024)"));
    assert.equal(
      resolveUniqueDest(dir, "沙丘2 (2024)", "abcdef123456", true),
      path.join(dir, "沙丘2 (2024) (abcdef)")
    );

    fs.writeFileSync(path.join(dir, "demo.mkv"), "x");
    assert.equal(
      resolveUniqueDest(dir, "demo.mkv", "99887766", false),
      path.join(dir, "demo (998877).mkv")
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("detectMediaLibrary smartly distinguishes movies, tv, and concerts", () => {
  assert.equal(
    detectMediaLibrary({ title: "沙丘2 (2024)", fileNames: ["Dune.Part.Two.2024.2160p.mkv"] }).library,
    "movies"
  );
  assert.equal(
    detectMediaLibrary({ title: "繁花", fileNames: ["繁花.S01E01.mkv", "繁花.S01E02.mkv"] }).library,
    "tv"
  );
  assert.equal(
    detectMediaLibrary({ title: "凡人修仙传", category: "动漫", fileNames: ["第01集.mp4"] }).library,
    "anime"
  );
  assert.equal(
    detectMediaLibrary({ title: "周杰伦嘉年华世界巡回演唱会 4K", fileNames: ["jay.mkv"] }).library,
    "concerts"
  );
  assert.equal(
    detectMediaLibrary({ title: "狂飙 全39集", fileNames: ["狂飙"] }).library,
    "tv"
  );
});
