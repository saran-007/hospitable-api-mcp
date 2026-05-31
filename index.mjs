import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const baseUrl = process.env.HOSPITABLE_API_BASE_URL || "https://public.api.hospitable.com/v2";
const token = process.env.HOSPITABLE_ACCESS_TOKEN;

if (!token) {
  console.error("HOSPITABLE_ACCESS_TOKEN is required.");
  process.exit(1);
}

const server = new McpServer({
  name: "hospitable-api",
  version: "0.1.0"
});

const Method = z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const JsonObject = z.record(z.any());

function buildUrl(path, query = {}) {
  if (!path.startsWith("/")) {
    throw new Error("Path must start with a slash.");
  }

  if (path.startsWith("//") || path.includes("://")) {
    throw new Error("Path must be relative to the Hospitable API base URL.");
  }

  const url = new URL(`${baseUrl.replace(/\/$/, "")}${path}`);

  for (const [key, value] of Object.entries(query || {})) {
    if (value === undefined || value === null || value === "") {
      continue;
    }

    if (Array.isArray(value)) {
      url.searchParams.set(key, value.join(","));
    } else {
      url.searchParams.set(key, String(value));
    }
  }

  return url;
}

function sanitizeResponse(value) {
  return JSON.stringify(value, null, 2);
}

async function hospitableRequest({ method = "GET", path, query, body, confirm_write = false }) {
  const upperMethod = method.toUpperCase();
  const isWrite = upperMethod !== "GET";

  if (isWrite && confirm_write !== true) {
    throw new Error("Write requests require confirm_write set to true.");
  }

  const url = buildUrl(path, query);
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json"
  };

  const init = {
    method: upperMethod,
    headers
  };

  if (body !== undefined && body !== null && upperMethod !== "GET") {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }

  const response = await fetch(url, init);
  const text = await response.text();
  let parsed;

  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }

  if (!response.ok) {
    const detail = typeof parsed === "string" ? parsed : sanitizeResponse(parsed);
    throw new Error(`Hospitable API request failed with HTTP ${response.status}: ${detail}`);
  }

  return {
    status: response.status,
    data: parsed
  };
}

function toolResponse(result) {
  return {
    content: [
      {
        type: "text",
        text: sanitizeResponse(result)
      }
    ]
  };
}

server.registerTool(
  "hospitable_api_request",
  {
    title: "Hospitable API request",
    description: "Call a Hospitable Public API v2 endpoint using a relative path. Write requests require confirm_write.",
    inputSchema: {
      method: Method.default("GET"),
      path: z.string().describe("Relative API path, for example /properties."),
      query: JsonObject.optional().describe("Query parameters."),
      body: JsonObject.optional().describe("JSON body for write requests."),
      confirm_write: z.boolean().optional().describe("Must be true for POST, PUT, PATCH, or DELETE.")
    }
  },
  async (input) => toolResponse(await hospitableRequest(input))
);

server.registerTool(
  "get_user_and_billing",
  {
    title: "Get Hospitable user and billing",
    description: "Get the authenticated Hospitable user and billing details.",
    inputSchema: {}
  },
  async () => toolResponse(await hospitableRequest({ path: "/user" }))
);

server.registerTool(
  "get_properties",
  {
    title: "Get Hospitable properties",
    description: "List properties. Optional includes include user, listings, details, and bookings.",
    inputSchema: {
      include: z.array(z.enum(["user", "listings", "details", "bookings"])).optional(),
      page: z.number().int().positive().optional(),
      per_page: z.number().int().positive().max(100).optional()
    }
  },
  async ({ include, page = 1, per_page = 10 }) =>
    toolResponse(await hospitableRequest({
      path: "/properties",
      query: { include, page, per_page }
    }))
);

