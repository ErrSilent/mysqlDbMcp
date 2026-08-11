# MCP HTTP 调用示例

先启动 HTTP 模式：

```bash
# Linux/macOS
./scripts/start-http.sh

# Windows
scripts\start-http.bat
```

默认监听：`http://127.0.0.1:3100/mcp`（见 `config/config.yaml` 的 `server.http`）。

健康检查：

```bash
curl -s http://127.0.0.1:3100/healthz
```

## 初始化会话（Streamable HTTP）

```bash
curl -s -D - http://127.0.0.1:3100/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{
    "jsonrpc":"2.0",
    "id":1,
    "method":"initialize",
    "params":{
      "protocolVersion":"2024-11-05",
      "capabilities":{},
      "clientInfo":{"name":"curl","version":"1.0"}
    }
  }'
```

响应头中的 `mcp-session-id` 需带到后续请求。

## 列出 Tools

```bash
SESSION="<paste-session-id>"

curl -s http://127.0.0.1:3100/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "mcp-session-id: $SESSION" \
  -d '{
    "jsonrpc":"2.0",
    "id":2,
    "method":"tools/list"
  }'
```

## 调用 run_query

```bash
curl -s http://127.0.0.1:3100/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "mcp-session-id: $SESSION" \
  -d '{
    "jsonrpc":"2.0",
    "id":3,
    "method":"tools/call",
    "params":{
      "name":"run_query",
      "arguments":{
        "datasource":"primary",
        "sql":"SELECT id, name FROM customers LIMIT 5"
      }
    }
  }'
```

## Bearer 鉴权（可选）

在 YAML 中设置 `server.http.auth_token: "secret"` 后：

```bash
curl -s http://127.0.0.1:3100/mcp \
  -H "Authorization: Bearer secret" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '...'
```

远程网络接入时务必配置 `auth_token`，并在反向代理上启用 TLS。
