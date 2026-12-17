
export type GeneratedFiles = Record<string, string>;

export function generateCalendlyFiles(): GeneratedFiles {
  return {
    "src/types.ts": `
export interface CalendlyUser {
  uri: string;
  name: string;
  email: string;
  slug?: string;
  timezone?: string;
}

export interface CalendlyEvent {
  uri: string;
  name: string;
  status: "active" | "canceled";
  start_time: string;
  end_time: string;
  event_type: string;
  invitees_counter?: {
    total: number;
    active: number;
    limit: number;
  };
}

export interface CalendlyInvitee {
  uri: string;
  name: string;
  email: string;
  status: string;
  timezone?: string;
  created_at?: string;
}

export interface CalendlyPage<T> {
  collection: T[];
  pagination: {
    count: number;
    next_page: string | null;
    next_page_token?: string | null;
    previous_page?: string | null;
  };
}

export interface CalendlyApiError {
  title?: string;
  message?: string;
  details?: unknown;
}
`,

    "src/errors.ts": `
export class CalendlyError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "CalendlyError";
  }
}
`,

    "src/logger.ts": `
export const logger = {
  info(message: string, metadata?: Record<string, unknown>) {
    console.info("[Calendly]", message, metadata ?? {});
  },
  error(message: string, metadata?: Record<string, unknown>) {
    console.error("[Calendly]", message, metadata ?? {});
  }
};
`,

    "src/pagination.ts": `
import type { CalendlyPage } from "./types.js";

export async function fetchAllPages<T>(
  initialUrl: string,
  request: (url: string) => Promise<CalendlyPage<T>>,
  maxPages = 100
): Promise<T[]> {
  const results: T[] = [];
  let next: string | null = initialUrl;
  let pages = 0;

  while (next && pages < maxPages) {
    const page = await request(next);
    results.push(...page.collection);
    next = page.pagination?.next_page ?? null;
    pages++;
  }

  if (next) {
    throw new Error("Maximum pagination limit reached.");
  }

  return results;
}
`,

    "src/client.ts": `
import { CalendlyError } from "./errors.js";
import { logger } from "./logger.js";

const API_BASE = "https://api.calendly.com";

export class CalendlyClient {
  constructor(
    private readonly accessToken: string,
    private readonly timeoutMs = 10000
  ) {
    if (!accessToken) {
      throw new Error("Access token is required.");
    }
  }

  async get<T>(pathOrUrl: string): Promise<T> {
    const url = new URL(pathOrUrl, API_BASE);

    if (url.origin !== API_BASE || url.protocol !== "https:") {
      throw new Error("Untrusted Calendly API URL.");
    }

    for (let attempt = 0; attempt < 4; attempt++) {
      const controller = new AbortController();

      const timer = setTimeout(
        () => controller.abort(),
        this.timeoutMs
      );

      try {
        const response = await fetch(url, {
          headers: {
            Authorization: "Bearer " + this.accessToken,
            Accept: "application/json"
          },
          signal: controller.signal
        });

        if (response.ok) {
          return await response.json() as T;
        }

        const body = await response.json().catch(() => null);

        if (
          (response.status === 429 || response.status >= 500) &&
          attempt < 3
        ) {
          const retryAfter = Number(
            response.headers.get("Retry-After") || 0
          );

          const delay = retryAfter > 0
            ? Math.min(retryAfter * 1000, 30000)
            : Math.min(1000 * Math.pow(2, attempt), 10000);

          logger.info("Retrying Calendly request", {
            status: response.status,
            attempt: attempt + 1
          });

          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }

        throw new CalendlyError(
          "Calendly API request failed: " + response.status,
          response.status,
          body
        );
      } finally {
        clearTimeout(timer);
      }
    }

    throw new CalendlyError(
      "Calendly request failed after retries."
    );
  }
}
`,

    "src/users.ts": `
import type { CalendlyUser } from "./types.js";
import { CalendlyClient } from "./client.js";

export class CalendlyUsers {
  constructor(private readonly client: CalendlyClient) {}

  async getCurrentUser(): Promise<CalendlyUser> {
    const result = await this.client.get<{ resource: CalendlyUser }>(
      "/users/me"
    );

    return result.resource;
  }

  async getUser(uuid: string): Promise<CalendlyUser> {
    const result = await this.client.get<{ resource: CalendlyUser }>(
      "/users/" + encodeURIComponent(uuid)
    );

    return result.resource;
  }
}
`,

    "src/events.ts": `
import type { CalendlyEvent, CalendlyPage } from "./types.js";
import { CalendlyClient } from "./client.js";
import { fetchAllPages } from "./pagination.js";

export class CalendlyEvents {
  constructor(private readonly client: CalendlyClient) {}

  async list(userUri: string): Promise<CalendlyPage<CalendlyEvent>> {
    const query = new URLSearchParams({ user: userUri });

    return this.client.get("/scheduled_events?" + query);
  }

  async listAll(userUri: string): Promise<CalendlyEvent[]> {
    const query = new URLSearchParams({ user: userUri });

    return fetchAllPages(
      "/scheduled_events?" + query,
      url => this.client.get<CalendlyPage<CalendlyEvent>>(url)
    );
  }
}
`,

    "src/invitees.ts": `
import type { CalendlyInvitee, CalendlyPage } from "./types.js";
import { CalendlyClient } from "./client.js";
import { fetchAllPages } from "./pagination.js";

export class CalendlyInvitees {
  constructor(private readonly client: CalendlyClient) {}

  async list(eventUuid: string): Promise<CalendlyPage<CalendlyInvitee>> {
    return this.client.get(
      "/scheduled_events/" +
      encodeURIComponent(eventUuid) +
      "/invitees"
    );
  }

  async listAll(eventUuid: string): Promise<CalendlyInvitee[]> {
    const path =
      "/scheduled_events/" +
      encodeURIComponent(eventUuid) +
      "/invitees";

    return fetchAllPages(
      path,
      url => this.client.get<CalendlyPage<CalendlyInvitee>>(url)
    );
  }
}
`,

    "src/index.ts": `
export * from "./types.js";
export * from "./errors.js";
export * from "./client.js";
export * from "./users.js";
export * from "./events.js";
export * from "./invitees.js";
export * from "./pagination.js";
export * from "./logger.js";
`,

    "src/server.ts": `
import { createServer } from "node:http";
import { CalendlyClient } from "./client.js";
import { CalendlyUsers } from "./users.js";
import { CalendlyEvents } from "./events.js";
import { CalendlyInvitees } from "./invitees.js";

const token = process.env.CALENDLY_ACCESS_TOKEN;
const port = Number(process.env.PORT || 3000);

if (!token) {
  throw new Error(
    "CALENDLY_ACCESS_TOKEN environment variable is required."
  );
}

const client = new CalendlyClient(token);
const users = new CalendlyUsers(client);
const events = new CalendlyEvents(client);
const invitees = new CalendlyInvitees(client);

const server = createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json");

  try {
    const url = new URL(req.url || "/", "http://localhost");

    if (req.method === "GET" && url.pathname === "/health") {
      res.writeHead(200);
      res.end(JSON.stringify({ status: "ok" }));
      return;
    }

    if (req.method !== "GET") {
      res.writeHead(405);
      res.end(JSON.stringify({ error: "Method not allowed" }));
      return;
    }

    if (url.pathname === "/me") {
      const user = await users.getCurrentUser();

      res.writeHead(200);
      res.end(JSON.stringify(user));
      return;
    }

    if (url.pathname === "/events") {
      const user = await users.getCurrentUser();
      const result = await events.listAll(user.uri);

      res.writeHead(200);
      res.end(JSON.stringify(result));
      return;
    }

    const match = url.pathname.match(
      /^\\/events\\/([^/]+)\\/invitees$/
    );

    if (match) {
      const result = await invitees.listAll(
        decodeURIComponent(match[1])
      );

      res.writeHead(200);
      res.end(JSON.stringify(result));
      return;
    }

    res.writeHead(404);
    res.end(JSON.stringify({ error: "Route not found" }));
  } catch (error) {
    const status =
      typeof error === "object" &&
      error !== null &&
      "status" in error &&
      typeof error.status === "number"
        ? error.status
        : 500;

    res.writeHead(status);
    res.end(JSON.stringify({
      error: error instanceof Error
        ? error.message
        : "Internal server error"
    }));
  }
});

server.listen(port, "0.0.0.0", () => {
  console.info("Calendly integration running on port " + port);
});
`,

    "package.json": `
{
  "name": "calendly-integration",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "tsc",
    "start": "node dist/server.js",
    "test": "vitest run"
  },
  "devDependencies": {
    "@types/node": "^22.10.5",
    "typescript": "^5.6.2",
    "vitest": "^2.1.8"
  }
}
`,

    "tsconfig.json": `
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "declaration": true,
    "outDir": "dist",
    "lib": ["ES2022", "DOM"],
    "types": ["node"],
    "skipLibCheck": true
  },
  "include": ["src/**/*.ts"]
}
`,

    "Dockerfile": `
FROM node:20-alpine AS build

WORKDIR /app

COPY package.json tsconfig.json ./
COPY src ./src

RUN npm install
RUN npm run build

FROM node:20-alpine

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY --from=build /app/package.json ./
COPY --from=build /app/dist ./dist

EXPOSE 3000

USER node

CMD ["node", "dist/server.js"]
`,

    "README.md": `
# Calendly API Integration

A TypeScript client and HTTP service for Calendly API v2.

## Features

- Get current Calendly user.
- List scheduled events.
- List invitees for an event.
- Automatic pagination.
- Request timeout and retry handling.
- Docker deployment support.

## Authentication

Set the following environment variable:

CALENDLY_ACCESS_TOKEN

Required Calendly scopes:
- users:read
- scheduled_events:read

Never expose access tokens in browser code or commit them to Git.

## Local Setup

Install dependencies:

npm install

Build:

npm run build

Start:

CALENDLY_ACCESS_TOKEN=your_token npm start

## API Endpoints

GET /health
GET /me
GET /events
GET /events/:uuid/invitees

## Docker

Build the image:

docker build -t calendly-integration .

Run the container:

docker run -d \
  --name calendly-integration \
  -p 3000:3000 \
  -e CALENDLY_ACCESS_TOKEN=your_token \
  calendly-integration

Health check:

http://localhost:3000/health

## Security

- Keep tokens server-side.
- Never bake secrets into Docker images.
- Use HTTPS in production.
- Do not log credentials.
- Review OAuth token expiry and refresh requirements.
`
  };
}
