import test from "node:test";
import assert from "node:assert/strict";
import {
  extractBaiduSurl,
  processRawPanSouBaiduItems,
  scorePanSouItem,
} from "../utils/searchRanking";

test("extractBaiduSurl normalizes /s/1xxx and ?surl=xxx variants", () => {
  assert.equal(extractBaiduSurl("https://pan.baidu.com/s/1AbCdEf12345?pwd=xyzw"), "AbCdEf12345");
  assert.equal(extractBaiduSurl("https://pan.baidu.com/share/init?surl=AbCdEf12345"), "AbCdEf12345");
  assert.equal(extractBaiduSurl("https://yun.baidu.com/s/1AbCdEf12345"), "AbCdEf12345");
});

test("processRawPanSouBaiduItems deduplicates by surl, merges pwd/tags, and filters non-Baidu links", () => {
  const nowMs = Date.parse("2026-12-12T00:00:00Z");
  const items = processRawPanSouBaiduItems(
    [
      {
        url: "https://pan.quark.cn/s/ignored123",
        note: "夸克链接应过滤",
      },
      {
        url: "https://pan.baidu.com/s/1AbCdEf12345",
        note: "沙丘2 1080p",
        datetime: "2026-11-01T00:00:00Z",
      },
      {
        url: "https://yun.baidu.com/s/1AbCdEf12345?pwd=8888",
        password: "8888",
        note: "沙丘2 4K HDR 中字 杜比视界",
        datetime: "2026-12-01T00:00:00Z",
      },
    ],
    "沙丘2",
    nowMs
  );

  assert.equal(items.length, 1);
  assert.equal(items[0].pwd, "8888");
  assert.ok(items[0].cloudLinks?.[0].includes("pwd=8888"));
  assert.ok(items[0].tags?.includes("4K"));
  assert.ok(items[0].tags?.includes("HDR/杜比"));
  assert.ok(items[0].tags?.includes("中字/双语"));
});

test("scorePanSouItem ranks 4K/HDR/subtitled newer releases above 1080p and cam rips", () => {
  const nowMs = Date.parse("2026-12-12T00:00:00Z");
  const top4k = scorePanSouItem(
    {
      title: "沙丘2 2024 4K Remux 杜比视界 HDR 中字",
      pubDate: "2026-12-01T00:00:00Z",
    },
    "沙丘2",
    nowMs
  );
  const mid1080 = scorePanSouItem(
    {
      title: "沙丘2 1080p WEB-DL",
      pubDate: "2025-01-01T00:00:00Z",
    },
    "沙丘2",
    nowMs
  );
  const lowCam = scorePanSouItem(
    {
      title: "沙丘2 TC 枪版",
      pubDate: "2026-12-05T00:00:00Z",
    },
    "沙丘2",
    nowMs
  );

  assert.ok(top4k > mid1080, `expected 4K (${top4k}) > 1080p (${mid1080})`);
  assert.ok(mid1080 > lowCam, `expected 1080p (${mid1080}) > CAM (${lowCam})`);
});
