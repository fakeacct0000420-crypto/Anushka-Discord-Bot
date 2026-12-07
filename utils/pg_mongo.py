"""
utils/pg_mongo.py
-----------------
Async Motor-compatible MongoDB collection & database wrapper backed by
Render Managed PostgreSQL (JSONB table `anushka_docs`).
Allows all cogs and music persistence to run seamlessly with real cloud
persistence when DATABASE_URL is configured (no external Atlas needed).
"""
import asyncio
import copy
from datetime import datetime
import json
import threading
import uuid
from typing import Any, Optional

import psycopg
from pymongo import ReturnDocument


def _json_default(obj: Any) -> Any:
    if isinstance(obj, datetime):
        return {"__datetime__": obj.isoformat()}
    return str(obj)


def _restore_types(val: Any) -> Any:
    if isinstance(val, dict):
        if "__datetime__" in val and len(val) == 1:
            return datetime.fromisoformat(val["__datetime__"])
        return {k: _restore_types(v) for k, v in val.items()}
    if isinstance(val, list):
        return [_restore_types(v) for v in val]
    return val


def _match_value(actual: Any, cond: Any) -> bool:
    if isinstance(cond, dict) and any(str(k).startswith("$") for k in cond):
        for op, expected in cond.items():
            if op == "$ne" and actual == expected:
                return False
            elif op == "$gt" and not (actual is not None and actual > expected):
                return False
            elif op == "$gte" and not (actual is not None and actual >= expected):
                return False
            elif op == "$lt" and not (actual is not None and actual < expected):
                return False
            elif op == "$lte" and not (actual is not None and actual <= expected):
                return False
            elif op == "$in" and actual not in expected:
                return False
            elif op == "$exists":
                exists = actual is not None
                if bool(expected) != exists:
                    return False
        return True
    if isinstance(actual, list):
        return cond in actual or actual == cond
    return actual == cond


def _get_nested(doc: dict, path: str) -> Any:
    parts = path.split(".")
    cur: Any = doc
    for i, part in enumerate(parts):
        if isinstance(cur, list):
            rest = ".".join(parts[i:])
            return [_get_nested(item, rest) for item in cur if isinstance(item, dict)]
        if isinstance(cur, dict):
            cur = cur.get(part)
        else:
            return None
    return cur


def _matches(doc: dict, flt: Optional[dict]) -> bool:
    if not flt:
        return True
    for key, expected in flt.items():
        if key == "$or":
            if not any(_matches(doc, sub) for sub in expected):
                return False
            continue
        actual = _get_nested(doc, key) if "." in key else doc.get(key)
        if not _match_value(actual, expected):
            return False
    return True


def _apply_projection(doc: dict, proj: Optional[dict]) -> dict:
    out = copy.deepcopy(doc)
    if not proj:
        return out
    includes = {k: v for k, v in proj.items() if v and k != "_id"}
    excludes = {k for k, v in proj.items() if not v}
    if includes:
        res = {k: out[k] for k in includes if k in out}
        if proj.get("_id", 1) and "_id" in out:
            res["_id"] = out["_id"]
        return res
    for k in excludes:
        out.pop(k, None)
    return out


def _apply_update(doc: dict, update: dict, is_insert: bool) -> dict:
    for op, fields in update.items():
        if op == "$set":
            for k, v in fields.items():
                doc[k] = copy.deepcopy(v)
        elif op == "$setOnInsert":
            if is_insert:
                for k, v in fields.items():
                    doc.setdefault(k, copy.deepcopy(v))
        elif op == "$inc":
            for k, v in fields.items():
                doc[k] = (doc.get(k) or 0) + v
        elif op == "$push":
            for k, v in fields.items():
                arr = doc.setdefault(k, [])
                if isinstance(v, dict) and "$each" in v:
                    arr.extend(copy.deepcopy(v["$each"]))
                else:
                    arr.append(copy.deepcopy(v))
        elif op == "$addToSet":
            for k, v in fields.items():
                arr = doc.setdefault(k, [])
                val = copy.deepcopy(v)
                if val not in arr:
                    arr.append(val)
        elif op == "$pull":
            for k, v in fields.items():
                arr = doc.get(k)
                if isinstance(arr, list):
                    doc[k] = [item for item in arr if item != v]
    return doc


