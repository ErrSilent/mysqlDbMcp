import {
  McpServer,
  ResourceTemplate,
} from "@modelcontextprotocol/sdk/server/mcp.js";
import type { DbFacade } from "../db/facade.js";
import { toolErrorResult } from "../errors.js";

export function registerResources(server: McpServer, db: DbFacade): void {
  server.registerResource(
    "datasources",
    "mysql://datasources",
    {
      title: "Configured datasources",
      description: "List of configured MySQL datasources",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(db.pools.list(), null, 2),
        },
      ],
    }),
  );

  server.registerResource(
    "databases",
    new ResourceTemplate("mysql://{datasource}/databases", {
      list: undefined,
    }),
    {
      title: "Databases for a datasource",
      description: "JSON list of whitelisted databases",
      mimeType: "application/json",
    },
    async (uri, variables) => {
      const datasource = String(variables.datasource);
      try {
        const databases = await db.metadata(datasource).listDatabases();
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: "application/json",
              text: JSON.stringify({ datasource, databases }, null, 2),
            },
          ],
        };
      } catch (error) {
        const structured = toolErrorResult(error);
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: "application/json",
              text: structured.content[0].text,
            },
          ],
        };
      }
    },
  );

  server.registerResource(
    "tables",
    new ResourceTemplate("mysql://{datasource}/{database}/tables", {
      list: undefined,
    }),
    {
      title: "Tables in a database",
      description: "JSON list of whitelisted tables",
      mimeType: "application/json",
    },
    async (uri, variables) => {
      const datasource = String(variables.datasource);
      const database = String(variables.database);
      try {
        const tables = await db.metadata(datasource).listTables(database);
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: "application/json",
              text: JSON.stringify({ datasource, database, tables }, null, 2),
            },
          ],
        };
      } catch (error) {
        const structured = toolErrorResult(error);
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: "application/json",
              text: structured.content[0].text,
            },
          ],
        };
      }
    },
  );

  server.registerResource(
    "table_schema",
    new ResourceTemplate("mysql://{datasource}/{database}/{table}/schema", {
      list: undefined,
    }),
    {
      title: "Table schema bundle",
      description: "Columns, indexes, primary keys, and foreign keys as JSON",
      mimeType: "application/json",
    },
    async (uri, variables) => {
      const datasource = String(variables.datasource);
      const database = String(variables.database);
      const table = String(variables.table);
      try {
        const schema = await db
          .metadata(datasource)
          .getTableSchemaBundle(table, database);
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: "application/json",
              text: JSON.stringify(schema, null, 2),
            },
          ],
        };
      } catch (error) {
        const structured = toolErrorResult(error);
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: "application/json",
              text: structured.content[0].text,
            },
          ],
        };
      }
    },
  );
}
