import { serve } from "https://deno.land/std@0.208.0/http/server.ts";

// ==========================================
// CONFIGURATION
// ==========================================
const SECRET_KEY = "my-super-secret-password"; // Change this to your own secret
const ADMIN_PASS = "183110"; // Password to access the generator

// --- Helper: Simple XOR Encryption ---
function encrypt(text: string, secret: string): string {
  let result = "";
  for (let i = 0; i < text.length; i++) {
    const charCode = text.charCodeAt(i) ^ secret.charCodeAt(i % secret.length);
    result += charCode.toString(16).padStart(2, "0");
  }
  return result;
}

// --- Helper: Simple XOR Decryption ---
function decrypt(encoded: string, secret: string): string | null {
  try {
    let result = "";
    for (let i = 0; i < encoded.length; i += 2) {
      const charCode = parseInt(encoded.substr(i, 2), 16) ^ secret.charCodeAt((i / 2) % secret.length);
      result += String.fromCharCode(charCode);
    }
    return result;
  } catch (e) {
    return null;
  }
}

serve(async (req) => {
  const url = new URL(req.url);

  // --- PART 1: VIDEO PROXY LOGIC (SECURE) ---
  // Listens on /proxy?token=...
  if (url.pathname === "/proxy") {
    const token = url.searchParams.get("token");

    if (!token) {
      return new Response("Error: Missing token.", { status: 400 });
    }

    // Decrypt the token
    const targetUrl = decrypt(token, SECRET_KEY);

    // Validate the decrypted URL
    if (!targetUrl || !targetUrl.startsWith("http")) {
      return new Response("Invalid or Tampered Link!", { status: 403 });
    }

    try {
      const requestHeaders = new Headers();
      // Pass 'Range' header for video seeking support
      if (req.headers.has("range")) {
        requestHeaders.set("range", req.headers.get("range")!);
      }

      const response = await fetch(targetUrl, {
        headers: requestHeaders,
      });

      const responseHeaders = new Headers(response.headers);
      responseHeaders.set("Access-Control-Allow-Origin", "*");

      return new Response(response.body, {
        status: response.status,
        headers: responseHeaders,
      });

    } catch (error) {
      return new Response("Failed to fetch video source.", { status: 500 });
    }
  }

  // --- PART 2: API TO ENCRYPT URL ---
  if (url.pathname === "/api/encrypt") {
    const inputUrl = url.searchParams.get("url");
    const pass = url.searchParams.get("pass");

    if (pass !== ADMIN_PASS) {
      return new Response(JSON.stringify({ error: "Wrong Password" }), { 
        status: 401, headers: { "content-type": "application/json" } 
      });
    }

    if (!inputUrl) return new Response(JSON.stringify({ error: "No URL" }));

    // Encrypt the URL
    const token = encrypt(inputUrl, SECRET_KEY);
    const fullLink = `${url.origin}/proxy?token=${token}`;

    return new Response(JSON.stringify({ link: fullLink }), {
      headers: { "content-type": "application/json" }
    });
  }

  // --- PART 3: UI GENERATOR PAGE ---
  const html = `
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Secure Proxy Gen</title>
    <style>
      body { font-family: sans-serif; background: #121212; color: #e0e0e0; padding: 20px; display: flex; flex-direction: column; align-items: center; }
      .container { max-width: 500px; width: 100%; background: #1e1e1e; padding: 25px; border-radius: 12px; box-shadow: 0 8px 16px rgba(0,0,0,0.6); border: 1px solid #333; }
      h2 { text-align: center; margin-bottom: 20px; color: #69f0ae; text-transform: uppercase; letter-spacing: 1px; font-size: 1.2rem; }
      label { display: block; margin-bottom: 8px; font-size: 0.9rem; color: #aaa; }
      input { width: 100%; padding: 12px; margin-bottom: 20px; border-radius: 6px; border: 1px solid #444; background: #2c2c2c; color: #fff; box-sizing: border-box; outline: none; transition: border 0.3s; }
      input:focus { border-color: #69f0ae; }
      button { width: 100%; padding: 12px; background: #69f0ae; color: #000; border: none; border-radius: 6px; font-size: 16px; font-weight: bold; cursor: pointer; transition: transform 0.1s; }
      button:active { transform: scale(0.98); }
      .result-box { margin-top: 25px; padding: 15px; background: #252525; border-radius: 8px; border: 1px dashed #555; display: none; }
      #generatedLink { color: #69f0ae; word-break: break-all; font-family: monospace; font-size: 0.9rem; margin-bottom: 15px; }
      .copy-btn { background: #2196F3; color: white; margin-top: 5px; }
    </style>
  </head>
  <body>
    <div class="container">
      <h2>Secure Link Generator</h2>
      
      <label>Original Video URL:</label>
      <input type="url" id="originalUrl" placeholder="https://example.com/video.mp4">
      
      <label>Admin Password:</label>
      <input type="password" id="adminPass" placeholder="Enter admin password">
      
      <button onclick="generateLink()">Generate Secure Link</button>

      <div class="result-box" id="resultArea">
        <label>Encrypted Proxy Link:</label>
        <div id="generatedLink"></div>
        <button class="copy-btn" onclick="copyLink()">Copy Link</button>
      </div>
    </div>

    <script>
      async function generateLink() {
        const url = document.getElementById('originalUrl').value.trim();
        const pass = document.getElementById('adminPass').value.trim();
        
        if (!url || !pass) return alert("Please fill all fields");

        // Call Server API to encrypt
        try {
          const res = await fetch('/api/encrypt?url=' + encodeURIComponent(url) + '&pass=' + encodeURIComponent(pass));
          const data = await res.json();

          if (res.status !== 200) {
            alert(data.error || "Error generating link");
            return;
          }

          document.getElementById('generatedLink').textContent = data.link;
          document.getElementById('resultArea').style.display = 'block';
        } catch (e) {
          alert("Connection Error");
        }
      }

      function copyLink() {
        const linkText = document.getElementById('generatedLink').textContent;
        navigator.clipboard.writeText(linkText).then(() => {
          alert("Copied!");
        });
      }
    </script>
  </body>
  </html>
  `;

  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
});
