import mysql from "mysql2/promise";

const host = process.env.MYSQL_HOST ?? "127.0.0.1";
const port = Number.parseInt(process.env.MYSQL_PORT ?? "3306", 10);
const user = process.env.MYSQL_USER ?? "mcp";
const password = process.env.MYSQL_PASSWORD ?? "mcp";
const database = process.env.MYSQL_DATABASE ?? "mcp_demo";

async function main(): Promise<void> {
  const conn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    database,
    multipleStatements: true,
  });

  await conn.query(`
    CREATE TABLE IF NOT EXISTS customers (
      id INT PRIMARY KEY AUTO_INCREMENT,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(255) NOT NULL UNIQUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await conn.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id INT PRIMARY KEY AUTO_INCREMENT,
      customer_id INT NOT NULL,
      total DECIMAL(10, 2) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (customer_id) REFERENCES customers(id)
    );
  `);

  // Idempotent seed: only insert the sample rows when the table is empty.
  const [customerRows] = await conn.query<mysql.RowDataPacket[]>(
    "SELECT COUNT(*) AS count FROM customers",
  );
  if ((customerRows[0]?.count ?? 0) === 0) {
    await conn.query(`
      INSERT INTO customers (name, email) VALUES
        ('Ada Lovelace', 'ada@example.com'),
        ('Alan Turing', 'alan@example.com'),
        ('Grace Hopper', 'grace@example.com');
    `);
    await conn.query(`
      INSERT INTO orders (customer_id, total, status) VALUES
        (1, 42.50, 'paid'),
        (1, 19.99, 'pending'),
        (2, 99.00, 'paid'),
        (3, 5.25, 'refunded');
    `);
  }

  const [tables] = await conn.query<mysql.RowDataPacket[]>("SHOW TABLES");
  console.log(
    `Seeded database "${database}" with tables:`,
    tables.map((t) => Object.values(t)[0]).join(", "),
  );

  await conn.end();
}

main().catch((error) => {
  console.error(`Seed failed: ${(error as Error).message}`);
  process.exit(1);
});