class _InsertResult:
    def __init__(self, inserted_id: str):
        self.inserted_id = inserted_id


class _UpdateResult:
    def __init__(self, matched_count: int, modified_count: int, upserted_id: Optional[str] = None):
        self.matched_count = matched_count
        self.modified_count = modified_count
        self.upserted_id = upserted_id


class _DeleteResult:
    def __init__(self, deleted_count: int):
        self.deleted_count = deleted_count


class _AsyncPGCursor:
    def __init__(self, col: "AsyncPGCollection", flt: Optional[dict], proj: Optional[dict]):
        self._col = col
        self._flt = flt or {}
        self._proj = proj
        self._sort_spec: list[tuple[str, int]] = []
        self._limit_val: Optional[int] = None

    def sort(self, key_or_list, direction: Optional[int] = None):
        if isinstance(key_or_list, list):
            self._sort_spec = [(k, d) for k, d in key_or_list]
        else:
            self._sort_spec = [(key_or_list, direction or 1)]
        return self

    def limit(self, count: int):
        self._limit_val = count
        return self

    async def to_list(self, length: Optional[int] = None) -> list[dict]:
        rows = await self._col._all_docs()
        matched = [d for d in rows if _matches(d, self._flt)]
        for key, direction in reversed(self._sort_spec):
            matched.sort(key=lambda d: (d.get(key) is None, d.get(key)), reverse=(direction < 0))
        cap = self._limit_val if self._limit_val is not None else length
        if cap is not None:
            matched = matched[:cap]
        return [_apply_projection(d, self._proj) for d in matched]


