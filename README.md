# Hospitable API MCP bridge

A small local MCP server that exposes the Hospitable Public API as tools for MCP-compatible agents.

It is useful when you have a Hospitable Personal Access Token for the Public API and want tool-style access to properties, calendars, reservations, messages, enrichment fields, payouts, transactions, and a generic request helper.

## Capabilities

- List and fetch Hospitable properties.
- Search properties by stay dates and guest counts.
- Read property images and calendars.
- Update property calendar data, with an explicit write confirmation argument.
- Add property tags, with an explicit write confirmation argument.
- List and fetch reservations.
- Read and send reservation messages, with explicit send and write confirmation arguments.
- Read and set reservation enrichment fields.
- List payouts and transactions.
- Call any relative Hospitable Public API v2 path through a generic request tool.

## Listing update note

The Hospitable Public API can read core property listing fields such as name, description, summary, amenities, house rules, and images. At the time this bridge was created, `PATCH` and `PUT` on `/properties/{id}` returned 405, with only `GET` and `HEAD` supported. This means the bridge can read listing content, but it cannot directly update the core listing record through the Public API.

Calendar updates and tags are exposed because those write routes are supported separately.

## Setup

Install dependencies:

```bash
npm install
```

Set a Hospitable Public API token:

```bash
export HOSPITABLE_ACCESS_TOKEN="your-token"
```

Or use 1Password:

```bash
export HOSPITABLE_1PASSWORD_URI="op://Vault/Item/password"
```

Run the server:

```bash
./run.sh
```

## Codex MCP config

Add a local MCP server entry like this, adjusting the path:

```toml
[mcp_servers.hospitable_api]
command = "/absolute/path/to/hospitable-api-mcp/run.sh"

[mcp_servers.hospitable_api.env]
HOSPITABLE_1PASSWORD_URI = "op://Vault/Item/password"
```

You can also set `HOSPITABLE_ACCESS_TOKEN` in your shell environment before launching Codex.

## Tool safety

The bridge intentionally requires explicit confirmation flags for write paths:

- `confirm_write: true` for calendar updates, tags, enrichment writes, and generic non-GET API calls.
- `confirm_send: true` plus `confirm_write: true` for guest-facing reservation messages.

The server never logs or stores the Hospitable token.
