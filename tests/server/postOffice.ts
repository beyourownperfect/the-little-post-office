/**
 * The real migrations and the real Edge Functions, running in memory.
 * PGlite is Postgres compiled to WebAssembly, so the row level security rules are really enforced.
 * Only the parts Supabase provides (auth, storage, the client library) are stood in for here.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url);

export const ASHA = '00000000-0000-0000-0000-00000000000a';
export const BILAL = '00000000-0000-0000-0000-00000000000b';

let db: PGlite;
/** Name a table and operation, such as "insert delivery_links", to make its next query fail. */
export const faults = new Set<string>();

export async function openPostOffice(): Promise<void> {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean,
      file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable
      as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    grant usage on schema auth, storage, public to anon, authenticated, service_role;
    grant all on storage.objects to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  `);
  for (const file of readdirSync(MIGRATIONS).sort()) {
    await db.exec(readFileSync(new URL(file, MIGRATIONS), 'utf8'));
  }
  await db.exec(`insert into auth.users values ('${ASHA}', '{}'), ('${BILAL}', '{}')`);
}

type Row = Record<string, unknown>;

/** Runs a query as a signed-in sender, a signed-out visitor (null) or the server. */
export async function as(who: string | null | 'server', sql: string, params: unknown[] = []) {
  const role = who === 'server' ? 'service_role' : who ? 'authenticated' : 'anon';
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.uid', $1, true)`, [who === 'server' ? '' : (who ?? '')]);
    await tx.exec(`set local role ${role}`);
    const result = await tx.query<Row>(sql, params);
    return { rows: result.rows, changed: result.affectedRows ?? 0 };
  });
}

/** Just enough of the Supabase query builder for the Edge Functions. */
class Query implements PromiseLike<{ data: unknown; error: unknown; count: number | null }> {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private columns = '*';
  private values: Row[] = [];
  private filters: string[] = [];
  private params: unknown[] = [];
  private tail = '';
  private one = false;
  private counting = false;
  constructor(private table: string) {}
  select(columns: string, options?: { count?: string }) {
    this.columns = columns;
    this.counting = Boolean(options?.count);
    return this;
  }
  insert(values: Row | Row[]) {
    this.op = 'insert';
    this.values = Array.isArray(values) ? values : [values];
    return this;
  }
  update(values: Row) {
    this.op = 'update';
    this.values = [values];
    return this;
  }
  delete() {
    this.op = 'delete';
    return this;
  }
  private bind(value: unknown) {
    this.params.push(value);
    return `$${this.params.length}`;
  }
  eq(column: string, value: unknown) {
    this.filters.push(`${column} = ${this.bind(value)}`);
    return this;
  }
  is(column: string, _value: null) {
    this.filters.push(`${column} is null`);
    return this;
  }
  order(column: string, { ascending }: { ascending: boolean }) {
    this.tail += ` order by ${column} ${ascending ? 'asc' : 'desc'}`;
    return this;
  }
  limit(n: number) {
    this.tail += ` limit ${n}`;
    return this;
  }
  maybeSingle() {
    this.one = true;
    return this;
  }
  single() {
    return this.maybeSingle();
  }
  private async run() {
    if (faults.delete(`${this.op} ${this.table}`)) {
      return { data: null, error: { message: 'simulated fault' }, count: null };
    }
    const where = () => (this.filters.length ? ` where ${this.filters.join(' and ')}` : '');
    let sql: string;
    if (this.op === 'select') {
      sql = `select ${this.columns} from public.${this.table}${where()}${this.tail}`;
    } else if (this.op === 'insert') {
      const keys = Object.keys(this.values[0]!);
      const rows = this.values.map((v) => `(${keys.map((k) => this.bind(v[k])).join(', ')})`);
      sql = `insert into public.${this.table} (${keys.join(', ')}) values ${rows.join(', ')} returning ${this.columns}`;
    } else if (this.op === 'update') {
      const sets = Object.entries(this.values[0]!).map(([k, v]) => `${k} = ${this.bind(v)}`);
      sql = `update public.${this.table} set ${sets.join(', ')}${where()} returning ${this.columns}`;
    } else {
      sql = `delete from public.${this.table}${where()}`;
    }
    try {
      const { rows } = await as('server', sql, this.params);
      return {
        data: this.one ? (rows[0] ?? null) : rows,
        error: null,
        count: this.counting ? rows.length : null,
      };
    } catch (error) {
      return { data: null, error, count: null };
    }
  }
  then<A, B>(
    onDone?: ((value: { data: unknown; error: unknown; count: number | null }) => A | PromiseLike<A>) | null,
    onError?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ) {
    return this.run().then(onDone, onError);
  }
}

/** Stands in for @supabase/supabase-js inside the Edge Functions. */
export function createClient(_url: string, _key: string, options?: { global?: { headers?: Row } }) {
  const user = String(options?.global?.headers?.Authorization ?? '').replace('Bearer ', '');
  return {
    from: (table: string) => new Query(table),
    auth: {
      getUser: async () =>
        user ? { data: { user: { id: user } }, error: null } : { data: { user: null }, error: {} },
    },
    storage: {
      from: () => ({
        createSignedUrl: async (path: string) =>
          faults.delete('sign')
            ? { data: null, error: {} }
            : { data: { signedUrl: `https://signed.example/${path}` }, error: null },
      }),
    },
  };
}

const ENV: Record<string, string> = {
  SUPABASE_URL: 'https://example.test',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  SUPABASE_ANON_KEY: 'anon',
  DELIVERY_LINK_ENCRYPTION_KEY: btoa('0123456789abcdef0123456789abcdef'),
};
type Handler = (req: Request) => Promise<Response>;
let served: Handler;
(globalThis as Row).Deno = {
  env: { get: (name: string) => ENV[name] },
  serve: (handler: Handler) => {
    served = handler;
  },
};

export async function loadFunction(module: Promise<unknown>) {
  await module;
  const handler = served;
  return async (body: Row, sender?: string) => {
    const res = await handler(
      new Request('https://example.test/fn', {
        method: 'POST',
        headers: sender ? { Authorization: `Bearer ${sender}` } : {},
        body: JSON.stringify(body),
      }),
    );
    const text = await res.text();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { status: res.status, body: (text ? JSON.parse(text) : null) as any };
  };
}
