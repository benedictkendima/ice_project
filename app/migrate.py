"""Tiny auto-migration: adds columns that exist in the models but not yet in the database.

create_all() only creates missing tables, so after a model gains a column the old table
would raise "no such column". This runs at startup and adds the missing columns.
NOT NULL columns are added too, using the column's Python default as the SQL default.
"""
from sqlalchemy import inspect, text


def _sql_default(col):
    d = col.default
    if d is not None and getattr(d, 'is_scalar', False):
        v = d.arg
        if isinstance(v, bool):
            return '1' if v else '0'
        if isinstance(v, (int, float)):
            return str(v)
        return "'" + str(v).replace("'", "''") + "'"
    return None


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
                ctype = col.type.compile(dialect=engine.dialect)
                sql = f'ALTER TABLE {quote(table.name)} ADD COLUMN {quote(col.name)} {ctype}'
                if not col.nullable:
                    default = _sql_default(col)
                    if default is None:
                        print(f'[migrate] {table.name}.{col.name} is NOT NULL with no default: add it by hand.')
                        continue
                    sql += f' NOT NULL DEFAULT {default}'
                conn.execute(text(sql))
                print(f'[migrate] added {table.name}.{col.name}')