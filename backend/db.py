"""
MySQL 8.x Database Connection Pool Helper (SDD Section 4.7)
Uses parameterized queries exclusively to prevent SQL injection.
"""

from __future__ import annotations
import os
from contextlib import contextmanager
from mysql.connector import pooling

_pool: pooling.MySQLConnectionPool | None = None


def get_pool() -> pooling.MySQLConnectionPool:
    global _pool
    if _pool is None:
        _pool = pooling.MySQLConnectionPool(
            pool_name="gpa_predictor_pool",
            pool_size=10,
            pool_reset_session=True,
            host=os.getenv("MYSQL_HOST", "127.0.0.1"),
            port=int(os.getenv("MYSQL_PORT", "3306")),
            user=os.getenv("MYSQL_USER", "root"),
            password=os.getenv("MYSQL_PASSWORD", ""),
            database=os.getenv("MYSQL_DATABASE", "ai_gpa_predictor"),
            autocommit=False,
        )
    return _pool


@contextmanager
def get_db():
    conn = get_pool().get_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        yield conn, cursor
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()
