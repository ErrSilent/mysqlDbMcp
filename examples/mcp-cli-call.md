# MCP CLI（stdio）调用示例

## Cursor / Claude Desktop 配置

将下列片段加入 MCP 客户端配置（路径按本机调整）：

```json
{
  "mcpServers": {
    "mysqldbmcp": {
      "command": "node",
      "args": [
        "/absolute/path/to/mysqlDbMcp/dist/index.js",
        "--mode",
        "stdio",
        "--config",
        "/absolute/path/to/mysqlDbMcp/config/config.yaml"
      ]
    }
  }
}
```

或使用启动脚本：

```json
{
  "mcpServers": {
    "mysqldbmcp": {
      "command": "/absolute/path/to/mysqlDbMcp/scripts/start-stdio.sh"
    }
  }
}
```

Windows 可用 `scripts\\start-stdio.bat`。

## 典型工具调用

1. `list_datasources` — 查看已配置数据源  
2. `list_tables` — `{ "datasource": "primary" }`  
3. `describe_table` — `{ "table": "customers" }`  
4. `list_indexes` / `list_primary_keys` / `list_foreign_keys`  
5. `run_query` — 参数化只读查询：

```json
{
  "datasource": "primary",
  "sql": "SELECT id, name FROM customers WHERE id = ? LIMIT 10",
  "params": [1],
  "limit": 10
}
```

6. `explain_query` — `{ "sql": "SELECT * FROM orders WHERE status = ?", "params": ["paid"], "format_json": true }`

危险语句（如 `DELETE FROM customers`）会被拒绝，并返回结构化错误 JSON。
