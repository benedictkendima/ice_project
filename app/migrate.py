"""Tiny auto-migration: adds columns that exist in the models but not yet in the database.

create_all() only creates missing tables, so after a model gains a column the old table
would raise "no such column". This runs at startup and adds the missing nullable columns.
"""
from sqlalchemy import inspect, text


def ensure_columns(engine, base):
    insp = inspect(engine)
    quote = engine.dialect.identifier_preparer.quote
    with engine.begin() as conn:
        for table in base.metadata.sorted_tables:
            if not insp.has_table(table.name):
                continue
            have = {c['name'] for c in insp.get_columns(table.name)}
            for col in table.columns:
                if col.name in have:
                    continue
                if not col.nullable:
                    print(f'[migrate] {table.name}.{col.name} is NOT NULL and missing: add it by hand.')
                    continue
                ctype = col.type.compile(dialect=engine.dialect)
                conn.execute(text(f'ALTER TABLE {quote(table.name)} ADD COLUMN {quote(col.name)} {ctype}'))
                print(f'[migrate] added {table.name}.{col.name}')
