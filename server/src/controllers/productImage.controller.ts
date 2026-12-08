import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import env from "../config/env.js";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
let bucketReady: Promise<void> | null = null;

function storageHeaders(contentType = "application/json") {
  return {
    apikey: env.supabaseSecretKey,
    "Content-Type": contentType,
  };
}

async function ensureProductImageBucket(): Promise<void> {
  if (!bucketReady) {
    bucketReady = (async () => {
      const baseUrl = env.supabaseUrl.replace(/\/+$/, "");
      const bucketPath = `${baseUrl}/storage/v1/bucket/${encodeURIComponent(env.supabaseProductImageBucket)}`;
      const headers = storageHeaders();
      const check = await fetch(bucketPath, { headers });
      if (check.ok) return;
      const details = await check.text();
      let checkError: { code?: string; error?: string; message?: string } = {};
      try {
        checkError = JSON.parse(details) as typeof checkError;
      } catch {
        // Keep the raw response for diagnostics below.
      }
      const bucketMissing = check.status === 404 ||
        checkError.code === "NoSuchBucket" ||
        /bucket not found|no such bucket/i.test(`${checkError.message ?? ""} ${checkError.error ?? ""}`);
      if (!bucketMissing) {
        console.error("Supabase image bucket check failed:", check.status, details);
        throw new Error(`Could not check Supabase image bucket (${check.status}): ${details}`);
      }

      const create = await fetch(`${baseUrl}/storage/v1/bucket`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          id: env.supabaseProductImageBucket,
          name: env.supabaseProductImageBucket,
          public: true,
          file_size_limit: MAX_IMAGE_BYTES,
          allowed_mime_types: [...allowedTypes],
        }),
      });
      if (!create.ok) {
        const details = await create.text();
        if (create.status === 409 || /already exists|duplicate/i.test(details)) return;
        throw new Error(`Could not create Supabase image bucket (${create.status}).`);
      }
    })().catch((error: unknown) => {
      bucketReady = null;
      throw error;
    });
  }
  await bucketReady;
}

export async function uploadProductImageHandler(req: Request, res: Response): Promise<void> {
  if (!env.supabaseUrl || !env.supabaseSecretKey) {
    res.status(503).json({ success: false, message: "Supabase Storage is not configured on the server." });
    return;
  }

  const contentType = req.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!allowedTypes.has(contentType)) {
    res.status(400).json({ success: false, message: "Choose a JPEG, PNG, WebP, or GIF image." });
    return;
  }
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    res.status(400).json({ success: false, message: "Image file is missing." });
    return;
  }
  if (req.body.length > MAX_IMAGE_BYTES) {
    res.status(413).json({ success: false, message: "Image must be 5 MB or smaller." });
    return;
  }

  try {
    await ensureProductImageBucket();
    const extension = contentType === "image/jpeg" ? "jpg" : contentType.slice("image/".length);
    const objectPath = `${randomUUID()}.${extension}`;
    const baseUrl = env.supabaseUrl.replace(/\/+$/, "");
    const bucket = encodeURIComponent(env.supabaseProductImageBucket);
    const objectUrl = `${baseUrl}/storage/v1/object/${bucket}/${objectPath}`;
    const upload = await fetch(objectUrl, {
      method: "POST",
      headers: {
        ...storageHeaders(contentType),
        "Cache-Control": "max-age=31536000",
        "x-upsert": "false",
      },
      body: req.body,
    });
    if (!upload.ok) {
      const details = await upload.text();
      console.error("Supabase product image upload failed:", upload.status, details);
      res.status(502).json({ success: false, message: "Supabase could not store the image. Check the server configuration and try again." });
      return;
    }

    res.status(201).json({
      success: true,
      data: { imageUrl: `${baseUrl}/storage/v1/object/public/${bucket}/${objectPath}` },
    });
  } catch (error) {
    console.error("Failed to prepare Supabase product image storage:", error);
    res.status(502).json({
      success: false,
      message: error instanceof Error ? error.message : "Could not prepare image storage.",
    });
  }
}
