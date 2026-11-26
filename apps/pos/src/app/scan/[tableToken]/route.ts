import {
  appendClearMenuSessionCookies,
  appendMenuSessionCookies,
  createMenuSessionForTableToken
} from "@/lib/menu-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ tableToken: string }>;
};

export async function GET(request: Request, { params }: RouteContext) {
  const { tableToken } = await params;

  try {
    const result = await createMenuSessionForTableToken(decodeURIComponent(tableToken));

    if (result.ok) {
      const response = new Response(null, {
        status: 307,
        headers: {
          Location: `/menu/${encodeURIComponent(result.outletSlug)}`
        }
      });
      return appendMenuSessionCookies(response, result.token, result.expiresAt);
    }
  } catch {
    // Fall through to the generic QR error response without exposing database details.
  }

  const response = scanErrorResponse();
  return appendClearMenuSessionCookies(response);
}

function scanErrorResponse() {
  return new Response(
    `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>QR tidak valid</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f7f7f2; color: #1f2a24; }
      main { width: min(100% - 32px, 420px); border: 1px solid #d9ded6; border-radius: 24px; background: #fff; padding: 28px; text-align: center; box-shadow: 0 20px 60px rgba(24, 39, 31, 0.12); }
      h1 { margin: 0; font-size: 24px; line-height: 1.2; }
      p { margin: 12px 0 0; color: #66736c; line-height: 1.6; }
      a { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; margin-top: 22px; padding: 0 18px; border-radius: 16px; background: #1f6b4f; color: #fff; font-weight: 700; text-decoration: none; }
    </style>
  </head>
  <body>
    <main>
      <h1>QR tidak valid</h1>
      <p>Sesi menu tidak valid. Silakan scan QR ulang.</p>
      <a href="/">Instruksi scan QR</a>
    </main>
  </body>
</html>`,
    {
      status: 404,
      headers: { "Content-Type": "text/html; charset=utf-8" }
    }
  );
}
