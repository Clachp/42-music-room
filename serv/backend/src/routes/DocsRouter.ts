import { readFileSync } from "fs";
import { resolve } from "path";
import { router } from "@routes/router";
import { loadOpenAPISpec } from "@lib/docs-loader";

// Helper to serve static files from swagger-ui-dist
function serveStaticFile(
  filename: string
): Response | null {
  try {
    const filepath = resolve(
      import.meta.dir,
      `../../node_modules/swagger-ui-dist/${filename}`
    );
    const content = readFileSync(filepath, "utf-8");

    if (filename.endsWith(".js")) {
      return new Response(content, {
        headers: {
          "Content-Type": "application/javascript",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    if (filename.endsWith(".css")) {
      return new Response(content, {
        headers: {
          "Content-Type": "text/css",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    if (filename.endsWith(".html")) {
      return new Response(content, {
        headers: {
          "Content-Type": "text/html",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    if (filename.endsWith(".png")) {
      const buffer = readFileSync(filepath);
      return new Response(buffer, {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    if (filename.endsWith(".gif")) {
      const buffer = readFileSync(filepath);
      return new Response(buffer, {
        headers: {
          "Content-Type": "image/gif",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }
  } catch {
    return null;
  }

  return null;
}

// Swagger UI HTML template
function generateSwaggerUI(): string {
  return `
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <title>Music Room API - Swagger UI</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="stylesheet" type="text/css" href="/docs/swagger-ui.css">
    <link rel="stylesheet" type="text/css" href="/docs/index.css">
    <link rel="icon" type="image/png" href="/docs/favicon-32x32.png" sizes="32x32">
    <link rel="icon" type="image/png" href="/docs/favicon-16x16.png" sizes="16x16">
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/docs/swagger-ui-bundle.js" charset="UTF-8"></script>
    <script src="/docs/swagger-ui-standalone-preset.js" charset="UTF-8"></script>
    <script>
      window.onload = () => {
        const ui = SwaggerUIBundle({
          url: "/docs/swagger.json",
          dom_id: '#swagger-ui',
          deepLinking: true,
          presets: [
            SwaggerUIBundle.presets.apis,
            SwaggerUIStandalonePreset
          ],
          plugins: [
            SwaggerUIBundle.plugins.DownloadUrl
          ],
          layout: "StandaloneLayout"
        });
        window.ui = ui;
      };
    </script>
  </body>
</html>
  `;
}

// Register routes
router.get("/docs", () => {
  return new Response(generateSwaggerUI(), {
    headers: {
      "Content-Type": "text/html",
    },
  });
});

router.get("/docs/swagger.json", () => {
  const spec = loadOpenAPISpec();
  return new Response(JSON.stringify(spec), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=3600",
    },
  });
});

// Serve static assets from swagger-ui-dist
router.get("/docs/:file", (req: Request, params: Record<string, string>) => {
  const file = params.file;

  // Prevent directory traversal
  if (file.includes("..") || file.includes("/")) {
    return new Response(JSON.stringify({ error: "Invalid file path" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const staticFile = serveStaticFile(file);
  if (staticFile) {
    return staticFile;
  }

  return new Response(JSON.stringify({ error: "File not found" }), {
    status: 404,
    headers: { "Content-Type": "application/json" },
  });
});