server.registerTool(
  "get_property",
  {
    title: "Get Hospitable property",
    description: "Get one property by UUID. Optional includes include user, listings, details, and bookings.",
    inputSchema: {
      property_uuid: z.string(),
      include: z.array(z.enum(["user", "listings", "details", "bookings"])).optional()
    }
  },
  async ({ property_uuid, include }) =>
    toolResponse(await hospitableRequest({
      path: `/properties/${encodeURIComponent(property_uuid)}`,
      query: { include }
    }))
);

server.registerTool(
  "search_properties",
  {
    title: "Search Hospitable properties",
    description: "Search properties by stay dates and guest counts.",
    inputSchema: {
      start_date: z.string().describe("Arrival date in YYYY-MM-DD format."),
      end_date: z.string().describe("Departure date in YYYY-MM-DD format."),
      adults: z.number().int().nonnegative().optional(),
      children: z.number().int().nonnegative().optional(),
      infants: z.number().int().nonnegative().optional(),
      pets: z.number().int().nonnegative().optional(),
      page: z.number().int().positive().optional(),
      per_page: z.number().int().positive().max(100).optional()
    }
  },
  async (input) =>
    toolResponse(await hospitableRequest({
      path: "/properties/search",
      query: input
    }))
);

server.registerTool(
  "get_property_images",
  {
    title: "Get Hospitable property images",
    description: "Get the image gallery for one property.",
    inputSchema: {
      property_uuid: z.string()
    }
  },
  async ({ property_uuid }) =>
    toolResponse(await hospitableRequest({
      path: `/properties/${encodeURIComponent(property_uuid)}/images`
    }))
);

server.registerTool(
  "get_property_calendar",
  {
    title: "Get Hospitable property calendar",
    description: "Get availability, pricing, stay rules, and notes for a property calendar.",
    inputSchema: {
      property_uuid: z.string(),
      start_date: z.string().describe("Start date in YYYY-MM-DD format."),
      end_date: z.string().describe("End date in YYYY-MM-DD format.")
    }
  },
  async ({ property_uuid, start_date, end_date }) =>
    toolResponse(await hospitableRequest({
      path: `/properties/${encodeURIComponent(property_uuid)}/calendar`,
      query: { start_date, end_date }
    }))
);

server.registerTool(
  "update_property_calendar",
  {
    title: "Update Hospitable property calendar",
    description: "Update calendar availability, pricing, stay rules, or notes for a property. Requires confirm_write.",
    inputSchema: {
      property_uuid: z.string(),
      body: JsonObject.describe("Request body exactly as expected by Hospitable for calendar updates."),
      confirm_write: z.boolean()
    }
  },
  async ({ property_uuid, body, confirm_write }) =>
    toolResponse(await hospitableRequest({
      method: "PATCH",
      path: `/properties/${encodeURIComponent(property_uuid)}/calendar`,
      body,
      confirm_write
    }))
);

server.registerTool(
  "tag_property",
  {
    title: "Tag Hospitable property",
    description: "Add tags to a property. Requires confirm_write.",
    inputSchema: {
      property_uuid: z.string(),
      tags: z.array(z.string()).min(1),
      confirm_write: z.boolean()
    }
  },
  async ({ property_uuid, tags, confirm_write }) =>
    toolResponse(await hospitableRequest({
      method: "POST",
      path: `/properties/${encodeURIComponent(property_uuid)}/tags`,
      body: { tags },
      confirm_write
    }))
);

server.registerTool(
  "get_reservations",
  {
    title: "Get Hospitable reservations",
    description: "List reservations with optional filters.",
    inputSchema: {
      property_uuid: z.string().optional(),
      start_date: z.string().optional(),
      end_date: z.string().optional(),
      status: z.string().optional(),
      page: z.number().int().positive().optional(),
      per_page: z.number().int().positive().max(100).optional()
    }
  },
  async (input) =>
    toolResponse(await hospitableRequest({
      path: "/reservations",
      query: { page: 1, per_page: 10, ...input }
    }))
);