class AsyncPGCollection:
    def __init__(self, client: "AsyncPGClient", name: str):
        self._client = client
        self._name = name

    def _sync_load_all(self) -> list[dict]:
        def _op(conn):
            with conn.cursor() as cur:
                cur.execute("SELECT data FROM anushka_docs WHERE col = %s", (self._name,))
                return [_restore_types(row[0]) for row in cur.fetchall()]

        return self._client._run_with_reconnect(_op)

    def _sync_upsert(self, doc: dict):
        doc_id = str(doc["_id"])
        payload = json.dumps(doc, default=_json_default)

        def _op(conn):
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO anushka_docs (col, doc_id, data)
                    VALUES (%s, %s, %s::jsonb)
                    ON CONFLICT (col, doc_id)
                    DO UPDATE SET data = EXCLUDED.data
                    """,
                    (self._name, doc_id, payload),
                )

        self._client._run_with_reconnect(_op)

    def _sync_delete_ids(self, doc_ids: list[str]) -> int:
        if not doc_ids:
            return 0

        def _op(conn):
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM anushka_docs WHERE col = %s AND doc_id = ANY(%s)",
                    (self._name, doc_ids),
                )
                return cur.rowcount

        return self._client._run_with_reconnect(_op)

    async def _all_docs(self) -> list[dict]:
        return await asyncio.to_thread(self._sync_load_all)

    async def find_one(self, flt: Optional[dict] = None, projection: Optional[dict] = None) -> Optional[dict]:
        for d in await self._all_docs():
            if _matches(d, flt):
                return _apply_projection(d, projection)
        return None

    def find(self, flt: Optional[dict] = None, projection: Optional[dict] = None) -> _AsyncPGCursor:
        return _AsyncPGCursor(self, flt, projection)

    async def insert_one(self, document: dict) -> _InsertResult:
        doc = copy.deepcopy(document)
        doc.setdefault("_id", uuid.uuid4().hex)
        doc["_id"] = str(doc["_id"])
        await asyncio.to_thread(self._sync_upsert, doc)
        return _InsertResult(doc["_id"])

    async def update_one(self, flt: dict, update: dict, upsert: bool = False) -> _UpdateResult:
        docs = await self._all_docs()
        for d in docs:
            if _matches(d, flt):
                updated = _apply_update(copy.deepcopy(d), update, is_insert=False)
                await asyncio.to_thread(self._sync_upsert, updated)
                return _UpdateResult(1, 1)
        if not upsert:
            return _UpdateResult(0, 0)
        seed = {k: copy.deepcopy(v) for k, v in flt.items() if not str(k).startswith("$") and not isinstance(v, dict)}
        seed["_id"] = str(seed.get("_id") or uuid.uuid4().hex)
        created = _apply_update(seed, update, is_insert=True)
        await asyncio.to_thread(self._sync_upsert, created)
        return _UpdateResult(0, 0, created["_id"])

    async def find_one_and_update(
        self,
        flt: dict,
        update: dict,
        upsert: bool = False,
        return_document=ReturnDocument.BEFORE,
    ) -> Optional[dict]:
        docs = await self._all_docs()
        for d in docs:
            if _matches(d, flt):
                before = copy.deepcopy(d)
                after = _apply_update(copy.deepcopy(d), update, is_insert=False)
                await asyncio.to_thread(self._sync_upsert, after)
                return after if return_document == ReturnDocument.AFTER else before
        if not upsert:
            return None
        seed = {k: copy.deepcopy(v) for k, v in flt.items() if not str(k).startswith("$") and not isinstance(v, dict)}
        seed["_id"] = str(seed.get("_id") or uuid.uuid4().hex)
        created = _apply_update(seed, update, is_insert=True)
        await asyncio.to_thread(self._sync_upsert, created)
        return copy.deepcopy(created) if return_document == ReturnDocument.AFTER else None

    async def delete_one(self, flt: dict) -> _DeleteResult:
        for d in await self._all_docs():
            if _matches(d, flt):
                count = await asyncio.to_thread(self._sync_delete_ids, [str(d["_id"])])
                return _DeleteResult(count)
        return _DeleteResult(0)

    async def delete_many(self, flt: dict) -> _DeleteResult:
        ids = [str(d["_id"]) for d in await self._all_docs() if _matches(d, flt)]
        count = await asyncio.to_thread(self._sync_delete_ids, ids)
        return _DeleteResult(count)

    async def count_documents(self, flt: Optional[dict] = None) -> int:
        docs = await self._all_docs()
        if not flt:
            return len(docs)
        return sum(1 for d in docs if _matches(d, flt))


class _AsyncPGDatabase:
    def __init__(self, client: "AsyncPGClient"):
        self._client = client

    def __getitem__(self, name: str) -> AsyncPGCollection:
        return AsyncPGCollection(self._client, name)


class AsyncPGClient:
    """Async Mongo-style client backed by Render PostgreSQL JSONB."""

    def __init__(self, dsn: str):
        if ".render.com" in dsn and "sslmode=" not in dsn:
            sep = "&" if "?" in dsn else "?"
            dsn = f"{dsn}{sep}sslmode=require"
        self._dsn = dsn
        self._lock = threading.Lock()
        self._conn = None
        self._ensure_schema()

    def _ensure_conn(self):
        if self._conn is None or self._conn.closed:
            self._conn = psycopg.connect(self._dsn, autocommit=True)
        return self._conn

    def _run_with_reconnect(self, op):
        """Run a DB callback under the client lock, reconnecting once if the socket dropped."""
        with self._lock:
            for attempt in range(2):
                try:
                    return op(self._ensure_conn())
                except (psycopg.OperationalError, psycopg.InterfaceError):
                    if attempt == 1:
                        raise
                    try:
                        if self._conn is not None:
                            self._conn.close()
                    except Exception:
                        pass
                    self._conn = None

    def _ensure_schema(self):
        with self._lock:
            conn = self._ensure_conn()
            with conn.cursor() as cur:
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS anushka_docs (
                        col TEXT NOT NULL,
                        doc_id TEXT NOT NULL,
                        data JSONB NOT NULL,
                        PRIMARY KEY (col, doc_id)
                    )
                    """
                )
                cur.execute("CREATE INDEX IF NOT EXISTS idx_anushka_docs_col ON anushka_docs (col)")

    def __getitem__(self, name: str) -> _AsyncPGDatabase:
        return _AsyncPGDatabase(self)
