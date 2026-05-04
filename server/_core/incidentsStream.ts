import type { Express, Request, Response } from "express";
import { EventEmitter } from "node:events";

type StreamEvent = {
  type: "incident";
  payload: unknown;
};

const emitter = new EventEmitter();

export function publishIncident(payload: unknown) {
  const evt: StreamEvent = { type: "incident", payload };
  emitter.emit("event", evt);
}

function writeSse(res: Response, event: string, data: unknown) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

export function registerIncidentsStream(app: Express) {
  app.get("/api/incidents/stream", (req: Request, res: Response) => {
    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    // If behind a proxy, this header helps reduce buffering.
    res.setHeader("X-Accel-Buffering", "no");

    // Initial hello so the client knows it's connected.
    writeSse(res, "connected", { ok: true, ts: new Date().toISOString() });

    const onEvent = (evt: StreamEvent) => {
      if (evt.type === "incident") {
        writeSse(res, "incident", evt.payload);
      }
    };

    emitter.on("event", onEvent);

    const keepAlive = setInterval(() => {
      writeSse(res, "ping", { ts: new Date().toISOString() });
    }, 15000);

    req.on("close", () => {
      clearInterval(keepAlive);
      emitter.off("event", onEvent);
      res.end();
    });
  });
}

