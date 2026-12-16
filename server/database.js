import { readFileSync } from 'node:fs';

export async function connect(client) {
  const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  const statements = schema.split('--> statement-breakpoint').map(sql => sql.trim()).filter(Boolean);
  await client.batch(statements, 'write');

  function prepare(sql) {
    return {
      bind(...args) {
        const query = { sql, args };
        return {
          query,
          async first() {
            const result = await client.execute(query);
            return result.rows[0];
          },
          async all() {
            const result = await client.execute(query);
            return { results: result.rows };
          },
          run: () => client.execute(query)
        };
      }
    };
  }
  return {
    prepare,
    batch: items => client.batch(items.map(item => item.query), 'write')
  };
}