server.registerTool(
  "get_reservation",
  {
    title: "Get Hospitable reservation",
    description: "Get one reservation by UUID.",
    inputSchema: {
      reservation_uuid: z.string()
    }
  },
  async ({ reservation_uuid }) =>
    toolResponse(await hospitableRequest({
      path: `/reservations/${encodeURIComponent(reservation_uuid)}`
    }))
);

server.registerTool(
  "get_reservation_messages",
  {
    title: "Get Hospitable reservation messages",
    description: "Get reservation message history.",
    inputSchema: {
      reservation_uuid: z.string()
    }
  },
  async ({ reservation_uuid }) =>
    toolResponse(await hospitableRequest({
      path: `/reservations/${encodeURIComponent(reservation_uuid)}/messages`
    }))
);

server.registerTool(
  "send_reservation_message",
  {
    title: "Send Hospitable reservation message",
    description: "Send a guest-facing reservation message. Requires confirm_send and confirm_write.",
    inputSchema: {
      reservation_uuid: z.string(),
      message: z.string().min(1),
      confirm_send: z.boolean(),
      confirm_write: z.boolean()
    }
  },
  async ({ reservation_uuid, message, confirm_send, confirm_write }) => {
    if (confirm_send !== true) {
      throw new Error("Guest messages require confirm_send set to true.");
    }

    return toolResponse(await hospitableRequest({
      method: "POST",
      path: `/reservations/${encodeURIComponent(reservation_uuid)}/messages`,
      body: { message },
      confirm_write
    }));
  }
);

server.registerTool(
  "list_reservation_enrichment_fields",
  {
    title: "List reservation enrichment fields",
    description: "List enrichment fields for a reservation.",
    inputSchema: {
      reservation_uuid: z.string()
    }
  },
  async ({ reservation_uuid }) =>
    toolResponse(await hospitableRequest({
      path: `/reservations/${encodeURIComponent(reservation_uuid)}/shortcodes`
    }))
);

server.registerTool(
  "get_reservation_enrichment_field",
  {
    title: "Get reservation enrichment field",
    description: "Get one enrichment field for a reservation.",
    inputSchema: {
      reservation_uuid: z.string(),
      key: z.string()
    }
  },
  async ({ reservation_uuid, key }) =>
    toolResponse(await hospitableRequest({
      path: `/reservations/${encodeURIComponent(reservation_uuid)}/shortcodes/${encodeURIComponent(key)}`
    }))
);

server.registerTool(
  "set_reservation_enrichment_field",
  {
    title: "Set reservation enrichment field",
    description: "Set one enrichment field for a reservation. Requires confirm_write.",
    inputSchema: {
      reservation_uuid: z.string(),
      key: z.string(),
      value: z.string(),
      confirm_write: z.boolean()
    }
  },
  async ({ reservation_uuid, key, value, confirm_write }) =>
    toolResponse(await hospitableRequest({
      method: "PUT",
      path: `/reservations/${encodeURIComponent(reservation_uuid)}/shortcodes/${encodeURIComponent(key)}`,
      body: { value },
      confirm_write
    }))
);

server.registerTool(
  "get_payouts",
  {
    title: "Get Hospitable payouts",
    description: "List account payouts.",
    inputSchema: {
      page: z.number().int().positive().optional(),
      per_page: z.number().int().positive().max(100).optional()
    }
  },
  async ({ page = 1, per_page = 10 }) =>
    toolResponse(await hospitableRequest({
      path: "/payouts",
      query: { page, per_page }
    }))
);

server.registerTool(
  "get_transactions",
  {
    title: "Get Hospitable transactions",
    description: "List account transactions.",
    inputSchema: {
      page: z.number().int().positive().optional(),
      per_page: z.number().int().positive().max(100).optional()
    }
  },
  async ({ page = 1, per_page = 10 }) =>
    toolResponse(await hospitableRequest({
      path: "/transactions",
      query: { page, per_page }
    }))
);

const transport = new StdioServerTransport();
await server.connect(transport);
