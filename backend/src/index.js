import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { students } from "./schema.js";

export default {
  async fetch(request, env) {
    const db = drizzle(env.DB);

    if (request.method === "GET") {
      const result = await db.select().from(students).all();
      return Response.json(result);
    }

    if (request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        return Response.json({ error: "Invalid JSON" }, { status: 400 });
      }

      if (
        !body ||
        typeof body.name !== "string" ||
        typeof body.email !== "string" ||
        !body.name.trim() ||
        !body.email.trim()
      ) {
        return Response.json({ error: "Name and email are required" }, { status: 400 });
      }

      const student = await db.insert(students).values({
        name: body.name.trim(),
        email: body.email.trim()
      }).returning().get();
      return Response.json(student, { status: 201 });
    }

    if (request.method === "DELETE") {
      const idText = new URL(request.url).searchParams.get("id");
      const id = Number(idText);
      if (!idText || !/^\d+$/.test(idText) || !Number.isSafeInteger(id) || id < 1) {
        return Response.json({ error: "A positive integer id is required" }, { status: 400 });
      }

      await db.delete(students).where(eq(students.id, id)).run();
      return Response.json({ message: "Student deleted" });
    }

    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
};
