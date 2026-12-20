import json
import tempfile
import sqlite3
from contextlib import closing
import unittest
from pathlib import Path

import collect as c


class CollectorTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="ayr-test-")
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def write(self, filename, events):
        file = self.root / filename
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text("".join(json.dumps(event) + "\n" for event in events), encoding="utf-8")

    def codex(self, kind, second, payload):
        return {"timestamp": f"2026-03-05T00:00:{second:02}Z", "type": kind, "payload": payload}

    @staticmethod
    def counters(tin, tout, cached=0):
        return {"input_tokens": tin, "output_tokens": tout, "cached_input_tokens": cached}

    def snapshot(self, second, total, last):
        return self.codex("event_msg", second, {"type": "token_count", "info": {
            "total_token_usage": total, "last_token_usage": last,
        }})

    def test_codex_duplicate_snapshot_archive_and_provider_record(self):
        meta = self.codex("session_meta", 0, {"id": "thread", "cwd": str(self.root)})
        last = self.counters(100, 20, 60)
        second = self.counters(200, 40, 120)
        raw = self.codex("token_usage_record", 5, {"response_id": "resp-1", "thread_id": "thread", "usage": last})
        events = [meta, self.snapshot(1, last, last), self.snapshot(2, last, last),
                  self.snapshot(3, second, last), raw, self.snapshot(6, self.counters(300, 60, 180), last)]
        self.write("active/rollout-s1.jsonl", events)
        self.write("archive/rollout-copy.jsonl", events)
        rows, sessions, _, errors, _ = c.parse_codex(self.root / "active", self.root / "archive")
        self.assertEqual(errors, 0)
        self.assertEqual(len(sessions), 1)
        self.assertEqual(c.usage_totals(rows)["tokens"], 360)
        self.assertEqual(c.usage_totals(rows)["cached_input"], 180)

    def test_codex_fork_replay_is_baseline(self):
        last = self.counters(100, 20)
        self.write("rollout-fork.jsonl", [
            self.codex("session_meta", 2, {"id": "fork", "forked_from_id": "parent"}),
            self.snapshot(1, self.counters(1000, 200), last),
            self.snapshot(3, self.counters(1100, 220), last),
            self.codex("token_usage_record", 4, {"response_id": "copied", "thread_id": "parent", "usage": last}),
        ])
        rows, *_ = c.parse_codex(self.root)
        self.assertEqual(c.usage_totals(rows)["tokens"], 120)

    def test_claude_keeps_final_message_usage(self):
        events = []
        for second, out in enumerate((2, 15), start=1):
            events.append({"type": "assistant", "sessionId": "thread", "uuid": f"uuid-{second}",
                           "timestamp": f"2026-03-05T00:00:0{second}Z", "message": {
                               "id": "response", "usage": {"input_tokens": 100, "cache_read_input_tokens": 900,
                                                            "output_tokens": out}}})
        self.write("session.jsonl", events)
        rows, *_ = c.parse_claude_like("claude_code", "Claude Code", self.root)
        self.assertEqual(len(rows), 1)
        self.assertEqual(c.usage_totals(rows)["tokens"], 1015)

    def test_workbuddy_counts_tool_call_step_and_does_not_add_cached_twice(self):
        base = {"sessionId": "thread", "timestamp": "2026-03-05T00:00:00Z",
                "providerData": {"conversationRequestId": "request", "stepSeq": 4},
                "message": {"usage": {"input_tokens": 100, "cache_read_input_tokens": 60,
                                      "output_tokens": 10, "total_tokens": 110}}}
        self.write("session.jsonl", [dict(base, type="function_call", id="a"),
                                     dict(base, type="message", role="assistant", id="b")])
        rows, *_ = c.parse_claude_like("workbuddy", "WorkBuddy", self.root)
        self.assertEqual(c.usage_totals(rows)["tokens"], 110)
        self.assertEqual(c.usage_totals(rows)["cached_input"], 60)

    def test_projects_use_identity_and_no_filename_or_title(self):
        workspace = self.root / "workspace"
        first = workspace / "team1" / "same"
        other = self.root / "team2" / "same"
        first.mkdir(parents=True)
        other.mkdir(parents=True)
        (first / ".git").mkdir()
        (other / ".git").mkdir()
        file = workspace / "spec.md"
        file.touch()
        sessions = [{"id": str(i), "tool": "codex", "cwd": str(path), "title": "A real-looking name"}
                    for i, path in enumerate((first, other, file, workspace))]
        c.resolve_projects([], sessions, {})
        self.assertNotEqual(sessions[0]["project_id"], sessions[1]["project_id"])
        self.assertEqual(sessions[2]["project_id"], "unassigned")
        self.assertEqual(sessions[3]["project_id"], "unassigned")

    def test_opencode_combines_old_and_new_tables_without_double_counting(self):
        path = self.root / "opencode.db"
        session = ("s", "Demo", str(self.root), 1772702400000)
        usage = {"input": 50, "output": 20, "reasoning": 10, "cache": {"read": 30, "write": 5}, "total": 115}
        with closing(sqlite3.connect(path)) as db:
            db.executescript("""
                create table session(id, title, directory, time_created);
                create table session_v2(id, title, directory, time_created);
                create table message(id, session_id, data);
                create table session_message(id, session_id, type, time_created, data);
            """)
            for table in ("session", "session_v2"):
                db.execute(f"insert into {table} values (?, ?, ?, ?)", session)
            db.execute("insert into message values (?, ?, ?)", ("reply", "s", json.dumps({
                "role": "assistant", "time": {"created": session[3]}, "tokens": usage})))
            db.execute("insert into session_message values (?, ?, ?, ?, ?)",
                       ("reply", "s", "assistant", session[3], json.dumps({"tokens": usage})))
            db.execute("insert into session_message values (?, ?, ?, ?, ?)",
                       ("prompt", "s", "user", session[3], json.dumps({"text": "A prompt"})))
            db.commit()
        rows, sessions, _, errors, _ = c.parse_opencode(path)
        self.assertEqual(errors, 0)
        self.assertEqual(len(sessions), 1)
        self.assertEqual(len(rows), 2)
        self.assertEqual(c.usage_totals(rows)["tokens"], 115)
        self.assertEqual(c.usage_totals(rows)["tokens_out"], 30)

    def test_model_per_tool_cache_and_unknown(self):
        ts = c.parse_ts("2026-03-01T12:00:00Z")
        def reply(tool, model, offset, **fields):
            return c.rec(tool, tool.title(), session_id=tool, ts=ts + offset,
                         role="assistant", model=model, **fields)
        rows = [reply("codex", "A", 0, tin=100, cached=80, tout=8, usage_known=True),
                reply("codex", "B", 1, tin=10, cached=0, tout=4, usage_known=True),
                reply("cursor", "A", 2, tin=80, cached=20, tout=28, usage_known=True),
                reply("cursor", "C", 3)]
        sessions = [{"tool": t, "id": t} for t in ("codex", "cursor")]
        c.resolve_projects(rows, sessions, {})
        result = c.aggregate(rows, sessions, [{"id": t, "name": t.title()} for t in ("codex", "cursor")], 2026, "test")
        models = {x["name"]: x for x in result["model_usage"]}
        self.assertEqual(models["A"]["tokens"], 216)
        self.assertEqual(models["B"]["tokens"], 14)
        self.assertIsNone(models["C"]["tokens"])
        self.assertEqual({x["tool"]: x["cached_input"] for x in models["A"]["by_tool"]},
                         {"Codex": 80, "Cursor": 20})
        c.validate_usage(result)
        models["A"]["by_tool"][0]["cached_input"] += 1
        with self.assertRaisesRegex(ValueError, "model_tools"):
            c.validate_usage(result)

    def test_cross_year_and_unknown_use_one_source_of_totals(self):
        rows = [
            c.rec("codex", "Codex", session_id="one", ts=c.parse_ts("2025-11-01T12:00:00Z"),
                  role="assistant", tin=500, usage_known=True),
            c.rec("codex", "Codex", session_id="one", ts=c.parse_ts("2026-03-01T12:00:00Z"),
                  role="assistant", tin=90, tout=10, usage_known=True),
            c.rec("cursor", "Cursor", session_id="two", ts=c.parse_ts("2026-03-01T12:00:00Z")),
        ]
        sessions = [{"tool": row["tool"], "id": row["session_id"]} for row in rows[1:]]
        c.resolve_projects(rows, sessions, {})
        result = c.aggregate(rows, sessions, [{"id": "codex", "name": "Codex"}, {"id": "cursor", "name": "Cursor"}],
                             2026, "test")
        self.assertIsNone(next(tool["tokens"] for tool in result["tools"] if tool["id"] == "cursor"))
        self.assertEqual(result["totals"]["tokens"], 100)
        self.assertEqual(result["unassigned"]["tokens"], 100)
        for facet in ("tools", "sessions", "days", "monthly"):
            self.assertEqual(sum(row["tokens"] or 0 for row in result[facet]), 100)
        c.validate_usage(result)
        result["monthly"][0]["tokens"] += 1
        with self.assertRaisesRegex(ValueError, "monthly"):
            c.validate_usage(result)

    def test_cross_check_includes_raw_without_snapshot_and_respects_cutoff(self):
        one = self.counters(100, 10, 90)
        two = self.counters(200, 20, 160)
        events = [self.codex("session_meta", 0, {"id": "x"})]
        for n, usage in enumerate((one, two, two), 1):
            events.append(self.codex("token_usage_record", n, {
                "response_id": str(n), "thread_id": "x", "usage": usage,
                "thread_token_usage": self.counters(n * 200 - 100, n * 20 - 10)}))
        events.insert(2, self.snapshot(1, one, one))
        self.write("rollout-x.jsonl", events)
        rows, _, _, errors, _ = c.parse_codex(self.root, cutoff=c.parse_ts(events[3]["timestamp"]))
        self.assertEqual((len(rows), errors, sum(r["counter_match"] for r in rows)), (2, 0, 2))
        self.assertEqual(c.usage_totals(rows)["tokens"], 330)
        self.assertEqual(c.usage_totals(rows)["excluding_known_cache"], 80)

    def test_missing_cache_and_invalid_replies_are_distinct_from_zero(self):
        self.assertIsNone(c.standard_usage({"input_tokens": 0, "output_tokens": 0}))
        self.assertIsNone(c.standard_usage({"input_tokens": 3}))
        self.assertIsNone(c.standard_usage({"input_tokens": 1, "output_tokens": 1, "cache_read_input_tokens": -2}))
        usage = c.standard_usage({"input_tokens": 12, "output_tokens": 5})
        row = c.rec("test", "test", ts=1700000000, role="assistant", **usage)
        totals = c.usage_totals([row])
        self.assertIsNone(totals["cached_input"])
        self.assertIsNone(totals["excluding_known_cache"])
        self.assertEqual(totals["cache_unknown_input"], 12)
        row["cached"] = 0
        self.assertEqual(c.usage_totals([row])["excluding_known_cache"], 17)

    def test_workbuddy_raw_conflicts_and_reasoning(self):
        provider = {"rawUsage": {"prompt_tokens": 140, "completion_tokens": 20, "total_tokens": 160,
                                 "prompt_cache_hit_tokens": 80, "prompt_cache_miss_tokens": 60,
                                 "completion_thinking_tokens": 17}}
        usage = c.workbuddy_usage(None, provider)
        self.assertEqual((usage["tin"], usage["tout"], usage["reasoning"], usage["cached"]), (140, 20, 17, 80))
        self.assertIsNone(c.workbuddy_usage({"input_tokens": 140, "output_tokens": 5, "total_tokens": 145}, provider))
        provider["usage"] = {"totalTokens": 320}
        self.assertIsNone(c.workbuddy_usage(None, provider))

    def test_antigravity_placeholder_is_not_a_session(self):
        path = self.root / "summary.db"
        with closing(sqlite3.connect(path)) as db:
            db.execute("create table conversation_summaries(conversation_id, title, step_count, last_modified_time, workspace_uris)")
            db.execute("insert into conversation_summaries values ('empty','',0,-62135596800,'[]')")
            db.commit()
        self.assertFalse(c.parse_antigravity(path)[1])
