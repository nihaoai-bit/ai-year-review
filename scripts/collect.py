#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""scan local AI coding/chat tools and build a normalized year-review dataset.

Reads ONLY local files on this machine. Never uploads anything, never reads
message bodies beyond a short snippet of the first user prompt per session.

usage:
    python collect.py --year 2026 --out out/ai-year-2026.json
    python collect.py --selftest
"""
from __future__ import annotations

import argparse
import datetime as dt
import glob
import json
import os
import math
from urllib.parse import unquote, urlsplit
from pathlib import Path
from functools import lru_cache
import platform
import re
import sqlite3
import sys
from collections import Counter, defaultdict

HOME = os.path.expanduser("~")
LOCAL = os.environ.get("LOCALAPPDATA", os.path.join(HOME, "AppData", "Local"))
ROAMING = os.environ.get("APPDATA", os.path.join(HOME, "AppData", "Roaming"))

SNIPPET_LEN = 60
LATE_NIGHT_END_HOUR = 6  # sessions ending before 06:00 count as night work
LINE_ERRORS = []  # (path, reason) for anything that could not be opened


# --------------------------------------------------------------------------
# small helpers
# --------------------------------------------------------------------------
def p(*parts: str) -> str:
    return os.path.join(*parts)


def exists(path: str) -> bool:
    return bool(path) and os.path.exists(path)


def human_size(n: float) -> str:
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if n < 1024:
            return "%.1f%s" % (n, unit)
        n /= 1024.0
    return "%.1fPB" % n


def local_tz():
    return dt.datetime.now().astimezone().tzinfo


TZ = local_tz()


def parse_ts(value):
    """Parse ISO8601 / epoch(ms|s) into local epoch seconds. Returns None on failure."""
    if value in (None, ""):
        return None
    try:
        if isinstance(value, (int, float)):
            v = float(value)
            if v > 1e11:  # milliseconds
                v /= 1000.0
            return v
        s = str(value).strip()
        if s.isdigit():
            return parse_ts(int(s))
        s = s.replace("Z", "+00:00")
        d = dt.datetime.fromisoformat(s)
        if d.tzinfo is None:
            d = d.replace(tzinfo=TZ)
        return d.timestamp()
    except Exception:
        return None


def day_of(ts):
    return dt.datetime.fromtimestamp(ts, TZ).strftime("%Y-%m-%d")


def hhmm(ts):
    return dt.datetime.fromtimestamp(ts, TZ).strftime("%H:%M")


def snippet(text, n=SNIPPET_LEN):
    if not text:
        return ""
    text = re.sub(r"\s+", " ", str(text)).strip()
    if text.startswith("<") and ">" in text[:40]:  # strip leading xml-ish wrapper
        text = re.sub(r"^<[^>]{0,60}>", "", text).strip()
    return text[:n]


CONTAINER_NAMES = {
    "workbuddy工作区", "work工作区", "claude code work", "codex", "workspace", "workspaces",
    "work", "projects", "project", "repos", "repo", "code", "dev", "desktop", "documents",
    "downloads", "新建文件夹", "新文件夹", "默认项目", "untitled", "test", "chatgpt",
}
JUNK_SEGMENTS = {
    ".git", ".workbuddy", ".claude", ".codex", ".agents", "node_modules", "dist", "build",
    "out", "outputs", "logs", "temp", "tmp", "__pycache__", ".venv", "venv",
    ".next", "target", "coverage", "assets", "static", "public", ".idea", ".vscode",
    "appdata", "system32", "windows",
}
FILE_SUFFIX_RE = re.compile(r"\.(md|txt|jsonl?|zip|tar\.gz|py|js|ts|tsx|html|pdf|docx|xlsx|png|jpg)$", re.I)
TIMESTAMPISH = re.compile(r"^(\d{4}-\d{2}-\d{2}([-_]\d{1,2}){0,3}|\d{10,13}|[0-9a-f]{16,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-.*)$", re.I)


def clean_path(value):
    if not isinstance(value, str) or not value:
        return ""
    if value.startswith("file://"):
        uri = urlsplit(value)
        value = ("//" + uri.netloc if uri.netloc and uri.netloc != "localhost" else "") + unquote(uri.path)
        if re.match(r"^/[A-Za-z]:", value):
            value = value[1:]
    return os.path.normpath(value.replace("\\", os.sep) if os.name == "nt" else value)


def path_key(path):
    return os.path.normcase(path).replace("\\", "/")


def project_label(path, fallback=""):
    return os.path.basename(clean_path(path)) or fallback or "待确认"


def is_container(path):
    base = project_label(path).casefold()
    return base in CONTAINER_NAMES or bool(TIMESTAMPISH.match(base))


@lru_cache(maxsize=8192)
def repo_root(path):
    """Resolve Git worktrees to their common repository without executing project code."""
    current = Path(path)
    if not current.is_dir():
        return ""
    for directory in (current, *current.parents):
        git_dir = directory / ".git"
        if git_dir.is_dir():
            return str(directory)
        if git_dir.is_file():
            try:
                prefix, target = git_dir.read_text(encoding="utf-8").strip().split(":", 1)
                if prefix != "gitdir":
                    continue
                git_meta = (directory / target.strip()).resolve()
                common_file = git_meta / "commondir"
                if common_file.is_file():
                    common = (git_meta / common_file.read_text(encoding="utf-8").strip()).resolve()
                    if common.name == ".git":
                        return str(common.parent)
                if git_meta.is_dir():
                    return str(directory)
            except (OSError, ValueError, RuntimeError):
                continue
    return ""


@lru_cache(maxsize=8192)
def path_project(path):
    if not path or not os.path.isabs(path):
        return None
    parts = Path(path).parts
    basename = project_label(path)
    if not basename or path in (str(Path.home()), str(Path(path).anchor)):
        return None
    if any(seg.casefold() in {"system32", "windows"} for seg in parts[1:]):
        return None
    if os.path.isfile(path) or FILE_SUFFIX_RE.search(basename):
        return None
    root = repo_root(path)
    if root and not is_container(root):
        return root, "仓库"
    if is_container(path) or basename.casefold() in JUNK_SEGMENTS:
        return None
    if any(x.casefold() == "appdata" for x in parts[1:]):
        return None
    if any(TIMESTAMPISH.match(x) for x in parts[1:-1]):
        return None
    for index, seg in enumerate(parts[1:-1], 1):
        if seg.casefold() in CONTAINER_NAMES:
            candidate = str(Path(*parts[:index + 2]))
            if is_container(candidate) or project_label(candidate).casefold() in JUNK_SEGMENTS:
                continue
            path = candidate
    if any(seg.casefold() in JUNK_SEGMENTS for seg in Path(path).parts[1:]):
        return None
    if not os.path.isdir(path):
        return None
    return path, "目录"


@lru_cache(maxsize=8192)
def project_from_file(path):
    if not os.path.isabs(path) or not os.path.isfile(path):
        return None
    parent = str(Path(path).parent)
    root = repo_root(parent)
    if root and not is_container(root):
        return root, "仓库内的工具操作"
    result = path_project(parent)
    if not result:
        return None
    for candidate in (Path(parent), *Path(parent).parents):
        markers = ("pyproject.toml", "package.json", "Cargo.toml", "go.mod", "pom.xml", "SKILL.md")
        if any((candidate / marker).is_file() for marker in markers):
            return str(candidate), "有项目清单的工具操作"
        if path_key(str(candidate)) == path_key(result[0]):
            break
    return None


def note_project_files(metadata, args, cwd):
    if isinstance(args, str) and args.startswith("{"):
        try:
            args = json.loads(args)
        except ValueError:
            return
    if not isinstance(args, dict):
        return
    files = metadata.setdefault("file_refs", set())
    if len(files) >= 100:
        return
    for key in ("file_path", "filePath", "path", "target_file", "targetFile"):
        value = args.get(key)
        if isinstance(value, str) and value:
            files.add(clean_path(os.path.join(cwd, value)))


def resolve_projects(records, sessions, aliases):
    by_session = defaultdict(list)
    for record in records:
        by_session[(record["tool"], record["session_id"])].append(record)
    config = aliases if isinstance(aliases, dict) else {}
    labels = config.get("labels", config)
    paths = {path_key(clean_path(k)): v for k, v in config.get("paths", {}).items()}
    overrides = config.get("sessions", {})
    for session in sessions:
        tool, sid = session.get("tool"), session.get("id")
        rows = by_session.get((tool, sid), [])
        cwd = clean_path(session.get("cwd"))
        # Repeated file mentions and model-generated titles never create a project.
        candidates = {clean_path(row.get("project_path")) for row in rows}
        candidates.update(clean_path(x) for x in session.get("workspaces", []))
        candidates.discard("")
        explicit = overrides.get(f"{tool}:{sid}") or paths.get(path_key(cwd))
        resolved = {item for path in candidates if (item := path_project(path))}
        roots = {path_key(path) for path, _ in resolved}
        direct = path_project(cwd)
        if not direct and not roots:
            anchored = {p for ref in session.get("file_refs", []) if (p := project_from_file(ref))}
            if len({path_key(root) for root, _ in anchored}) == 1:
                resolved = anchored
                roots = {path_key(root) for root, _ in resolved}
        if explicit:
            mapped_path = clean_path(explicit)
            if os.path.isabs(mapped_path):
                choice = (mapped_path, "手动确认")
            else:
                choice = (str(explicit), "手动确认")
        elif direct and (not roots or roots == {path_key(direct[0])}):
            choice = direct
        elif len(roots) == 1 and (not direct or path_key(direct[0]) in roots):
            choice = min(resolved, key=lambda x: (x[1] != "仓库", path_key(x[0]), x[0]))
        else:
            choice = None
        if choice:
            root, evidence = choice
            pid = ("path:" + path_key(root)) if os.path.isabs(root) else ("manual:" + root)
            basename = project_label(root)
            name = labels.get(root) or labels.get(pid) or labels.get(basename) or basename
            path = root if os.path.isabs(root) else ""
        else:
            pid, name, path, evidence = "unassigned", "待确认", "", "待确认"
        session.update(project_id=pid, project=name, project_path=path, project_evidence=evidence)
        for row in rows:
            row.update(project_id=pid, project=name, project_path=path, project_evidence=evidence)


# --------------------------------------------------------------------------
# source readers
# --------------------------------------------------------------------------
def open_sqlite(path):
    """Use the live SQLite snapshot in read-only mode, including committed WAL data."""
    try:
        return sqlite3.connect(Path(path).resolve().as_uri() + "?mode=ro", uri=True, timeout=2)
    except (sqlite3.Error, OSError):
        return None


# --------------------------------------------------------------------------
# zstd support (codex rolls up old sessions as .jsonl.zst)
# --------------------------------------------------------------------------
def zstd_reader(path):
    try:
        try:
            from compression import zstd
        except ImportError:
            import io
            try:
                import zstandard
            except ImportError:
                vendor = Path(__file__).with_name("_vendor")
                if not vendor.is_dir():
                    return None
                if str(vendor) not in sys.path:
                    sys.path.append(str(vendor))
                import zstandard
            stream = zstandard.ZstdDecompressor().stream_reader(open(path, "rb"))
            return io.TextIOWrapper(stream, encoding="utf-8", errors="replace")
        return zstd.open(path, "rt", encoding="utf-8", errors="replace")
    except (ImportError, OSError):
        return None


def iter_lines(path):
    """Yield text lines from .jsonl or .jsonl.zst. Records failures in LINE_ERRORS."""
    if path.endswith(".zst"):
        fh = zstd_reader(path)
        if fh is None:
            LINE_ERRORS.append((path, "zstd unavailable"))
            return
        try:
            for line in fh:
                yield line
        except Exception as ex:
            LINE_ERRORS.append((path, repr(ex)))
        finally:
            try:
                fh.close()
            except Exception:
                pass
        return
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                yield line
    except Exception as ex:
        LINE_ERRORS.append((path, repr(ex)))
        if os.environ.get("AYR_DEBUG"):
            print("[debug] cannot read %s: %r" % (path, ex), file=sys.stderr)
        return


def iter_json_lines(path):
    for line in iter_lines(path):
        line = line.strip()
        if not line:
            continue
        try:
            yield json.loads(line)
        except (ValueError, UnicodeError):
            LINE_ERRORS.append((path, "invalid JSON line"))
            continue


# --------------------------------------------------------------------------
# record model
# --------------------------------------------------------------------------
def rec(tool, tool_name, *, project=None, project_path=None, session_id=None,
        ts=None, role="user", tin=0, tout=0, cached=None, reasoning=None,
        usage_known=False, model=None, text=""):
    if ts is None or not math.isfinite(ts):
        return None
    return {
        "tool": tool,
        "tool_name": tool_name,
        "project": project or "未标注项目",
        "project_path": project_path or "",
        "session_id": session_id or "",
        "ts": float(ts),
        "role": role,
        "tin": int(tin or 0),
        "tout": int(tout or 0),
        "cached": cached, "reasoning": reasoning, "usage_known": usage_known,
        "model": model or "",
        "text": text or "",
    }


# --------------------------------------------------------------------------
# parser: claude-code / workbuddy (same transcript schema)
# --------------------------------------------------------------------------
def _flatten_text(content):
    """content may be str, list of blocks, or dict."""
    if isinstance(content, str):
        return content
    if isinstance(content, dict):
        return content.get("text") or content.get("content") or ""
    if isinstance(content, list):
        out = []
        for b in content:
            if isinstance(b, str):
                out.append(b)
            elif isinstance(b, dict):
                if b.get("type") in (None, "text", "input_text", "output_text"):
                    if b.get("text"):
                        out.append(str(b["text"]))
        return " ".join(out)
    return ""


def counter_value(obj, key):
    value = obj.get(key)
    return value if type(value) is int and value >= 0 else None


def standard_usage(raw, *, workbuddy=False):
    if not isinstance(raw, dict):
        return None
    keys = ("input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens")
    values = {key: counter_value(raw, key) for key in keys}
    if any(values[k] is None for k in keys[:2]) or any(
            k in raw and values[k] is None for k in keys[2:]):
        return None
    tin, tout, read, write = (values[key] or 0 for key in keys)
    full = tin + read + write
    if workbuddy:
        reported = counter_value(raw, "total_tokens")
        if reported == tin + tout:
            full = tin
        elif reported != full + tout:
            return None
    if not (full or tout) or read > full:
        return None
    return dict(tin=full, tout=tout, cached=values["cache_read_input_tokens"], usage_known=True)


def workbuddy_usage(raw, provider):
    """Three views of one call. Require matching totals, never add the views."""
    usage = standard_usage(raw, workbuddy=True)
    source = provider.get("rawUsage")
    if isinstance(source, dict):
        prompt, out, total, hits, miss, thinking = (counter_value(source, k) for k in (
            "prompt_tokens", "completion_tokens", "total_tokens", "prompt_cache_hit_tokens",
            "prompt_cache_miss_tokens", "completion_thinking_tokens"))
        if None not in (prompt, out, total):
            if not total or prompt + out != total:
                return None
            if usage and (usage["tin"], usage["tout"]) != (prompt, out):
                return None
            if not usage and raw:
                return None
            usage = usage or dict(tin=prompt, tout=out, cached=None, usage_known=True)
            if hits is not None and hits <= prompt and miss in (None, prompt - hits):
                if usage["cached"] is None or usage["cached"] == hits:
                    usage["cached"] = hits
                elif hits or miss is not None:
                    usage["cached"] = None
            if thinking is not None and thinking <= out:
                usage["reasoning"] = thinking
    mirror = provider.get("usage")
    if isinstance(mirror, dict) and usage:
        if counter_value(mirror, "totalTokens") not in (None, usage["tin"] + usage["tout"]):
            return None
    return usage


def session_from_records(sid, rows, metadata):
    messages = [row for row in rows if row["role"] == "user"]
    return {
        "id": sid, "start": min(row["ts"] for row in rows), "end": max(row["ts"] for row in rows),
        "title": metadata.get("title") or next((row["text"] for row in messages), ""),
        "cwd": metadata.get("cwd") or next((row["project_path"] for row in rows if row["project_path"]), ""),
        "model": next((row["model"] for row in reversed(rows) if row["model"]), ""),
        "workspaces": metadata.get("workspaces", []),
        "file_refs": metadata.get("file_refs", []),
    }


def merge_usage_record(target, key, row):
    before = target.get(key)
    if before is None or (row["usage_known"], row["ts"], row["tout"], row["tin"]) > (
        before["usage_known"], before["ts"], before["tout"], before["tin"]
    ):
        target[key] = row


def parse_claude_like(tool, tool_name, root, note="", *, cutoff=None):
    if not exists(root):
        return [], [], 0, 0, "not_found"
    files = sorted(glob.glob(p(root, "**", "*.jsonl"), recursive=True))
    is_wb = tool == "workbuddy"
    messages, replies, metadata = {}, {}, defaultdict(dict)
    errors_before = len(LINE_ERRORS)
    for path in files:
        for d in iter_json_lines(path):
            if not isinstance(d, dict):
                continue
            kind = d.get("type")
            msg = d.get("message")
            msg = msg if isinstance(msg, dict) else {}
            sid = d.get("sessionId") or d.get("session_id") or Path(path).stem
            if kind in ("ai-title", "custom-title"):
                metadata[sid]["title"] = d.get("aiTitle") or d.get("customTitle") or ""
                continue
            cwd_hint = d.get("cwd") or msg.get("cwd") or ""
            if is_wb and kind == "function_call":
                note_project_files(metadata[sid], d.get("arguments"), cwd_hint)
            if not is_wb and kind == "assistant" and isinstance(msg.get("content"), list):
                for part in msg["content"]:
                    if isinstance(part, dict) and part.get("type") == "tool_use":
                        note_project_files(metadata[sid], part.get("input"), cwd_hint)
            role = d.get("role") or msg.get("role") or kind
            if is_wb and kind == "function_call":
                role = "assistant"
            if role not in ("user", "assistant"):
                continue
            ts = parse_ts(d.get("timestamp") or d.get("createdAt") or msg.get("timestamp"))
            if ts is None or not math.isfinite(ts) or (cutoff is not None and ts > cutoff):
                continue
            cwd = d.get("cwd") or msg.get("cwd") or d.get("projectPath") or ""
            fields = dict(project_path=cwd, session_id=sid, ts=ts, role=role)
            uid = d.get("uuid") or d.get("id") or d.get("messageId")
            content = d.get("content", msg.get("content", d.get("text")))
            if role == "user":
                if d.get("isMeta") or d.get("isCompactSummary") or d.get("isSidechain"):
                    continue
                text = _flatten_text(content)
                if not isinstance(text, str) or not text.strip():
                    continue
                metadata[sid].setdefault("cwd", cwd)
                row = rec(tool, tool_name, **fields, text=snippet(text))
                messages.setdefault((sid, uid or (ts, text)), row)
                continue
            raw = msg.get("usage") or d.get("usage") or d.get("tokens")
            provider = d.get("providerData") or {}
            provider = provider if isinstance(provider, dict) else {}
            usage = workbuddy_usage(raw, provider) if is_wb else standard_usage(raw)
            model = msg.get("model") or d.get("model") or d.get("modelID") or provider.get("requestModelName")
            if model == "<synthetic>":
                continue
            fields.update(model=model)
            row = rec(tool, tool_name, **fields, **(usage or {}))
            # WorkBuddy tool calls can carry the provider message's usage too.
            mid = msg.get("id") or d.get("requestId")
            if is_wb and provider.get("conversationRequestId") and provider.get("stepSeq") is not None:
                mid = (sid, provider["conversationRequestId"], provider["stepSeq"])
            if is_wb and not usage and not raw and not provider.get("rawUsage") and (
                    provider.get("skipRun") or provider.get("error") or not mid):
                continue
            if is_wb and kind == "function_call" and not mid:
                # A tool call ID is not a model request ID.
                continue
            key = ("response", mid) if mid else (sid, uid or (ts, row["tin"], row["tout"]))
            merge_usage_record(replies, key, row)
    records = [row for row in [*messages.values(), *replies.values()] if row is not None]
    grouped = defaultdict(list)
    for row in records:
        grouped[row["session_id"]].append(row)
    sessions = [session_from_records(sid, rows, metadata[sid]) for sid, rows in grouped.items()]
    errors = len(LINE_ERRORS) - errors_before
    status = "full" if records else ("locked" if errors else "empty" if files else "not_found")
    return records, sessions, len(files), errors, status


def codex_counters(obj):
    if not isinstance(obj, dict):
        return None
    keys = ("input_tokens", "output_tokens", "cached_input_tokens", "reasoning_output_tokens")
    values = tuple(counter_value(obj, key) for key in keys)
    return values if None not in values[:2] else None


def codex_delta(total, previous):
    return tuple(a - b if a is not None and b is not None and a >= b else None
                 for a, b in zip(total, previous))


def parse_codex(root, archived_root=None, *, cutoff=None):
    paths = sorted({path for base in (root, archived_root) if base
                    for pattern in ("rollout-*.jsonl", "rollout-*.jsonl.zst")
                    for path in glob.glob(p(base, "**", pattern), recursive=True)})
    if not paths:
        return [], [], 0, 0, "not_found"
    errors_before = len(LINE_ERRORS)
    issues = 0
    buffers = defaultdict(list)
    metadata = {}
    for path in paths:
        sid = ""
        cwd, model = "", ""
        for order, d in enumerate(iter_json_lines(path)):
            if not isinstance(d, dict):
                continue
            kind = d.get("type")
            data = d.get("payload")
            if not isinstance(data, dict):
                continue
            ts = parse_ts(d.get("timestamp"))
            if kind == "session_meta":
                sid = data.get("id") or data.get("session_id") or Path(path).name.split(".jsonl")[0]
                cwd = data.get("cwd") or ""
                meta = metadata.setdefault(sid, {"cwd": cwd, "start": parse_ts(data.get("timestamp")) or ts,
                                                 "fork": bool(data.get("forked_from_id") or data.get("history_base"))})
                if not meta["cwd"]:
                    meta["cwd"] = cwd
                continue
            if not sid or ts is None or not math.isfinite(ts) or (cutoff is not None and ts > cutoff):
                continue
            if kind == "turn_context":
                cwd = data.get("cwd") or cwd
                model = data.get("model") or model
                continue
            subtype = data.get("type")
            if kind == "response_item" and subtype == "function_call":
                note_project_files(metadata[sid], data.get("arguments"), cwd)
            if kind == "token_usage_record":
                if data.get("thread_id") and data["thread_id"] != sid:
                    continue
                ident = data.get("response_id")
                usage = codex_counters(data.get("usage"))
                if ident and usage is not None:
                    reported = counter_value(data.get("usage"), "total_tokens")
                    if reported is not None and reported != sum(usage[:2]):
                        issues += 1
                        continue
                    cumulative = codex_counters(data.get("thread_token_usage"))
                    buffers[sid].append((ts, order, "raw", ident, usage, cumulative, cwd, model))
            elif kind == "event_msg" and subtype == "token_count":
                info = data.get("info") or {}
                total = codex_counters(info.get("total_token_usage"))
                last = codex_counters(info.get("last_token_usage"))
                if total is not None or last is not None:
                    buffers[sid].append((ts, order, "snapshot", "", total, last, cwd, model))
            elif ((kind == "response_item" and subtype == "message" and data.get("role") == "user")
                  or (kind == "event_msg" and subtype == "user_message")):
                source = "user" if kind == "event_msg" else "fallback-user"
                words = _flatten_text(data.get("message") if source == "user" else data.get("content"))
                if not isinstance(words, str) or not words.strip() or words.lstrip().startswith((
                    "<user_instructions>", "<environment_context>", "<permissions instructions>",
                )):
                    continue
                buffers[sid].append((ts, order, source, data.get("id") or "", snippet(words), None, cwd, model))

    records, sessions, seen_response = [], [], set()
    for sid, events in buffers.items():
        meta = metadata[sid]
        thread_total = None
        start = meta["start"]
        events.sort(key=lambda entry: (entry[0], entry[1]))
        rows, seen = [], set()
        first_raw = next((ev[0] for ev in events if ev[2] == "raw"), float("inf"))
        canonical_user = any(ev[2] == "user" for ev in events)
        running = (0, 0, 0, 0)
        for ts, _, kind, ident, value, last, cwd, model in events:
            event_key = (ts, kind, ident, value, last)
            if event_key in seen:
                continue
            seen.add(event_key)
            common = dict(ts=ts, project_path=cwd, model=model, session_id=sid)
            inherited = start is not None and ts < start
            if kind in ("user", "fallback-user"):
                if not inherited and (kind == "user" or not canonical_user):
                    rows.append(rec("codex", "Codex", **common, text=value))
                continue
            if kind == "raw":
                if ident in seen_response or inherited:
                    continue
                seen_response.add(ident)
                delta = value
                # Some requests (e.g. compaction) have no matching token_count.
                # Check the independent thread counter without billing the delta again.
                verified = False
                if last is not None:
                    if thread_total is not None:
                        verified = codex_delta(last, thread_total)[:2] == value[:2]
                        if not verified:
                            issues += 1
                    else:
                        verified = last[:2] == value[:2]
                thread_total = last
            else:
                if value is not None:
                    if inherited:
                        running = value
                        continue
                    if meta["fork"] and running == (0, 0, 0, 0):
                        # Inherited history can appear as the first cumulative snapshot.
                        running = value
                        if ts < first_raw and last and value[:2] == last[:2]:
                            delta = last
                        else:
                            continue
                    else:
                        delta = codex_delta(value, running)
                        prior, running = running, value
                        if None in delta[:2]:
                            if last is not None and value[:2] == last[:2]:
                                delta = last
                            else:
                                running = prior
                                issues += 1
                                continue
                elif last is not None and not inherited:
                    delta = last
                    running = tuple(a + b if a is not None and b is not None else None
                                    for a, b in zip(running, last))
                else:
                    continue
                if ts >= first_raw:
                    continue
            tin, tout, cached, reasoning = delta
            if tin or tout:
                row = rec("codex", "Codex", **common, role="assistant", tin=tin, tout=tout,
                          cached=cached if cached is not None and cached <= tin else None,
                          reasoning=reasoning if reasoning is not None and reasoning <= tout else None,
                          usage_known=True)
                row["counter_match"] = verified if kind == "raw" else False
                row["from_snapshot"] = kind != "raw"
                rows.append(row)
        if rows:
            records.extend(rows)
            sessions.append(session_from_records(sid, rows, meta))
    errors = issues + len(LINE_ERRORS) - errors_before
    return records, sessions, len(paths), errors, "full" if records and not errors else "partial"


def parse_cursor(db_path):
    records, sessions, files, errors = [], [], 0, 0
    if not exists(db_path):
        return records, sessions, files, errors, "not_found"
    con = open_sqlite(db_path)
    if con is None:
        return records, sessions, files, errors, "unreadable"
    files = 1
    try:
        composers = {}
        for key, val in con.execute("select key, value from cursorDiskKV where key like 'composerData:%'"):
            try:
                d = json.loads(val)
            except Exception:
                continue
            cid = d.get("composerId") or key.split(":", 1)[1]
            uri = ""
            ctx = d.get("context") or {}
            folders = ctx.get("folderSelections") or []
            if isinstance(folders, list) and folders:
                first = folders[0]
                if isinstance(first, dict):
                    uri = first.get("uri") or first.get("path") or ""
            files_attached = d.get("allAttachedFileCodeChunksUris") or []
            composers[cid] = {
                "id": cid,
                "created": parse_ts(d.get("createdAt")),
                "updated": parse_ts(d.get("lastUpdatedAt")) or parse_ts(d.get("createdAt")),
                "uri": uri,
                "files": files_attached[:5],
                "name": d.get("name") or "",
                "msgs": 0, "tokens": 0, "start": None, "end": None, "first_text": "",
                "models": Counter(),
            }
        bubble_rows = con.execute(
            "select key, value from cursorDiskKV where key like 'bubbleId:%'").fetchall()
        for key, val in bubble_rows:
            parts = key.split(":")
            if len(parts) < 3:
                continue
            cid = parts[1]
            try:
                d = json.loads(val)
            except Exception:
                continue
            ts = parse_ts(d.get("createdAt"))
            c = composers.get(cid)
            if c is None:
                if not ts:
                    continue
                c = composers.setdefault(cid, {"id": cid, "created": ts, "updated": ts, "uri": "", "files": [],
                                               "msgs": 0, "tokens": 0, "start": None, "end": None,
                                               "first_text": "", "models": Counter(), "name": ""})
            if not ts:
                ts = c.get("created")
            if not ts:
                continue
            typ = d.get("type")
            tok = d.get("tokenCount") or {}
            tin, tout = tok.get("inputTokens") or 0, tok.get("outputTokens") or 0
            proj = ""
            if c["uri"]:
                proj = clean_path(c["uri"])
            elif c["files"]:
                attached = clean_path(c["files"][0])
                if attached and os.path.isfile(attached):
                    proj = repo_root(str(Path(attached).parent))
            label = project_label(proj, "") if proj else ""
            if not label or label == "未标注项目":
                label = "待确认"
            if typ == 1:
                c["msgs"] += 1
                if not c["first_text"]:
                    c["first_text"] = snippet(d.get("text") or "")
                r = rec("cursor", "Cursor", project=label,
                        project_path=proj, session_id=cid, ts=ts, role="user", text=snippet(d.get("text") or ""))
            else:
                mi = d.get("modelInfo") or {}
                model = mi.get("modelName") or ""
                if model:
                    c["models"][model] += 1
                r = rec("cursor", "Cursor", project=label,
                        project_path=proj, session_id=cid, ts=ts, role="assistant",
                        tin=tin, tout=tout, model=model, usage_known=bool(tin or tout))
            if r:
                records.append(r)
            c["start"] = min(c["start"] or ts, ts)
            c["end"] = max(c["end"] or ts, ts)
            c["tokens"] += tin + tout
        for c in composers.values():
            if not c["start"]:
                continue
            c["cwd"] = clean_path(c["uri"])
            c["title"] = c.get("name") or c["first_text"]
            c["model"] = c["models"].most_common(1)[0][0] if c["models"] else ""
            sessions.append(c)
    except Exception:
        errors += 1
    finally:
        try:
            con.close()
        except Exception:
            pass
    return records, sessions, files, errors, "full" if records else "partial"


# --------------------------------------------------------------------------
# parser: opencode (sqlite db)
# --------------------------------------------------------------------------
def parse_opencode(db_path):
    if not exists(db_path):
        return [], [], 0, 0, "not_found"
    con = open_sqlite(db_path)
    if con is None:
        return [], [], 1, 1, "unreadable"
    meta, entries, errors = {}, {}, 0
    try:
        tables = {row[0] for row in con.execute("select name from sqlite_master where type='table'")}
        schemas = [
            ("session_v2", "session_message", "type", "time_created"),
            ("session", "message", "NULL", "NULL"),
        ]
        for session_table, message_table, role_column, time_column in schemas:
            if not {session_table, message_table} <= tables:
                continue
            try:
                for sid, title, cwd, created in con.execute(
                    f"select id, title, directory, time_created from {session_table}"
                ):
                    meta.setdefault(sid, {"cwd": cwd or "", "title": title or "", "start": parse_ts(created)})
                for mid, sid, role, ts, raw in con.execute(
                    f"select id, session_id, {role_column}, {time_column}, data from {message_table}"
                ):
                    try:
                        d = json.loads(raw)
                        session = meta.get(sid)
                        role = role or d.get("role")
                        if not session or role not in ("user", "assistant"):
                            continue
                        ts = parse_ts(ts or (d.get("time") or {}).get("created"))
                        text = d.get("text")
                        summary = d.get("summary")
                        if not text and isinstance(summary, dict):
                            text = summary.get("body") or summary.get("title")
                        token_map = d.get("tokens") or {}
                        cache = token_map.get("cache") or {}
                        cached, written = (counter_value(cache, k) for k in ("read", "write"))
                        tin = (counter_value(token_map, "input") or 0) + (cached or 0) + (written or 0)
                        reasoning = counter_value(token_map, "reasoning")
                        tout = (counter_value(token_map, "output") or 0) + (reasoning or 0)
                        reported = counter_value(token_map, "total")
                        known = role == "assistant" and bool(tin or tout) and reported in (None, tin + tout)
                        model = d.get("modelID") or d.get("model") or ""
                        if isinstance(model, dict):
                            model = model.get("id") or model.get("modelID") or ""
                        row = rec("opencode", "OpenCode", project_path=session["cwd"], session_id=sid, ts=ts,
                                  role=role, tin=tin if known else 0, tout=tout if known else 0,
                                  cached=cached, reasoning=reasoning, usage_known=known, model=model,
                                  text=snippet(text) if role == "user" else "")
                        if row and (mid not in entries or known and not entries[mid]["usage_known"]):
                            entries[mid] = row
                    except (ValueError, AttributeError, TypeError):
                        errors += 1
            except sqlite3.Error:
                errors += 1
    except sqlite3.Error:
        errors += 1
    finally:
        con.close()
    records = list(entries.values())
    grouped = defaultdict(list)
    for row in records:
        grouped[row["session_id"]].append(row)
    sessions = [session_from_records(sid, rows, meta[sid]) for sid, rows in grouped.items()]
    return records, sessions, 1, errors, "full" if records and not errors else "partial"


# --------------------------------------------------------------------------
# parser: antigravity (summary-only sqlite)
# --------------------------------------------------------------------------
def parse_antigravity(db_path):
    sessions, records = [], []
    if not exists(db_path):
        return records, sessions, 0, 0, "not_found"
    con = open_sqlite(db_path)
    if con is None:
        return records, sessions, 1, 0, "unreadable"
    errors = 0
    try:
        rows = con.execute(
            "select conversation_id, title, step_count, last_modified_time, workspace_uris "
            "from conversation_summaries").fetchall()
        for cid, title, steps, mtime, wu in rows:
            ts = parse_ts(mtime)
            # Sync placeholders may carry year 0001, not a conversation date.
            if ts is None or not math.isfinite(ts) or not 0 < ts < 253402214400:
                continue
            ws = ""
            try:
                arr = json.loads(wu) if wu else []
                if isinstance(arr, list) and arr:
                    ws = re.sub(r"^file:///?", "", str(arr[0]))
            except Exception:
                ws = ""
            sessions.append({"id": cid, "title": title or "", "start": ts, "end": ts,
                             "msgs": 0, "tokens": 0, "cwd": clean_path(ws),
                             "project": project_label(ws, "Antigravity"), "model": ""})
    except sqlite3.Error:
        errors += 1
    finally:
        con.close()
    return records, sessions, 1, errors, "summary" if not errors else "partial"


# --------------------------------------------------------------------------
# footprint: app present but history not readable locally
# --------------------------------------------------------------------------
FOOTPRINT_SKIP = {
    "Cache", "Code Cache", "GPUCache", "CachedData", "ShaderCache", "DawnCache",
    "DawnGraphiteCache", "DawnWebGPUCache", "Crashpad", "logs", "log", "Crash Reports",
    "blob_storage", "Service Worker", "Installer", "Temp", "tmp",
}


def footprint(paths, max_files=6000):
    """Return (first_seen_ts, last_seen_ts, distinct_days) from file mtimes."""
    stamps = []
    count = 0
    for base in paths:
        if not exists(base):
            continue
        if os.path.isfile(base):
            try:
                stamps.append(os.path.getmtime(base))
            except OSError:
                pass
            continue
        for root, dirs, files in os.walk(base):
            dirs[:] = [d for d in dirs if d not in FOOTPRINT_SKIP]
            for f in files:
                if count >= max_files:
                    break
                try:
                    st = os.stat(p(root, f))
                except OSError:
                    continue
                stamps.append(st.st_mtime)
                count += 1
            if count >= max_files:
                break
        if count >= max_files:
            break
    if not stamps:
        return None, None, []
    stamps.sort()
    return stamps[0], stamps[-1], sorted({day_of(s) for s in stamps})


# --------------------------------------------------------------------------
# registry
# --------------------------------------------------------------------------
def build_registry():
    """each entry: (id, display name, status, paths, note)"""
    reg = []

    reg.append({
        "id": "claude_code", "name": "Claude Code", "kind": "transcript",
        "root": p(HOME, ".claude", "projects"),
        "note": "按消息 ID 合并流式片段。输入含缓存写入和读取，排除合成回复。",
    })
    reg.append({
        "id": "workbuddy", "name": "WorkBuddy", "kind": "transcript",
        "root": p(HOME, ".workbuddy", "projects"),
        "note": "按会话、请求和步骤去重，交叉核对原始用量。命中缓存已含在输入中。",
    })
    reg.append({
        "id": "codex", "name": "Codex", "kind": "codex",
        "root": p(os.environ.get("CODEX_HOME") or p(HOME, ".codex"), "sessions"),
        "archived": p(os.environ.get("CODEX_HOME") or p(HOME, ".codex"), "archived_sessions"),
        "note": "按响应 ID 去重，含上下文压缩。线程累计仅用于校验，旧记录按累计增量补齐。",
    })
    reg.append({
        "id": "cursor", "name": "Cursor", "kind": "cursor",
        "root": p(ROAMING, "Cursor", "User", "globalStorage", "state.vscdb"),
        "note": "本地 SQLite 气泡记录，token 字段常为空",
    })
    reg.append({
        "id": "opencode", "name": "OpenCode", "kind": "opencode",
        "root": p(HOME, ".local", "share", "opencode", "opencode.db"),
        "note": "本地 SQLite 会话，含 token",
    })
    reg.append({
        "id": "antigravity", "name": "Antigravity", "kind": "antigravity",
        "root": p(HOME, ".gemini", "antigravity", "conversation_summaries.db"),
        "cli": p(HOME, ".gemini", "antigravity-cli", "conversation_summaries.db"),
        "note": "仅索引摘要，有会话数与最后修改时间，无 token",
    })

    # detected but history is encrypted / server-side only
    reg.append({
        "id": "doubao", "name": "豆包", "kind": "footprint",
        "paths": [p(LOCAL, "Doubao", "User Data", "Default", "Local Storage"),
                  p(LOCAL, "Doubao", "User Data", "sdk_storage"),
                  p(LOCAL, "Doubao", "User Data", "User Data")],
        "note": "本地消息库为加密格式，只能按文件痕迹估算使用区间",
    })
    reg.append({
        "id": "trae", "name": "TRAE", "kind": "footprint",
        "paths": [p(ROAMING, "TRAE SOLO CN", "User", "globalStorage", "state.vscdb"),
                  p(ROAMING, "TRAE SOLO CN", "Local Storage")],
        "note": "会话在云端，本地只有界面状态",
    })
    reg.append({
        "id": "qoder", "name": "Qoder", "kind": "footprint",
        "paths": [p(ROAMING, "Qoder"), p(LOCAL, "Qoder")],
        "note": "未发现本地会话文件",
    })
    reg.append({
        "id": "claude_desktop", "name": "Claude（桌面端）", "kind": "footprint",
        "paths": [p(LOCAL, "Claude-Data"), p(LOCAL, "Claude")],
        "note": "桌面端对话在云端，本地仅缓存",
    })
    reg.append({
        "id": "codebuddy", "name": "CodeBuddy", "kind": "footprint",
        "paths": [p(HOME, ".codebuddy")],
        "note": "本地只有日志与技能目录",
    })
    reg.append({
        "id": "gemini_cli", "name": "Gemini CLI", "kind": "footprint",
        "paths": [p(HOME, ".gemini", "config")],
        "note": "未发现可读会话文件",
    })
    return reg


# --------------------------------------------------------------------------
# aggregation
# --------------------------------------------------------------------------
def usage_totals(rows):
    known = [row for row in rows if row["usage_known"]]
    cache_known = [row["cached"] for row in known if row["cached"] is not None]
    reasoning_known = [row["reasoning"] for row in known if row["reasoning"] is not None]
    tin = sum(row["tin"] for row in known)
    tout = sum(row["tout"] for row in known)
    return {
        "tokens": tin + tout if known else None,
        "tokens_in": tin if known else None,
        "tokens_out": tout if known else None,
        "cached_input": sum(cache_known) if cache_known else None,
        "excluding_known_cache": tin + tout - sum(cache_known) if cache_known else None,
        "cache_unknown_records": len(known) - len(cache_known),
        "cache_unknown_input": sum(row["tin"] for row in known if row["cached"] is None),
        "reasoning_output": sum(reasoning_known) if reasoning_known else None,
        "usage_records": len(known),
        "unknown_replies": sum(row["role"] == "assistant" and not row["usage_known"] for row in rows),
        "usage_days": len({day_of(row["ts"]) for row in known}),
    }


def _group(rows, key):
    out = defaultdict(list)
    for row in rows:
        out[row.get(key) or ""].append(row)
    return out


def aggregate(records, sessions, tools_meta, year, host):
    records = sorted((row for row in records if day_of(row["ts"]).startswith(str(year))),
                     key=lambda row: row["ts"])
    by_day, by_month, by_tool, by_session, by_project = [defaultdict(list) for _ in range(5)]
    hour_hist, weekday_hist = [0] * 24, [0] * 7
    for row in records:
        day = day_of(row["ts"])
        by_day[day].append(row)
        by_month[day[:7]].append(row)
        by_tool[row["tool"]].append(row)
        by_session[(row["tool"], row["session_id"])].append(row)
        by_project[row.get("project_id", "unassigned")].append(row)
        if row["role"] == "user":
            local_time = dt.datetime.fromtimestamp(row["ts"], TZ)
            hour_hist[local_time.hour] += 1
            weekday_hist[local_time.weekday()] += 1

    def user_count(rows):
        return sum(row["role"] == "user" for row in rows)

    def session_count(rows):
        return len({(row["tool"], row["session_id"]) for row in rows})

    def active_days(rows):
        return len({day_of(row["ts"]) for row in rows if row["role"] == "user"})

    sess_out, session_times = [], defaultdict(list)
    for session in sessions:
        tool = session.get("tool")
        sid = session.get("id")
        rows = by_session.get((tool, sid), [])
        if rows:
            start, end = rows[0]["ts"], rows[-1]["ts"]
        elif tool == "antigravity" and session.get("start") and day_of(session["start"]).startswith(str(year)):
            start = end = session["start"]
        else:
            continue
        session_times[tool].append((start, end))
        sess_out.append({
            "id": f"{tool}:{sid}", "tool": tool, "tool_name": session.get("tool_name", ""),
            "project": session.get("project", "待确认"), "project_id": session.get("project_id", "unassigned"),
            "project_evidence": session.get("project_evidence", "待确认"),
            "start": start, "end": end, "day": day_of(start), "msgs": user_count(rows),
            "start_hm": hhmm(start), "end_hm": hhmm(end), "model": session.get("model", ""),
            "title": session.get("title", ""), **usage_totals(rows),
        })

    tools_out = []
    for info in tools_meta:
        tool = info["id"]
        rows, times = by_tool[tool], session_times[tool]
        counts = usage_totals(rows)
        models = Counter(row["model"] for row in rows if row["model"])
        chat_sessions = {(r["tool"], r["session_id"]) for r in rows if r["role"] == "user"}
        usage_sessions = {(r["tool"], r["session_id"]) for r in rows if r["usage_known"]}
        coverage = "unknown"
        if counts["usage_records"]:
            coverage = "partial" if (chat_sessions - usage_sessions or counts["unknown_replies"]
                                     or info.get("errors") or info.get("read_failures")) else "recorded"
        item = dict(info, **counts, sessions=len(times), msgs=user_count(rows), active_days=active_days(rows),
                    models=[name for name, _ in models.most_common(3)], token_coverage=coverage,
                    sessions_with_usage=len(usage_sessions))
        if tool == "codex":
            item["counter_matches"] = sum(bool(row.get("counter_match")) for row in rows)
            item["snapshot_records"] = sum(bool(row.get("from_snapshot")) for row in rows)
        if times:
            item.update(first_day=day_of(min(t[0] for t in times)), last_day=day_of(max(t[1] for t in times)))
        tools_out.append(item)
    tools_out.sort(key=lambda tool: (-tool["msgs"], tool["name"]))

    days = [
        {"d": day, "msgs": user_count(rows), "sessions": session_count(rows),
         "first": hhmm(rows[0]["ts"]), "last": hhmm(rows[-1]["ts"]),
         "tools": [name for name, _ in Counter(row["tool_name"] for row in rows).most_common(4)],
         **usage_totals(rows)}
        for day, rows in by_day.items()
    ]
    monthly = [
        {"m": month, "msgs": user_count(rows), "sessions": session_count(rows),
         "days": active_days(rows), **usage_totals(rows)}
        for month, rows in by_month.items()
    ]
    projects = []
    for pid, rows in by_project.items():
        first = rows[0]
        hours = Counter(int(hhmm(row["ts"])[:2]) for row in rows if row["role"] == "user")
        projects.append({
            "id": pid, "name": first["project"] if pid != "unassigned" else "待确认",
            "path": first["project_path"] if pid != "unassigned" else "",
            "evidence": first.get("project_evidence", "待确认"), "msgs": user_count(rows),
            "sessions": session_count(rows), "days": active_days(rows),
            "first_day": day_of(first["ts"]), "last_day": day_of(rows[-1]["ts"]),
            "top_hour": hours.most_common(1)[0][0] if hours else None,
            "tools": [name for name, _ in Counter(row["tool_name"] for row in rows).most_common(4)],
            **usage_totals(rows),
        })
    projects.sort(key=lambda project: (-project["msgs"], -project["sessions"], project["name"]))
    chosen = [pj for pj in projects if pj["id"] != "unassigned"]
    counts_by_name = Counter(pj["name"] for pj in chosen)
    for project in chosen:
        if counts_by_name[project["name"]] > 1:
            project["name"] += " · " + (str(Path(project["path"]).parent) if project["path"] else project["id"])

    nights = [s for s in sess_out if s["msgs"] and int(s["end_hm"][:2]) < LATE_NIGHT_END_HOUR]
    # 按每条记录自带的模型名归并用量。原始名字保持不变，归一和计价在渲染时完成。
    by_model = defaultdict(list)
    for row in records:
        by_model[row.get("model") or ""].append(row)
    model_usage = sorted((
        {"name": name, "replies": sum(row["role"] == "assistant" for row in rows),
         "sessions": session_count(rows), "first_day": day_of(rows[0]["ts"]), "last_day": day_of(rows[-1]["ts"]),
         "tools": [tool for tool, _ in Counter(row["tool_name"] for row in rows).most_common(3)],
         "by_tool": sorted(({"tool": tool, "replies": sum(r["role"] == "assistant" for r in group),
                             **usage_totals(group)}
                            for tool, group in _group(rows, "tool_name").items()),
                           key=lambda x: -(x["tokens"] or 0)),
         **usage_totals(rows)}
        for name, rows in by_model.items()), key=lambda m: (-(m["tokens"] or 0), -m["replies"], m["name"]))
    return {
        "schema": 3, "year": year, "generated_at": dt.datetime.now(TZ).isoformat(timespec="seconds"), "host": host,
        "totals": {
            "sessions": len(sess_out), "messages": user_count(records), "active_days": active_days(records),
            "tools_used": sum(bool(t["sessions"]) for t in tools_out), "projects": len(chosen),
            "night_sessions": len(nights), **usage_totals(records),
        },
        "tools": tools_out, "days": days, "monthly": monthly, "projects": chosen,
        "unassigned": next((pj for pj in projects if pj["id"] == "unassigned"), None),
        "project_review": sorted((s for s in sess_out if s["project_id"] == "unassigned" and s["msgs"]),
                                 key=lambda s: (-s["msgs"], -s["start"]))[:15],
        "sessions": sorted(sess_out, key=lambda s: s["start"]),
        "hour_hist": hour_hist, "weekday_hist": weekday_hist,
        "models": [{"name": name, "count": count} for name, count in
                   Counter(row["model"] for row in records if row["model"]).most_common()],
        "model_usage": model_usage,
        "latest_night": max(nights, key=lambda s: s["end_hm"], default=None),
    }


def validate_usage(data):
    totals = data["totals"]
    groups = {k: data[k] for k in ("tools", "days", "monthly", "sessions")}
    groups["projects"] = data["projects"] + ([data["unassigned"]] if data.get("unassigned") else [])
    if "model_usage" in data:
        groups["model_usage"] = data["model_usage"]
        groups["model_tools"] = [t for m in data["model_usage"] for t in m["by_tool"]]
    for key in ("tokens", "tokens_in", "tokens_out", "cached_input", "reasoning_output",
                "usage_records", "cache_unknown_records", "cache_unknown_input", "unknown_replies"):
        for name, group in groups.items():
            if sum(row.get(key) or 0 for row in group) != (totals.get(key) or 0):
                raise ValueError(f"用量校验未通过，{name} 的 {key} 与年度合计不符")
    if (totals["tokens"] or 0) != (totals["tokens_in"] or 0) + (totals["tokens_out"] or 0):
        raise ValueError("年度输入与输出合计不符")
    if (totals["cached_input"] or 0) > (totals["tokens_in"] or 0):
        raise ValueError("缓存读取超过输入总量")


def collect(year, aliases=None, *, cutoff=None):
    records, sessions, tools_meta = [], [], []
    aliases = aliases or {}
    cutoff = dt.datetime.now(TZ).timestamp() if cutoff is None else cutoff

    for entry in build_registry():
        kind = entry["kind"]
        name = entry["name"]
        tool_id = entry["id"]
        info = {"id": tool_id, "name": name, "path": "", "status": "not_found",
                "files": 0, "errors": 0, "note": entry.get("note", "")}
        try:
            if kind == "transcript":
                info["path"] = entry["root"]
                LINE_ERRORS.clear()
                r, s, f, e, st = parse_claude_like(tool_id, name, entry["root"], cutoff=cutoff)
                info["read_failures"] = len(LINE_ERRORS)
                if st == "empty" and LINE_ERRORS:
                    st = "locked"
                    info["note"] = "会话文件存在但读不出内容（权限或格式不匹配）"
                for x in r:
                    x["tool"] = tool_id
                    x["tool_name"] = name
                records += r
                for x in s:
                    x["tool"] = tool_id
                    x["tool_name"] = name
                sessions += s
                info.update({"files": f, "errors": e, "status": st})
            elif kind == "codex":
                info["path"] = entry["root"]
                r, s, f, e, st = parse_codex(entry["root"], entry.get("archived"), cutoff=cutoff)
                for x in r:
                    x["tool"] = tool_id
                    x["tool_name"] = name
                records += r
                for x in s:
                    x["tool"] = tool_id
                    x["tool_name"] = name
                sessions += s
                info.update({"files": f, "errors": e, "status": st})
            elif kind == "cursor":
                info["path"] = entry["root"]
                r, s, f, e, st = parse_cursor(entry["root"])
                records += r
                for x in s:
                    x["tool"] = tool_id
                    x["tool_name"] = name
                sessions += s
                info.update({"files": f, "errors": e, "status": st})
            elif kind == "opencode":
                info["path"] = entry["root"]
                r, s, f, e, st = parse_opencode(entry["root"])
                records += r
                for x in s:
                    x["tool"] = tool_id
                    x["tool_name"] = name
                sessions += s
                info.update({"files": f, "errors": e, "status": st})
            elif kind == "antigravity":
                info["path"] = entry["root"]
                r, s, f, e, st = parse_antigravity(entry["root"])
                if entry.get("cli") and exists(entry["cli"]):
                    _, more, nf, ne, status = parse_antigravity(entry["cli"])
                    unique = {}
                    for sess in s + more:
                        if (sess.get("start") or 0) <= cutoff:
                            old = unique.get(sess["id"])
                            if not old or (sess.get("start") or 0) > (old.get("start") or 0):
                                unique[sess["id"]] = sess
                    s = list(unique.values())
                    f += nf
                    e += ne + int(status == "unreadable" or st == "unreadable")
                    st = "partial" if e else "summary"
                    info["note"] = "桌面端和 CLI 会话索引按 ID 合并，缺少可核对的 Token 字段。"
                for x in s:
                    x["tool"] = tool_id
                    x["tool_name"] = name
                sessions += s
                info.update({"files": f, "errors": e, "status": st})
            elif kind == "footprint":
                paths = [x for x in entry.get("paths", []) if exists(x)]
                info["path"] = paths[0] if paths else entry.get("paths", [""])[0]
                if paths:
                    first, last, day_list = footprint(paths)
                    year_days = [d for d in day_list if d.startswith(str(year))]
                    info.update({
                        "status": "footprint",
                        "first_seen": day_of(first) if first else None,
                        "last_seen": day_of(last) if last else None,
                        "footprint_days": len(year_days),
                    })
        except Exception as ex:  # never let one tool kill the run
            info["status"] = "error"
            info["note"] = (info.get("note", "") + " / 解析失败: %s" % ex).strip(" /")
        if info["status"] != "not_found":
            tools_meta.append(info)

    records = [r for r in records if r["ts"] <= cutoff]
    sessions = [s for s in sessions if s.get("tool") != "antigravity" or (s.get("start") or 0) <= cutoff]
    resolve_projects(records, sessions, aliases)

    data = aggregate(records, sessions, tools_meta, year, platform.node())
    data["as_of"] = dt.datetime.fromtimestamp(cutoff, TZ).isoformat(timespec="milliseconds")
    validate_usage(data)
    data["coverage"] = {
        "readable": [t["name"] for t in data["tools"] if t.get("status") in ("full", "partial", "summary")],
        "footprint_only": [t["name"] for t in data["tools"] if t.get("status") == "footprint"],
        "records": len(records),
    }
    return data


# --------------------------------------------------------------------------
# selftest
# --------------------------------------------------------------------------
def selftest():
    import unittest
    if sys.flags.isolated:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
    from test_collect import CollectorTest

    suite = unittest.defaultTestLoader.loadTestsFromTestCase(CollectorTest)
    return int(not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful())


def main():
    ap = argparse.ArgumentParser(description="AI 年度报告 · 本地记录采集器")
    ap.add_argument("--year", type=int, default=dt.datetime.now(TZ).year)
    ap.add_argument("--as-of", help="统计截止时间（含），支持带时区的 ISO 8601 时间")
    ap.add_argument("--out", default=None)
    ap.add_argument("--aliases", default=None, help="JSON 文件：{原项目名: 显示名}")
    ap.add_argument("--selftest", action="store_true")
    args = ap.parse_args()

    if args.selftest:
        sys.exit(selftest())

    aliases = {}
    if args.aliases and exists(args.aliases):
        with open(args.aliases, encoding="utf-8") as fh:
            aliases = json.load(fh)

    cutoff = parse_ts(args.as_of)
    if args.as_of is not None and (cutoff is None or not math.isfinite(cutoff)):
        ap.error("--as-of 时间无效")
    data = collect(args.year, aliases, cutoff=cutoff)
    out = args.out or p("out", "ai-year-%s.json" % args.year)
    os.makedirs(os.path.dirname(os.path.abspath(out)) or ".", exist_ok=True)
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
    t = data["totals"]
    print("已扫描 %d 个工具，%d 条会话，%d 条提问，%s tokens，覆盖 %d 天" %
          (len(data["tools"]), t["sessions"], t["messages"], t["tokens"] if t["tokens"] is not None else "未知", t["active_days"]))
    for tool in data["tools"]:
        print("  - %-16s %-10s sessions=%-4s msgs=%-5s tokens=%-10s %s" % (
            tool["name"], tool.get("status"), tool.get("sessions", "-"),
            tool.get("msgs", "-"), tool.get("tokens", "-"), tool.get("note", "")[:40]))
    print("数据已写入", os.path.abspath(out))


if __name__ == "__main__":
    main()
